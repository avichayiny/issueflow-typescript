import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { Project } from './entities/project.entity';
import { User } from 'src/users/entities/user.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { AuditLogsModule } from 'src/audit-logs/audit-logs.module';

@Module({
  imports: [TypeOrmModule.forFeature([Project, User, Ticket]),AuditLogsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [TypeOrmModule],
})
export class ProjectsModule {}