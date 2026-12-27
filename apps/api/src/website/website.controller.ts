import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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

import { Roles } from '../auth/decorators/roles.decorator';
import { XLSX_TYPE } from '../excel/sheet';
import { IMAGE_MAX_BYTES } from './content';
import { ReviewsSheetService } from './reviews-sheet';
import {
  BandDto,
  BrandDto,
  CarouselDto,
  FaqDto,
  FooterDto,
  FounderDto,
  FoundersSettingsDto,
  GallerySettingsDto,
  GalleryUpdateDto,
  GalleryUploadDto,
  HeadingsDto,
  HeroDto,
  MediaUploadDto,
  OrderDto,
  PolicyDto,
  ProductPhotoAltDto,
  ReviewDto,
  ReviewImportDto,
  SeoDto,
  SocialDto,
  StoryDto,
} from './website.dto';
import { Upload, WebsiteService } from './website.service';

interface AuthedRequest extends Request {
  user: { id: string; role?: string };
}

const upload = (maxBytes: number) =>
  FileInterceptor('file', { limits: { fileSize: maxBytes, files: 1 } });

/**
 * TASK-23: Settings → Website in OPS. Owner only (Staff get 403). Every change is in the activity log.
 * A save never fails for farmers-market words; it returns `warning` for the Owner instead (D86).
 */
@ApiTags('Website')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('website')
export class WebsiteController {
  constructor(
    private readonly website: WebsiteService,
    private readonly sheet: ReviewsSheetService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Everything on the website, hidden items included' })
  view() {
    return this.website.adminView();
  }

  // ---------- sections ----------
  @Put('brand')
  brand(@Body() dto: BrandDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('brand', { ...dto }, r.user.id);
  }

  @Put('social')
  social(@Body() dto: SocialDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('social', { ...dto }, r.user.id);
  }

  @Put('band')
  band(@Body() dto: BandDto, @Req() r: AuthedRequest) {
    return this.website.saveSection(
      'band',
      {
        enabled: dto.enabled,
        speed: dto.speed,
        messages: dto.messages.map((m) => ({ ...m })),
      },
      r.user.id,
    );
  }

  @Put('story')
  story(@Body() dto: StoryDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('story', { ...dto }, r.user.id);
  }

  @Put('hero')
  hero(@Body() dto: HeroDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('hero', { ...dto }, r.user.id);
  }

  @Put('carousel')
  carousel(@Body() dto: CarouselDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('carousel', { ...dto }, r.user.id);
  }

  @Put('headings')
  headings(@Body() dto: HeadingsDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('headings', { ...dto }, r.user.id);
  }

  @Put('footer')
  footer(@Body() dto: FooterDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('footer', { ...dto }, r.user.id);
  }

  @Put('seo')
  seo(@Body() dto: SeoDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('seo', { ...dto }, r.user.id);
  }

  @Put('founders-settings')
  foundersSettings(@Body() dto: FoundersSettingsDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('founders', { ...dto }, r.user.id);
  }

  @Put('gallery-settings')
  gallerySettings(@Body() dto: GallerySettingsDto, @Req() r: AuthedRequest) {
    return this.website.saveSection('gallery', { ...dto }, r.user.id);
  }

  @Put('policies/:slug')
  policy(
    @Param('slug') slug: string,
    @Body() dto: PolicyDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.savePolicy(slug, dto, r.user.id);
  }

  // ---------- pictures ----------
  @Post('media')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload a photo (JPG, PNG or WebP; 5 MB). Returns its id.',
  })
  @UseInterceptors(upload(IMAGE_MAX_BYTES * 2))
  media(
    @UploadedFile() file: Upload | undefined,
    @Body() dto: MediaUploadDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.uploadMedia(file, r.user.id, dto.alt);
  }

  // ---------- product photos ----------
  @Get('products/:id/photos')
  @ApiOperation({ summary: 'The photos of one product, main photo first' })
  productPhotos(@Param('id', ParseUUIDPipe) id: string) {
    return this.website.productPhotos(id);
  }

  @Post('products/:id/photos')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Add a photo to a product (file, alt)' })
  @UseInterceptors(upload(IMAGE_MAX_BYTES * 2))
  addProductPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Upload | undefined,
    @Body() dto: ProductPhotoAltDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.addProductPhoto(id, file, dto.alt, r.user.id);
  }

  @Put('products/:id/photos/order')
  @ApiOperation({ summary: 'New order; the first is the main photo' })
  orderProductPhotos(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrderDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.reorderProductPhotos(id, dto.ids, r.user.id);
  }

  @Patch('product-photos/:id')
  editProductPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProductPhotoAltDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.updateProductPhoto(id, dto.alt, r.user.id);
  }

  @Delete('product-photos/:id')
  removeProductPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthedRequest,
  ) {
    return this.website.deleteProductPhoto(id, r.user.id);
  }

  // ---------- founders ----------
  @Post('founders')
  addFounder(@Body() dto: FounderDto, @Req() r: AuthedRequest) {
    return this.website.createFounder(dto, r.user.id);
  }

  @Put('founders/order')
  orderFounders(@Body() dto: OrderDto, @Req() r: AuthedRequest) {
    return this.website.reorderFounders(dto.ids, r.user.id);
  }

  @Patch('founders/:id')
  editFounder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FounderDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.updateFounder(id, dto, r.user.id);
  }

  @Delete('founders/:id')
  removeFounder(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthedRequest,
  ) {
    return this.website.deleteFounder(id, r.user.id);
  }

  // ---------- gallery ----------
  @Post('gallery')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Add a picture (file, alt, caption)' })
  @UseInterceptors(upload(IMAGE_MAX_BYTES * 2))
  addPicture(
    @UploadedFile() file: Upload | undefined,
    @Body() dto: GalleryUploadDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.addGalleryImage(
      file,
      dto.alt,
      dto.caption ?? '',
      r.user.id,
    );
  }

  @Put('gallery/order')
  orderGallery(@Body() dto: OrderDto, @Req() r: AuthedRequest) {
    return this.website.reorderGallery(dto.ids, r.user.id);
  }

  @Patch('gallery/:id')
  editPicture(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GalleryUpdateDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.updateGalleryImage(id, dto, r.user.id);
  }

  @Delete('gallery/:id')
  removePicture(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthedRequest,
  ) {
    return this.website.deleteGalleryImage(id, r.user.id);
  }

  // ---------- reviews ----------
  @Get('reviews')
  reviews() {
    return this.website.reviews();
  }

  @Get('reviews/template')
  @ApiOperation({ summary: 'Excel template for reviews' })
  async reviewTemplate() {
    return new StreamableFile(await this.sheet.template(), {
      type: XLSX_TYPE,
      disposition: 'attachment; filename="reviews-template.xlsx"',
    });
  }

  @Get('reviews/export')
  @ApiOperation({ summary: 'Every review as .xlsx' })
  async reviewExport() {
    return new StreamableFile(await this.sheet.export(), {
      type: XLSX_TYPE,
      disposition: `attachment; filename="reviews-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    });
  }

  @Post('reviews/import')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload the filled template: confirm=false is a dry run',
  })
  @UseInterceptors(upload(10 * 1024 * 1024))
  importReviews(
    @UploadedFile() file: Upload | undefined,
    @Body() dto: ReviewImportDto,
    @Req() r: AuthedRequest,
  ) {
    if (!file)
      throw new BadRequestException('Attach the filled-in template as "file"');
    return this.sheet.run(
      file,
      dto.confirm === true || dto.confirm === 'true',
      r.user.id,
    );
  }

  @Post('reviews')
  addReview(@Body() dto: ReviewDto, @Req() r: AuthedRequest) {
    return this.website.createReview(dto, r.user.id);
  }

  @Patch('reviews/:id')
  editReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.updateReview(id, dto, r.user.id);
  }

  @Delete('reviews/:id')
  removeReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: AuthedRequest,
  ) {
    return this.website.deleteReview(id, r.user.id);
  }

  // ---------- FAQs ----------
  @Post('faqs')
  addFaq(@Body() dto: FaqDto, @Req() r: AuthedRequest) {
    return this.website.createFaq(dto, r.user.id);
  }

  @Put('faqs/order')
  orderFaqs(@Body() dto: OrderDto, @Req() r: AuthedRequest) {
    return this.website.reorderFaqs(dto.ids, r.user.id);
  }

  @Patch('faqs/:id')
  editFaq(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FaqDto,
    @Req() r: AuthedRequest,
  ) {
    return this.website.updateFaq(id, dto, r.user.id);
  }

  @Delete('faqs/:id')
  removeFaq(@Param('id', ParseUUIDPipe) id: string, @Req() r: AuthedRequest) {
    return this.website.deleteFaq(id, r.user.id);
  }
}
