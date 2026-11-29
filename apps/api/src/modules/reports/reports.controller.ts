import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateReportDto, ReportsQueryDto, UpdateReportDto } from './dto/report.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Roles(Role.CUSTOMER)
@Controller({ path: 'reports', version: '1' })
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Throttle({ default: { limit: 10, ttl: 3_600_000 } }) // 10 reports per hour per client
  @HttpCode(201)
  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateReportDto) {
    return this.reports.create(u.id, dto);
  }
}

@ApiTags('admin-reports')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller({ path: 'admin/reports', version: '1' })
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  list(@Query() q: ReportsQueryDto) {
    return this.reports.list(q);
  }

  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: UpdateReportDto) {
    return this.reports.update(u.id, id, dto);
  }
}
