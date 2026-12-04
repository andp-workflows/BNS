import { ThrottlerModuleOptions } from '@nestjs/throttler';

export const throttlerConfig: ThrottlerModuleOptions = [
  {
    ttl: 60_000, // 1 minute
    limit: 100, // 100 requests
  },
];
