import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Project } from '../src/projects/entities/project.entity';
import { User } from '../src/users/entities/user.entity';
import { TicketType } from '../src/tickets/entities/ticket-enums';
import { Repository } from 'typeorm';

describe('Audit Logs & Workload Auto-Assignment (E2E)', () => {
  let app: INestApplication;
  let token: string;
  let projectId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    const jwtService = app.get(JwtService);
    token = jwtService.sign({ id: 999, username: 'admin_audit', role: 'ADMIN' });

    const projectRepo = moduleFixture.get<Repository<Project>>(getRepositoryToken(Project));
    const userRepo = moduleFixture.get<Repository<User>>(getRepositoryToken(User));

    const uniqueStr = Date.now();

    await userRepo.save(
      userRepo.create({
        username: `dev_e2e_${uniqueStr}`,
        password: 'password123',
        email: `dev_${uniqueStr}@example.com`,
        fullName: 'E2E Developer',
        role: 'DEVELOPER',
      } as any)
    );

    let existingUser = await userRepo.findOne({ where: {} });
    const ownerId = existingUser ? existingUser.id : 1;

    const testProject = await projectRepo.save(
      projectRepo.create({
        name: `Audit Project ${uniqueStr}`,
        description: 'E2E Testing Project Suite',
        ownerId: ownerId,
      } as any)
    );
    
    const resolvedProject = Array.isArray(testProject) ? testProject[0] : testProject;
    projectId = resolvedProject.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /audit-logs - Should fail if token is missing', async () => {
    await request(app.getHttpServer())
      .get('/audit-logs')
      .expect(401);
  });

  it('GET /projects/:id/workload - Should return status 200 OK', async () => {
    await request(app.getHttpServer())
      .get(`/projects/${projectId}/workload`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('POST /tickets (Auto Assign) - Should create ticket and trigger system audit log', async () => {
    await request(app.getHttpServer())
      .post('/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Auto Assign Ticket E2E',
        description: 'Testing workload balancing mechanisms',
        type: TicketType.FEATURE,
        projectId: projectId,
      })
      .expect(200); 

    const logsRes = await request(app.getHttpServer())
      .get('/audit-logs')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(Array.isArray(logsRes.body)).toBe(true);
  });
  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});