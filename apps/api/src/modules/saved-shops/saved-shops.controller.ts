import { Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/pagination';
import { StatusQueryDto } from '../favorites/dto/library.dto';
import { SavedShopsService } from './saved-shops.service';

@ApiTags('saved-shops')
@ApiBearerAuth()
@Roles(Role.CUSTOMER)
@Controller({ path: 'saved-shops', version: '1' })
export class SavedShopsController {
  constructor(private readonly saved: SavedShopsService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: PaginationQueryDto) {
    return this.saved.list(u.id, q);
  }

  @Get('status')
  status(@CurrentUser() u: AuthUser, @Query() q: StatusQueryDto) {
    return this.saved.status(u.id, q.ids);
  }

  @HttpCode(200)
  @Post(':shopId')
  add(@CurrentUser() u: AuthUser, @Param('shopId') shopId: string) {
    return this.saved.add(u.id, shopId);
  }

  @HttpCode(204)
  @Delete(':shopId')
  remove(@CurrentUser() u: AuthUser, @Param('shopId') shopId: string) {
    return this.saved.remove(u.id, shopId);
  }
}
