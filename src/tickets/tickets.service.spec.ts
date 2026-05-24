import { Test, TestingModule } from '@nestjs/testing';
import { TicketsService } from './tickets.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ticket } from './entities/ticket.entity';
import { Attachment } from './entities/attachment.entity';
import { Project } from '../projects/entities/project.entity';
import { User } from '../users/entities/user.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service'; 
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { TicketStatus, TicketPriority, TicketType } from './entities/ticket-enums';

describe('TicketsService', () => {
  let service: TicketsService;
  let ticketRepository: Repository<Ticket>;
  let attachmentRepository: Repository<Attachment>;
  let projectRepository: Repository<Project>;
  let userRepository: Repository<User>;

  const mockTicketRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    softDelete: jest.fn(),
    restore: jest.fn(),
    count: jest.fn(),
  };

  const mockAttachmentRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    remove: jest.fn(),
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
          provide: getRepositoryToken(Attachment),
          useValue: mockAttachmentRepository,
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
    attachmentRepository = module.get<Repository<Attachment>>(getRepositoryToken(Attachment));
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

  describe('3.3 Attachments Logic', () => {
    it('should successfully save attachment metadata if ticket exists', async () => {
      const mockTicket = { id: 100, title: 'Test Ticket' } as Ticket;
      const mockFile = { originalname: 'screenshot.png', mimetype: 'image/png' } as Express.Multer.File;
      const mockSavedAttachment = { id: 1, filename: 'screenshot.png', contentType: 'image/png', ticketId: 100 };

      mockTicketRepository.findOne.mockResolvedValue(mockTicket);
      mockAttachmentRepository.create.mockReturnValue(mockSavedAttachment);
      mockAttachmentRepository.save.mockResolvedValue(mockSavedAttachment);

      const result = await service.uploadAttachment(100, mockFile);
      expect(result).toEqual({ id: 1, ticketId: 100, filename: 'screenshot.png', contentType: 'image/png' });
    });

    it('should throw NotFoundException on upload if ticket does not exist', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);
      const mockFile = { originalname: 'test.png', mimetype: 'image/png' } as Express.Multer.File;

      await expect(service.uploadAttachment(999, mockFile)).rejects.toThrow(NotFoundException);
    });

    it('should successfully remove attachment metadata', async () => {
      const mockAttachment = { id: 1, ticketId: 100 } as Attachment;
      mockAttachmentRepository.findOne.mockResolvedValue(mockAttachment);
      mockAttachmentRepository.remove.mockResolvedValue(undefined);

      await service.deleteAttachment(100, 1);
      expect(mockAttachmentRepository.remove).toHaveBeenCalledWith(mockAttachment);
    });

    it('should throw NotFoundException on delete if attachment not found for this ticket', async () => {
      mockAttachmentRepository.findOne.mockResolvedValue(null);

      await expect(service.deleteAttachment(100, 1)).rejects.toThrow(NotFoundException);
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

  describe('3.7 Auto-Escalation Logic', () => {
    describe('processEscalation helper', () => {
      it('should not escalate if no dueDate is set', () => {
        const ticket = {
          id: 1,
          priority: TicketPriority.LOW,
          dueDate: null,
          isOverdue: false,
        } as Ticket;

        const result = (service as any).processEscalation(ticket);
        expect(result).toBe(false);
        expect(ticket.priority).toBe(TicketPriority.LOW);
      });

      it('should not escalate if ticket is not overdue', () => {
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 1);

        const ticket = {
          id: 1,
          priority: TicketPriority.LOW,
          dueDate: futureDate,
          isOverdue: false,
        } as Ticket;

        const result = (service as any).processEscalation(ticket);
        expect(result).toBe(false);
        expect(ticket.priority).toBe(TicketPriority.LOW);
      });

      it('should escalate LOW to MEDIUM when overdue', () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 1);

        const ticket = {
          id: 1,
          priority: TicketPriority.LOW,
          dueDate: pastDate,
          isOverdue: false,
        } as Ticket;

        const result = (service as any).processEscalation(ticket);
        expect(result).toBe(true);
        expect(ticket.priority).toBe(TicketPriority.MEDIUM);
        expect(ticket.isOverdue).toBe(false);
      });

      it('should escalate MEDIUM to HIGH when overdue', () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 1);

        const ticket = {
          id: 1,
          priority: TicketPriority.MEDIUM,
          dueDate: pastDate,
          isOverdue: false,
        } as Ticket;

        const result = (service as any).processEscalation(ticket);
        expect(result).toBe(true);
        expect(ticket.priority).toBe(TicketPriority.HIGH);
      });

      it('should escalate HIGH to CRITICAL and set isOverdue when overdue', () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 1);

        const ticket = {
          id: 1,
          priority: TicketPriority.HIGH,
          dueDate: pastDate,
          isOverdue: false,
        } as Ticket;

        const result = (service as any).processEscalation(ticket);
        expect(result).toBe(true);
        expect(ticket.priority).toBe(TicketPriority.CRITICAL);
        expect(ticket.isOverdue).toBe(true);
      });

      it('should be idempotent for CRITICAL tickets (never escalate further)', () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 10);

        const ticket = {
          id: 1,
          priority: TicketPriority.CRITICAL,
          dueDate: pastDate,
          isOverdue: false,
        } as Ticket;

        const result = (service as any).processEscalation(ticket);
        expect(result).toBe(false); 
        expect(ticket.priority).toBe(TicketPriority.CRITICAL);
        expect(ticket.isOverdue).toBe(true);
      });
    });

    describe('escalateOverdueTickets Cron Job', () => {
      it('should find and escalate overdue tickets', async () => {
        const pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 1);

        const overdueTickets = [
          {
            id: 1,
            priority: TicketPriority.LOW,
            dueDate: pastDate,
            isOverdue: false,
            status: TicketStatus.TODO,
          },
          {
            id: 2,
            priority: TicketPriority.MEDIUM,
            dueDate: pastDate,
            isOverdue: false,
            status: TicketStatus.IN_PROGRESS,
          },
        ] as Ticket[];

        mockTicketRepository.find.mockResolvedValue(overdueTickets);
        mockTicketRepository.save.mockResolvedValue([]);

        await service.escalateOverdueTickets();

        expect(mockTicketRepository.find).toHaveBeenCalled();
        expect(mockTicketRepository.save).toHaveBeenCalled();
      });

      it('should not save if no tickets need escalation', async () => {
        mockTicketRepository.find.mockResolvedValue([]);
        
        await service.escalateOverdueTickets();

        expect(mockTicketRepository.save).not.toHaveBeenCalled();
      });
    });

    describe('manual priority change resets escalation state', () => {
      it('should reset isOverdue when priority is manually changed', async () => {
        const mockTicket = {
          id: 1,
          priority: TicketPriority.CRITICAL,
          isOverdue: true,
          status: TicketStatus.IN_PROGRESS,
        } as Ticket;

        const updatedTicket = {
          ...mockTicket,
          priority: TicketPriority.HIGH,
          isOverdue: false,
        } as Ticket;

        mockTicketRepository.findOne.mockResolvedValue(mockTicket);
        mockTicketRepository.save.mockResolvedValue(updatedTicket);

        const result = await service.update(1, { priority: TicketPriority.HIGH });
        expect(result.isOverdue).toBe(false);
      });
    });
  });

  describe('3.4 CSV Export & Import (Unit Tests)', () => {
    describe('exportTicketsToCsv', () => {
      it('should return a clean CSV string with correct headers and escape commas', async () => {
        const mockTickets = [
          { id: 1, title: 'Bug 1', description: 'Simple desc', status: 'TODO', priority: 'HIGH', type: 'BUG', assigneeId: 2 },
          { id: 2, title: 'Bug 2', description: 'Desc, with a comma', status: 'DONE', priority: 'LOW', type: 'FEATURE', assigneeId: null },
        ];

        mockTicketRepository.find.mockResolvedValue(mockTickets);

        const result = await service.exportTicketsToCsv(123);
        
        expect(result).toContain('id,title,description,status,priority,type,assigneeId');
        expect(result).toContain('1,Bug 1,Simple desc,TODO,HIGH,BUG,2');
        expect(result).toContain('2,Bug 2,"Desc, with a comma",DONE,LOW,FEATURE,');
      });
    });

    describe('importTicketsFromCsv', () => {
      it('should successfully parse rows and return correct summary statistics', async () => {
        const csvContent = 
          'title,description,status,priority,type,assigneeId\n' +
          'Valid Ticket,Some description,TODO,HIGH,BUG,2\n' +
          ',Missing title row,TODO,LOW,BUG,\n' +
          'Another Valid,"Description, with comma",IN_PROGRESS,MEDIUM,FEATURE,';

        mockTicketRepository.create.mockImplementation((dto) => dto);
        mockTicketRepository.save.mockResolvedValue({});

        const result = await service.importTicketsFromCsv(123, csvContent);

        expect(result.created).toBe(2);
        expect(result.failed).toBe(1);
        expect(result.errors.length).toBe(1);
        expect(result.errors[0]).toContain('Row 3: Title is required');
      });

      it('should return error if essential headers are missing', async () => {
        const invalidCsv = 'description,status\nSome desc,TODO';
        const result = await service.importTicketsFromCsv(123, invalidCsv);
        
        expect(result.created).toBe(0);
        expect(result.errors[0]).toContain('Required columns "title" or "type" are missing');
      });
    });
  });
});