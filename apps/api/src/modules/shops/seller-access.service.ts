import { Injectable } from '@nestjs/common';
import { SellerStatus } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { PrismaService } from '../../prisma/prisma.service';

/** One place that decides whether a seller account may change store content. */
@Injectable()
export class SellerAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertMayEdit(userId: string): Promise<void> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { sellerStatus: true } });
    if (u?.sellerStatus === SellerStatus.REJECTED || u?.sellerStatus === SellerStatus.SUSPENDED) {
      throw new AppException(403, 'SELLER_NOT_ALLOWED', 'Your seller account cannot modify the store right now');
    }
  }
}
