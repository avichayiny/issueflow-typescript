import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { AuditLogsService } from './audit-logs.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuditAction, AuditEntityType, AuditActor } from './entities/audit-log.entity';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  findAll(
    @Query('entityType') entityType?: AuditEntityType,
    @Query('entityId') entityIdStr?: string,
    @Query('action') action?: AuditAction,
    @Query('actor') actor?: AuditActor,
  ) {
    const entityId = entityIdStr ? parseInt(entityIdStr, 10) : undefined;

    return this.auditLogsService.findAll({
      entityType,
      entityId,
      action,
      actor,
    });
  }
}
