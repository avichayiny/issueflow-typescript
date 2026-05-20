import { IsString, IsEnum, IsOptional, MinLength } from 'class-validator';
import { UserRole } from '../entities/user.entity';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  full_Name?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}
