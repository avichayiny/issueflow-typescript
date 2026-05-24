import { Test, TestingModule } from '@nestjs/testing';
import { AuditLogsController } from './audit-logs.controller';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuditAction, AuditEntityType, AuditActor } from './entities/audit-log.entity';

describe('AuditLogsController', () => {
  let controller: AuditLogsController;

  const mockAuditLogsService = {
    findAll: jest.fn().mockResolvedValue([
      { id: 1, action: AuditAction.AUTO_ASSIGN, entityType: AuditEntityType.TICKET, entityId: 5, actor: AuditActor.SYSTEM }
    ]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuditLogsController],
      providers: [
        {
          provide: AuditLogsService,
          useValue: mockAuditLogsService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuditLogsController>(AuditLogsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return all logs from service', async () => {
  
    const result = await controller.findAll(undefined, undefined, undefined, undefined);
    
    expect(result).toBeInstanceOf(Array);
    expect(result[0].action).toBe(AuditAction.AUTO_ASSIGN);
    expect(mockAuditLogsService.findAll).toHaveBeenCalled();
  });
});