import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../src/users/entities/user.entity';
import { Project } from '../src/projects/entities/project.entity';
import { Repository } from 'typeorm';

describe('ProjectsController (E2E)', () => {
  let app: INestApplication;
  let token: string;
  let devToken: string;
  let projectId: number;
  let userId: number;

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

    const uniqueStr = Date.now();

    const adminUser = await userRepo.save({
      username: `admin_proj_${uniqueStr}`,
      password: 'password',
      email: `admin_proj_${uniqueStr}@example.com`,
      fullName: 'Admin User',
      role: 'ADMIN'
    } as any);

    const devUser = await userRepo.save({
      username: `dev_proj_${uniqueStr}`,
      password: 'password',
      email: `dev_proj_${uniqueStr}@example.com`,
      fullName: 'Dev User',
      role: 'DEVELOPER'
    } as any);

    token = jwtService.sign({ sub: adminUser.id, username: adminUser.username, role: 'ADMIN' });
    devToken = jwtService.sign({ sub: devUser.id, username: devUser.username, role: 'DEVELOPER' });

    userId = devUser.id;

    const testProject = await projectRepo.save(projectRepo.create({ 
      name: `Initial Proj ${uniqueStr}`, 
      description: 'Pre-existing', 
      ownerId: userId 
    }));
    projectId = testProject.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('/projects (POST)', () => {
    it('should create a project and return 200 OK according to contract', async () => {
      return request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'E2E Project',
          description: 'Created via E2E test',
          ownerId: userId,
        })
        .expect(200);
    });
  });

  describe('/projects (GET)', () => {
    it('should fetch all active projects and return 200 OK', async () => {
      return request(app.getHttpServer())
        .get('/projects')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('/projects/:projectId/workload (GET)', () => {
    it('should fetch project workload and return 200 OK', async () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectId}/workload`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  describe('/projects/:projectId (PATCH)', () => {
    it('should update a project and return 200 OK', async () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}`) 
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Updated E2E Name' })
        .expect(200);
    });
  });

  describe('/projects/:projectId (DELETE) & Soft Delete / Restore', () => {
    it('should soft-delete a project and return 200 OK', async () => {
      return request(app.getHttpServer())
        .delete(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('should reject non-admin from listing soft-deleted projects', async () => {
      return request(app.getHttpServer())
        .get('/projects/deleted')
        .set('Authorization', `Bearer ${devToken}`)
        .expect(403);
    });

    it('should allow admin to view soft-deleted projects', async () => {
      const res = await request(app.getHttpServer())
        .get('/projects/deleted')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.some((p: any) => p.id === projectId)).toBe(true);
    });

    it('should allow admin to restore a soft-deleted project', async () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/restore`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });
  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});