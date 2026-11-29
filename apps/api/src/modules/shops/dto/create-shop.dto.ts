import { Transform } from 'class-transformer';
import {
  IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { normalizePhone } from '../../../common/utils/phone';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const phoneTransform = ({ value }: { value: unknown }) => (typeof value === 'string' ? normalizePhone(value) : value);

/** On update, optional fields may be sent as null to clear them (see ShopsService.updateMine). */
export class CreateShopDto {
  /** Permanent public handle: used in the URL, so it cannot be changed later. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[a-z0-9_]{3,30}$/, { message: 'username must be 3-30 characters: a-z, 0-9 and underscore' })
  username!: string;

  @Transform(trim) @IsString() @MinLength(2) @MaxLength(80)
  shopName!: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000)
  description?: string;

  @Transform(trim) @IsString() @MinLength(5) @MaxLength(300)
  address!: string;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(-90) @Max(90)
  latitude?: number;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(-180) @Max(180)
  longitude?: number;

  /** Mobile (09XXXXXXXXX) or landline with area code (0862XXXXXXX). */
  @Transform(phoneTransform)
  @Matches(/^0\d{10}$/, { message: 'phone must be 11 digits starting with 0' })
  phone!: string;

  @IsOptional()
  @Matches(/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._\/-]{1,100}$/, { message: 'instagramUrl must be an instagram.com link' })
  instagramUrl?: string;

  @IsOptional()
  @Matches(/^https:\/\/t\.me\/[A-Za-z0-9_\/-]{1,100}$/, { message: 'telegramUrl must be a t.me link' })
  telegramUrl?: string;

  @IsOptional() @Transform(phoneTransform)
  @Matches(/^09\d{9}$/, { message: 'whatsappNumber must be a valid mobile number' })
  whatsappNumber?: string;

  /** e.g. { "sat": "09:00-21:00", "fri": "closed" } — shape is checked in the service. */
  @IsOptional() @IsObject()
  workingHours?: Record<string, string>;
}
