import { createHash, randomUUID } from 'crypto';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { StringValue } from 'ms';

import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from '../../users/services/users.service';

interface RefreshPayload {
  sub: string;
  jti: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return user;
  }

  async login(email: string, password: string, userAgent?: string) {
    const user = await this.validateUser(email, password);
    const tokens = await this.issueTokens(user.id);

    await this.prisma.$transaction([
      this.prisma.refreshSession.create({
        data: {
          id: tokens.jti,
          userId: user.id,
          tokenHash: this.hashToken(tokens.refreshToken),
          expiresAt: tokens.refreshExpiresAt,
          userAgent,
        },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { lastLogin: new Date() },
      }),
    ]);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refresh(refreshToken: string, userAgent?: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokens = await this.issueTokens(payload.sub);
    const now = new Date();
    const tokenHash = this.hashToken(refreshToken);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, isActive: true },
      });

      if (!user?.isActive) {
        return 'invalid' as const;
      }

      const consumed = await tx.refreshSession.updateMany({
        where: {
          id: payload.jti,
          userId: payload.sub,
          tokenHash,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });

      if (consumed.count !== 1) {
        const session = await tx.refreshSession.findUnique({
          where: { id: payload.jti },
          select: { userId: true, revokedAt: true, replacedById: true },
        });

        if (session?.userId === payload.sub && session.revokedAt) {
          if (
            session.replacedById &&
            Date.now() - session.revokedAt.getTime() <= 30_000
          ) {
            return 'invalid' as const;
          }

          await tx.refreshSession.updateMany({
            where: { userId: payload.sub, revokedAt: null },
            data: { revokedAt: now },
          });
          return 'reuse' as const;
        }

        return 'invalid' as const;
      }

      await tx.refreshSession.create({
        data: {
          id: tokens.jti,
          userId: payload.sub,
          tokenHash: this.hashToken(tokens.refreshToken),
          expiresAt: tokens.refreshExpiresAt,
          userAgent,
        },
      });

      await tx.refreshSession.update({
        where: { id: payload.jti },
        data: { replacedById: tokens.jti },
      });

      return 'rotated' as const;
    });

    if (result !== 'rotated') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async logout(refreshToken: string): Promise<void> {
    let payload: RefreshPayload;

    try {
      payload = await this.verifyRefreshToken(refreshToken);
    } catch {
      return;
    }

    await this.prisma.refreshSession.updateMany({
      where: {
        id: payload.jti,
        userId: payload.sub,
        tokenHash: this.hashToken(refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(userId: string) {
    const accessToken = await this.jwtService.signAsync({ sub: userId });
    const jti = randomUUID();
    const refreshToken = await this.jwtService.signAsync(
      { sub: userId, jti },
      {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.getOrThrow<StringValue>(
          'JWT_REFRESH_EXPIRES_IN',
        ),
      },
    );
    const decoded = this.jwtService.decode<{ exp?: number }>(refreshToken);

    if (!decoded?.exp) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return {
      accessToken,
      refreshToken,
      refreshExpiresAt: new Date(decoded.exp * 1000),
      jti,
    };
  }

  private async verifyRefreshToken(token: string): Promise<RefreshPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });

      if (!payload.sub || !payload.jti) {
        throw new Error('Missing refresh token claims');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
