import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Types } from 'mongoose';
import { CouponRepository } from '../../DB/repositories/coupon.repository';
import { CartRepository } from '../../DB/repositories/cart.repository';
import {
  ApplyCouponDto,
  CreateCouponDto,
  GenerateBulkCouponsDto,
  UpdateCouponDto,
} from './dto/createCoupon.dto';
import { DiscountType } from '../../common/enums';
import { UserDocument } from '../../DB/models/user.model';
import { CouponDocument } from '../../DB/models/coupon.model';

@Injectable()
export class CouponService {
  constructor(
    private readonly couponRepository: CouponRepository,
    private readonly cartRepository: CartRepository,
  ) {}

  private generateRandomCode(prefix = 'PROMO'): string {
    const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const token = randomBytes(4).toString('hex').toUpperCase();
    return `${cleanPrefix}-${token}`;
  }

  calculateDiscount(coupon: CouponDocument, subTotal: number): number {
    if (coupon.discountType === DiscountType.PERCENTAGE) {
      return Number(((subTotal * coupon.amount) / 100).toFixed(2));
    }
    return Number(Math.min(subTotal, coupon.amount).toFixed(2));
  }

  async create(dto: CreateCouponDto, user: UserDocument) {
    const code = dto.code
      ? dto.code.toUpperCase().trim()
      : this.generateRandomCode('PROMO');

    const existing = await this.couponRepository.findOne({ code });
    if (existing) {
      throw new ConflictException('Coupon code already exists');
    }

    const fromDate = dto.fromDate ? new Date(dto.fromDate) : new Date();
    const toDate = new Date(dto.toDate);
    if (toDate <= fromDate) {
      throw new BadRequestException('toDate must be after fromDate');
    }

    const discountType = dto.discountType || DiscountType.PERCENTAGE;
    if (discountType === DiscountType.PERCENTAGE && dto.amount > 100) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }

    const coupon = await this.couponRepository.create({
      code,
      amount: dto.amount,
      discountType,
      fromDate,
      toDate,
      isUsed: false,
      isActive: true,
      createdBy: user._id,
    });

    return {
      message: 'Single-use coupon created successfully',
      coupon,
    };
  }

  async generateBulk(dto: GenerateBulkCouponsDto, user: UserDocument) {
    const fromDate = dto.fromDate ? new Date(dto.fromDate) : new Date();
    const toDate = new Date(dto.toDate);
    if (toDate <= fromDate) {
      throw new BadRequestException('toDate must be after fromDate');
    }

    const discountType = dto.discountType || DiscountType.PERCENTAGE;
    if (discountType === DiscountType.PERCENTAGE && dto.amount > 100) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }

    const createdCoupons: CouponDocument[] = [];
    const prefix = dto.prefix || 'PROMO';

    for (let i = 0; i < dto.count; i++) {
      let code = this.generateRandomCode(prefix);
      while (await this.couponRepository.exists({ code })) {
        code = this.generateRandomCode(prefix);
      }

      const coupon = await this.couponRepository.create({
        code,
        amount: dto.amount,
        discountType,
        fromDate,
        toDate,
        isUsed: false,
        isActive: true,
        createdBy: user._id,
      });
      createdCoupons.push(coupon);
    }

    return {
      message: `${createdCoupons.length} single-use coupons generated successfully`,
      count: createdCoupons.length,
      coupons: createdCoupons,
    };
  }

  async validateUsableCoupon(code: string): Promise<CouponDocument> {
    const normalizedCode = code.toUpperCase().trim();
    const coupon = await this.couponRepository.findOne({
      code: normalizedCode,
    });

    if (!coupon) {
      throw new NotFoundException('Coupon code not found');
    }

    if (coupon.isUsed) {
      throw new BadRequestException(
        'This coupon has already been used and cannot be used again',
      );
    }

    if (!coupon.isActive) {
      throw new BadRequestException('This coupon is inactive');
    }

    const now = new Date();
    if (now < coupon.fromDate) {
      throw new BadRequestException('This coupon is not active yet');
    }
    if (now > coupon.toDate) {
      throw new BadRequestException('This coupon has expired');
    }

    return coupon;
  }

  /**
   * Atomically marks a coupon as used so concurrent requests can never reuse it.
   */
  async redeemCouponAtomically(
    code: string,
    userId: Types.ObjectId,
  ): Promise<CouponDocument> {
    const coupon = await this.validateUsableCoupon(code);
    const now = new Date();

    const redeemed = await this.couponRepository.findOneAndUpdate(
      {
        _id: coupon._id,
        isUsed: false,
        isActive: true,
        fromDate: { $lte: now },
        toDate: { $gte: now },
      },
      {
        $set: {
          isUsed: true,
          isActive: false,
          usedBy: userId,
          usedAt: now,
        },
      },
    );

    if (!redeemed) {
      throw new BadRequestException(
        'This coupon has already been used and cannot be used again',
      );
    }

    return redeemed;
  }

  async attachOrderToCoupon(
    couponId: Types.ObjectId,
    orderId: Types.ObjectId,
  ): Promise<void> {
    await this.couponRepository.findByIdAndUpdate(couponId, {
      usedInOrder: orderId,
    });
  }

  async previewOnCart(dto: ApplyCouponDto, user: UserDocument) {
    const coupon = await this.validateUsableCoupon(dto.code);
    const cart = await this.cartRepository.findOne({ user: user._id });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException(
        'Your cart is empty. Add items before applying a coupon',
      );
    }

    const subTotal = Number(cart.subTotal.toFixed(2));
    const discountAmount = this.calculateDiscount(coupon, subTotal);
    const finalTotal = Number(Math.max(0, subTotal - discountAmount).toFixed(2));

    return {
      message: 'Coupon is valid and ready to use at checkout (single-use)',
      valid: true,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.amount,
      subTotal,
      discountAmount,
      finalTotal,
    };
  }

  async findAll(page = 1, limit = 20, isUsed?: string) {
    const filter: Record<string, any> = {};
    if (isUsed === 'true') {
      filter.isUsed = true;
    } else if (isUsed === 'false') {
      filter.isUsed = false;
    }

    const result = await this.couponRepository.findPaginated(filter, {
      page,
      limit,
      populate: [
        { path: 'usedBy', select: 'firstName lastName email' },
        { path: 'usedInOrder', select: 'totalPrice status createdAt' },
      ],
    });

    return {
      message: 'Coupons retrieved successfully',
      ...result,
    };
  }

  async findByCode(code: string) {
    const coupon = await this.validateUsableCoupon(code);
    return {
      message: 'Coupon is valid and unused',
      coupon: {
        code: coupon.code,
        amount: coupon.amount,
        discountType: coupon.discountType,
        fromDate: coupon.fromDate,
        toDate: coupon.toDate,
        isUsed: coupon.isUsed,
      },
    };
  }

  async update(id: string, dto: UpdateCouponDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const existing = await this.couponRepository.findById(id);
    if (!existing) {
      throw new NotFoundException('Coupon not found');
    }

    if (existing.isUsed) {
      throw new BadRequestException(
        'Cannot modify a coupon that has already been used',
      );
    }

    const nextType = dto.discountType || existing.discountType;
    const nextAmount = dto.amount ?? existing.amount;
    if (nextType === DiscountType.PERCENTAGE && nextAmount > 100) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }

    const coupon = await this.couponRepository.findByIdAndUpdate(id, dto);
    return {
      message: 'Coupon updated successfully',
      coupon,
    };
  }

  async remove(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const coupon = await this.couponRepository.findByIdAndDelete(id);
    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    return {
      message: 'Coupon deleted successfully',
    };
  }
}
