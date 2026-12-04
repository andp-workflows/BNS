import { UserRole } from '@prisma/client';

export class UserEntity {
  id!: string;

  fullName!: string;

  email!: string;

  role!: UserRole;

  isActive!: boolean;

  lastLogin?: Date | null;

  createdAt!: Date;

  updatedAt!: Date;
}
