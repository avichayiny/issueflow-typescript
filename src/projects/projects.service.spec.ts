import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsService } from './projects.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Project } from './entities/project.entity';
import { User } from '../users/entities/user.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let projectRepository: Repository<Project>;
  let userRepository: Repository<User>;

  const mockProjectRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    softDelete: jest.fn(),
  };

  const mockUserRepository = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        {
          provide: getRepositoryToken(Project),
          useValue: mockProjectRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: getRepositoryToken(Ticket), 
          useValue: { createQueryBuilder: jest.fn() },
        },
        {
          provide: AuditLogsService,
          useValue: { logAction: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
    projectRepository = module.get<Repository<Project>>(getRepositoryToken(Project));
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should successfully create a project if the owner exists', async () => {
      const dto = { name: 'Test Project', description: 'Desc', ownerId: 1 };
      const mockUser = { id: 1, username: 'owner' } as User;
      const mockSavedProject = { id: 10, ...dto, owner: mockUser };

      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockProjectRepository.create.mockReturnValue(mockSavedProject);
      mockProjectRepository.save.mockResolvedValue(mockSavedProject);

      const result = await service.create(dto);

      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: dto.ownerId } });
      expect(projectRepository.create).toHaveBeenCalled();
      expect(result).toEqual(mockSavedProject);
    });

    it('should throw NotFoundException if the owner does not exist', async () => {
      const dto = { name: 'Test Project', ownerId: 999 };
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findOne', () => {
    it('should return a project if found', async () => {
      const mockProject = { id: 1, name: 'Found Project' };
      mockProjectRepository.findOne.mockResolvedValue(mockProject);

      const result = await service.findOne(1);
      expect(result).toEqual(mockProject);
    });

    it('should throw NotFoundException if project not found', async () => {
      mockProjectRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(1)).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should call softDelete on repository', async () => {
      const mockProject = { id: 1, name: 'To Delete' };
      mockProjectRepository.findOne.mockResolvedValue(mockProject);
      mockProjectRepository.softDelete.mockResolvedValue({ affected: 1 });

      await service.remove(1);
      expect(projectRepository.softDelete).toHaveBeenCalledWith(1);
    });
  });
});