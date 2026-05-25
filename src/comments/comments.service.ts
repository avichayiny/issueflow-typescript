import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Comment } from './entities/comment.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuditAction, AuditEntityType, AuditActor } from '../audit-logs/entities/audit-log.entity';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private extractMentions(content: string): string[] {
    const mentionRegex = /@(\w+)/gi;
    const matches: string[] = [];
    let match;

    while ((match = mentionRegex.exec(content)) !== null) {
      matches.push(match[1]);
    }

    return [...new Set(matches.map(m => m.toLowerCase()))];
  }

  private async findUsersByMentions(usernames: string[]): Promise<User[]> {
    if (usernames.length === 0) {
      return [];
    }

    return this.userRepository
      .createQueryBuilder('user')
      .where('LOWER(user.username) IN (:...usernames)', {
        usernames: usernames.map(u => u.toLowerCase()),
      })
      .getMany();
  }

  async create(ticketId: number, createCommentDto: CreateCommentDto, userId?: number): Promise<Comment> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const author = await this.userRepository.findOne({ where: { id: createCommentDto.authorId } });
    if (!author) {
      throw new NotFoundException(`User with ID ${createCommentDto.authorId} not found`);
    }

    const comment = this.commentRepository.create({
      content: createCommentDto.content,
      ticketId,
      authorId: createCommentDto.authorId,
      ticket,
      author,
    });

    const savedComment = await this.commentRepository.save(comment);

    // Extract and set mentions
    const mentionedUsernames = this.extractMentions(createCommentDto.content);
    const mentionedUsers = await this.findUsersByMentions(mentionedUsernames);

    if (mentionedUsers.length > 0) {
      savedComment.mentionedUsers = mentionedUsers;
      await this.commentRepository.save(savedComment);
    }

    if (userId) await this.auditLogsService.logAction(AuditAction.CREATE, AuditEntityType.COMMENT, savedComment.id, userId, AuditActor.USER);

    return this.commentRepository.findOne({
      where: { id: savedComment.id },
      relations: ['author', 'mentionedUsers'],
    });
  }

  async findAllByTicket(ticketId: number): Promise<Comment[]> {
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    return this.commentRepository.find({
      where: { ticketId },
      relations: ['author', 'mentionedUsers'],
      order: { createdAt: 'DESC' },
    });
  }

  async update(commentId: number, updateCommentDto: UpdateCommentDto, userId?: number): Promise<Comment> {
    const comment = await this.commentRepository.findOne({
      where: { id: commentId },
      relations: ['mentionedUsers'],
    });
    if (!comment) {
      throw new NotFoundException(`Comment with ID ${commentId} not found`);
    }

    comment.content = updateCommentDto.content;

    // Re-evaluate mentions
    const mentionedUsernames = this.extractMentions(updateCommentDto.content);
    const mentionedUsers = await this.findUsersByMentions(mentionedUsernames);
    comment.mentionedUsers = mentionedUsers;

if (userId) await this.auditLogsService.logAction(AuditAction.UPDATE, AuditEntityType.COMMENT, comment.id, userId, AuditActor.USER);

    try {
      await this.commentRepository.save(comment);
      return this.commentRepository.findOne({
        where: { id: commentId },
        relations: ['author', 'mentionedUsers'],
      });
    } catch (error) {
      throw new BadRequestException('The comment was modified by another user. Please refresh and try again.');
    }
  }

  async remove(commentId: number, userId?: number): Promise<void> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });
    if (!comment) {
      throw new NotFoundException(`Comment with ID ${commentId} not found`);
    }
    if (userId) await this.auditLogsService.logAction(AuditAction.DELETE, AuditEntityType.COMMENT, comment.id, userId, AuditActor.USER);
    await this.commentRepository.remove(comment);
  }

  async findMentionsForUser(
    userId: number,
    page: number = 1,
    pageSize: number = 10,
  ): Promise<{ data: Comment[]; total: number; page: number }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const skip = (page - 1) * pageSize;

    const [comments, total] = await this.commentRepository
      .createQueryBuilder('comment')
      .leftJoin('comment.mentionedUsers', 'mentionedUsers')
      .addSelect(['mentionedUsers.id', 'mentionedUsers.username', 'mentionedUsers.fullName'])
      .leftJoin('comment.author', 'author')
      .addSelect(['author.id', 'author.username', 'author.fullName'])
      .leftJoinAndSelect('comment.ticket', 'ticket')
      .where('mentionedUsers.id = :userId', { userId })
      .orderBy('comment.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();

    return {
      data: comments,
      total,
      page,
    };
  }
}