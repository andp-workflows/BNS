import {
  ArgumentsHost,
  CallHandler,
  ExecutionContext,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';

import { LoggingInterceptor } from '../interceptors/logging.interceptor';
import { HttpExceptionFilter } from './http-exception.filter';

/** TASK-12 E4: unexpected errors are logged with the stack, never returned. */
describe('HttpExceptionFilter / LoggingInterceptor error path (TASK-12 E4)', () => {
  const request = { method: 'GET', url: '/boom', ip: '127.0.0.1' };
  let json: jest.Mock<void, [unknown]>;
  let status: jest.Mock;
  let host: ArgumentsHost;
  let logError: jest.SpyInstance<void, [unknown, ...unknown[]]>;

  beforeEach(() => {
    json = jest.fn<void, [unknown]>();
    status = jest.fn(() => ({ json }));
    const http = {
      getResponse: () => ({ status, statusCode: 500 }),
      getRequest: () => request,
    };
    host = { switchToHttp: () => http } as unknown as ArgumentsHost;
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => logError.mockRestore());

  it('non-HttpException → 500 "Internal server error", no stack in the body, stack logged', () => {
    const err = new Error('secret db detail');
    new HttpExceptionFilter().catch(err, host);

    expect(status).toHaveBeenCalledWith(500);
    const sent = json.mock.calls[0][0] as Record<string, unknown>;
    expect(sent.message).toBe('Internal server error');
    expect(JSON.stringify(sent)).not.toContain('secret db detail');
    expect(JSON.stringify(sent)).not.toContain('at ');
    expect(logError).toHaveBeenCalledWith('GET /boom', err.stack);
  });

  it('HttpException (4xx) → its own message, nothing logged', () => {
    new HttpExceptionFilter().catch(new NotFoundException('Not here'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect((json.mock.calls[0][0] as { message: string }).message).toBe(
      'Not here',
    );
    expect(logError).not.toHaveBeenCalled();
  });

  it('LoggingInterceptor logs 5xx in the error path, not 4xx', async () => {
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ statusCode: 500 }),
      }),
    } as unknown as ExecutionContext;
    const fail = (e: unknown): CallHandler => ({
      handle: () => throwError(() => e),
    });
    const i = new LoggingInterceptor();

    await expect(
      lastValueFrom(i.intercept(ctx, fail(new Error('x')))),
    ).rejects.toThrow('x');
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError.mock.calls[0][0]).toMatch(/^GET \/boom 500 - \d+ms/);

    await expect(
      lastValueFrom(i.intercept(ctx, fail(new NotFoundException()))),
    ).rejects.toThrow();
    expect(logError).toHaveBeenCalledTimes(1);
  });

  it('TASK-18: the log keeps the path and the filter names, never the searched name or number', async () => {
    const logInfo = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const seen = (url: string) => {
      const ctx = {
        switchToHttp: () => ({
          getRequest: () => ({ ...request, url }),
          getResponse: () => ({ statusCode: 200 }),
        }),
      } as unknown as ExecutionContext;
      return lastValueFrom(
        new LoggingInterceptor().intercept(ctx, { handle: () => of(1) }),
      );
    };
    await seen('/customers?q=9000000001&pageSize=50');
    await seen('/customers/search?search=Synthetic%20Asha');
    await seen('/orders?status=PENDING');
    const logged = logInfo.mock.calls.map((c) => String(c[0]).split(' ')[1]);
    logInfo.mockRestore();
    expect(logged).toEqual([
      '/customers?q=***&pageSize=50',
      '/customers/search?search=***',
      '/orders?status=PENDING',
    ]);

    const err = new Error('x');
    const http = {
      getResponse: () => ({ status }),
      getRequest: () => ({ ...request, url: '/customers?q=9000000001' }),
    };
    new HttpExceptionFilter().catch(err, {
      switchToHttp: () => http,
    } as unknown as ArgumentsHost);
    expect(logError).toHaveBeenCalledWith('GET /customers?q=***', err.stack);
  });
});
