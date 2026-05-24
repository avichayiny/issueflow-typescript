import { Test, TestingModule } from '@nestjs/testing';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';

describe('CommentsController', () => {
  let controller: CommentsController;
  let service: CommentsService;

  const mockCommentsService = {
    create: jest.fn().mockResolvedValue({ id: 1, content: 'Test Comment' }),
    findAllByTicket: jest.fn().mockResolvedValue([{ id: 1, content: 'Test Comment' }]),
    update: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CommentsController],
      providers: [{ provide: CommentsService, useValue: mockCommentsService }],
    }).compile();

    controller = module.get<CommentsController>(CommentsController);
    service = module.get<CommentsService>(CommentsService);
  });

  it('should call service.create with parsed ticketId', async () => {
    const dto = { content: 'Hello', authorId: 1 };
    await controller.create(10, dto);
    expect(service.create).toHaveBeenCalledWith(10, dto);
  });

  it('should call service.findAllByTicket', async () => {
    await controller.findAllByTicket(10);
    expect(service.findAllByTicket).toHaveBeenCalledWith(10);
  });
});