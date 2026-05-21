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
  let projectId: number;
  let ticketId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    const jwtService = app.get(JwtService);
    token = jwtService.sign({ id: 1, username: 'adminUser', role: 'ADMIN' });

    const userRepo = moduleFixture.get<Repository<User>>(getRepositoryToken(User));
    const projectRepo = moduleFixture.get<Repository<Project>>(getRepositoryToken(Project));
    const ticketRepo = moduleFixture.get<Repository<Ticket>>(getRepositoryToken(Ticket));

    let testUser: any = await userRepo.findOne({ where: { username: 'ticket_owner' } });
    if (!testUser) {
      testUser = await userRepo.save({ 
        username: 'ticket_owner', 
        password: 'password',
        email: 'ticket@example.com',
        fullName: 'Ticket Owner'
      } as any);
    }

    const testProject = await projectRepo.save(projectRepo.create({ name: 'Ticket Testing Proj', ownerId: testUser.id }));
    projectId = testProject.id;

    const testTicket = await ticketRepo.save(ticketRepo.create({
      title: 'Initial Ticket',
      type: TicketType.BUG,
      status: TicketStatus.TODO,
      projectId: projectId
    }));
    ticketId = testTicket.id;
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

  describe('/tickets/:ticketId (DELETE)', () => {
    it('should soft-delete a ticket and return 200 OK', async () => {
      return request(app.getHttpServer())
        .delete(`/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });
});