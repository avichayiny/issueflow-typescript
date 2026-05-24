import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditLogsService } from './audit-logs.service';
import { AuditLog, AuditAction, AuditEntityType, AuditActor } from './entities/audit-log.entity';

describe('AuditLogsService', () => {
  let service: AuditLogsService;

  const mockAuditLogRepository = {
    create: jest.fn().mockImplementation((dto) => dto),
    save: jest.fn().mockImplementation((log) => Promise.resolve({ id: 1, ...log, timestamp: new Date() })),
    createQueryBuilder: jest.fn().mockReturnValue({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        { id: 1, action: AuditAction.CREATE, entityType: AuditEntityType.TICKET, entityId: 10, actor: AuditActor.USER }
      ]),
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        {
          provide: getRepositoryToken(AuditLog),
          useValue: mockAuditLogRepository,
        },
      ],
    }).compile();

    service = module.get<AuditLogsService>(AuditLogsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should successfully create and save a log action', async () => {
    const result = await service.logAction(AuditAction.CREATE, AuditEntityType.TICKET, 10, 2, AuditActor.USER);
    expect(result).toBeDefined();
    expect(result.id).toBe(1);
    expect(result.action).toBe(AuditAction.CREATE);
  });

  it('should return filtered logs', async () => {
    const result = await service.findAll({ actor: AuditActor.USER });
    expect(result).toBeInstanceOf(Array);
    expect(result[0].actor).toBe(AuditActor.USER);
  });
});