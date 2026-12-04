import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import type { Request, Response } from 'express';

import { logUrl } from '../log-url';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();

    const { method, ip } = request;
    const url = logUrl(request.url);

    const now = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const response = context.switchToHttp().getResponse<Response>();

          this.logger.log(
            `${method} ${url} ${response.statusCode} - ${
              Date.now() - now
            }ms - ${ip}`,
          );
        },
        // TASK-12 P4: 5xx (and unexpected) errors in the error path.
        error: (err: unknown) => {
          const status = err instanceof HttpException ? err.getStatus() : 500;
          if (status >= 500)
            this.logger.error(
              `${method} ${url} ${status} - ${Date.now() - now}ms - ${ip}`,
            );
        },
      }),
    );
  }
}
