import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuditAction, AuditEntityType, AuditActor } from '../audit-logs/entities/audit-log.entity';

/**
 * UsersService
 * 
 * Manages user account lifecycle operations including creation, retrieval, updates,
 * and deletion. Handles password hashing with bcrypt (salt rounds: 10) and ensures
 * passwords are never exposed in API responses. Integrates with audit logging for
 * all state-changing operations. Provides username-based user lookup for authentication.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async create(createUserDto: CreateUserDto, userId?: number): Promise<User> {
    const existingUser = await this.usersRepository.findOne({
      where: { username: createUserDto.username },
    });

    if (existingUser) {
      throw new BadRequestException('Username already exists');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);
    const user = this.usersRepository.create({
      ...createUserDto,
      password: hashedPassword,
    });

    const savedUser = await this.usersRepository.save(user);
    delete savedUser.password;
    await this.auditLogsService.logAction(AuditAction.CREATE, AuditEntityType.USER, savedUser.id, userId || null, AuditActor.USER);
    return savedUser;
  }

  async findAll(): Promise<User[]> {
    const users = await this.usersRepository.find();
    users.forEach(user => delete user.password);
    return users;
  }

  async findOne(id: number): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    delete user.password;
    return user;
  }

  async update(id: number, updateUserDto: UpdateUserDto, userId?: number): Promise<void> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    Object.assign(user, updateUserDto);
    await this.usersRepository.save(user);
    if (userId) {
      await this.auditLogsService.logAction(AuditAction.UPDATE, AuditEntityType.USER, user.id, userId, AuditActor.USER);
    }
  }

  async remove(id: number, userId?: number): Promise<void> {
    const user = await this.findOne(id);
    if (userId) {
      await this.auditLogsService.logAction(AuditAction.DELETE, AuditEntityType.USER, user.id, userId, AuditActor.USER);
    }
    await this.usersRepository.remove(user);
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { username } });
  }
}

