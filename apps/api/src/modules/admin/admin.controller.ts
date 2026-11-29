import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/pagination';
import { SHOP_CHANGED } from '../cache/cache.service';
import { InvalidateCache } from '../cache/invalidate-cache';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { AdminDirectoryService } from './admin-directory.service';
import { AdminSellersService } from './admin-sellers.service';
import {
  ActivatePlanDto, AdjustTimeDto, AdminSellersQueryDto, CreateNoteDto, OptionalNoteDto, RequiredNoteDto,
  SetExpiryDto, SetStatusDto, SetStoreTypeDto,
} from './dto/admin.dto';
import { AdminSubscriptionsQueryDto, AdminUsersQueryDto, SetUserStatusDto } from './dto/directory.dto';

/** Every route in this controller is ADMIN-only (enforced by RolesGuard on the whole class). */
@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller({ path: 'admin', version: '1' })
export class AdminController {
  constructor(
    private readonly sellers: AdminSellersService,
    private readonly subscriptions: SubscriptionsService,
    private readonly directory: AdminDirectoryService,
  ) {}

  @Get('sellers')
  list(@Query() query: AdminSellersQueryDto) {
    return this.sellers.list(query);
  }

  @Get('sellers/:id')
  detail(@Param('id') id: string) {
    return this.sellers.detail(id);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/approve')
  approve(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: OptionalNoteDto) {
    return this.sellers.transition(a.id, id, 'approve', dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/reject')
  reject(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: RequiredNoteDto) {
    return this.sellers.transition(a.id, id, 'reject', dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/suspend')
  suspend(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: RequiredNoteDto) {
    return this.sellers.transition(a.id, id, 'suspend', dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/reactivate')
  reactivate(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: OptionalNoteDto) {
    return this.sellers.transition(a.id, id, 'reactivate', dto.note);
  }

  @Post('sellers/:id/notes')
  addNote(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: CreateNoteDto) {
    return this.sellers.addNote(a.id, id, dto.body);
  }

  @Get('sellers/:id/subscription/history')
  history(@Param('id') id: string, @Query() q: PaginationQueryDto) {
    return this.subscriptions.history(id, q.page, q.limit);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/subscription/adjust-time')
  adjustTime(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: AdjustTimeDto) {
    return this.subscriptions.adjustTime(a.id, id, dto.days, dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/subscription/set-expiry')
  setExpiry(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: SetExpiryDto) {
    return this.subscriptions.setExpiry(a.id, id, dto.endDate, dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/subscription/set-status')
  setStatus(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: SetStatusDto) {
    return this.subscriptions.setStatus(a.id, id, dto.status, dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200) @Post('sellers/:id/subscription/activate-plan')
  activatePlan(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: ActivatePlanDto) {
    return this.subscriptions.activatePlan(a.id, id, dto.planType, dto.note);
  }

  @InvalidateCache(...SHOP_CHANGED)
  @Patch('shops/:id/store-type')
  setStoreType(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: SetStoreTypeDto) {
    return this.sellers.setStoreType(a.id, id, dto);
  }

  @Get('users')
  users(@Query() q: AdminUsersQueryDto) {
    return this.directory.listUsers(q);
  }

  // A suspended account hides the owner's store, so public caches are cleared.
  @InvalidateCache(...SHOP_CHANGED)
  @HttpCode(200)
  @Patch('users/:id/status')
  setUserStatus(@CurrentUser() a: AuthUser, @Param('id') id: string, @Body() dto: SetUserStatusDto) {
    return this.directory.setUserStatus(a.id, id, dto.status);
  }

  @Get('subscriptions')
  subscriptionList(@Query() q: AdminSubscriptionsQueryDto) {
    return this.directory.listSubscriptions(q);
  }
}
