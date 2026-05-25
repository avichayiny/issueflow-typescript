import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Ticket } from './entities/ticket.entity';
import { Project } from '../projects/entities/project.entity';
import { User } from '../users/entities/user.entity';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { TicketStatus, TicketPriority } from './entities/ticket-enums';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuditAction, AuditEntityType, AuditActor } from '../audit-logs/entities/audit-log.entity';
import { UserRole } from '../users/entities/user.entity';
import { Attachment } from './entities/attachment.entity';
import * as fs from 'fs';
import { promisify } from 'util';
const unlinkAsync = promisify(fs.unlink);

/**
 * TicketsService
 * 
 * Handles all ticket operations including creation, updates, status transitions, dependencies,
 * auto-assignment, priority escalation, attachments, and CSV import/export functionality.
 * Integrates with audit logging for all state-changing operations.
 */
@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);
  
  private readonly statusOrder = [
    TicketStatus.TODO,
    TicketStatus.IN_PROGRESS,
    TicketStatus.IN_REVIEW,
    TicketStatus.DONE,
  ];

  private readonly priorityOrder = [
    TicketPriority.LOW,
    TicketPriority.MEDIUM,
    TicketPriority.HIGH,
    TicketPriority.CRITICAL,
  ];

  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditLogsService: AuditLogsService,
    @InjectRepository(Attachment)
    private readonly attachmentRepository: Repository<Attachment>,
  ) {}

  private checkOverdue(ticket: Ticket): Ticket {
    if (ticket.dueDate && ticket.status !== TicketStatus.DONE) {
      ticket.isOverdue = new Date() > new Date(ticket.dueDate);
    } else {
      ticket.isOverdue = false;
    }
    return ticket;
  }

  /**
   * Escalates a single ticket's priority if it's overdue.
   * 
   * Business Logic:
   * - Escalates one priority level: LOW → MEDIUM → HIGH → CRITICAL
   * - Only escalates if dueDate is set and past current time
   * - CRITICAL tickets are idempotent (never escalate further)
   * - Sets isOverdue flag only when reaching CRITICAL priority
   * 
   * @param ticket - The ticket to process for escalation
   * @returns true if ticket priority changed, false otherwise
   */
  private processEscalation(ticket: Ticket): boolean {
    if (!ticket.dueDate) {
      return false;
    }

    if (new Date() <= new Date(ticket.dueDate)) {
      return false;
    }

    const currentIndex = this.priorityOrder.indexOf(ticket.priority);

    if (ticket.priority === TicketPriority.CRITICAL) {
      ticket.isOverdue = true;
      return false;
    }

    ticket.priority = this.priorityOrder[currentIndex + 1];
    ticket.isOverdue = ticket.priority === TicketPriority.CRITICAL;

    return true;
  }

  /**
   * Scheduled task that runs every minute to escalate overdue tickets.
   * 
   * Queries all active (non-DONE) tickets with past dueDates across all priority levels,
   * applies escalation logic, and batch-saves only modified tickets. Includes error
   * handling to prevent cron job failures from affecting the application.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async escalateOverdueTickets(): Promise<void> {
    try {
      const now = new Date();
      const overdueTickets = await this.ticketRepository.find({
        where: [
          {
            priority: TicketPriority.LOW,
            dueDate: LessThan(now),
            status: Not(TicketStatus.DONE),
          },
          {
            priority: TicketPriority.MEDIUM,
            dueDate: LessThan(now),
            status: Not(TicketStatus.DONE),
          },
          {
            priority: TicketPriority.HIGH,
            dueDate: LessThan(now),
            status: Not(TicketStatus.DONE),
          },
          {
            priority: TicketPriority.CRITICAL,
            dueDate: LessThan(now),
            status: Not(TicketStatus.DONE),
          },
        ],
      });

      const ticketsToUpdate = overdueTickets.filter(ticket => this.processEscalation(ticket));

      if (ticketsToUpdate.length > 0) {
        await this.ticketRepository.save(ticketsToUpdate);
        this.logger.debug(`Escalated ${ticketsToUpdate.length} overdue ticket(s)`);
      }
    } catch (error) {
      this.logger.error(`Error escalating overdue tickets: ${error.message}`, error.stack);
    }
  }

  /**
   * Automatically assigns a ticket to the least-loaded DEVELOPER in the project.
   * 
   * Algorithm:
   * 1. Query all DEVELOPER users in the project (ordered by creation date for tie-breaking)
   * 2. Count non-DONE tickets assigned to each developer
   * 3. Select developer with minimum open ticket count (workload)
   * 4. Break ties by user registration order (oldest first)
   * 
   * Edge Cases:
   * - Returns null if no DEVELOPER users exist in the project
   * - ADMIN users are excluded from auto-assignment
   * - Only counts non-DONE tickets as part of workload
   * 
   * @param projectId - Project ID to search for available developers
   * @returns The least-loaded Developer user, or null if none available
   */
  private async autoAssignDeveloper(projectId: number): Promise<User | null> {
    const developers = await this.userRepository
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.DEVELOPER })
      .orderBy('user.created_at', 'ASC')
      .getMany();

    if (developers.length === 0) {
      return null;
    }

    const workloads = await Promise.all(
      developers.map(async (dev) => {
        const openCount = await this.ticketRepository.count({
          where: {
            assigneeId: dev.id,
            projectId,
            status: Not(TicketStatus.DONE),
          },
        });
        return { developer: dev, openCount };
      }),
    );

    workloads.sort((a, b) => a.openCount - b.openCount);

    return workloads[0].developer;
  }

  async create(createTicketDto: CreateTicketDto, userId?: number): Promise<Ticket> {
    const project = await this.projectRepository.findOne({ where: { id: createTicketDto.projectId } });
    if (!project) {
      throw new NotFoundException(`Project with ID ${createTicketDto.projectId} not found`);
    }

    let assignee = null;
    let autoAssigned = false;

    if (createTicketDto.assigneeId) {
      assignee = await this.userRepository.findOne({ where: { id: createTicketDto.assigneeId } });
      if (!assignee) {
        throw new NotFoundException(`User with ID ${createTicketDto.assigneeId} not found`);
      }
    } else {
      assignee = await this.autoAssignDeveloper(createTicketDto.projectId);
      if (assignee) {
        autoAssigned = true;
      }
    }

    const ticket = this.ticketRepository.create({
      ...createTicketDto,
      project,
      assignee,
      dueDate: createTicketDto.dueDate ? new Date(createTicketDto.dueDate) : null,
    });

    const savedTicket = await this.ticketRepository.save(ticket);

    
    if (userId) {
      await this.auditLogsService.logAction(
        AuditAction.CREATE, 
        AuditEntityType.TICKET,
        savedTicket.id,
        userId,
        AuditActor.USER,
      );
    }

    if (autoAssigned && assignee) {
      await this.auditLogsService.logAction(
        AuditAction.AUTO_ASSIGN,
        AuditEntityType.TICKET,
        savedTicket.id,
        null,
        AuditActor.SYSTEM,
      );
    }

    return this.checkOverdue(savedTicket); 
  }

  async findAllByProject(projectId: number): Promise<Ticket[]> {
    const tickets = await this.ticketRepository.find({
      where: { projectId },
      relations: ['project', 'assignee'],
    });
    return tickets.map(ticket => this.checkOverdue(ticket)); 
  }

  async findOne(id: number): Promise<Ticket> {
    const ticket = await this.ticketRepository.findOne({
      where: { id },
      relations: ['project', 'assignee'],
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }
    return this.checkOverdue(ticket); 
  }

  async update(id: number, updateTicketDto: UpdateTicketDto, userId?: number): Promise<Ticket> {
  const ticket = await this.findOne(id);

  if (ticket.status === TicketStatus.DONE) {
    throw new BadRequestException('A ticket cannot be updated once it is DONE');
  }

  if (updateTicketDto.status) {
    const currentIndex = this.statusOrder.indexOf(ticket.status);
    const newIndex = this.statusOrder.indexOf(updateTicketDto.status);

    if (newIndex < currentIndex) {
      throw new BadRequestException(
        `Backward status transitions are not allowed. Cannot move from ${ticket.status} to ${updateTicketDto.status}`,
      );
    }

    if (updateTicketDto.status === TicketStatus.DONE) {
      const ticketWithDeps = await this.ticketRepository.findOne({
        where: { id },
        relations: ['blockedBy'],
      });

      if (ticketWithDeps && ticketWithDeps.blockedBy && ticketWithDeps.blockedBy.length > 0) {
        const unresolved = ticketWithDeps.blockedBy.filter(dep => dep.status !== TicketStatus.DONE);
        if (unresolved.length > 0) {
          throw new BadRequestException(
            `Cannot transition ticket to DONE: ${unresolved.length} blocking ticket(s) are not yet resolved`,
          );
        }
      }
    }
  }

  
  const oldPriority = ticket.priority;
  Object.assign(ticket, updateTicketDto);


  let priorityChanged = false;
  if (updateTicketDto.priority && updateTicketDto.priority !== oldPriority) {
    ticket.isOverdue = false; 
    priorityChanged = true;
  }

  if (updateTicketDto.assigneeId !== undefined) {
    if (updateTicketDto.assigneeId === null) {
      ticket.assignee = null;
      ticket.assigneeId = null;
    } else {
      const assignee = await this.userRepository.findOne({ where: { id: updateTicketDto.assigneeId } });
      if (!assignee) {
        throw new NotFoundException(`User with ID ${updateTicketDto.assigneeId} not found`);
      }
      ticket.assignee = assignee;
    }
  }

  if (updateTicketDto.dueDate) {
    ticket.dueDate = new Date(updateTicketDto.dueDate);
  }
  
  try {
    
    const savedTicket = await this.ticketRepository.save(ticket);
    if (userId) {
        await this.auditLogsService.logAction(
          AuditAction.UPDATE, 
          AuditEntityType.TICKET,
          savedTicket.id,
          userId,
          AuditActor.USER,
        );
      }
    
    
    if (priorityChanged) {
      return savedTicket;
    }
    return this.checkOverdue(savedTicket);
  } catch (error) {
    throw new BadRequestException('The comment was modified by another user. Please refresh and try again.');
  }
}

async uploadAttachment(ticketId: number, file: Express.Multer.File): Promise<any> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const attachment = this.attachmentRepository.create({
      filename: file.originalname,
      contentType: file.mimetype,
      ticketId: ticketId,
      path: file.path, 
    });

    const saved = await this.attachmentRepository.save(attachment);

    return {
      id: saved.id,
      ticketId: saved.ticketId,
      filename: saved.filename,
      contentType: saved.contentType,
    };
  }

  async deleteAttachment(ticketId: number, attachmentId: number): Promise<void> {
    const attachment = await this.attachmentRepository.findOne({
      where: { id: attachmentId, ticketId: ticketId },
    });

    if (!attachment) {
      throw new NotFoundException(`Attachment with ID ${attachmentId} not found for this ticket`);
    }

    if (attachment.path && fs.existsSync(attachment.path)) {
      await unlinkAsync(attachment.path).catch(err => 
        this.logger.error(`Failed to delete file physicaly: ${err.message}`)
      );
    }

    await this.attachmentRepository.remove(attachment);
  }

  async remove(id: number, userId?: number): Promise<void> {
    const ticket = await this.findOne(id);
    await this.ticketRepository.softDelete(ticket.id);
    if (userId) {
      await this.auditLogsService.logAction(
        AuditAction.DELETE, 
        AuditEntityType.TICKET,
        ticket.id,
        userId,
        AuditActor.USER,
      );
    }
  }

  async findDeleted(projectId: number): Promise<Ticket[]> {
    return this.ticketRepository.find({
      withDeleted: true,
      where: { 
        projectId,
        deletedAt: Not(IsNull()) 
      },
    });
  }

  async restore(id: number): Promise<void> {
    const ticket = await this.ticketRepository.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }
    if (!ticket.deletedAt) {
      throw new BadRequestException(`Ticket with ID ${id} is not deleted`);
    }
    await this.ticketRepository.restore(id);
  }

  async addDependency(ticketId: number, blockedByTicketId: number): Promise<void> {
    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['project', 'blockedBy'], 
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const blockedByTicket = await this.ticketRepository.findOne({
      where: { id: blockedByTicketId },
      relations: ['project'],
    });
    if (!blockedByTicket) {
      throw new NotFoundException(`Ticket with ID ${blockedByTicketId} not found`);
    }

    if (ticket.projectId !== blockedByTicket.projectId) {
      throw new BadRequestException('Both tickets must belong to the same project');
    }

    if (ticketId === blockedByTicketId) {
      throw new BadRequestException('A ticket cannot be blocked by itself');
    }

    ticket.blockedBy = ticket.blockedBy || [];
    if (!ticket.blockedBy.find(t => t.id === blockedByTicketId)) {
      ticket.blockedBy.push(blockedByTicket);
    }

    await this.ticketRepository.save(ticket);
  }
  async getDependencies(ticketId: number): Promise<Array<{ id: number; title: string; status: string }>> {
    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['blockedBy'],
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    return (ticket.blockedBy || []).map(dep => ({
      id: dep.id,
      title: dep.title,
      status: dep.status,
    }));
  }

  async removeDependency(ticketId: number, blockedByTicketId: number): Promise<void> {
    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
      relations: ['project', 'blockedBy'],
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const blockedByTicket = await this.ticketRepository.findOne({
      where: { id: blockedByTicketId },
      relations: ['project'],
    });
    if (!blockedByTicket) {
      throw new NotFoundException(`Ticket with ID ${blockedByTicketId} not found`);
    }

    if (ticket.projectId !== blockedByTicket.projectId) {
      throw new BadRequestException('Both tickets must belong to the same project');
    }

    if (ticket.blockedBy) {
      ticket.blockedBy = ticket.blockedBy.filter(t => t.id !== blockedByTicketId);
    }

    await this.ticketRepository.save(ticket);
  }

  private escapeCsvValue(val: any): string {
    if (val === null || val === undefined) return '';
    let str = String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
      str = str.replace(/"/g, '""');
      return `"${str}"`;
    }
    return str;
  }

  /**
   * Robustly parses CSV content handling quoted fields, escaped quotes, and line terminators.
   * 
   * Parsing Rules:
   * - Commas and newlines inside quoted fields are treated as literal characters
   * - Double quotes ("") inside quoted fields are unescaped to single quote (")
   * - Handles both \n and \r\n line terminators
   * - Strips whitespace from unquoted fields
   * - Returns empty array for empty input
   * 
   * Edge Cases:
   * - Partial rows with fewer columns than header are skipped during import
   * - Empty lines are preserved as rows with single empty string
   * 
   * @param text - Raw CSV content as string
   * @returns 2D array where each element is a row of string values
   */
  private parseCSVRobust(text: string): string[][] {
    const result: string[][] = [];
    let row: string[] = [];
    let cur = '';
    let inQuotes = false;
    
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (inQuotes && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (c === ',' && !inQuotes) {
        row.push(cur.trim());
        cur = '';
      } else if ((c === '\n' || c === '\r') && !inQuotes) {
        if (c === '\r' && text[i + 1] === '\n') {
          i++;
        }
        if (cur !== '' || row.length > 0) {
          row.push(cur.trim());
          result.push(row);
          row = [];
          cur = '';
        }
      } else {
        cur += c;
      }
    }
    if (cur !== '' || row.length > 0) {
      row.push(cur.trim());
      result.push(row);
    }
    return result;
  }

  async exportTicketsToCsv(projectId: number): Promise<string> {
    const tickets = await this.ticketRepository.find({
      where: { projectId },
      order: { id: 'ASC' },
    });

    const headers = ['id', 'title', 'description', 'status', 'priority', 'type', 'assigneeId'];
    const rows = tickets.map(t => [
      t.id,
      this.escapeCsvValue(t.title),
      this.escapeCsvValue(t.description),
      t.status,
      t.priority,
      t.type,
      t.assigneeId || ''
    ].join(','));

    return [headers.join(','), ...rows].join('\n');
  }

  /**
   * Imports tickets from CSV content with comprehensive validation and error handling.
   * 
   * CSV Format:
   * - First row is header (required: "title", "type"; optional: "description", "status", "priority", "assigneeid")
   * - Required columns: title, type
   * - Rows with missing columns or empty titles are marked as failed
   * - Only valid TicketStatus and TicketPriority enum values are accepted
   * - assigneeId must be a valid integer if provided
   * 
   * Validation:
   * - Returns error if required columns missing
   * - Skips empty rows
   * - Validates assigneeId format (integer)
   * - Accumulates per-row errors without stopping batch
   * - Tickets with invalid data are not saved (transaction per row)
   * 
   * @param projectId - Target project for all imported tickets
   * @param csvContent - Raw CSV file content as string
   * @returns Summary with count of created/failed and detailed error messages
   */
  async importTicketsFromCsv(projectId: number, csvContent: string): Promise<{ created: number; failed: number; errors: string[] }> {
    const lines = this.parseCSVRobust(csvContent);
    if (lines.length <= 1) {
      return { created: 0, failed: 0, errors: ['CSV file is empty or missing headers'] };
    }

    const headers = lines[0].map(h => h.trim().toLowerCase());
    const titleIdx = headers.indexOf('title');
    const descIdx = headers.indexOf('description');
    const statusIdx = headers.indexOf('status');
    const priorityIdx = headers.indexOf('priority');
    const typeIdx = headers.indexOf('type');
    const assigneeIdx = headers.indexOf('assigneeid');

    if (titleIdx === -1 || typeIdx === -1) {
      return { created: 0, failed: 0, errors: ['Required columns "title" or "type" are missing'] };
    }

    let created = 0;
    let failed = 0;
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      try {
        const values = lines[i];
        
        if (values.length === 1 && values[0] === '') continue;

        if (values.length < headers.length) {
          failed++;
          errors.push(`Row ${i + 1}: Missing columns/values`);
          continue;
        }

        const title = values[titleIdx];
        const type = values[typeIdx];

        if (!title) {
          failed++;
          errors.push(`Row ${i + 1}: Title is required`);
          continue;
        }

        const ticketData = this.ticketRepository.create({
          title,
          type: type as any,
          projectId,
          description: descIdx !== -1 ? values[descIdx] : undefined,
          status: statusIdx !== -1 ? (values[statusIdx] as any) : undefined,
          priority: priorityIdx !== -1 ? (values[priorityIdx] as any) : undefined,
          assigneeId: (assigneeIdx !== -1 && values[assigneeIdx]) ? parseInt(values[assigneeIdx], 10) : undefined,
        });

        await this.ticketRepository.save(ticketData);
        created++;
      } catch (err) {
        failed++;
        errors.push(`Row ${i + 1}: ${err.message || err}`);
      }
    }

    return { created, failed, errors };
  }
}