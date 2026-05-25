import { Controller, Get, Post, Body, Param, Delete, UseGuards, Query, ParseIntPipe, Inject, forwardRef, HttpCode, Req } from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';
import { Public } from '../auth/public.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CommentsService } from '../comments/comments.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    @Inject(forwardRef(() => CommentsService))
    private readonly commentsService: CommentsService,
  ) {}

  @Public()
  @HttpCode(200)
  @Post()
  create(@Body() createUserDto: CreateUserDto, @Req() req: any): Promise<User> {
    return this.usersService.create(createUserDto, req.user?.id);
  }

  @Get()
  findAll(): Promise<User[]> {
    return this.usersService.findAll();
  }

  @Get(':userId/mentions')
  @UseGuards(JwtAuthGuard)
  async getMentions(
    @Param('userId', ParseIntPipe) userId: number,
    @Query('page') pageStr?: string,
    @Query('pageSize') pageSizeStr?: string,
  ) {
    const page = pageStr ? parseInt(pageStr, 10) : 1;
    const pageSize = pageSizeStr ? parseInt(pageSizeStr, 10) : 10;
    return this.commentsService.findMentionsForUser(userId, page, pageSize);
  }

  @Get(':userId')
  findOne(@Param('userId') userId: string): Promise<User> {
    return this.usersService.findOne(+userId);
  }

  @HttpCode(200)
  @Post('update/:userId')
  update(
    @Param('userId') userId: string,
    @Body() updateUserDto: UpdateUserDto,@Req() req: any
  ): Promise<void> {
    return this.usersService.update(+userId, updateUserDto, req.user?.id);
  }

  @Delete(':userId')
  remove(@Param('userId') userId: string, @Req() req: any): Promise<void> {
    return this.usersService.remove(+userId, req.user?.id);
  }
}
