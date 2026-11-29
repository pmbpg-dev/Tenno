import { Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateShopDto } from './dto/create-shop.dto';
import { ListShopsQueryDto } from './dto/list-shops-query.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { SHOP_CHANGED } from '../cache/cache.service';
import { InvalidateCache } from '../cache/invalidate-cache';
import { imageUploadOptions, requireFile } from '../uploads/upload.constants';
import { ShopsService } from './shops.service';

@ApiTags('shops')
@Controller({ path: 'shops', version: '1' })
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  @Public()
  @Get()
  list(@Query() query: ListShopsQueryDto) {
    return this.shops.listPublic(query);
  }

  @Public()
  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.shops.getPublicBySlug(slug);
  }
}

/** There is no :shopId in any seller route. The shop is always resolved from the authenticated user. */
@ApiTags('seller-shop')
@ApiBearerAuth()
@Roles(Role.SELLER)
@Controller({ path: 'seller/shop', version: '1' })
export class SellerShopController {
  constructor(private readonly shops: ShopsService) {}

  @InvalidateCache(...SHOP_CHANGED)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateShopDto) {
    return this.shops.createForSeller(user.id, dto);
  }

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.shops.getMine(user.id);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateShopDto) {
    return this.shops.updateMine(user.id, dto);
  }

  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @InvalidateCache(...SHOP_CHANGED)
  @Post('profile-image')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions))
  profileImage(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.shops.setImage(user.id, 'PROFILE', requireFile(file));
  }

  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @InvalidateCache(...SHOP_CHANGED)
  @Post('cover-image')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions))
  coverImage(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.shops.setImage(user.id, 'COVER', requireFile(file));
  }
}
