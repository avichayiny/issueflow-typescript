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

/**
 * CommentsService
 * 
 * Manages ticket comments with integrated @mention functionality. Handles comment
 * creation, updates, deletion, mention detection and parsing, and retrieval of comments
 * where a user is mentioned. Integrates with audit logging for all state-changing operations.
 */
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

  /**
   * Extracts @mention usernames from comment content using case-insensitive parsing.
   * 
   * Parsing Rules:
   * - Matches @username pattern where username = one or more word characters (\w+)
   * - Global and case-insensitive regex: /@(\w+)/gi
   * - Deduplicates matches (uses Set)
   * - Normalizes to lowercase for database matching
   * 
   * Edge Cases:
   * - Multiple mentions of same user (e.g., "@john @john") → deduplicated to one
   * - Case variants (@John, @JOHN, @john) → all normalized to "john"
   * - No matches → returns empty array
   * - Usernames with non-word characters (hyphens, dots, etc.) not matched
   * 
   * @param content - Comment text to parse
   * @returns Array of unique lowercase usernames mentioned, empty array if none
   */
  private extractMentions(content: string): string[] {
    const mentionRegex = /@(\w+)/gi;
    const matches: string[] = [];
    let match;

    while ((match = mentionRegex.exec(content)) !== null) {
      matches.push(match[1]);
    }

    return [...new Set(matches.map(m => m.toLowerCase()))];
  }

  /**
   * Resolves mentioned usernames to User entities using case-insensitive database query.
   * 
   * Query Strategy:
   * - Uses QueryBuilder for fine-grained control over case-insensitivity
   * - LOWER() function applied to database username for case-insensitive matching
   * - All input usernames pre-converted to lowercase before query
   * - Returns only exact matches (no substring/partial matching)
   * 
   * Constraints:
   * - Empty username array returns empty result immediately (optimization)
   * - Only returns users that exist in database
   * - Duplicate usernames in input don't cause duplicate results (database handles uniqueness)
   * 
   * @param usernames - Array of lowercase usernames to resolve
   * @returns Array of User entities matching provided usernames
   */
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

  /**
   * Retrieves paginated list of comments where a specific user is mentioned.
   * 
   * Query Strategy:
   * - Uses QueryBuilder with multiple LEFT JOINs for efficient mention detection
   * - Joins mentionedUsers table to filter by user ID
   * - Eager-loads author and ticket relationships with selected fields
   * - Orders results by comment creation date (newest first)
   * - Implements offset/limit pagination (skip/take)
   * 
   * Pagination:
   * - page parameter is 1-based (page 1 = first page)
   * - pageSize defaults to 10 comments per page
   * - offset calculated as (page - 1) * pageSize
   * - Returns both data array and total count for UI pagination
   * 
   * Constraints:
   * - User must exist in database (validates before query)
   * - Only returns comments where user is in mentionedUsers table
   * - Results include only necessary fields (id, username, fullName)
   * 
   * @param userId - User ID to retrieve mentions for
   * @param page - Page number (1-based), defaults to 1
   * @param pageSize - Comments per page, defaults to 10
   * @returns Paginated result object with data array, total count, and current page
   * @throws NotFoundException if user does not exist
   */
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