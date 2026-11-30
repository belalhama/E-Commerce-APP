import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { CouponService } from './coupon.service';
import { CouponRepository } from '../../DB/repositories/coupon.repository';
import { CartRepository } from '../../DB/repositories/cart.repository';
import { DiscountType, UserRole } from '../../common/enums';

describe('CouponService (Single-Use Coupons)', () => {
  let service: CouponService;
  let mockCouponRepo: jest.Mocked<Partial<CouponRepository>>;
  let mockCartRepo: jest.Mocked<Partial<CartRepository>>;

  const adminId = new Types.ObjectId();
  const buyerA = new Types.ObjectId();
  const buyerB = new Types.ObjectId();

  const mockAdmin: any = {
    _id: adminId,
    email: 'admin@example.com',
    role: UserRole.ADMIN,
  };

  const mockBuyer: any = {
    _id: buyerA,
    email: 'buyer@example.com',
    role: UserRole.USER,
  };

  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 60 * 1000);

  beforeEach(() => {
    mockCouponRepo = {
      create: jest.fn(),
      findOne: jest.fn(),
      findById: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findByIdAndDelete: jest.fn(),
      findPaginated: jest.fn(),
      exists: jest.fn().mockResolvedValue(false),
    };

    mockCartRepo = {
      findOne: jest.fn(),
    };

    service = new CouponService(
      mockCouponRepo as CouponRepository,
      mockCartRepo as CartRepository,
    );
  });

  it('creates an unused single-use coupon', async () => {
    (mockCouponRepo.findOne as jest.Mock).mockResolvedValue(null);
    (mockCouponRepo.create as jest.Mock).mockImplementation(async (doc) => ({
      _id: new Types.ObjectId(),
      ...doc,
    }));

    const res = await service.create(
      {
        code: 'save25',
        amount: 25,
        discountType: DiscountType.PERCENTAGE,
        toDate: futureDate,
      },
      mockAdmin,
    );

    expect(res.coupon.code).toBe('SAVE25');
    expect(res.coupon.isUsed).toBe(false);
    expect(res.coupon.isActive).toBe(true);
  });

  it('generates bulk unique single-use coupons', async () => {
    (mockCouponRepo.create as jest.Mock).mockImplementation(async (doc) => ({
      _id: new Types.ObjectId(),
      ...doc,
    }));

    const res = await service.generateBulk(
      {
        count: 3,
        prefix: 'VIP',
        amount: 50,
        discountType: DiscountType.FIXED,
        toDate: futureDate,
      },
      mockAdmin,
    );

    expect(res.count).toBe(3);
    expect(res.coupons[0].code.startsWith('VIP-')).toBe(true);
    expect(res.coupons.every((c) => c.isUsed === false)).toBe(true);
  });

  it('previews cart discount without consuming the coupon', async () => {
    const couponDoc: any = {
      _id: new Types.ObjectId(),
      code: 'SAVE20',
      amount: 20,
      discountType: DiscountType.PERCENTAGE,
      fromDate: pastDate,
      toDate: new Date(futureDate),
      isUsed: false,
      isActive: true,
    };

    (mockCouponRepo.findOne as jest.Mock).mockResolvedValue(couponDoc);
    (mockCartRepo.findOne as jest.Mock).mockResolvedValue({
      items: [{ product: new Types.ObjectId(), quantity: 2, price: 100 }],
      subTotal: 200,
    });

    const preview = await service.previewOnCart({ code: 'save20' }, mockBuyer);

    expect(preview.discountAmount).toBe(40);
    expect(preview.finalTotal).toBe(160);
    expect(mockCouponRepo.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('redeems a coupon once and blocks any subsequent attempt to use it again', async () => {
    const couponId = new Types.ObjectId();
    const state: any = {
      _id: couponId,
      code: 'ONCE50',
      amount: 50,
      discountType: DiscountType.FIXED,
      fromDate: pastDate,
      toDate: new Date(futureDate),
      isUsed: false,
      isActive: true,
    };

    (mockCouponRepo.findOne as jest.Mock).mockImplementation(async () => ({
      ...state,
    }));
    (mockCouponRepo.findOneAndUpdate as jest.Mock).mockImplementation(
      async (_filter, update) => {
        if (state.isUsed) {
          return null;
        }
        Object.assign(state, update.$set);
        return { ...state };
      },
    );

    // First redemption by Buyer A succeeds
    const redeemed = await service.redeemCouponAtomically('ONCE50', buyerA);
    expect(redeemed.isUsed).toBe(true);
    expect(redeemed.isActive).toBe(false);
    expect(redeemed.usedBy).toEqual(buyerA);

    // Second attempt by Buyer A fails
    await expect(
      service.redeemCouponAtomically('ONCE50', buyerA),
    ).rejects.toThrow(BadRequestException);

    // Attempt by a completely different user (Buyer B) also fails
    await expect(
      service.redeemCouponAtomically('ONCE50', buyerB),
    ).rejects.toThrow(BadRequestException);

    // Previewing or checking the used code also fails
    await expect(service.findByCode('ONCE50')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('prevents updating a coupon after it has been used', async () => {
    const couponId = new Types.ObjectId();
    (mockCouponRepo.findById as jest.Mock).mockResolvedValue({
      _id: couponId,
      isUsed: true,
    });

    await expect(
      service.update(couponId.toString(), { amount: 10 }),
    ).rejects.toThrow(BadRequestException);
  });
});
