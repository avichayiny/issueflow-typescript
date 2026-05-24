import { Test, TestingModule } from '@nestjs/testing';
import { TicketsService } from './tickets.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ticket } from './entities/ticket.entity';
import { Project } from '../projects/entities/project.entity';
import { User } from '../users/entities/user.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service'; 
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { TicketStatus, TicketPriority, TicketType } from './entities/ticket-enums';

describe('TicketsService', () => {
  let service: TicketsService;
  let ticketRepository: Repository<Ticket>;
  let projectRepository: Repository<Project>;
  let userRepository: Repository<User>;

  const mockTicketRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    softDelete: jest.fn(),
    restore: jest.fn(),
  };

  const mockProjectRepository = {
    findOne: jest.fn(),
  };

  const mockUserRepository = {
    findOne: jest.fn(),
    find: jest.fn().mockResolvedValue([]),
    createQueryBuilder: jest.fn().mockReturnThis(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        {
          provide: getRepositoryToken(Ticket),
          useValue: mockTicketRepository,
        },
        {
          provide: getRepositoryToken(Project),
          useValue: mockProjectRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: AuditLogsService, 
          useValue: { logAction: jest.fn().mockResolvedValue({}) },
        },
      ],
    }).compile();

    service = module.get<TicketsService>(TicketsService);
    ticketRepository = module.get<Repository<Ticket>>(getRepositoryToken(Ticket));
    projectRepository = module.get<Repository<Project>>(getRepositoryToken(Project));
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should successfully create a ticket if the project exists', async () => {
      const dto = { title: 'Fix Bug', type: TicketType.BUG, projectId: 1, assigneeId: 5 };
      const mockProject = { id: 1, name: 'Project 1' } as Project;
      const mockUser = { id: 5, username: 'dev_user', role: 'DEVELOPER' } as User; 
      const mockSavedTicket = { id: 100, ...dto, project: mockProject, status: TicketStatus.TODO, isOverdue: false };

      mockProjectRepository.findOne.mockResolvedValue(mockProject);
      mockUserRepository.findOne.mockResolvedValue(mockUser); 
      mockTicketRepository.create.mockReturnValue(mockSavedTicket);
      mockTicketRepository.save.mockResolvedValue(mockSavedTicket);

      const result = await service.create(dto);

      expect(projectRepository.findOne).toHaveBeenCalledWith({ where: { id: dto.projectId } });
      expect(result.id).toEqual(100);
    });

    it('should throw NotFoundException if the project does not exist', async () => {
      const dto = { title: 'Fix Bug', type: TicketType.BUG, projectId: 999 };
      mockProjectRepository.findOne.mockResolvedValue(null);

      await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update constraints & dependencies', () => {
    it('should throw BadRequestException if the ticket is already DONE', async () => {
      const mockTicket = { id: 1, title: 'Old Ticket', status: TicketStatus.DONE } as Ticket;
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);

      await expect(service.update(1, { title: 'New Title' })).rejects.toThrow(
        new BadRequestException('A ticket cannot be updated once it is DONE'),
      );
    });

    it('should throw BadRequestException on backward status transition', async () => {
      const mockTicket = { id: 1, title: 'Old Ticket', status: TicketStatus.IN_REVIEW } as Ticket;
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);

      await expect(service.update(1, { status: TicketStatus.IN_PROGRESS })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException if moving to DONE with unresolved blockers', async () => {
      const mockTicket = { id: 1, title: 'Blocked Ticket', status: TicketStatus.IN_PROGRESS } as Ticket;
      const mockTicketWithDeps = {
        id: 1,
        blockedBy: [{ id: 2, title: 'Blocker Ticket', status: TicketStatus.TODO }]
      };

      mockTicketRepository.findOne
        .mockResolvedValueOnce(mockTicket)
        .mockResolvedValueOnce(mockTicketWithDeps);

      await expect(service.update(1, { status: TicketStatus.DONE })).rejects.toThrow(
        new BadRequestException('Cannot transition ticket to DONE: 1 blocking ticket(s) are not yet resolved'),
      );
    });

    it('should allow valid forward status transition (e.g., TODO to IN_PROGRESS)', async () => {
      const mockTicket = { id: 1, title: 'Old Ticket', status: TicketStatus.TODO } as Ticket;
      const updatedTicket = { ...mockTicket, status: TicketStatus.IN_PROGRESS };
      
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);
      mockTicketRepository.save.mockResolvedValue(updatedTicket);

      const result = await service.update(1, { status: TicketStatus.IN_PROGRESS });
      expect(result.status).toEqual(TicketStatus.IN_PROGRESS);
    });
  });

  describe('3.2 Dependencies Logic', () => {
    it('should throw BadRequestException when link tickets from different projects', async () => {
      const t1 = { id: 1, projectId: 10, blockedBy: [] };
      const t2 = { id: 2, projectId: 20 };

      mockTicketRepository.findOne
        .mockResolvedValueOnce(t1)
        .mockResolvedValueOnce(t2);

      await expect(service.addDependency(1, 2)).rejects.toThrow(
        new BadRequestException('Both tickets must belong to the same project'),
      );
    });

    it('should throw BadRequestException when blocking itself', async () => {
      const t1 = { id: 1, projectId: 10, blockedBy: [] };

      mockTicketRepository.findOne
        .mockResolvedValueOnce(t1)
        .mockResolvedValueOnce(t1);

      await expect(service.addDependency(1, 1)).rejects.toThrow(
        new BadRequestException('A ticket cannot be blocked by itself'),
      );
    });
  });

  describe('3.5 Soft Delete Logic', () => {
    it('should soft delete a ticket successfully', async () => {
      const mockTicket = { id: 1, title: 'To Delete' } as Ticket;
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);
      mockTicketRepository.softDelete.mockResolvedValue({ affected: 1 });

      await service.remove(1);
      expect(mockTicketRepository.softDelete).toHaveBeenCalledWith(1);
    });

    it('should throw BadRequestException if restoring an active ticket', async () => {
      const mockTicket = { id: 1, deletedAt: null } as Ticket;
      mockTicketRepository.findOne.mockResolvedValue(mockTicket);

      await expect(service.restore(1)).rejects.toThrow(BadRequestException);
    });
  });
});