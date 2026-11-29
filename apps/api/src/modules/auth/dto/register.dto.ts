import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Role } from '@prisma/client';
import { IRAN_MOBILE_REGEX, normalizePhone } from '../../../common/utils/phone';

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @Transform(({ value }) => (typeof value === 'string' ? normalizePhone(value) : value))
  @Matches(IRAN_MOBILE_REGEX, { message: 'phone must be a valid Iranian mobile number (09XXXXXXXXX)' })
  phone!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() !== '' ? value.trim().toLowerCase() : undefined))
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  /** Only CUSTOMER and SELLER can self-register. ADMIN accounts are created by seed/CLI only. */
  @IsIn([Role.CUSTOMER, Role.SELLER])
  role!: 'CUSTOMER' | 'SELLER';
}
