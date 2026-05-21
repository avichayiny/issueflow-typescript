import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  ManyToMany,
  VersionColumn,
  DeleteDateColumn,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
  JoinTable,
} from 'typeorm';
import { Project } from '../../projects/entities/project.entity';
import { User } from '../../users/entities/user.entity';
import { Comment } from '../../comments/entities/comment.entity';
import {
  TicketStatus,
  TicketPriority,
  TicketType,
} from './ticket-enums';

@Entity('tickets')
export class Ticket {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TicketStatus,
    default: TicketStatus.TODO,
  })
  status: TicketStatus;

  @Column({
    type: 'enum',
    enum: TicketPriority,
    default: TicketPriority.MEDIUM,
  })
  priority: TicketPriority;

  @Column({
    type: 'enum',
    enum: TicketType,
  })
  type: TicketType;

  @Column({ type: 'timestamp', nullable: true })
  dueDate: Date;

  @Column({ type: 'boolean', default: false })
  isOverdue: boolean;

  @Column({ name: 'project_id' })
  projectId: number;

  @ManyToOne(() => Project, project => project.tickets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ name: 'assignee_id', nullable: true })
  assigneeId: number;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @OneToMany(() => Comment, comment => comment.ticket, { cascade: true })
  comments: Comment[];

  @ManyToMany(() => Ticket, (ticket) => ticket.blocking)
  @JoinTable({
    name: 'ticket_dependencies',
    joinColumn: { name: 'ticket_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'blocked_by_id', referencedColumnName: 'id' }
  })
  blockedBy: Ticket[];

  @ManyToMany(() => Ticket, (ticket) => ticket.blockedBy)
  blocking: Ticket[];

  @VersionColumn({ name: 'version' })
  version: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', nullable: true })
  deletedAt: Date;
}
