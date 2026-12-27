import { Module } from '@nestjs/common';

import { PublicWebsiteController } from './public.controller';
import { ReviewsSheetService } from './reviews-sheet';
import { WebsiteController } from './website.controller';
import { WebsiteService } from './website.service';

/** TASK-23: website content managed in OPS, and the public read for the shop. */
@Module({
  controllers: [WebsiteController, PublicWebsiteController],
  providers: [WebsiteService, ReviewsSheetService],
})
export class WebsiteModule {}
