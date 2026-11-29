import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AnalyticsService } from '../analytics/analytics.service';
import { SellerAnalyticsQueryDto } from '../analytics/dto/analytics.dto';
import { SellerDashboardService } from './seller-dashboard.service';

/** No id appears in any of these routes: a seller can only ever read their own numbers. */
@ApiTags('seller-dashboard')
@ApiBearerAuth()
@Roles(Role.SELLER)
@Controller({ path: 'seller', version: '1' })
export class SellerDashboardController {
  constructor(
    private readonly dashboard: SellerDashboardService,
    private readonly analytics: AnalyticsService,
  ) {}

  @Get('dashboard')
  overview(@CurrentUser() u: AuthUser) {
    return this.dashboard.overview(u.id);
  }

  @Get('analytics')
  report(@CurrentUser() u: AuthUser, @Query() q: SellerAnalyticsQueryDto) {
    return this.analytics.sellerReport(u.id, q.days);
  }
}
