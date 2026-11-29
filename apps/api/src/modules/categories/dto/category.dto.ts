import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class CreateCategoryDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(40)
  name!: string;

  /** URL handle, latin only. Optional for latin names; required for Persian names. */
  @IsOptional() @Transform(trim) @Matches(SLUG, { message: 'slug must be lowercase latin words separated by hyphens' }) @MaxLength(40)
  slug?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class UpdateCategoryDto {
  @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(40)
  name?: string;

  @IsOptional() @Transform(trim) @Matches(SLUG, { message: 'slug must be lowercase latin words separated by hyphens' }) @MaxLength(40)
  slug?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class ReorderCategoriesDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(200) @ArrayUnique() @IsString({ each: true })
  ids!: string[];
}
