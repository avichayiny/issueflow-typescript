import { Test, TestingModule } from '@nestjs/testing';
import { CommentsService } from './comments.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comment } from './entities/comment.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';

describe('CommentsService', () => {
  let service: CommentsService;
  let commentRepository: Repository<Comment>;
  let ticketRepository: Repository<Ticket>;
  let userRepository: Repository<User>;

  const mockCommentRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    remove: jest.fn(),
  };

  const mockTicketRepository = {
    findOne: jest.fn(),
  };

  const mockUserRepository = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: getRepositoryToken(Comment), useValue: mockCommentRepository },
        { provide: getRepositoryToken(Ticket), useValue: mockTicketRepository },
        { provide: getRepositoryToken(User), useValue: mockUserRepository },
      ],
    }).compile();

    service = module.get<CommentsService>(CommentsService);
    commentRepository = module.get<Repository<Comment>>(getRepositoryToken(Comment));
    ticketRepository = module.get<Repository<Ticket>>(getRepositoryToken(Ticket));
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a comment if ticket and author exist', async () => {
      const dto = { content: 'Nice work!', authorId: 1 };
      mockTicketRepository.findOne.mockResolvedValue({ id: 10 });
      mockUserRepository.findOne.mockResolvedValue({ id: 1 });
      mockCommentRepository.create.mockReturnValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.save.mockResolvedValue({ id: 50, ...dto, ticketId: 10 });

      const result = await service.create(10, dto);
      expect(result.id).toEqual(50);
    });

    it('should throw NotFoundException if ticket does not exist', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);
      await expect(service.create(10, { content: 'Hi', authorId: 1 })).rejects.toThrow(NotFoundException);
    });
  });

  describe('update locking', () => {
    it('should throw BadRequestException if concurrent update conflict occurs', async () => {
      mockCommentRepository.findOne.mockResolvedValue({ id: 1, content: 'Old' });
      mockCommentRepository.save.mockRejectedValue(new Error('VersionMismatch'));

      await expect(service.update(1, { content: 'New' })).rejects.toThrow(BadRequestException);
    });
  });
});