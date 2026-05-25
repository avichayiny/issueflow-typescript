import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Project } from '../src/projects/entities/project.entity';
import { User } from '../src/users/entities/user.entity';
import { Ticket } from '../src/tickets/entities/ticket.entity';
import { Comment } from '../src/comments/entities/comment.entity';
import { Repository } from 'typeorm';
import { TicketType } from '../src/tickets/entities/ticket-enums';

describe('CommentsController (E2E)', () => {
  let app: INestApplication;
  let token: string;
  let ticketId: number;
  let commentId: number;
  let userId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    const jwtService = app.get(JwtService);
    token = jwtService.sign({ id: 1, username: 'testUser', role: 'DEVELOPER' });

    const userRepo = moduleFixture.get<Repository<User>>(getRepositoryToken(User));
    const projectRepo = moduleFixture.get<Repository<Project>>(getRepositoryToken(Project));
    const ticketRepo = moduleFixture.get<Repository<Ticket>>(getRepositoryToken(Ticket));
    const commentRepo = moduleFixture.get<Repository<Comment>>(getRepositoryToken(Comment));

    let testUser: any = await userRepo.findOne({ where: { username: 'comment_author' } });
    if (!testUser) {
      testUser = await userRepo.save({ 
        username: 'comment_author', 
        password: 'password',
        email: 'comment@example.com',
        fullName: 'Comment Author'
      } as any);
    }
    userId = testUser.id;

    const testProject = await projectRepo.save(projectRepo.create({ name: 'Comments E2E Proj', ownerId: userId }));
    const testTicket = await ticketRepo.save(ticketRepo.create({ title: 'Ticket for Comments', type: TicketType.TECHNICAL, projectId: testProject.id }));
    ticketId = testTicket.id;

    const testComment = await commentRepo.save(commentRepo.create({ content: 'Initial Comment', ticketId: ticketId, authorId: userId }));
    commentId = testComment.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('/tickets/:ticketId/comments (POST)', () => {
    it('should add a comment and return 200 OK according to contract', async () => {
      return request(app.getHttpServer())
        .post(`/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          content: 'E2E comment text',
          authorId: userId,
        })
        .expect(200);
    });
  });

  describe('/tickets/:ticketId/comments (GET)', () => {
    it('should get comments and return 200 OK', async () => {
      return request(app.getHttpServer())
        .get(`/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('/tickets/:ticketId/comments/:commentId (PATCH)', () => {
    it('should update comment and return 200 OK with empty body', async () => {
      return request(app.getHttpServer())
        .patch(`/tickets/${ticketId}/comments/${commentId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          content: 'Updated via E2E test',
        })
        .expect(200);
    });
  });
  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});