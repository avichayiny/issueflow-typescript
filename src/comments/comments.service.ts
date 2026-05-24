import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Comment } from './entities/comment.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,
    @InjectRepository(Ticket)
    private readonly ticketRepository: Repository<Ticket>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(ticketId: number, createCommentDto: CreateCommentDto): Promise<Comment> {
    // 1. ודא שהכרטיס קיים
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    // 2. ודא שכותב התגובה (User) קיים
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

    return this.commentRepository.save(comment);
  }

  async findAllByTicket(ticketId: number): Promise<Comment[]> {
    // ודא שהכרטיס קיים
    const ticket = await this.ticketRepository.findOne({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    return this.commentRepository.find({
      where: { ticketId },
      relations: ['author', 'mentionedUsers'],
    });
  }

  async update(commentId: number, updateCommentDto: UpdateCommentDto): Promise<Comment> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });
    if (!comment) {
      throw new NotFoundException(`Comment with ID ${commentId} not found`);
    }

    comment.content = updateCommentDto.content;
    
    try {
      return await this.commentRepository.save(comment);
    } catch (error) {
      throw new BadRequestException('The comment was modified by another user. Please refresh and try again.');
    }
  }

  async remove(commentId: number): Promise<void> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });
    if (!comment) {
      throw new NotFoundException(`Comment with ID ${commentId} not found`);
    }
    await this.commentRepository.remove(comment);
  }
}