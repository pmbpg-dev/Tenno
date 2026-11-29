import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateShopDto } from './create-shop.dto';

/**
 * Deliberately has no username, status, storeType, featuredOrder or ownerId:
 * with forbidNonWhitelisted, sending any of them is a 400. Sellers can never promote themselves.
 */
export class UpdateShopDto extends PartialType(OmitType(CreateShopDto, ['username'] as const)) {}
