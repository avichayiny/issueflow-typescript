import { Test, TestingModule } from '@nestjs/testing';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';

describe('CommentsController', () => {
  let controller: CommentsController;
  let service: CommentsService;

  const mockCommentsService = {
    create: jest.fn().mockResolvedValue({ id: 1, content: 'Test Comment' }),
    findAllByTicket: jest.fn().mockResolvedValue([{ id: 1, content: 'Test Comment' }]),
    update: jest.fn().mockResolvedValue({ id: 1, content: 'Updated Comment' }),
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


  it('should call service.create with parsed ticketId and user ID', async () => {
    const dto = { content: 'Hello', authorId: 1 };
    const mockReq = { user: { id: 1 } }; 

  
    await controller.create(10, dto, mockReq); 
    

    expect(service.create).toHaveBeenCalledWith(10, dto, 1); 
  });

  it('should call service.findAllByTicket', async () => {
    await controller.findAllByTicket(10);
    expect(service.findAllByTicket).toHaveBeenCalledWith(10);
  });

  it('should call service.update with commentId, dto and user ID', async () => {
    const dto = { content: 'Updated content' };
    const mockReq = { user: { id: 1 } }; 

    await controller.update(1, dto, mockReq);
    
    expect(service.update).toHaveBeenCalledWith(1, dto, 1);
  });

  it('should call service.remove with commentId and user ID', async () => {
    const mockReq = { user: { id: 1 } };

    await controller.remove(1, mockReq);
    
    expect(service.remove).toHaveBeenCalledWith(1, 1);
  });
});