import { Transform, Type } from 'class-transformer';
import {
  IsDate, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, NotEquals,
} from 'class-validator';
import { PlanType, SellerStatus, StoreType, SubscriptionStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination';
import { MAX_ADJUST_DAYS } from '../../subscriptions/subscription.rules';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AdminSellersQueryDto extends PaginationQueryDto {
  @IsOptional() @IsEnum(SellerStatus)
  status?: SellerStatus;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(60)
  q?: string;
}

export class OptionalNoteDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  note?: string;
}

/** Reject and suspend need a recorded reason. */
export class RequiredNoteDto {
  @Transform(trim) @IsString() @MinLength(3) @MaxLength(500)
  note!: string;
}

export class AdjustTimeDto {
  /** Positive adds days, negative removes days. */
  @IsInt() @Min(-MAX_ADJUST_DAYS) @Max(MAX_ADJUST_DAYS) @NotEquals(0)
  days!: number;

  @Transform(trim) @IsString() @MinLength(3) @MaxLength(500)
  note!: string;
}

export class SetExpiryDto {
  @Type(() => Date) @IsDate()
  endDate!: Date;

  @Transform(trim) @IsString() @MinLength(3) @MaxLength(500)
  note!: string;
}

export class SetStatusDto {
  @IsEnum(SubscriptionStatus)
  status!: SubscriptionStatus;

  @Transform(trim) @IsString() @MinLength(3) @MaxLength(500)
  note!: string;
}

export class ActivatePlanDto {
  @IsIn([PlanType.ONE_MONTH, PlanType.SIX_MONTHS, PlanType.TWELVE_MONTHS])
  planType!: 'ONE_MONTH' | 'SIX_MONTHS' | 'TWELVE_MONTHS';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  note?: string;
}

export class CreateNoteDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(2000)
  body!: string;
}

export class SetStoreTypeDto {
  @IsEnum(StoreType)
  storeType!: StoreType;

  /** Lower numbers appear first among featured stores. */
  @IsOptional() @IsInt() @Min(0) @Max(9999)
  featuredOrder?: number;
}
