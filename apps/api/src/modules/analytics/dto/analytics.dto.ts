import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AnalyticsEventType } from '@prisma/client';

/** The only events a visitor's browser may report. */
export const TRACKABLE_EVENTS = [
  AnalyticsEventType.STORE_VIEW,
  AnalyticsEventType.PRODUCT_VIEW,
  AnalyticsEventType.MAP_CLICK,
  AnalyticsEventType.PHONE_CLICK,
  AnalyticsEventType.INSTAGRAM_CLICK,
  AnalyticsEventType.TELEGRAM_CLICK,
  AnalyticsEventType.WHATSAPP_CLICK,
] as const;

export class TrackEventDto {
  @IsIn(TRACKABLE_EVENTS)
  type!: (typeof TRACKABLE_EVENTS)[number];

  /** Public store handle. No user id is accepted or stored, so analytics never identify a customer. */
  @Matches(/^[a-z0-9_]{3,30}$/)
  shopSlug!: string;

  @IsOptional() @IsString() @MaxLength(40)
  productId?: string;
}

export class SellerAnalyticsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @IsIn([7, 30, 90])
  days: number = 30;
}
