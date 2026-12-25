import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { ImportErrorsDto, ImportRunDto } from './imports.dto';
import { assertKind, ImportsService, OWNER_ONLY } from './imports';
import { errorsWorkbook, uploadLimits, XLSX_TYPE } from './sheet';

interface AuthenticatedRequest extends Request {
  user: { id: string; role?: string };
}
interface Upload {
  buffer: Buffer;
  originalname: string;
  size: number;
}

const xlsx = (buf: Buffer, name: string) =>
  new StreamableFile(buf, {
    type: XLSX_TYPE,
    disposition: `attachment; filename="${name}"`,
  });

/** TASK-21 WP-D: Excel templates and uploads (dry run, then confirm). */
@ApiTags('Imports')
@ApiBearerAuth()
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  private kindFor(kind: string, req: AuthenticatedRequest) {
    const k = assertKind(kind);
    if (OWNER_ONLY.includes(k) && req.user.role !== UserRole.ADMIN)
      throw new ForbiddenException('Only the Owner can import this');
    return k;
  }

  @Post('errors')
  @ApiOperation({
    summary: 'The problems of a dry run as an .xlsx (Row, Column, Problem)',
  })
  async errors(@Body() dto: ImportErrorsDto) {
    return xlsx(await errorsWorkbook(dto.errors), 'import-problems.xlsx');
  }

  @Get(':kind/template')
  @ApiOperation({
    summary:
      'Excel template: opening-stock and products (Owner), customers, pre-orders and raw-materials (Staff and Owner)',
  })
  async template(
    @Param('kind') kind: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const k = this.kindFor(kind, req);
    return xlsx(await this.imports.template(k), `${k}-template.xlsx`);
  }

  @Post(':kind')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Upload .xlsx or .csv (field "file"). confirm=false: dry run with counts and every problem; confirm=true: import. Pre-orders need marketDayId.',
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: uploadLimits().maxBytes * 2, files: 1 },
    }),
  )
  async run(
    @Param('kind') kind: string,
    @UploadedFile() file: Upload | undefined,
    @Body() dto: ImportRunDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const k = this.kindFor(kind, req);
    if (!file)
      throw new ForbiddenException('Attach the filled-in template as "file"');
    return this.imports.run(k, file, {
      confirm: dto.confirm === 'true' || dto.confirm === true,
      actorId: req.user.id,
      marketDayId: dto.marketDayId,
    });
  }
}
