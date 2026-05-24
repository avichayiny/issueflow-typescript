import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, ParseIntPipe, HttpCode } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('tickets/:ticketId/comments') 
@UseGuards(JwtAuthGuard)
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post()
  @HttpCode(200) 
  create(
    @Param('ticketId', ParseIntPipe) ticketId: number, 
    @Body() createCommentDto: CreateCommentDto
  ) {
    return this.commentsService.create(ticketId, createCommentDto);
  }

  @Get()
  findAllByTicket(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.commentsService.findAllByTicket(ticketId);
  }

  @Patch(':commentId')
  @HttpCode(200) 
  async update(
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() updateCommentDto: UpdateCommentDto
  ) {
    return await this.commentsService.update(commentId, updateCommentDto);
  }

  @Delete(':commentId')
  @HttpCode(200) 
  async remove(@Param('commentId', ParseIntPipe) commentId: number) {
    await this.commentsService.remove(commentId);
  }
}