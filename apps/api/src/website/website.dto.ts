import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import {
  CAROUSEL_PICK_MAX,
  HERO_IMAGES_MAX,
  PERSON_PHOTOS_MAX,
  STORY_IMAGES_MAX,
} from './content';

/** TASK-23: Owner-only website content. An empty string clears a field (the website hides it). */
const URL_OR_EMPTY = /^(https:\/\/[^\s]+)?$/;
const URL_MSG = 'must be a full link starting with https://';

/** A picture inside a section: uploaded first (POST /website/media), then named here. */
export class PictureDto {
  @ApiProperty() @IsUUID() id!: string;
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Alt text is required for every picture' })
  @MaxLength(200)
  alt!: string;

  @ApiProperty() @IsString() @MaxLength(200) caption!: string;
}

export class BrandDto {
  @ApiProperty() @IsString() @MaxLength(80) displayName!: string;

  @ApiPropertyOptional({ description: 'The line under the logo in the footer' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  tagline?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  @ValidateIf((o: BrandDto) => o.email !== '' && !o.email.startsWith('['))
  @IsEmail({}, { message: 'Email must look like name@example.com' })
  email!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(40)
  @Matches(/^(\[.*\]|[0-9+()\-\s]*)$/, {
    message: 'Phone may contain digits, spaces, +, - and brackets',
  })
  phone!: string;

  @ApiProperty({ description: 'Digits only, with the country code (91…)' })
  @IsString()
  @Matches(/^(\d{10,15})?$/, {
    message:
      'WhatsApp number: digits only, with the country code, like 919876543210',
  })
  whatsapp!: string;

  @ApiProperty() @IsString() @MaxLength(400) address!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(500)
  @Matches(URL_OR_EMPTY, { message: `Map link ${URL_MSG}` })
  mapUrl!: string;
}

export class SocialDto {
  @ApiProperty({ description: 'A link or a handle (@name)' })
  @IsString()
  @MaxLength(300)
  instagram!: string;

  @ApiProperty() @IsString() @MaxLength(300) facebook!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(500)
  @Matches(URL_OR_EMPTY, { message: `Google reviews link ${URL_MSG}` })
  googleReviews!: string;

  @ApiProperty() @IsString() @MaxLength(300) youtube!: string;
}

export class BandMessageDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'A message cannot be empty' })
  @MaxLength(80, { message: 'A message can have at most 80 characters' })
  text!: string;

  @ApiProperty() @IsBoolean() visible!: boolean;
}

export class BandDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enabled?: boolean;

  @ApiProperty({ enum: ['slow', 'normal', 'fast'] })
  @IsIn(['slow', 'normal', 'fast'])
  speed!: 'slow' | 'normal' | 'fast';

  @ApiProperty({ type: [BandMessageDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Keep at least 1 message' })
  @ArrayMaxSize(8, { message: 'At most 8 messages' })
  @ValidateNested({ each: true })
  @Type(() => BandMessageDto)
  messages!: BandMessageDto[];
}

export class StoryDto {
  @ApiProperty() @IsString() @MaxLength(80) title!: string;
  @ApiProperty() @IsString() @MaxLength(200) intro!: string;
  @ApiProperty({
    description: 'Paragraphs, **bold**, *italic*, [link](https://…)',
  })
  @IsString()
  @MaxLength(8000)
  story!: string;

  @ApiProperty() @IsString() @MaxLength(4000) howWeMake!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  storyHeading?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  makeHeading?: string;

  @ApiPropertyOptional({ type: [PictureDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(STORY_IMAGES_MAX, {
    message: `At most ${STORY_IMAGES_MAX} pictures`,
  })
  @ValidateNested({ each: true })
  @Type(() => PictureDto)
  pictures?: PictureDto[];
}

/** Where a button goes: a page of the website, or a full link. */
const LINK = /^(\/(?!\/)[^\s]*|https:\/\/[^\s]+)$/;
const LINK_MSG =
  'must be a page of the website (like /shop) or a full link starting with https://';

export class HeroDto {
  @ApiProperty() @IsString() @MaxLength(40) label!: string;

  @ApiProperty({ description: 'Up to 3 lines' })
  @IsString()
  @Matches(/\S/, { message: 'The headline cannot be empty' })
  @MaxLength(90)
  headline!: string;

  @ApiProperty() @IsString() @MaxLength(240) text!: string;
  @ApiProperty() @IsString() @MaxLength(24) button1!: string;
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  @Matches(LINK, { message: `Button 1 ${LINK_MSG}` })
  link1!: string;

  @ApiProperty() @IsString() @MaxLength(24) button2!: string;
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  @Matches(LINK, { message: `Button 2 ${LINK_MSG}` })
  link2!: string;

  @ApiProperty({ type: [PictureDto] })
  @IsArray()
  @ArrayMaxSize(HERO_IMAGES_MAX, {
    message: `At most ${HERO_IMAGES_MAX} pictures`,
  })
  @ValidateNested({ each: true })
  @Type(() => PictureDto)
  images!: PictureDto[];

  @ApiProperty({ description: 'A product id; empty: automatic' })
  @IsString()
  @MaxLength(60)
  productId!: string;

  @ApiProperty() @IsString() @MaxLength(40) storyLabel!: string;
  @ApiProperty() @IsString() @MaxLength(60) storyTitle!: string;
  @ApiProperty() @IsString() @MaxLength(40) storyLink!: string;
  @ApiProperty() @IsString() @MaxLength(60) featureTitle!: string;
  @ApiProperty() @IsString() @MaxLength(90) featureText!: string;
}

export class CarouselDto {
  @ApiProperty() @IsBoolean() enabled!: boolean;
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'The title cannot be empty' })
  @MaxLength(60)
  title!: string;

  @ApiProperty({ enum: ['auto', 'newest', 'featured'] })
  @IsIn(['auto', 'newest', 'featured'])
  pick!: 'auto' | 'newest' | 'featured';

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(CAROUSEL_PICK_MAX, {
    message: `Pick at most ${CAROUSEL_PICK_MAX} products`,
  })
  @IsUUID(undefined, { each: true })
  productIds!: string[];

  @ApiProperty({ enum: ['slow', 'normal', 'fast'] })
  @IsIn(['slow', 'normal', 'fast'])
  speed!: 'slow' | 'normal' | 'fast';
}

export class HeadingsDto {
  @ApiProperty() @IsString() @MaxLength(60) categories!: string;
  @ApiProperty() @IsString() @MaxLength(60) freshLabel!: string;
  @ApiProperty() @IsString() @MaxLength(60) fresh!: string;
  @ApiProperty() @IsString() @MaxLength(60) reviews!: string;
  @ApiProperty() @IsString() @MaxLength(60) gallery!: string;
}

export class TrustDto {
  @ApiProperty() @IsString() @MaxLength(40) title!: string;
  @ApiProperty() @IsString() @MaxLength(90) text!: string;
}

export class FooterDto {
  @ApiProperty({ type: [TrustDto] })
  @IsArray()
  @ArrayMinSize(4, { message: 'There are 4 boxes' })
  @ArrayMaxSize(4, { message: 'There are 4 boxes' })
  @ValidateNested({ each: true })
  @Type(() => TrustDto)
  trust!: TrustDto[];

  @ApiProperty() @IsString() @MaxLength(120) note!: string;
}

export class SeoDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'The page title cannot be empty' })
  @MaxLength(70)
  title!: string;

  @ApiProperty() @IsString() @MaxLength(170) description!: string;

  @ApiPropertyOptional({ type: PictureDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PictureDto)
  image?: PictureDto | null;
}

export class ProductPhotoAltDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Alt text is required' })
  @MaxLength(200)
  alt!: string;
}

export class FoundersSettingsDto {
  @ApiProperty({ description: 'Empty: automatic heading' })
  @IsString()
  @MaxLength(60)
  heading!: string;
}

export class GallerySettingsDto {
  @ApiProperty() @IsBoolean() onStory!: boolean;
  @ApiProperty() @IsBoolean() onHome!: boolean;
}

export class PolicyDto {
  @ApiProperty() @IsString() @MaxLength(80) title!: string;
  @ApiProperty() @IsString() @MaxLength(20000) body!: string;
  @ApiPropertyOptional({ example: '2026-12-04' })
  @IsOptional()
  @ValidateIf((o: PolicyDto) => o.updatedOn !== null)
  @IsDateString({}, { message: 'Last updated must be a date' })
  updatedOn?: string | null;
}

export class FounderDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Name is required' })
  @MaxLength(80)
  name!: string;
  @ApiProperty({ example: 'Founder' }) @IsString() @MaxLength(60) role!: string;
  @ApiProperty({ description: '80–150 words suggested' })
  @IsString()
  @MaxLength(1500)
  bio!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  quote?: string;
  @ApiPropertyOptional({ description: 'A MediaAsset id, or null for no photo' })
  @IsOptional()
  @ValidateIf((o: FounderDto) => o.photoId !== null)
  @IsUUID()
  photoId?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Up to 3 more photos' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PERSON_PHOTOS_MAX, {
    message: `At most ${PERSON_PHOTOS_MAX} more photos`,
  })
  @IsUUID(undefined, { each: true })
  morePhotoIds?: string[];

  @ApiProperty() @IsBoolean() visible!: boolean;
}

export class GalleryUpdateDto {
  @ApiProperty() @IsString() @MaxLength(200) caption!: string;
  @ApiProperty({
    description: 'Describes the picture for people who cannot see it',
  })
  @IsString()
  @Matches(/\S/, { message: 'Alt text is required' })
  @MaxLength(200)
  alt!: string;

  @ApiProperty() @IsBoolean() visible!: boolean;
}

/** Multipart fields of a gallery upload (the file is "file"). */
export class GalleryUploadDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  caption?: string;
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Alt text is required' })
  @MaxLength(200)
  alt!: string;
}

export const REVIEW_SOURCES = [
  'Direct',
  'Google',
  'Instagram',
  'Facebook',
  'Market',
] as const;

export class ReviewDto {
  @ApiProperty({ description: 'As shown: a first name or initials' })
  @IsString()
  @Matches(/\S/, { message: 'Name is required' })
  @MaxLength(60)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((o: ReviewDto) => o.productId !== null)
  @IsUUID()
  productId?: string | null;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Stars must be 1 to 5' })
  @Max(5, { message: 'Stars must be 1 to 5' })
  stars!: number;

  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Review text is required' })
  @MaxLength(600, { message: 'Review text can have at most 600 characters' })
  text!: string;

  @ApiProperty({ example: '2026-11-20' })
  @IsDateString({}, { message: 'Date must be a date' })
  reviewedOn!: string;

  @ApiProperty({ enum: REVIEW_SOURCES }) @IsIn(REVIEW_SOURCES) source!: string;
  @ApiProperty() @IsBoolean() visible!: boolean;
  @ApiProperty() @IsBoolean() featured!: boolean;
}

export class FaqDto {
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Question is required' })
  @MaxLength(200)
  question!: string;
  @ApiProperty()
  @IsString()
  @Matches(/\S/, { message: 'Answer is required' })
  @MaxLength(2000)
  answer!: string;
  @ApiProperty() @IsBoolean() visible!: boolean;
}

export class OrderDto {
  @ApiProperty({
    type: [String],
    description: 'Every id of the list, in the new order',
  })
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
}

export class ReviewImportDto {
  @ApiPropertyOptional({
    description: '"true" imports; anything else is a dry run',
  })
  @IsOptional()
  confirm?: string | boolean;
}

export class PublicReviewsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
}

export class MediaUploadDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) alt?: string;
}
