import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, User, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import {
  USER_UPDATE_ERRORS,
  UserRepository,
} from '../repositories/user.repository';

@Injectable()
export class UsersService {
  constructor(private readonly userRepository: UserRepository) {}

  findByEmail(email: string) {
    return this.userRepository.findByEmail(email);
  }

  findById(id: string) {
    return this.userRepository.findById(id);
  }

  async getSafeUserById(id: string) {
    const user = await this.userRepository.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.toSafeUser(user);
  }

  async listUsers(filters: { active?: boolean; role?: UserRole }) {
    const users = await this.userRepository.findAll(filters);
    return users.map((user) => this.toSafeUser(user));
  }

  async createUser(data: CreateUserDto, actorId: string) {
    const existingUser = await this.userRepository.findByEmail(data.email);

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    try {
      const user = await this.userRepository.createUser({
        fullName: data.fullName,
        email: data.email,
        password: hashedPassword,
        role: data.role ?? UserRole.EMPLOYEE,
        createdById: actorId,
      });

      return this.toSafeUser(user);
    } catch (error) {
      this.handleUniqueEmail(error);
      throw error;
    }
  }

  async updateUser(id: string, data: UpdateUserDto, actorId: string) {
    try {
      const user = await this.userRepository.updateUser(id, actorId, data);

      if (!user) {
        throw new NotFoundException('User not found');
      }

      return this.toSafeUser(user);
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === USER_UPDATE_ERRORS.SELF_LOCKOUT ||
          error.message === USER_UPDATE_ERRORS.LAST_ACTIVE_ADMIN)
      ) {
        throw new ConflictException('The last active Owner cannot be changed');
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException('Please retry');
      }

      this.handleUniqueEmail(error);
      throw error;
    }
  }

  async resetPassword(id: string, newPassword: string, actorId: string) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const user = await this.userRepository.resetPassword(
      id,
      hashedPassword,
      actorId,
    );

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.toSafeUser(user);
  }

  private toSafeUser(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      lastLogin: user.lastLogin,
      createdById: user.createdById,
      updatedById: user.updatedById,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private handleUniqueEmail(error: unknown): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('User with this email already exists');
    }
  }
}
