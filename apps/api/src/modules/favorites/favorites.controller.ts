import { Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/pagination';
import { StatusQueryDto } from './dto/library.dto';
import { FavoritesService } from './favorites.service';

/** The user always comes from the token. There is no userId anywhere in these routes. */
@ApiTags('favorites')
@ApiBearerAuth()
@Roles(Role.CUSTOMER)
@Controller({ path: 'favorites/products', version: '1' })
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: PaginationQueryDto) {
    return this.favorites.list(u.id, q);
  }

  @Get('status')
  status(@CurrentUser() u: AuthUser, @Query() q: StatusQueryDto) {
    return this.favorites.status(u.id, q.ids);
  }

  @HttpCode(200)
  @Post(':productId')
  add(@CurrentUser() u: AuthUser, @Param('productId') productId: string) {
    return this.favorites.add(u.id, productId);
  }

  @HttpCode(204)
  @Delete(':productId')
  remove(@CurrentUser() u: AuthUser, @Param('productId') productId: string) {
    return this.favorites.remove(u.id, productId);
  }
}
