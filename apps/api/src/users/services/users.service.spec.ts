import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { UserRepository } from '../repositories/user.repository';
import { UsersService } from './users.service';

describe('UsersService', () => {
  it('maps a serializable transaction conflict to a retryable conflict', async () => {
    const transactionConflict = new Prisma.PrismaClientKnownRequestError(
      'Transaction write conflict',
      { code: 'P2034', clientVersion: 'test' },
    );
    const repository = {
      updateUser: jest.fn().mockRejectedValue(transactionConflict),
    } as unknown as UserRepository;
    const service = new UsersService(repository);

    await expect(service.updateUser('user-id', {}, 'actor-id')).rejects.toEqual(
      new ConflictException('Please retry'),
    );
  });
});
