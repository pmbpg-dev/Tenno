import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';

/** ?ids=a,b,c  (max 50). Used by grids to paint the "saved" heart for a whole page in one request. */
export class StatusQueryDto {
  @Transform(({ value }) => (typeof value === 'string' ? [...new Set(value.split(',').map((s) => s.trim()).filter(Boolean))] : value))
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(40, { each: true })
  ids!: string[];
}
