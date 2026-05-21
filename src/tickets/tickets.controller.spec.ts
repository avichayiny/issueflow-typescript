import { Test, TestingModule } from '@nestjs/testing';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { TicketType } from './entities/ticket-enums';
import { BadRequestException } from '@nestjs/common';

describe('TicketsController', () => {
  let controller: TicketsController;
  let service: TicketsService;

  const mockTicketsService = {
    create: jest.fn().mockResolvedValue({ id: 100, title: 'Test Ticket' }),
    findAllByProject: jest.fn().mockResolvedValue([{ id: 100, title: 'Test Ticket' }]),
    findOne: jest.fn().mockResolvedValue({ id: 100, title: 'Test Ticket' }),
    update: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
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
  expect(() => controller.findAllByProject('')).toThrow(
    BadRequestException,
  );
});
  });
});