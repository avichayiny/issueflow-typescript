import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { CommentsService } from '../comments/comments.service';

describe('UsersController (Unit Test)', () => {
  let controller: UsersController;
  let commentsService: CommentsService;

  const mockUsersService = {
    create: jest.fn().mockImplementation(dto => Promise.resolve({ id: 1, ...dto })),
    findAll: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
  };

  const mockCommentsService = {
    findMentionsForUser: jest.fn().mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
        {
          provide: CommentsService,
          useValue: mockCommentsService,
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    commentsService = module.get<CommentsService>(CommentsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should call getMentions properly', async () => {
    await controller.getMentions(1, '2', '5');
    expect(commentsService.findMentionsForUser).toHaveBeenCalledWith(1, 2, 5);
  });
});