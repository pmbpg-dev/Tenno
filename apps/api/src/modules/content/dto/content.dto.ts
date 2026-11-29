import { Transform } from 'class-transformer';
import {
  ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength,
} from 'class-validator';
import { BannerType } from '@prisma/client';
import { SAFE_LINK_REGEX } from '../link-rules';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LINK = { message: 'linkUrl must be a path on this site (starting with /) or an https URL' };

export class CreateBannerDto {
  @IsEnum(BannerType)
  type!: BannerType;

  @Transform(trim) @IsString() @MinLength(1) @MaxLength(80)
  title!: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  description?: string;

  /** URL returned by POST /admin/uploads/banner. Any other URL is refused. */
  @IsString() @MaxLength(500)
  imageUrl!: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(30)
  ctaLabel?: string;

  @IsOptional() @Matches(SAFE_LINK_REGEX, LINK) @MaxLength(500)
  linkUrl?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class UpdateBannerDto {
  @IsOptional() @IsEnum(BannerType)
  type?: BannerType;
  @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(80)
  title?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  description?: string;
  @IsOptional() @IsString() @MaxLength(500)
  imageUrl?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(30)
  ctaLabel?: string;
  @IsOptional() @Matches(SAFE_LINK_REGEX, LINK) @MaxLength(500)
  linkUrl?: string;
  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class CreateCollectionDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(60)
  title!: string;

  @IsOptional() @Transform(trim) @Matches(SLUG, { message: 'slug must be lowercase latin words separated by hyphens' }) @MaxLength(40)
  slug?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  description?: string;

  @IsOptional() @IsString() @MaxLength(500)
  imageUrl?: string;

  /** The category this collection leads to (shoppers land on that category's search). */
  @IsOptional() @IsString() @MaxLength(40)
  categoryId?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class UpdateCollectionDto {
  @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(60)
  title?: string;
  @IsOptional() @Transform(trim) @Matches(SLUG) @MaxLength(40)
  slug?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  description?: string;
  @IsOptional() @IsString() @MaxLength(500)
  imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(40)
  categoryId?: string;
  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class ReorderDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(200) @ArrayUnique() @IsString({ each: true })
  ids!: string[];
}

export class PublicBannersQueryDto {
  @IsOptional() @IsEnum(BannerType)
  type?: BannerType;
}

export class UploadKindParam {
  @IsIn(['banner', 'collection'])
  kind!: 'banner' | 'collection';
}
