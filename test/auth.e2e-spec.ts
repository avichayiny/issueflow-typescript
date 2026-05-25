import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { DataSource } from 'typeorm';

describe('Authentication Flow E2E', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    await dataSource.query('TRUNCATE TABLE "users" CASCADE');
  });

  afterAll(async () => {
    if (dataSource && dataSource.isInitialized) {
      await dataSource.destroy();
    }
    await app.close();
  });

  const generateUniqueId = () => `${Date.now()}_${Math.random().toString(36).substring(7)}`;

  describe('1. Login Flow (POST /auth/login)', () => {
    let jwtToken: string;
    let userId: number;
    const loginId = generateUniqueId();

    beforeAll(async () => {
      // יצירת משתמש ייעודי לבדיקות הלוגין
      const res = await request(app.getHttpServer())
        .post('/users')
        .send({
          username: `loginuser_${loginId}`,
          email: `login_${loginId}@example.com`,
          fullName: 'Login User',
          password: 'loginPassword123',
          role: 'DEVELOPER',
        });
      userId = res.body.id;
    });

    it('should successfully log in and return JWT token', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: `loginuser_${loginId}`,
          password: 'loginPassword123',
        })
        .expect(200)
        .then(response => {
          expect(response.body).toHaveProperty('accessToken');
          expect(response.body).toHaveProperty('tokenType', 'Bearer');
          jwtToken = response.body.accessToken;
        });
    });

    it('should return 401 for wrong password', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: `loginuser_${loginId}`,
          password: 'wrongPassword',
        })
        .expect(401);
    });

    it('should allow access to GET /auth/me with valid JWT', () => {
      return request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${jwtToken}`)
        .expect(200)
        .then(response => {
          expect(response.body).toHaveProperty('id', userId);
          expect(response.body).not.toHaveProperty('password');
        });
    });
  });

  describe('2. Logout Flow (POST /auth/logout)', () => {
    it('should return 401 when attempting logout without token', () => {
      return request(app.getHttpServer())
        .post('/auth/logout')
        .expect(401);
    });
  });
  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});