import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { User } from '../users/entities/user.entity';

/**
 * AuthService
 * 
 * Handles user authentication via JWT tokens. Provides login endpoint with bcrypt
 * password validation, JWT token generation, and user profile/validation queries.
 * Supports stateless logout and integrates with UsersService for credential lookup.
 */
@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByUsername(loginDto.username);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = { username: user.username, sub: user.id };
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 3600,
    };
  }

  async logout(): Promise<void> {
    return;
  }

  async getProfile(user: User): Promise<User> {
    return user;
  }

  async validateUser(username: string): Promise<User | null> {
    return this.usersService.findByUsername(username);
  }
}

