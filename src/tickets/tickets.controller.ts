import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, Req, ForbiddenException, ParseIntPipe, HttpCode, BadRequestException } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('tickets')
@UseGuards(JwtAuthGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @HttpCode(200)
  create(@Body() createTicketDto: CreateTicketDto) {
    return this.ticketsService.create(createTicketDto);
  }

  @Get()
  findAllByProject(@Query('projectId') projectIdStr: string) {
    if (!projectIdStr) {
      throw new BadRequestException('Query parameter projectId is required');
    }
    const projectId = parseInt(projectIdStr, 10);
    return this.ticketsService.findAllByProject(projectId);
  }

  @Get('deleted')
  @HttpCode(200)
  findDeleted(@Query('projectId') projectIdStr: string, @Req() req: any) {
    if (req.user.role !== 'ADMIN') {
      throw new ForbiddenException('Only administrators can view deleted tickets');
    }
    if (!projectIdStr) {
      throw new BadRequestException('Query parameter projectId is required');
    }
    const projectId = parseInt(projectIdStr, 10);
    return this.ticketsService.findDeleted(projectId);
  }

  @Get(':ticketId')
  findOne(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.findOne(ticketId);
  }

  @Patch(':ticketId')
  @HttpCode(200)
  async update(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() updateTicketDto: UpdateTicketDto,
  ) {
    return await this.ticketsService.update(ticketId, updateTicketDto);
  }

  @Post(':ticketId/dependencies')
  @HttpCode(200)
  async addDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() body: { blockedBy: number },
  ) {
    return await this.ticketsService.addDependency(ticketId, body.blockedBy);
  }

  @Get(':ticketId/dependencies')
  getDependencies(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.getDependencies(ticketId);
  }

  @Delete(':ticketId/dependencies/:blockerId')
  @HttpCode(200)
  async removeDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('blockerId', ParseIntPipe) blockerId: number,
  ) {
    return await this.ticketsService.removeDependency(ticketId, blockerId);
  }

  @Delete(':ticketId')
  @HttpCode(200)
  async remove(@Param('ticketId', ParseIntPipe) ticketId: number) {
    await this.ticketsService.remove(ticketId);
  }

  @Post(':ticketId/restore')
  @HttpCode(200)
  async restore(@Param('ticketId', ParseIntPipe) ticketId: number, @Req() req: any) {
    if (req.user.role !== 'ADMIN') {
      throw new ForbiddenException('Only administrators can restore tickets');
    }
    await this.ticketsService.restore(ticketId);
  }
}