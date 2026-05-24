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
  ) {}

  private checkOverdue(ticket: Ticket): Ticket {
    if (ticket.dueDate && ticket.status !== TicketStatus.DONE) {
      ticket.isOverdue = new Date() > new Date(ticket.dueDate);
    } else {
      ticket.isOverdue = false;
    }
    return ticket;
  }

  private processEscalation(ticket: Ticket): boolean {
    // If no dueDate set, no escalation applies
    if (!ticket.dueDate) {
      return false;
    }

    // If not overdue, no escalation
    if (new Date() <= new Date(ticket.dueDate)) {
      return false;
    }

    // Ticket is overdue - check if escalation is needed
    const currentIndex = this.priorityOrder.indexOf(ticket.priority);

    // Idempotent: CRITICAL never escalates further
    if (ticket.priority === TicketPriority.CRITICAL) {
      ticket.isOverdue = true;
      return false; // No change needed
    }

    // Escalate to next priority level
    ticket.priority = this.priorityOrder[currentIndex + 1];
    ticket.isOverdue = ticket.priority === TicketPriority.CRITICAL;

    return true; // Changes were made
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async escalateOverdueTickets(): Promise<void> {
    try {
      // Find all overdue tickets that are not CRITICAL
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

      // Process escalation for each ticket
      const ticketsToUpdate = overdueTickets.filter(ticket => this.processEscalation(ticket));

      if (ticketsToUpdate.length > 0) {
        await this.ticketRepository.save(ticketsToUpdate);
        this.logger.debug(`Escalated ${ticketsToUpdate.length} overdue ticket(s)`);
      }
    } catch (error) {
      this.logger.error(`Error escalating overdue tickets: ${error.message}`, error.stack);
    }
  }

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

  async create(createTicketDto: CreateTicketDto): Promise<Ticket> {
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

  async update(id: number, updateTicketDto: UpdateTicketDto): Promise<Ticket> {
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
    ticket.isOverdue = false; // כפיית הסטטוס המבוקש לפי החוזה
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
    
    
    if (priorityChanged) {
      return savedTicket;
    }
    return this.checkOverdue(savedTicket);
  } catch (error) {
    throw new BadRequestException('The comment was modified by another user. Please refresh and try again.');
  }
}

  async remove(id: number): Promise<void> {
    const ticket = await this.findOne(id);
    await this.ticketRepository.softDelete(ticket.id);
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
}