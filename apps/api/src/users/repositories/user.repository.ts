import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

const USER_AUDIT_FIELDS = ['fullName', 'email', 'role', 'isActive'];

export const USER_UPDATE_ERRORS = {
  SELF_LOCKOUT: 'SELF_LOCKOUT',
  LAST_ACTIVE_ADMIN: 'LAST_ACTIVE_ADMIN',
} as const;

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findAll(filters: { active?: boolean; role?: UserRole }) {
    return this.prisma.user.findMany({
      where: {
        ...(filters.active === undefined ? {} : { isActive: filters.active }),
        ...(filters.role ? { role: filters.role } : {}),
      },
      orderBy: { fullName: 'asc' },
    });
  }

  createUser(data: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    createdById: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data });
      await AuditService.record(
        tx,
        data.createdById,
        'user.create',
        'User',
        user.id,
        null,
        user,
        USER_AUDIT_FIELDS,
      );
      return user;
    });
  }

  updateUser(
    id: string,
    actorId: string,
    data: {
      fullName?: string;
      email?: string;
      role?: UserRole;
      isActive?: boolean;
    },
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const target = await tx.user.findUnique({ where: { id } });

        if (!target) {
          return null;
        }

        const removesActiveAdmin =
          target.role === UserRole.ADMIN &&
          target.isActive &&
          (data.role === UserRole.EMPLOYEE || data.isActive === false);

        if (id === actorId && removesActiveAdmin) {
          throw new Error(USER_UPDATE_ERRORS.SELF_LOCKOUT);
        }

        if (removesActiveAdmin) {
          const activeAdmins = await tx.user.count({
            where: { role: UserRole.ADMIN, isActive: true },
          });

          if (activeAdmins <= 1) {
            throw new Error(USER_UPDATE_ERRORS.LAST_ACTIVE_ADMIN);
          }
        }

        const roleChanged =
          data.role !== undefined && data.role !== target.role;
        const activationChanged =
          data.isActive !== undefined && data.isActive !== target.isActive;

        const user = await tx.user.update({
          where: { id },
          data: { ...data, updatedById: actorId },
        });

        await AuditService.record(
          tx,
          actorId,
          'user.update',
          'User',
          id,
          target,
          user,
          USER_AUDIT_FIELDS,
        );

        if (roleChanged || activationChanged) {
          await tx.refreshSession.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        return user;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  resetPassword(id: string, password: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id } });

      if (!target) {
        return null;
      }

      const user = await tx.user.update({
        where: { id },
        data: { password, updatedById: actorId },
      });

      // Never log the password: only that a reset happened.
      await AuditService.record(
        tx,
        actorId,
        'user.reset-password',
        'User',
        id,
        null,
        { passwordReset: true, sessionsRevoked: true },
      );

      await tx.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return user;
    });
  }
}
