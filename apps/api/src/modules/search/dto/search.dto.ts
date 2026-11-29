import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination';

const emptyToUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

export class SearchQueryDto extends PaginationQueryDto {
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MinLength(2) @MaxLength(60)
  q?: string;

  @IsOptional() @IsIn(['products', 'shops'])
  type: 'products' | 'shops' = 'products';

  @IsOptional() @Matches(/^[a-z0-9-]{1,60}$/, { message: 'categorySlug is invalid' })
  categorySlug?: string;

  /** relevance = discovery ranking (premium, featured, then newest), never hiding normal stores. */
  @IsOptional() @IsIn(['relevance', 'newest', 'name'])
  sort: 'relevance' | 'newest' | 'name' = 'relevance';
}

export class SuggestQueryDto {
  @Transform(emptyToUndefined) @IsString() @MinLength(2) @MaxLength(40)
  q!: string;
}
