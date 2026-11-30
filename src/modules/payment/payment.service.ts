import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Types } from 'mongoose';
import { OrderDocument } from '../../DB/models/order.model';
import { UserDocument } from '../../DB/models/user.model';
import { OrderRepository } from '../../DB/repositories/order.repository';
import { PaymentRepository } from '../../DB/repositories/payment.repository';
import { UserRepository } from '../../DB/repositories/user.repository';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../common/enums';
import { SimulateCardPaymentDto, TopUpWalletDto } from './dto/payment.dto';

@Injectable()
export class PaymentService {
  constructor(
    private readonly paymentRepository: PaymentRepository,
    private readonly orderRepository: OrderRepository,
    private readonly userRepository: UserRepository,
  ) {}

  generateTransactionRef(): string {
    const suffix = randomBytes(4).toString('hex').toUpperCase();
    return `TXN-${Date.now()}-${suffix}`;
  }

  /**
   * Standard open-source Luhn checksum check for simulated card numbers.
   */
  validateLuhn(digits: string): boolean {
    if (!/^\d{13,19}$/.test(digits)) {
      return false;
    }
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let digit = Number(digits[i]);
      if (shouldDouble) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9;
        }
      }
      sum += digit;
      shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
  }

  detectCardBrand(digits: string): string {
    if (/^4/.test(digits)) return 'visa';
    if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
    if (/^3[47]/.test(digits)) return 'amex';
    if (/^6(?:011|5)/.test(digits)) return 'discover';
    return 'card';
  }

  async getWallet(user: UserDocument) {
    const freshUser = await this.userRepository.findById(user._id);
    if (!freshUser) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'Wallet retrieved successfully',
      walletBalance: freshUser.walletBalance || 0,
    };
  }

  async topUpWallet(user: UserDocument, dto: TopUpWalletDto) {
    const amount = Number(dto.amount.toFixed(2));
    const updatedUser = await this.userRepository.findByIdAndUpdate(user._id, {
      $inc: { walletBalance: amount },
    });
    if (!updatedUser) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'Wallet topped up successfully',
      addedAmount: amount,
      walletBalance: Number(updatedUser.walletBalance.toFixed(2)),
    };
  }

  async createPendingPayment(order: OrderDocument) {
    const transactionRef = this.generateTransactionRef();
    const payment = await this.paymentRepository.create({
      transactionRef,
      order: order._id,
      user: order.user,
      amount: order.totalPrice,
      method: order.paymentMethod,
      status: PaymentStatus.PENDING,
    });

    order.transactionRef = transactionRef;
    await order.save();

    return payment;
  }

  async payOrderWithWallet(orderId: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new BadRequestException('Invalid order ID');
    }

    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (
      order.user.toString() !== user._id.toString() &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException('You are not allowed to pay for this order');
    }

    if (order.isPaid) {
      throw new BadRequestException('Order is already paid');
    }

    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(
        `Cannot pay for order in "${order.status}" status`,
      );
    }

    // Atomic deduction ensuring balance >= order.totalPrice
    const debitedUser = await this.userRepository.findOneAndUpdate(
      {
        _id: order.user,
        walletBalance: { $gte: order.totalPrice },
      },
      {
        $inc: { walletBalance: -order.totalPrice },
      },
    );

    if (!debitedUser) {
      const current = await this.userRepository.findById(order.user);
      throw new BadRequestException(
        `Insufficient wallet balance. Required: ${order.totalPrice}, Available: ${current?.walletBalance ?? 0}`,
      );
    }

    const now = new Date();
    const transactionRef = order.transactionRef || this.generateTransactionRef();

    const existingPayment = await this.paymentRepository.findOne({
      order: order._id,
    });

    const payment = existingPayment
      ? await this.paymentRepository.findByIdAndUpdate(existingPayment._id, {
          method: PaymentMethod.WALLET,
          status: PaymentStatus.COMPLETED,
          paidAt: now,
        })
      : await this.paymentRepository.create({
          transactionRef,
          order: order._id,
          user: order.user,
          amount: order.totalPrice,
          method: PaymentMethod.WALLET,
          status: PaymentStatus.COMPLETED,
          paidAt: now,
        });

    order.paymentMethod = PaymentMethod.WALLET;
    order.isPaid = true;
    order.paidAt = now;
    order.transactionRef = payment?.transactionRef || transactionRef;
    order.status = OrderStatus.CONFIRMED;
    await order.save();

    return {
      message: 'Order paid successfully using wallet balance',
      walletBalance: Number(debitedUser.walletBalance.toFixed(2)),
      payment,
      order,
    };
  }

  async payOrderWithCard(
    orderId: string,
    user: UserDocument,
    dto: SimulateCardPaymentDto,
  ) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new BadRequestException('Invalid order ID');
    }

    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (
      order.user.toString() !== user._id.toString() &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException('You are not allowed to pay for this order');
    }

    if (order.isPaid) {
      throw new BadRequestException('Order is already paid');
    }

    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(
        `Cannot pay for order in "${order.status}" status`,
      );
    }

    const digits = dto.cardNumber.replace(/[\s-]/g, '');
    if (!this.validateLuhn(digits)) {
      throw new BadRequestException('Invalid card number (failed Luhn check)');
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    if (
      dto.expiryYear < currentYear ||
      (dto.expiryYear === currentYear && dto.expiryMonth < currentMonth)
    ) {
      throw new BadRequestException('Card is expired');
    }

    const cardLast4 = digits.slice(-4);
    const cardBrand = this.detectCardBrand(digits);
    const transactionRef = order.transactionRef || this.generateTransactionRef();

    const existingPayment = await this.paymentRepository.findOne({
      order: order._id,
    });

    const payment = existingPayment
      ? await this.paymentRepository.findByIdAndUpdate(existingPayment._id, {
          method: PaymentMethod.CARD,
          status: PaymentStatus.COMPLETED,
          cardLast4,
          cardBrand,
          paidAt: now,
        })
      : await this.paymentRepository.create({
          transactionRef,
          order: order._id,
          user: order.user,
          amount: order.totalPrice,
          method: PaymentMethod.CARD,
          status: PaymentStatus.COMPLETED,
          cardLast4,
          cardBrand,
          paidAt: now,
        });

    order.paymentMethod = PaymentMethod.CARD;
    order.isPaid = true;
    order.paidAt = now;
    order.transactionRef = payment?.transactionRef || transactionRef;
    order.status = OrderStatus.CONFIRMED;
    await order.save();

    return {
      message: 'Card payment processed successfully',
      payment,
      order,
    };
  }

  async markCashPaymentCompleted(order: OrderDocument) {
    const now = new Date();
    const existing = await this.paymentRepository.findOne({ order: order._id });
    if (existing) {
      await this.paymentRepository.findByIdAndUpdate(existing._id, {
        status: PaymentStatus.COMPLETED,
        paidAt: existing.paidAt || now,
      });
    }
  }

  async refundOrderPayment(order: OrderDocument) {
    const now = new Date();

    if (order.paymentMethod === PaymentMethod.WALLET && order.isPaid) {
      await this.userRepository.findByIdAndUpdate(order.user, {
        $inc: { walletBalance: order.totalPrice },
      });
    }

    const payment = await this.paymentRepository.findOne({ order: order._id });
    if (payment) {
      await this.paymentRepository.findByIdAndUpdate(payment._id, {
        status: PaymentStatus.REFUNDED,
        refundedAt: now,
      });
    }
  }

  async findMyPayments(user: UserDocument, page = 1, limit = 10) {
    const result = await this.paymentRepository.findPaginated(
      { user: user._id },
      {
        page,
        limit,
        populate: {
          path: 'order',
          select: 'totalPrice status paymentMethod isPaid createdAt',
        },
      },
    );

    return {
      message: 'Payments retrieved successfully',
      ...result,
    };
  }

  async findAllPayments(page = 1, limit = 20) {
    const result = await this.paymentRepository.findPaginated(
      {},
      {
        page,
        limit,
        populate: [
          { path: 'user', select: 'firstName lastName email' },
          { path: 'order', select: 'totalPrice status paymentMethod isPaid' },
        ],
      },
    );

    return {
      message: 'All payments retrieved successfully',
      ...result,
    };
  }
}
