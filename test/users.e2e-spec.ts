import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { DataSource } from 'typeorm';

describe('Users Management E2E', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let authToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    await dataSource.query('TRUNCATE TABLE "users" CASCADE');

    const adminId = `${Date.now()}_admin`;
    await request(app.getHttpServer())
      .post('/users')
      .send({
        username: `admin_${adminId}`,
        email: `admin_${adminId}@example.com`,
        fullName: 'Admin User',
        password: 'adminPassword123',
        role: 'ADMIN',
      });

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        username: `admin_${adminId}`,
        password: 'adminPassword123',
      });
    authToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    if (dataSource && dataSource.isInitialized) {
      await dataSource.destroy();
    }
    await app.close();
  });

  const generateUniqueId = () => `${Date.now()}_${Math.random().toString(36).substring(7)}`;

  describe('1. User Registration (POST /users)', () => {
    const uniqueId = generateUniqueId();

    it('should successfully create a new user and exclude password from response', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send({
          username: `user_${uniqueId}`,
          email: `user_${uniqueId}@example.com`,
          fullName: 'Regular User',
          password: 'secretPassword',
          role: 'DEVELOPER',
        })
        .expect(200)
        .then(response => {
          expect(response.body).toHaveProperty('id');
          expect(response.body).toHaveProperty('username', `user_${uniqueId}`);
          expect(response.body).not.toHaveProperty('password');
        });
    });

    it('should reject duplicate username with 400', async () => {
      const dupId = generateUniqueId();
      await request(app.getHttpServer())
        .post('/users')
        .send({
          username: `dup_${dupId}`,
          email: `dup1_${dupId}@example.com`,
          fullName: 'Duplicate One',
          password: 'password123',
          role: 'DEVELOPER',
        });

      return request(app.getHttpServer())
        .post('/users')
        .send({
          username: `dup_${dupId}`,
          email: `dup2_${dupId}@example.com`,
          fullName: 'Duplicate Two',
          password: 'password456',
          role: 'DEVELOPER',
        })
        .expect(400);
    });

    it('should reject missing required fields', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send({ username: 'incomplete' })
        .expect(400);
    });
  });

  describe('2. Protected User Queries (GET /users)', () => {
    it('should reject access without token (401)', () => {
      return request(app.getHttpServer())
        .get('/users')
        .expect(401);
    });

    it('should allow authenticated admin to fetch users list without leaking passwords', () => {
      return request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200)
        .then(response => {
          expect(Array.isArray(response.body)).toBe(true);
          response.body.forEach(user => {
            expect(user).not.toHaveProperty('password');
          });
        });
    });
  });

  describe('3. User Mentions (GET /users/:userId/mentions)', () => {
    let mentionedUserId: number;
    let mentionedUserToken: string;
    let uniqueUsername: string;

    beforeAll(async () => {
      const uniqueId = generateUniqueId();
      uniqueUsername = `mentioned_${uniqueId}`;

      const userRes = await request(app.getHttpServer())
        .post('/users')
        .send({
          username: uniqueUsername,
          email: `${uniqueUsername}@test.com`,
          fullName: 'Target Mention User',
          password: 'password123',
          role: 'DEVELOPER',
        });
      mentionedUserId = userRes.body.id;

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: uniqueUsername,
          password: 'password123',
        });
      mentionedUserToken = loginRes.body.accessToken;

      const projectRepo = dataSource.getRepository('Project');
      const ticketRepo = dataSource.getRepository('Ticket');
      const commentRepo = dataSource.getRepository('Comment');
      const userRepo = dataSource.getRepository('User');

      const userEntity = await userRepo.findOneBy({ id: mentionedUserId });

      const project = await projectRepo.save({
        name: `Project Mentions ${uniqueId}`,
        description: 'E2E test project',
        ownerId: mentionedUserId,
      });

      const ticket = await ticketRepo.save({
        title: 'Fix the bug',
        projectId: project.id,
        status: 'TODO',
        type: 'BUG',
      });

      const comment = commentRepo.create({
        content: `Hey @${uniqueUsername}, can you check this?`,
        ticketId: ticket.id,
        authorId: mentionedUserId,
      });
      const savedComment = await commentRepo.save(comment);

      savedComment.mentionedUsers = [userEntity];
      await commentRepo.save(savedComment);
    });

    it('should return paginated mentions for the user matching the exact contract', async () => {
      const response = await request(app.getHttpServer())
        .get(`/users/${mentionedUserId}/mentions?page=1&pageSize=5`)
        .set('Authorization', `Bearer ${mentionedUserToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('total');
      expect(response.body).toHaveProperty('page', 1);

      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThanOrEqual(1);

      const commentData = response.body.data[0];
      expect(commentData.content).toContain(`@${uniqueUsername}`);
      
      expect(commentData).toHaveProperty('mentionedUsers');
      const mentionObj = commentData.mentionedUsers[0];
      
      expect(mentionObj).toHaveProperty('id', mentionedUserId);
      expect(mentionObj).toHaveProperty('username', uniqueUsername);
      expect(mentionObj).toHaveProperty('fullName');
      
      expect(mentionObj).not.toHaveProperty('password'); 
    });
  });
  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});