import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { ReportReason, ReportStatus, ReportTargetType } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateReportDto {
  @IsEnum(ReportTargetType)
  targetType!: ReportTargetType;

  @IsString() @MinLength(1) @MaxLength(40)
  targetId!: string;

  @IsEnum(ReportReason)
  reason!: ReportReason;

  /** Required (at least 5 characters) when the reason is OTHER. */
  @ValidateIf((o: CreateReportDto) => o.reason === ReportReason.OTHER || o.details !== undefined)
  @Transform(trim) @IsString() @MinLength(5) @MaxLength(1000)
  details?: string;
}

export class ReportsQueryDto extends PaginationQueryDto {
  @IsOptional() @IsEnum(ReportStatus)
  status?: ReportStatus;

  @IsOptional() @IsEnum(ReportTargetType)
  targetType?: ReportTargetType;
}

export class UpdateReportDto {
  @IsIn([ReportStatus.IN_REVIEW, ReportStatus.RESOLVED, ReportStatus.DISMISSED])
  status!: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000)
  resolution?: string;
}
