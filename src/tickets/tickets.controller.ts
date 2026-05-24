import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, Req, ForbiddenException, ParseIntPipe, HttpCode, BadRequestException } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import * as fs from 'fs';


@Controller('tickets')
@UseGuards(JwtAuthGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @HttpCode(200)
  create(@Body() createTicketDto: CreateTicketDto, @Req() req: any) {
    return this.ticketsService.create(createTicketDto, req.user.id);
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

  // --- 3.4 Ticket Export & Import Routes ---
  @Get('export')
  async exportTickets(
    @Query('projectId', ParseIntPipe) projectId: number,
    @Req() req: any,
  ) {
    const csvContent = await this.ticketsService.exportTicketsToCsv(projectId);
    req.res.setHeader('Content-Type', 'text/csv');
    req.res.setHeader('Content-Disposition', `attachment; filename=tickets-project-${projectId}.csv`);
    return csvContent;
  }

  @Post('import')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file'))
  async importTickets(
    @Body('projectId', ParseIntPipe) projectId: number,
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('CSV file is required');
    }
    const csvContent = file.buffer.toString('utf-8');
    return this.ticketsService.importTicketsFromCsv(projectId, csvContent);
  }
  // ----------------------------------------

  @Get(':ticketId')
  findOne(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.findOne(ticketId);
  }

  @Patch(':ticketId')
  @HttpCode(200)
  async update(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() updateTicketDto: UpdateTicketDto,
    @Req() req: any // <--- הוספנו
  ) {
    return await this.ticketsService.update(ticketId, updateTicketDto, req.user.id);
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
  async remove(@Param('ticketId', ParseIntPipe) ticketId: number, @Req() req: any) {
    await this.ticketsService.remove(ticketId, req.user.id);
  }

  @Post(':ticketId/restore')
  @HttpCode(200)
  async restore(@Param('ticketId', ParseIntPipe) ticketId: number, @Req() req: any) {
    if (req.user.role !== 'ADMIN') {
      throw new ForbiddenException('Only administrators can restore tickets');
    }
    await this.ticketsService.restore(ticketId);
  }

  @Post(':ticketId/attachments')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: (req, file, cb) => {
        const uploadPath = './uploads';
        if (!fs.existsSync(uploadPath)) {
          fs.mkdirSync(uploadPath); 
        }
        cb(null, uploadPath);
      },
      filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, `${uniqueSuffix}${extname(file.originalname)}`);
      }
    })
  }))
  async uploadAttachment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('File is required');
    if (file.size > 10 * 1024 * 1024) throw new BadRequestException('File size exceeds 10MB');
    
    const allowedTypes = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain'];
    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException('Invalid file type');
    }

    return this.ticketsService.uploadAttachment(ticketId, file);
  }

  @Delete(':ticketId/attachments/:attachmentId')
  @HttpCode(200)
  async removeAttachment(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
  ) {
    return this.ticketsService.deleteAttachment(ticketId, attachmentId);
  }
}