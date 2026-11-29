import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max,
  MaxLength, Min, MinLength, NotEquals, ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination';
import { MAX_VARIANT_QUANTITY, MAX_VARIANTS_PER_PRODUCT } from '../products.constants';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export class VariantInputDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(20)
  size!: string;

  @Transform(trim) @IsString() @MinLength(1) @MaxLength(30)
  color!: string;

  @IsInt() @Min(0) @Max(MAX_VARIANT_QUANTITY)
  quantity!: number;
}

export class CreateProductDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000)
  description?: string;

  @IsString() @MinLength(1) @MaxLength(40)
  categoryId!: string;

  /** Defaults to true. Inactive products do not count toward the plan's product limit. */
  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsOptional() @IsArray() @ArrayMaxSize(MAX_VARIANTS_PER_PRODUCT) @ValidateNested({ each: true }) @Type(() => VariantInputDto)
  variants?: VariantInputDto[];
}

export class UpdateProductDto {
  @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(2000)
  description?: string;

  @IsOptional() @IsString() @MinLength(1) @MaxLength(40)
  categoryId?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class UpdateVariantDto {
  @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(20)
  size?: string;

  @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(30)
  color?: string;

  @IsOptional() @IsInt() @Min(0) @Max(MAX_VARIANT_QUANTITY)
  quantity?: number;
}

export class AdjustStockDto {
  /** Positive adds stock, negative removes. Applied atomically; it can never take stock below zero. */
  @IsInt() @Min(-MAX_VARIANT_QUANTITY) @Max(MAX_VARIANT_QUANTITY) @NotEquals(0)
  delta!: number;
}

export class ReorderImagesDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true })
  imageIds!: string[];
}

export class MyProductsQueryDto extends PaginationQueryDto {
  @IsOptional() @Transform(toBool) @IsBoolean()
  isActive?: boolean;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(60)
  q?: string;
}

export class PublicProductsQueryDto extends PaginationQueryDto {
  @IsOptional() @Matches(/^[a-z0-9-]{1,60}$/, { message: 'categorySlug is invalid' })
  categorySlug?: string;
}
