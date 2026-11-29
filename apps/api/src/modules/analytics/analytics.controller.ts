import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AnalyticsService } from './analytics.service';
import { TrackEventDto } from './dto/analytics.dto';

@ApiTags('analytics')
@Controller({ version: '1' })
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /** Anonymous, rate limited per IP. Always 204 for valid input, whether or not the event was recorded. */
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @HttpCode(204)
  @Post('analytics/events')
  async track(@Body() dto: TrackEventDto): Promise<void> {
    await this.analytics.track(dto);
  }
}

@ApiTags('admin-analytics')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller({ path: 'admin', version: '1' })
export class AdminStatsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  overview() {
    return this.analytics.platformOverview();
  }

  @Get('growth')
  growth() {
    return this.analytics.platformGrowth(12);
  }
}
