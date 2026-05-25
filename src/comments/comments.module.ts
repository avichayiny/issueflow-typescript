import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommentsService } from './comments.service';
import { CommentsController } from './comments.controller';
import { Comment } from './entities/comment.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { User } from '../users/entities/user.entity';
import { UsersModule } from '../users/users.module';
import { AuditLogsModule } from 'src/audit-logs/audit-logs.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Comment, Ticket, User]),
    forwardRef(() => UsersModule),
    AuditLogsModule
  ],
  controllers: [CommentsController],
  providers: [CommentsService],
  exports: [CommentsService], 
})
export class CommentsModule {}