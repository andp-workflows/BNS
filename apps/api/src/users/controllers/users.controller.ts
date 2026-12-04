import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { CreateUserDto } from '../dto/create-user.dto';
import { ListUsersQueryDto } from '../dto/list-users-query.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UsersService } from '../services/users.service';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    role: UserRole;
  };
}

@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getMe(@Req() request: AuthenticatedRequest) {
    return this.usersService.getSafeUserById(request.user.id);
  }

  @Roles(UserRole.ADMIN)
  @Post()
  createUser(
    @Body() createUserDto: CreateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.createUser(createUserDto, request.user.id);
  }

  @Roles(UserRole.ADMIN)
  @Get()
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listUsers(query);
  }

  @Roles(UserRole.ADMIN)
  @Get(':id')
  getUser(@Param('id') id: string) {
    return this.usersService.getSafeUserById(id);
  }

  @Roles(UserRole.ADMIN)
  @Patch(':id')
  updateUser(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.updateUser(id, updateUserDto, request.user.id);
  }

  @Roles(UserRole.ADMIN)
  @Post(':id/reset-password')
  resetPassword(
    @Param('id') id: string,
    @Body() resetPasswordDto: ResetPasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.resetPassword(
      id,
      resetPasswordDto.newPassword,
      request.user.id,
    );
  }
}
