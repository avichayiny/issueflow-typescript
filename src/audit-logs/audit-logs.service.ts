import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditAction, AuditEntityType, AuditActor } from './entities/audit-log.entity';

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  async logAction(
    action: AuditAction,
    entityType: AuditEntityType,
    entityId: number,
    performedBy: number | null,
    actor: AuditActor,
  ): Promise<AuditLog> {
    const auditLog = this.auditLogRepository.create({
      action,
      entityType,
      entityId,
      performedBy,
      actor,
    });
    return this.auditLogRepository.save(auditLog);
  }

  async findAll(filters: {
    entityType?: AuditEntityType;
    entityId?: number;
    action?: AuditAction;
    actor?: AuditActor;
  } = {}): Promise<AuditLog[]> {
    const query = this.auditLogRepository.createQueryBuilder('auditLog');

    if (filters.entityType) {
      query.andWhere('auditLog.entityType = :entityType', {
        entityType: filters.entityType,
      });
    }

    if (filters.entityId) {
      query.andWhere('auditLog.entityId = :entityId', {
        entityId: filters.entityId,
      });
    }

    if (filters.action) {
      query.andWhere('auditLog.action = :action', {
        action: filters.action,
      });
    }

    if (filters.actor) {
      query.andWhere('auditLog.actor = :actor', {
        actor: filters.actor,
      });
    }

    query.orderBy('auditLog.timestamp', 'DESC');

    return query.getMany();
  }
}
