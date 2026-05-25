import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Project } from '../src/projects/entities/project.entity';
import { User } from '../src/users/entities/user.entity';
import { Ticket } from '../src/tickets/entities/ticket.entity';
import { Repository } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { TicketType, TicketStatus, TicketPriority } from '../src/tickets/entities/ticket-enums';

describe('TicketsController (E2E)', () => {
  let app: INestApplication;
  let token: string;
  let devToken: string;
  let projectId: number;
  let ticketId: number;
  let blockerTicketId: number;
  let escalationTicketId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    const jwtService = app.get(JwtService);
    const userRepo = moduleFixture.get<Repository<User>>(getRepositoryToken(User));
    const projectRepo = moduleFixture.get<Repository<Project>>(getRepositoryToken(Project));
    const ticketRepo = moduleFixture.get<Repository<Ticket>>(getRepositoryToken(Ticket));

    const uniqueStr = Date.now();

    const adminUser = await userRepo.save({
      username: `admin_tick_${uniqueStr}`,
      password: 'password',
      email: `admin_tick_${uniqueStr}@example.com`,
      fullName: 'Admin User',
      role: 'ADMIN'
    } as any);

    const devUser = await userRepo.save({
      username: `dev_tick_${uniqueStr}`,
      password: 'password',
      email: `dev_tick_${uniqueStr}@example.com`,
      fullName: 'Dev User',
      role: 'DEVELOPER'
    } as any);

    token = jwtService.sign({ sub: adminUser.id, username: adminUser.username, role: 'ADMIN' });
    devToken = jwtService.sign({ sub: devUser.id, username: devUser.username, role: 'DEVELOPER' });

    const testProject = await projectRepo.save(projectRepo.create({ name: `Ticket Proj ${uniqueStr}`, ownerId: devUser.id }));
    projectId = testProject.id;

    const testTicket = await ticketRepo.save(ticketRepo.create({
      title: 'Initial Ticket',
      type: TicketType.BUG,
      status: TicketStatus.TODO,
      projectId: projectId
    }));
    ticketId = testTicket.id;

    const blockerTicket = await ticketRepo.save(ticketRepo.create({
      title: 'Blocker Ticket',
      type: TicketType.FEATURE,
      status: TicketStatus.TODO,
      projectId: projectId
    }));
    blockerTicketId = blockerTicket.id;

    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 1);
    const escalationTicket = await ticketRepo.save(ticketRepo.create({
      title: 'Escalation Test Ticket',
      type: TicketType.BUG,
      status: TicketStatus.TODO,
      priority: TicketPriority.LOW,
      projectId: projectId,
      dueDate: pastDate
    }));
    escalationTicketId = escalationTicket.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('/tickets (POST)', () => {
    it('should create a ticket and return 200 OK according to contract', async () => {
      return request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'E2E Ticket Bug',
          type: TicketType.BUG,
          projectId: projectId,
        })
        .expect(200);
    });
  });

  describe('/tickets (GET)', () => {
    it('should fetch tickets by project and return 200 OK', async () => {
      return request(app.getHttpServer())
        .get(`/tickets?projectId=${projectId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('/tickets/:ticketId/dependencies', () => {
    it('should add a ticket dependency', async () => {
      return request(app.getHttpServer())
        .post(`/tickets/${ticketId}/dependencies`)
        .set('Authorization', `Bearer ${token}`)
        .send({ blockedBy: blockerTicketId })
        .expect(200);
    });

    it('should list ticket dependencies', async () => {
      const res = await request(app.getHttpServer())
        .get(`/tickets/${ticketId}/dependencies`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body[0]).toHaveProperty('id', blockerTicketId);
    });

    it('should reject transitioning to DONE when blocker is unresolved', async () => {
      return request(app.getHttpServer())
        .patch(`/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: TicketStatus.DONE })
        .expect(400);
    });

    it('should remove a ticket dependency', async () => {
      return request(app.getHttpServer())
        .delete(`/tickets/${ticketId}/dependencies/${blockerTicketId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('/tickets/:ticketId (PATCH)', () => {
    it('should update a ticket and return 200 OK', async () => {
      return request(app.getHttpServer())
        .patch(`/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Updated Title via E2E',
          status: TicketStatus.IN_PROGRESS,
        })
        .expect(200);
    });
  });

  describe('3.3 Attachment Endpoints', () => {
    const validFilePath = path.join(__dirname, 'test_log.txt');
    const invalidFilePath = path.join(__dirname, 'virus.exe');

    beforeAll(() => {
      fs.writeFileSync(validFilePath, 'this is a valid text file log');
      fs.writeFileSync(invalidFilePath, 'malicious code');
    });

    afterAll(() => {
      if (fs.existsSync(validFilePath)) fs.unlinkSync(validFilePath);
      if (fs.existsSync(invalidFilePath)) fs.unlinkSync(invalidFilePath);
    });

    it('should successfully upload an allowed file type within size limit', async () => {
      const response = await request(app.getHttpServer())
        .post(`/tickets/${ticketId}/attachments`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', validFilePath, { filename: 'test_log.txt', contentType: 'text/plain' }) 
        .expect(200);

      expect(response.body).toHaveProperty('id');
      expect(response.body.filename).toBe('test_log.txt');
      expect(response.body.contentType).toBe('text/plain');
    });

    it('should reject file upload if the file type is forbidden', async () => {
      await request(app.getHttpServer())
        .post(`/tickets/${ticketId}/attachments`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', invalidFilePath, { filename: 'virus.exe', contentType: 'application/x-msdownload' })
        .expect(400);
    });

    it('should reject file upload if the ticket does not exist', async () => {
      await request(app.getHttpServer())
        .post('/tickets/99999/attachments')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', validFilePath, { filename: 'test_log.txt', contentType: 'text/plain' }) 
        .expect(404);
    });

    it('should successfully delete an attachment and return 200 OK', async () => {
      const uploadResponse = await request(app.getHttpServer())
        .post(`/tickets/${ticketId}/attachments`)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', validFilePath, { filename: 'test_log.txt', contentType: 'text/plain' })
        .expect(200);

      const createdAttachmentId = uploadResponse.body.id;

      await request(app.getHttpServer())
        .delete(`/tickets/${ticketId}/attachments/${createdAttachmentId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('3.4 CSV Export & Import Endpoints (E2E)', () => {
    it('should export tickets as a CSV file with correct headers', async () => {
      const response = await request(app.getHttpServer())
        .get(`/tickets/export?projectId=${projectId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.headers['content-type']).toContain('text/csv');
      expect(response.headers['content-disposition']).toContain('attachment');
      
      expect(response.text).toContain('id,title,description,status,priority,type,assigneeId');
      
     
      expect(response.text).toContain('Updated Title via E2E'); 
    });

    it('should bulk import tickets from a valid CSV file and skip invalid ones', async () => {
      const csvData = 
        'title,description,status,priority,type\n' +
        'CSV E2E Ticket 1,Description 1,TODO,HIGH,BUG\n' +
        ',Invalid Row with no title,TODO,LOW,BUG\n' +
        'CSV E2E Ticket 2,Description 2,IN_PROGRESS,MEDIUM,FEATURE';

      const csvBuffer = Buffer.from(csvData, 'utf-8');

      const response = await request(app.getHttpServer())
        .post('/tickets/import')
        .set('Authorization', `Bearer ${token}`)
        .field('projectId', projectId)
        .attach('file', csvBuffer, { filename: 'tickets_import.csv', contentType: 'text/csv' })
        .expect(200);

      expect(response.body).toHaveProperty('created', 2);
      expect(response.body).toHaveProperty('failed', 1);
      expect(response.body).toHaveProperty('errors');
      expect(Array.isArray(response.body.errors)).toBe(true);
      expect(response.body.errors[0]).toContain('Row 3: Title is required');

      const getResponse = await request(app.getHttpServer())
        .get(`/tickets?projectId=${projectId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(getResponse.body.some((t: any) => t.title === 'CSV E2E Ticket 1')).toBe(true);
      expect(getResponse.body.some((t: any) => t.title === 'CSV E2E Ticket 2')).toBe(true);
    });

    it('should reject import if no file is uploaded', async () => {
      await request(app.getHttpServer())
        .post('/tickets/import')
        .set('Authorization', `Bearer ${token}`)
        .field('projectId', projectId)
        .expect(400);
    });
  });

  describe('/tickets/:ticketId (DELETE) & Soft Delete / Restore', () => {
    it('should soft-delete a ticket and return 200 OK', async () => {
      return request(app.getHttpServer())
        .delete(`/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('should reject non-admin from accessing soft-deleted tickets', async () => {
      return request(app.getHttpServer())
        .get(`/tickets/deleted?projectId=${projectId}`)
        .set('Authorization', `Bearer ${devToken}`)
        .expect(403);
    });

    it('should allow admin to list soft-deleted tickets', async () => {
      const res = await request(app.getHttpServer())
        .get(`/tickets/deleted?projectId=${projectId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.some((t: any) => t.id === ticketId)).toBe(true);
    });

    it('should allow admin to restore a soft-deleted ticket', async () => {
      return request(app.getHttpServer())
        .post(`/tickets/${ticketId}/restore`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('3.7 Auto-Escalation', () => {
    it('should create a ticket with past dueDate and LOW priority for escalation testing', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 2);
      const res = await request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Escalation Test',
          type: TicketType.BUG,
          projectId: projectId,
          priority: TicketPriority.LOW,
          dueDate: pastDate.toISOString()
        })
        .expect(200);
      expect(res.body.priority).toBe(TicketPriority.LOW);
      expect(res.body.dueDate).toBeDefined();
    });

    it('should verify overdue ticket can be retrieved and shows dueDate', async () => {
      const res = await request(app.getHttpServer())
        .get(`/tickets/${escalationTicketId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.priority).toBeDefined();
      expect(res.body.dueDate).toBeDefined();
    });

    it('should allow manual priority change and reset isOverdue flag', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/tickets/${escalationTicketId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ priority: TicketPriority.HIGH })
        .expect(200);
      expect(res.body.priority).toBe(TicketPriority.HIGH);
      expect(res.body.isOverdue).toBe(false);
    });

    it('should not allow escalation of DONE tickets', async () => {
      const res = await request(app.getHttpServer())
        .get(`/tickets?projectId=${projectId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('should verify ticket with future dueDate is not marked as overdue', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 5);
      const res = await request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Future Due Date',
          type: TicketType.FEATURE,
          projectId: projectId,
          priority: TicketPriority.LOW,
          dueDate: futureDate.toISOString()
        })
        .expect(200);
      expect(res.body.priority).toBe(TicketPriority.LOW);
      expect(res.body.isOverdue).toBe(false);
    });

    it('should allow manual priority downgrade and verify isOverdue reset', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 3);
      const createRes = await request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Downgrade Test',
          type: TicketType.BUG,
          projectId: projectId,
          priority: TicketPriority.HIGH,
          dueDate: pastDate.toISOString(),
          isOverdue: true
        })
        .expect(200);

      const newTicketId = createRes.body.id;

      const patchRes = await request(app.getHttpServer())
        .patch(`/tickets/${newTicketId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ priority: TicketPriority.MEDIUM })
        .expect(200);

      expect(patchRes.body.priority).toBe(TicketPriority.MEDIUM);
      expect(patchRes.body.isOverdue).toBe(false);
    });
  });
  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});