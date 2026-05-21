import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not,  IsNull} from 'typeorm';
import { Project } from './entities/project.entity';
import { User } from '../users/entities/user.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(createProjectDto: CreateProjectDto): Promise<Project> {
    const owner = await this.userRepository.findOne({ where: { id: createProjectDto.ownerId } });
    if (!owner) {
      throw new NotFoundException(`User with ID ${createProjectDto.ownerId} not found`);
    }

    const project = this.projectRepository.create({
      ...createProjectDto,
      owner,
    });
    return this.projectRepository.save(project);
  }

  async findAll(): Promise<Project[]> {
    return this.projectRepository.find({ relations: ['owner'] });
  }

  async findOne(id: number): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: ['owner'],
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return project;
  }

  async update(id: number, updateProjectDto: UpdateProjectDto): Promise<Project> {
    const project = await this.findOne(id);

    if (updateProjectDto.ownerId) {
      const owner = await this.userRepository.findOne({ where: { id: updateProjectDto.ownerId } });
      if (!owner) {
        throw new NotFoundException(`User with ID ${updateProjectDto.ownerId} not found`);
      }
      project.owner = owner;
    }

    Object.assign(project, updateProjectDto);
    return this.projectRepository.save(project);
  }

  async remove(id: number): Promise<void> {
    const project = await this.findOne(id);
    await this.projectRepository.softDelete(project.id);
  }

  async findDeleted(): Promise<Project[]> {
  return this.projectRepository.find({
    withDeleted: true,
    where: { deletedAt: Not(IsNull()) }
  });
}

  async restore(id: number): Promise<void> {
    const project = await this.projectRepository.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    if (!project.deletedAt) {
      throw new BadRequestException(`Project with ID ${id} is not deleted`);
    }
    
    await this.projectRepository.restore(id);
  }
}