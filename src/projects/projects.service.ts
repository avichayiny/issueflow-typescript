import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not,  IsNull} from 'typeorm';
import { Project } from './entities/project.entity';
import { User } from '../users/entities/user.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { TicketStatus } from '../tickets/entities/ticket-enums';
import { UserRole } from '../users/entities/user.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuditAction, AuditEntityType, AuditActor } from '../audit-logs/entities/audit-log.entity';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async create(createProjectDto: CreateProjectDto, userId?: number): Promise<Project> {
    const owner = await this.userRepository.findOne({ where: { id: createProjectDto.ownerId } });
    if (!owner) {
      throw new NotFoundException(`User with ID ${createProjectDto.ownerId} not found`);
    }

    const project = this.projectRepository.create({
      ...createProjectDto,
      owner,
    });
    const savedProject = await this.projectRepository.save(project);
    
    if (userId) await this.auditLogsService.logAction(AuditAction.CREATE, AuditEntityType.PROJECT, savedProject.id, userId, AuditActor.USER);
    return savedProject;
  }

  async findAll(): Promise<Project[]> {
    return this.projectRepository.find({ relations: ['owner'] });
  }

  async findOne(id: number): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: ['owner'],
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return project;
  }

  async update(id: number, updateProjectDto: UpdateProjectDto, userId?: number): Promise<Project> {
    const project = await this.findOne(id);

    if (updateProjectDto.ownerId) {
      const owner = await this.userRepository.findOne({ where: { id: updateProjectDto.ownerId } });
      if (!owner) {
        throw new NotFoundException(`User with ID ${updateProjectDto.ownerId} not found`);
      }
      project.owner = owner;
    }

    Object.assign(project, updateProjectDto);
    if (userId) await this.auditLogsService.logAction(AuditAction.UPDATE, AuditEntityType.PROJECT, project.id, userId, AuditActor.USER);
    return this.projectRepository.save(project);
  }

  async remove(id: number, userId?: number): Promise<void> {
    const project = await this.findOne(id);
    if (userId) await this.auditLogsService.logAction(AuditAction.DELETE, AuditEntityType.PROJECT, project.id, userId, AuditActor.USER);
    await this.projectRepository.softDelete(project.id);
  }

  async findDeleted(): Promise<Project[]> {
    return this.projectRepository.find({
      withDeleted: true,
      where: { deletedAt: Not(IsNull()) }
    });
  }

  async restore(id: number): Promise<void> {
    const project = await this.projectRepository.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    if (!project.deletedAt) {
      throw new BadRequestException(`Project with ID ${id} is not deleted`);
    }
    
    await this.projectRepository.restore(id);
  }

  async getWorkload(projectId: number): Promise<Array<{ userId: number; username: string; openTicketCount: number }>> {
    const project = await this.findOne(projectId);

    const developers = await this.userRepository
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.DEVELOPER })
      .orderBy('user.created_at', 'ASC')
      .getMany();

    const workloads = await Promise.all(
      developers.map(async (dev) => {
        const openCount = await this.ticketRepository.count({
          where: {
            assigneeId: dev.id,
            projectId,
            status: Not(TicketStatus.DONE),
          },
        });
        return {
          userId: dev.id,
          username: dev.username,
          openTicketCount: openCount,
        };
      }),
    );

    return workloads.sort((a, b) => a.openTicketCount - b.openTicketCount);
  }
}