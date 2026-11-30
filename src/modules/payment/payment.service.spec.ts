import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { PaymentService } from './payment.service';
import { PaymentRepository } from '../../DB/repositories/payment.repository';
import { OrderRepository } from '../../DB/repositories/order.repository';
import { UserRepository } from '../../DB/repositories/user.repository';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../common/enums';

describe('PaymentService (Free Self-Hosted)', () => {
  let service: PaymentService;
  let mockPaymentRepo: jest.Mocked<Partial<PaymentRepository>>;
  let mockOrderRepo: jest.Mocked<Partial<OrderRepository>>;
  let mockUserRepo: jest.Mocked<Partial<UserRepository>>;

  const userId = new Types.ObjectId();
  const orderId = new Types.ObjectId();

  const mockUser: any = {
    _id: userId,
    email: 'buyer@example.com',
    role: UserRole.USER,
    walletBalance: 200,
  };

  beforeEach(() => {
    mockPaymentRepo = {
      create: jest.fn(),
      findOne: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findPaginated: jest.fn(),
    };

    mockOrderRepo = {
      findById: jest.fn(),
    };

    mockUserRepo = {
      findById: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };

    service = new PaymentService(
      mockPaymentRepo as PaymentRepository,
      mockOrderRepo as OrderRepository,
      mockUserRepo as UserRepository,
    );
  });

  it('tops up user wallet balance', async () => {
    (mockUserRepo.findByIdAndUpdate as jest.Mock).mockResolvedValue({
      ...mockUser,
      walletBalance: 250,
    });

    const res = await service.topUpWallet(mockUser, { amount: 50 });
    expect(res.walletBalance).toBe(250);
    expect(mockUserRepo.findByIdAndUpdate).toHaveBeenCalledWith(userId, {
      $inc: { walletBalance: 50 },
    });
  });

  it('pays an order using wallet balance atomically', async () => {
    const mockOrder: any = {
      _id: orderId,
      user: userId,
      totalPrice: 80,
      paymentMethod: PaymentMethod.WALLET,
      isPaid: false,
      status: OrderStatus.PENDING,
      save: jest.fn().mockResolvedValue(undefined),
    };

    (mockOrderRepo.findById as jest.Mock).mockResolvedValue(mockOrder);
    (mockUserRepo.findOneAndUpdate as jest.Mock).mockResolvedValue({
      ...mockUser,
      walletBalance: 120,
    });
    (mockPaymentRepo.findOne as jest.Mock).mockResolvedValue(null);
    (mockPaymentRepo.create as jest.Mock).mockImplementation(async (data) => data);

    const res = await service.payOrderWithWallet(orderId.toString(), mockUser);
    expect(res.walletBalance).toBe(120);
    expect(mockOrder.isPaid).toBe(true);
    expect(mockOrder.status).toBe(OrderStatus.CONFIRMED);
    expect(mockOrder.save).toHaveBeenCalled();
  });

  it('validates card via Luhn check and records only last4 & brand', async () => {
    const mockOrder: any = {
      _id: orderId,
      user: userId,
      totalPrice: 100,
      paymentMethod: PaymentMethod.CARD,
      isPaid: false,
      status: OrderStatus.PENDING,
      save: jest.fn().mockResolvedValue(undefined),
    };

    (mockOrderRepo.findById as jest.Mock).mockResolvedValue(mockOrder);
    (mockPaymentRepo.findOne as jest.Mock).mockResolvedValue(null);
    (mockPaymentRepo.create as jest.Mock).mockImplementation(async (data) => data);

    // Invalid Luhn number fails
    await expect(
      service.payOrderWithCard(orderId.toString(), mockUser, {
        cardNumber: '4111111111111112',
        cardHolderName: 'Test Buyer',
        expiryMonth: 12,
        expiryYear: 2030,
        cvv: '123',
      }),
    ).rejects.toThrow(BadRequestException);

    // Standard valid Luhn test card succeeds
    const res = await service.payOrderWithCard(orderId.toString(), mockUser, {
      cardNumber: '4111 1111 1111 1111',
      cardHolderName: 'Test Buyer',
      expiryMonth: 12,
      expiryYear: 2030,
      cvv: '123',
    });

    expect(res.payment?.cardLast4).toBe('1111');
    expect(res.payment?.cardBrand).toBe('visa');
    expect(res.payment?.status).toBe(PaymentStatus.COMPLETED);
    expect(mockOrder.isPaid).toBe(true);
    expect(mockOrder.status).toBe(OrderStatus.CONFIRMED);
  });

  it('refunds wallet balance when a paid wallet order is refunded', async () => {
    const paidWalletOrder: any = {
      _id: orderId,
      user: userId,
      totalPrice: 60,
      paymentMethod: PaymentMethod.WALLET,
      isPaid: true,
    };
    (mockPaymentRepo.findOne as jest.Mock).mockResolvedValue({
      _id: new Types.ObjectId(),
    });

    await service.refundOrderPayment(paidWalletOrder);

    expect(mockUserRepo.findByIdAndUpdate).toHaveBeenCalledWith(userId, {
      $inc: { walletBalance: 60 },
    });
    expect(mockPaymentRepo.findByIdAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: PaymentStatus.REFUNDED }),
    );
  });

  it('blocks unauthorized users from paying another user order', async () => {
    (mockOrderRepo.findById as jest.Mock).mockResolvedValue({
      _id: orderId,
      user: new Types.ObjectId(),
      isPaid: false,
      status: OrderStatus.PENDING,
    });

    await expect(
      service.payOrderWithWallet(orderId.toString(), mockUser),
    ).rejects.toThrow(ForbiddenException);
  });
});
