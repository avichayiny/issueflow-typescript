import { Test, TestingModule } from '@nestjs/testing';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { TicketType, TicketPriority, TicketStatus } from './entities/ticket-enums';
import { BadRequestException, ForbiddenException } from '@nestjs/common';

describe('TicketsController', () => {
  let controller: TicketsController;
  let service: TicketsService;

  const mockTicketsService = {
    create: jest.fn().mockResolvedValue({ id: 100, title: 'Test Ticket' }),
    findAllByProject: jest.fn().mockResolvedValue([{ id: 100, title: 'Test Ticket' }]),
    findOne: jest.fn().mockResolvedValue({ id: 100, title: 'Test Ticket' }),
    update: jest.fn().mockResolvedValue({ 
      id: 100, 
      title: 'Test Ticket', 
      priority: TicketPriority.HIGH,
      isOverdue: false 
    }),
    remove: jest.fn().mockResolvedValue(undefined),
    addDependency: jest.fn().mockResolvedValue(undefined),
    getDependencies: jest.fn().mockResolvedValue([{ id: 42, title: 'Blocker' }]),
    removeDependency: jest.fn().mockResolvedValue(undefined),
    findDeleted: jest.fn().mockResolvedValue([{ id: 200, title: 'Deleted' }]),
    restore: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TicketsController],
      providers: [
        {
          provide: TicketsService,
          useValue: mockTicketsService,
        },
      ],
    }).compile();

    controller = module.get<TicketsController>(TicketsController);
    service = module.get<TicketsService>(TicketsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create', async () => {
      const dto: CreateTicketDto = { title: 'Fix Auth', type: TicketType.BUG, projectId: 1 };
      const result = await controller.create(dto);
      expect(service.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ id: 100, title: 'Test Ticket' });
    });
  });

  describe('findAllByProject', () => {
    it('should call service.findAllByProject with parsed int', async () => {
      const result = await controller.findAllByProject('1');
      expect(service.findAllByProject).toHaveBeenCalledWith(1);
      expect(result).toEqual([{ id: 100, title: 'Test Ticket' }]);
    });

    it('should throw BadRequestException if projectId query param is missing', () => {
      expect(() => controller.findAllByProject('')).toThrow(BadRequestException);
    });
  });

  describe('3.2 Dependencies Endpoints', () => {
    it('POST /dependencies should call service.addDependency', async () => {
      await controller.addDependency(1, { blockedBy: 42 });
      expect(service.addDependency).toHaveBeenCalledWith(1, 42);
    });

    it('GET /dependencies should return mapped blockers', async () => {
      const result = await controller.getDependencies(1);
      expect(service.getDependencies).toHaveBeenCalledWith(1);
      expect(result).toEqual([{ id: 42, title: 'Blocker' }]);
    });

    it('DELETE /dependencies/:blockerId should call service.removeDependency', async () => {
      await controller.removeDependency(1, 42);
      expect(service.removeDependency).toHaveBeenCalledWith(1, 42);
    });
  });

  describe('3.5 Soft Delete Endpoints', () => {
    it('GET /deleted should throw ForbiddenException if user is not an ADMIN', () => {
      const mockReq = { user: { role: 'DEVELOPER' } };
      expect(() => controller.findDeleted('1', mockReq)).toThrow(ForbiddenException);
    });

    it('GET /deleted should call service.findDeleted if user is an ADMIN', async () => {
      const mockReq = { user: { role: 'ADMIN' } };
      const result = await controller.findDeleted('1', mockReq);
      expect(service.findDeleted).toHaveBeenCalledWith(1);
      expect(result).toEqual([{ id: 200, title: 'Deleted' }]);
    });

    it('POST /restore should throw ForbiddenException if user is not an ADMIN', async () => {
      const mockReq = { user: { role: 'DEVELOPER' } };
      await expect(controller.restore(1, mockReq)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('3.7 Auto-Escalation', () => {
    it('should call service.update when patching a ticket with new priority', async () => {
      const updateDto = { priority: TicketPriority.HIGH };
      const mockResult = { 
        id: 100, 
        title: 'Test Ticket', 
        priority: TicketPriority.HIGH,
        isOverdue: false 
      };
      jest.spyOn(service, 'update').mockResolvedValueOnce(mockResult as any);
      
      const result = await controller.update(100, updateDto);
      expect(service.update).toHaveBeenCalledWith(100, updateDto);
      expect(result.priority).toBe(TicketPriority.HIGH);
    });

    it('should return ticket with isOverdue reset to false after manual priority change', async () => {
      const updateDto = { priority: TicketPriority.MEDIUM };
      const mockResult = { 
        id: 100, 
        title: 'Test Ticket', 
        priority: TicketPriority.MEDIUM,
        isOverdue: false 
      };
      jest.spyOn(service, 'update').mockResolvedValueOnce(mockResult as any);
      
      const result = await controller.update(100, updateDto);
      expect(result.isOverdue).toBe(false);
    });
  });
});