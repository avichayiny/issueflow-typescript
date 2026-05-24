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
import { TicketType, TicketStatus } from '../src/tickets/entities/ticket-enums';

describe('TicketsController (E2E)', () => {
  let app: INestApplication;
  let token: string;
  let devToken: string;
  let projectId: number;
  let ticketId: number;
  let blockerTicketId: number;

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
});