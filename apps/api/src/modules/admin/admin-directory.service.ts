import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Role, SubscriptionStatus, UserStatus } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { DAY_MS, effectiveStatus, remainingDays } from '../subscriptions/subscription.rules';
import { AdminSubscriptionsQueryDto, AdminUsersQueryDto } from './dto/directory.dto';

const EXPIRING_WINDOW_DAYS = 7;
const LIVE = [SubscriptionStatus.TRIAL, SubscriptionStatus.ACTIVE];

@Injectable()
export class AdminDirectoryService {
  private readonly logger = new Logger(AdminDirectoryService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listUsers(query: AdminUsersQueryDto) {
    const q = query.q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }, { email: { contains: q, mode: 'insensitive' } }] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: skipOf(query), take: query.limit,
        select: { id: true, name: true, phone: true, email: true, role: true, status: true, sellerStatus: true, createdAt: true },
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(rows, total, query);
  }

  /**
   * Suspends or reactivates an account. Suspension takes effect immediately everywhere: every refresh token is revoked
   * (the session cannot be renewed) and the API re-checks account status on each request.
   */
  async setUserStatus(adminId: string, userId: string, status: 'ACTIVE' | 'SUSPENDED') {
    if (adminId === userId) throw new AppException(400, 'CANNOT_MODIFY_SELF', 'You cannot change your own account status');
    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (!user) throw new AppException(404, 'USER_NOT_FOUND', 'User not found');
      if (user.role === Role.ADMIN) throw new AppException(403, 'ADMIN_PROTECTED', 'Administrator accounts cannot be suspended here');
      const updated = await tx.user.update({ where: { id: userId }, data: { status }, select: { id: true, status: true } });
      if (status === UserStatus.SUSPENDED) {
        await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return updated;
    });
    this.logger.log(`admin=${adminId} set user=${userId} status=${status}`);
    return result;
  }

  async listSubscriptions(query: AdminSubscriptionsQueryDto) {
    const now = new Date();
    const q = query.q?.trim();
    const views: Record<AdminSubscriptionsQueryDto['view'], Prisma.SubscriptionWhereInput> = {
      all: {},
      active: { status: { in: LIVE }, endDate: { gt: now } },
      expiring: { status: { in: LIVE }, endDate: { gt: now, lte: new Date(now.getTime() + EXPIRING_WINDOW_DAYS * DAY_MS) } },
      expired: { OR: [{ status: SubscriptionStatus.EXPIRED }, { status: { in: LIVE }, endDate: { lte: now } }] },
      suspended: { status: SubscriptionStatus.SUSPENDED },
      notStarted: { status: { in: LIVE }, endDate: null },
    };
    const where: Prisma.SubscriptionWhereInput = {
      AND: [
        views[query.view],
        ...(q ? [{ user: { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { phone: { contains: q } }, { shop: { is: { shopName: { contains: q, mode: 'insensitive' as const } } } }] } }] : []),
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.subscription.findMany({
        where, orderBy: [{ endDate: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }], skip: skipOf(query), take: query.limit,
        select: {
          status: true, startDate: true, endDate: true, plan: { select: { type: true } },
          user: { select: { id: true, name: true, phone: true, sellerStatus: true, shop: { select: { shopName: true, slug: true } } } },
        },
      }),
      this.prisma.subscription.count({ where }),
    ]);
    const data = rows.map((s) => ({
      sellerId: s.user.id,
      sellerName: s.user.name,
      phone: s.user.phone,
      sellerStatus: s.user.sellerStatus,
      shop: s.user.shop,
      planType: s.plan.type,
      status: effectiveStatus(s, now),
      startDate: s.startDate,
      endDate: s.endDate,
      remainingDays: remainingDays(s, now),
    }));
    return paginate(data, total, query);
  }
}
