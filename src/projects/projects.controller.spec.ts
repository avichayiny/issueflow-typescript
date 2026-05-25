import { Test, TestingModule } from '@nestjs/testing';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';

describe('ProjectsController', () => {
  let controller: ProjectsController;
  let service: ProjectsService;

  const mockProjectsService = {
    create: jest.fn().mockResolvedValue({ id: 1, name: 'Test Project' }),
    findAll: jest.fn().mockResolvedValue([{ id: 1, name: 'Test Project' }]),
    findOne: jest.fn().mockResolvedValue({ id: 1, name: 'Test Project' }),
    update: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProjectsController],
      providers: [
        {
          provide: ProjectsService,
          useValue: mockProjectsService,
        },
      ],
    }).compile();

    controller = module.get<ProjectsController>(ProjectsController);
    service = module.get<ProjectsService>(ProjectsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create', async () => {
      const dto: CreateProjectDto = { name: 'New Project', ownerId: 1 };
      const mockReq = { user: { id: 1 } }; 
      
      const result = await controller.create(dto, mockReq); 
      
      expect(service.create).toHaveBeenCalledWith(dto, 1); 
      expect(result).toEqual({ id: 1, name: 'Test Project' });
    });
  });

  describe('findAll', () => {
    it('should call service.findAll', async () => {
      const result = await controller.findAll();
      expect(service.findAll).toHaveBeenCalled();
      expect(result).toEqual([{ id: 1, name: 'Test Project' }]);
    });
  });
});