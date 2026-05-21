import { IsNotEmpty, IsString, IsEnum, IsOptional, IsNumber, IsDateString } from 'class-validator';
import { TicketStatus, TicketPriority, TicketType } from '../entities/ticket-enums';

export class CreateTicketDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(TicketStatus)
  @IsOptional()
  status?: TicketStatus = TicketStatus.TODO;

  @IsEnum(TicketPriority)
  @IsOptional()
  priority?: TicketPriority = TicketPriority.MEDIUM;

  @IsEnum(TicketType)
  @IsNotEmpty()
  type: TicketType;

  @IsDateString()
  @IsOptional()
  dueDate?: string;

  @IsNumber()
  @IsNotEmpty()
  projectId: number;

  @IsNumber()
  @IsOptional()
  assigneeId?: number;
}