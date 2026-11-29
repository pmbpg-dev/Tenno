import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Role, StoreType } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { effectiveStatus, remainingDays } from '../subscriptions/subscription.rules';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { AdminSellersQueryDto, SetStoreTypeDto } from './dto/admin.dto';
import { SELLER_TRANSITIONS, SellerAdminAction } from './seller-status.rules';

@Injectable()
export class AdminSellersService {
  private readonly logger = new Logger(AdminSellersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async list(query: AdminSellersQueryDto) {
    const now = new Date();
    const q = query.q?.trim();
    const where: Prisma.UserWhereInput = {
      role: Role.SELLER,
      ...(query.status ? { sellerStatus: query.status } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q } },
              { shop: { is: { shopName: { contains: q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: skipOf(query),
        take: query.limit,
        select: {
          id: true, name: true, phone: true, email: true, status: true, sellerStatus: true, createdAt: true,
          shop: { select: { id: true, shopName: true, slug: true, storeType: true, status: true, _count: { select: { products: true } } } },
          subscription: { select: { status: true, startDate: true, endDate: true, plan: { select: { type: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const data = rows.map(({ subscription, shop, ...u }) => ({
      ...u,
      shop: shop ? { id: shop.id, shopName: shop.shopName, slug: shop.slug, storeType: shop.storeType, status: shop.status, productCount: shop._count.products } : null,
      subscription: subscription
        ? { planType: subscription.plan.type, status: effectiveStatus(subscription, now), endDate: subscription.endDate, remainingDays: remainingDays(subscription, now) }
        : null,
    }));
    return paginate(data, total, query);
  }

  async detail(sellerId: string) {
    const seller = await this.prisma.user.findFirst({
      where: { id: sellerId, role: Role.SELLER },
      select: {
        id: true, name: true, phone: true, email: true, status: true, sellerStatus: true, createdAt: true,
        shop: true,
        notesAboutUser: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, body: true, authorId: true, createdAt: true } },
      },
    });
    if (!seller) throw new AppException(404, 'SELLER_NOT_FOUND', 'Seller not found');
    const { notesAboutUser, ...rest } = seller;
    return { ...rest, subscription: await this.subscriptions.getAdminView(sellerId), notes: notesAboutUser };
  }

  /**
   * Approve / reject / suspend / reactivate. The status change is an atomic compare-and-set, so two admins
   * clicking at once cannot both succeed, and the state machine cannot be bypassed.
   */
  async transition(adminId: string, sellerId: string, action: SellerAdminAction, note?: string) {
    const rule = SELLER_TRANSITIONS[action];
    const result = await this.prisma.$transaction(async (tx) => {
      const seller = await tx.user.findFirst({ where: { id: sellerId, role: Role.SELLER }, select: { sellerStatus: true } });
      if (!seller) throw new AppException(404, 'SELLER_NOT_FOUND', 'Seller not found');

      const changed = await tx.user.updateMany({
        where: { id: sellerId, role: Role.SELLER, sellerStatus: { in: rule.from } },
        data: { sellerStatus: rule.to },
      });
      if (changed.count !== 1) {
        throw new AppException(409, 'INVALID_STATE_TRANSITION', `Cannot ${action} a seller whose status is ${seller.sellerStatus}`, {
          current: seller.sellerStatus,
          allowedFrom: rule.from,
        });
      }

      if (action === 'approve') await this.subscriptions.startTrialOnApproval(tx, sellerId, adminId, new Date());

      // Internal audit entry (admin notes are never shown to sellers or customers).
      await tx.adminNote.create({
        data: { sellerId, authorId: adminId, body: `[STATUS ${seller.sellerStatus} -> ${rule.to}] ${note ?? ''}`.trim() },
      });
      return { id: sellerId, sellerStatus: rule.to };
    });
    this.logger.log(`admin=${adminId} ${action} seller=${sellerId} -> ${result.sellerStatus}`);
    return result;
  }

  async addNote(adminId: string, sellerId: string, body: string) {
    const seller = await this.prisma.user.findFirst({ where: { id: sellerId, role: Role.SELLER }, select: { id: true } });
    if (!seller) throw new AppException(404, 'SELLER_NOT_FOUND', 'Seller not found');
    return this.prisma.adminNote.create({
      data: { sellerId, authorId: adminId, body },
      select: { id: true, body: true, authorId: true, createdAt: true },
    });
  }

  /** Only admins decide FEATURED / PREMIUM. This never overrides visibility: hidden stores stay hidden. */
  async setStoreType(adminId: string, shopId: string, dto: SetStoreTypeDto) {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId }, select: { id: true } });
    if (!shop) throw new AppException(404, 'SHOP_NOT_FOUND', 'Store not found');
    const updated = await this.prisma.shop.update({
      where: { id: shopId },
      data: { storeType: dto.storeType, featuredOrder: dto.storeType === StoreType.NORMAL ? null : (dto.featuredOrder ?? null) },
      select: { id: true, storeType: true, featuredOrder: true },
    });
    this.logger.log(`admin=${adminId} set shop=${shopId} storeType=${dto.storeType}`);
    return updated;
  }
}
