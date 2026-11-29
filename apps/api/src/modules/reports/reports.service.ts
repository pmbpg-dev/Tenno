import { Injectable, Logger } from '@nestjs/common';
import { Prisma, ReportStatus, ReportTargetType } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { publicProductWhere, publicShopWhere } from '../shops/visibility';
import { CreateReportDto, ReportsQueryDto, UpdateReportDto } from './dto/report.dto';
import { statusesThatCanMoveTo } from './report-status.rules';

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Only publicly visible stores/products can be reported (a customer cannot see anything else). One open report per
   * person per target: enforced by a partial unique index in the database, so double-clicks and parallel requests
   * cannot create duplicates.
   */
  async create(reporterId: string, dto: CreateReportDto): Promise<{ received: true }> {
    const now = new Date();
    const exists =
      dto.targetType === ReportTargetType.SHOP
        ? await this.prisma.shop.findFirst({ where: { AND: [{ id: dto.targetId }, publicShopWhere(now)] }, select: { id: true } })
        : await this.prisma.product.findFirst({ where: { AND: [{ id: dto.targetId }, publicProductWhere(now)] }, select: { id: true } });
    if (!exists) throw new AppException(404, 'TARGET_NOT_FOUND', 'The reported item was not found');

    try {
      await this.prisma.report.create({
        data: { reporterId, targetType: dto.targetType, targetId: dto.targetId, reason: dto.reason, details: dto.details },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppException(409, 'ALREADY_REPORTED', 'You have already reported this and it is still being reviewed');
      }
      throw err;
    }
    return { received: true };
  }

  // ───────── Admin ─────────

  async list(query: ReportsQueryDto) {
    const where: Prisma.ReportWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: skipOf(query), take: query.limit,
        select: {
          id: true, targetType: true, targetId: true, reason: true, details: true, status: true, resolution: true,
          createdAt: true, updatedAt: true, reporter: { select: { id: true, name: true, phone: true } },
        },
      }),
      this.prisma.report.count({ where }),
    ]);

    // Resolve what each report is about, in two batched queries (no N+1).
    const shopIds = rows.filter((r) => r.targetType === 'SHOP').map((r) => r.targetId);
    const productIds = rows.filter((r) => r.targetType === 'PRODUCT').map((r) => r.targetId);
    const [shops, products] = await Promise.all([
      this.prisma.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, shopName: true, slug: true } }),
      this.prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, slug: true, shop: { select: { slug: true, shopName: true } } } }),
    ]);

    const data = rows.map((r) => {
      const shop = r.targetType === 'SHOP' ? shops.find((s) => s.id === r.targetId) : undefined;
      const product = r.targetType === 'PRODUCT' ? products.find((p) => p.id === r.targetId) : undefined;
      return {
        ...r,
        // null when the item has been deleted since the report was filed
        target: shop
          ? { label: shop.shopName, shopSlug: shop.slug, productSlug: null }
          : product ? { label: `${product.name} (${product.shop.shopName})`, shopSlug: product.shop.slug, productSlug: product.slug } : null,
      };
    });
    return paginate(data, total, query);
  }

  /** Compare-and-set: the update only applies if the report is still in a status that may move to the new one. */
  async update(adminId: string, id: string, dto: UpdateReportDto) {
    const target = dto.status as ReportStatus;
    const changed = await this.prisma.report.updateMany({
      where: { id, status: { in: statusesThatCanMoveTo(target) } },
      data: { status: target, resolution: dto.resolution, reviewedById: adminId },
    });
    if (changed.count !== 1) {
      const current = await this.prisma.report.findUnique({ where: { id }, select: { status: true } });
      if (!current) throw new AppException(404, 'REPORT_NOT_FOUND', 'Report not found');
      throw new AppException(409, 'INVALID_STATE_TRANSITION', `A ${current.status} report cannot become ${target}`, { current: current.status });
    }
    this.logger.log(`admin=${adminId} report=${id} -> ${target}`);
    return this.prisma.report.findUniqueOrThrow({ where: { id }, select: { id: true, status: true, resolution: true, updatedAt: true } });
  }
}
