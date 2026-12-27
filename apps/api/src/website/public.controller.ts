import {
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';

import { Public } from '../auth/decorators/public.decorator';
import { PublicReviewsQueryDto } from './website.dto';
import { WebsiteService } from './website.service';

/**
 * TASK-23: what the website reads. No login; visible items only; no internal fields.
 * Pictures never change under an id, so they are cached for a year (with an ETag).
 */
@ApiTags('Public')
@Public()
@Controller('public')
export class PublicWebsiteController {
  constructor(private readonly website: WebsiteService) {}

  @Get('site-content')
  @ApiOperation({
    summary: 'Everything visible on the website, in one response (cached 60 s)',
  })
  async siteContent(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return this.website.publicContent();
  }

  @Get('reviews')
  @ApiOperation({
    summary:
      'Visible reviews, newest first, 20 a page (optionally of one product)',
  })
  async reviews(
    @Query() q: PublicReviewsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return this.website.publicReviews(q.page ?? 1, q.productId);
  }

  @Get('media/:id')
  @SkipThrottle()
  @ApiOperation({ summary: 'A picture (JPG, PNG or WebP)' })
  async media(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ) {
    const m = await this.website.media(id);
    const etag = `"${m.sha256}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    // OPS shows thumbnails straight from the API (another origin).
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (ifNoneMatch === etag) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', m.mimeType);
    res.setHeader('Content-Length', String(m.size));
    res.status(200).end(Buffer.from(m.bytes));
  }
}
