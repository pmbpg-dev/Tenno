import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Role, UserStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AdminUsersQueryDto extends PaginationQueryDto {
  @IsOptional() @IsEnum(Role)
  role?: Role;

  @IsOptional() @IsEnum(UserStatus)
  status?: UserStatus;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(60)
  q?: string;
}

export class SetUserStatusDto {
  @IsIn([UserStatus.ACTIVE, UserStatus.SUSPENDED])
  status!: 'ACTIVE' | 'SUSPENDED';
}

export const SUBSCRIPTION_VIEWS = ['all', 'active', 'expiring', 'expired', 'suspended', 'notStarted'] as const;

export class AdminSubscriptionsQueryDto extends PaginationQueryDto {
  /** expiring = ends within 7 days */
  @IsOptional() @IsIn(SUBSCRIPTION_VIEWS)
  view: (typeof SUBSCRIPTION_VIEWS)[number] = 'all';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(60)
  q?: string;
}
