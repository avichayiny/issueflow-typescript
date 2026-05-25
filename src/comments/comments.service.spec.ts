import { Test, TestingModule } from '@nestjs/testing';
import { CommentsService } from './comments.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comment } from './entities/comment.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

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
    createQueryBuilder: jest.fn(),
  };

  const mockTicketRepository = {
    findOne: jest.fn(),
  };

  const mockUserRepository = {
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: getRepositoryToken(Comment), useValue: mockCommentRepository },
        { provide: getRepositoryToken(Ticket), useValue: mockTicketRepository },
        { provide: getRepositoryToken(User), useValue: mockUserRepository },
        { provide: AuditLogsService, useValue: { logAction: jest.fn() } }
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
      mockUserRepository.findOne.mockResolvedValue({ id: 1, username: 'user1' });
      mockCommentRepository.create.mockReturnValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.save.mockResolvedValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.findOne.mockResolvedValue({
        id: 50,
        ...dto,
        ticketId: 10,
        author: { id: 1, username: 'user1' },
        mentionedUsers: [],
      });

      const result = await service.create(10, dto);
      expect(result.id).toEqual(50);
    });

    it('should throw NotFoundException if ticket does not exist', async () => {
      mockTicketRepository.findOne.mockResolvedValue(null);
      await expect(service.create(10, { content: 'Hi', authorId: 1 })).rejects.toThrow(NotFoundException);
    });

    it('should extract mentions from comment content', async () => {
      const dto = { content: 'Hey @john, check this out @jane!', authorId: 1 };
      mockTicketRepository.findOne.mockResolvedValue({ id: 10 });
      mockUserRepository.findOne.mockResolvedValue({ id: 1, username: 'author' });

      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([
          { id: 2, username: 'john' },
          { id: 3, username: 'jane' },
        ]),
      };
      mockUserRepository.createQueryBuilder.mockReturnValue(queryBuilder);

      mockCommentRepository.create.mockReturnValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.save.mockResolvedValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.findOne.mockResolvedValue({
        id: 50,
        ...dto,
        ticketId: 10,
        author: { id: 1, username: 'author' },
        mentionedUsers: [
          { id: 2, username: 'john' },
          { id: 3, username: 'jane' },
        ],
      });

      const result = await service.create(10, dto);
      expect(result.mentionedUsers).toHaveLength(2);
    });

    it('should handle case-insensitive mentions', async () => {
      const dto = { content: '@JOHN @John @john all refer to the same user', authorId: 1 };
      mockTicketRepository.findOne.mockResolvedValue({ id: 10 });
      mockUserRepository.findOne.mockResolvedValue({ id: 1, username: 'author' });

      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([{ id: 2, username: 'john' }]),
      };
      mockUserRepository.createQueryBuilder.mockReturnValue(queryBuilder);

      mockCommentRepository.create.mockReturnValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.save.mockResolvedValue({ id: 50, ...dto, ticketId: 10 });
      mockCommentRepository.findOne.mockResolvedValue({
        id: 50,
        ...dto,
        ticketId: 10,
        author: { id: 1, username: 'author' },
        mentionedUsers: [{ id: 2, username: 'john' }],
      });

      const result = await service.create(10, dto);
      expect(result.mentionedUsers).toHaveLength(1);
    });
  });

  describe('update', () => {
    it('should update comment and re-evaluate mentions', async () => {
      const oldComment = {
        id: 1,
        content: '@alice hello',
        mentionedUsers: [{ id: 2, username: 'alice' }],
      };
      const updateDto = { content: '@bob hello' };

      mockCommentRepository.findOne.mockResolvedValue(oldComment);

      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([{ id: 3, username: 'bob' }]),
      };
      mockUserRepository.createQueryBuilder.mockReturnValue(queryBuilder);

      mockCommentRepository.save.mockResolvedValue({
        ...oldComment,
        content: '@bob hello',
        mentionedUsers: [{ id: 3, username: 'bob' }],
      });

      mockCommentRepository.findOne.mockResolvedValueOnce(oldComment);
      mockCommentRepository.findOne.mockResolvedValueOnce({
        ...oldComment,
        content: '@bob hello',
        author: { id: 1 },
        mentionedUsers: [{ id: 3, username: 'bob' }],
      });

      const result = await service.update(1, updateDto);
      expect(result.mentionedUsers).toHaveLength(1);
    });

    it('should throw BadRequestException on concurrent update conflict', async () => {
      mockCommentRepository.findOne.mockResolvedValue({ id: 1, content: 'Old' });
      mockCommentRepository.save.mockRejectedValue(new Error('VersionMismatch'));

      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      mockUserRepository.createQueryBuilder.mockReturnValue(queryBuilder);

      await expect(service.update(1, { content: 'New' })).rejects.toThrow(BadRequestException);
    });
  });

  describe('findMentionsForUser', () => {
    it('should return paginated mentions for a user', async () => {
      const comments = [
        {
          id: 1,
          content: '@alice check this',
          author: { id: 2, username: 'bob' },
          mentionedUsers: [{ id: 1, username: 'alice' }],
          ticket: { id: 10 },
          createdAt: new Date('2026-01-01'),
        },
      ];

      const queryBuilder = {
        leftJoin: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([comments, 1]),
      };

      mockCommentRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockUserRepository.findOne.mockResolvedValue({ id: 1, username: 'alice' });

      const result = await service.findMentionsForUser(1, 1, 10);

      expect(result.data).toHaveLength(1);
      expect(result.total).toEqual(1);
      expect(result.page).toEqual(1);
    });

    it('should throw NotFoundException if user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);
      await expect(service.findMentionsForUser(999, 1, 10)).rejects.toThrow(NotFoundException);
    });

    it('should handle pagination correctly', async () => {
      const comments = [];
      const queryBuilder = {
        leftJoin: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([comments, 25]),
      };

      mockCommentRepository.createQueryBuilder.mockReturnValue(queryBuilder);
      mockUserRepository.findOne.mockResolvedValue({ id: 1, username: 'alice' });

      const result = await service.findMentionsForUser(1, 2, 10);

      expect(queryBuilder.skip).toHaveBeenCalledWith(10);
      expect(queryBuilder.take).toHaveBeenCalledWith(10);
      expect(result.page).toEqual(2);
    });
  });
});