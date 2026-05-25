import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, ParseIntPipe, HttpCode } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Req } from '@nestjs/common';

@Controller('tickets/:ticketId/comments') 
@UseGuards(JwtAuthGuard)
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post()
  @HttpCode(200) 
  create(
    @Param('ticketId', ParseIntPipe) ticketId: number, 
    @Body() createCommentDto: CreateCommentDto,
    @Req() req: any
  ) {
    return this.commentsService.create(ticketId, createCommentDto, req.user?.id);
  }

  @Get()
  findAllByTicket(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.commentsService.findAllByTicket(ticketId);
  }

  @Patch(':commentId')
  @HttpCode(200) 
  async update(
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() updateCommentDto: UpdateCommentDto,
    @Req() req: any
  ) {
    return await this.commentsService.update(commentId, updateCommentDto, req.user?.id);
  }

  @Delete(':commentId')
  @HttpCode(200) 
  async remove(@Param('commentId', ParseIntPipe) commentId: number, @Req() req: any) {
    await this.commentsService.remove(commentId, req.user?.id);
  }
}