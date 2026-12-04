import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Request } from 'express';
import { from, mergeMap, Observable, of } from 'rxjs';
import type { Readable } from 'stream';

import { csvToXlsx, XLSX_TYPE } from './sheet';

/** True when the caller asked for Excel (Accept: …spreadsheetml.sheet). */
export const wantsXlsx = (req: Pick<Request, 'headers'>) =>
  String(req.headers.accept ?? '').includes('spreadsheetml');

async function text(stream: Readable) {
  const parts: Buffer[] = [];
  for await (const chunk of stream) parts.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(parts).toString('utf-8');
}

/**
 * TASK-21 WP-D: every CSV export doubles as an Excel export. When the request accepts
 * .xlsx, a CSV file answer is converted (same header, same rows, typed numbers and dates,
 * frozen header) and its name ends in .xlsx. Without that header nothing changes.
 */
@Injectable()
export class XlsxExportInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (!wantsXlsx(req)) return next.handle();
    return next.handle().pipe(
      mergeMap((data: unknown) => {
        if (!(data instanceof StreamableFile)) return of(data);
        const h = data.getHeaders();
        if (!String(h.type ?? '').includes('text/csv')) return of(data);
        const name =
          /filename="([^"]+)"/.exec(String(h.disposition ?? ''))?.[1] ??
          'export.csv';
        return from(
          (async () => {
            const csv = await text(data.getStream());
            const sheet = name.replace(/\.csv$/i, '').replace(/[-_]+/g, ' ');
            return new StreamableFile(await csvToXlsx(csv, sheet), {
              type: XLSX_TYPE,
              disposition: `attachment; filename="${name.replace(/\.csv$/i, '.xlsx')}"`,
            });
          })(),
        );
      }),
    );
  }
}
