import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { OrderRepository } from '../../DB/repositories/order.repository';
import { CartRepository } from '../../DB/repositories/cart.repository';
import { ProductRepository } from '../../DB/repositories/product.repository';
import { UserRepository } from '../../DB/repositories/user.repository';
import {
  CreateDirectOrderDto,
  CreateOrderDto,
  ReturnOrderDto,
  UpdateOrderStatusDto,
} from './dto/createOrder.dto';
import { UserDocument } from '../../DB/models/user.model';
import {
  OrderStatus,
  PaymentMethod,
  UserRole,
} from '../../common/enums';
import { PaymentService } from '../payment/payment.service';
import { CouponService } from '../coupons/coupon.service';
import { SimulateCardPaymentDto } from '../payment/dto/payment.dto';

@Injectable()
export class OrderService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly cartRepository: CartRepository,
    private readonly productRepository: ProductRepository,
    private readonly userRepository: UserRepository,
    private readonly paymentService: PaymentService,
    private readonly couponService: CouponService,
  ) {}

  async createFromCart(user: UserDocument, dto: CreateOrderDto) {
    const cart = await this.cartRepository.findOne({ user: user._id });
    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Cannot place an order with an empty cart');
    }

    const orderItems: {
      product: Types.ObjectId;
      name: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
    }[] = [];

    let subTotal = 0;

    for (const item of cart.items) {
      const product = await this.productRepository.findOne({
        _id: item.product,
        isDeleted: false,
      });
      if (!product) {
        throw new NotFoundException(
          `Product ${item.product} no longer exists or is unavailable`,
        );
      }
      if (product.stock < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for "${product.name}". Available: ${product.stock}`,
        );
      }

      const unitPrice = product.finalPrice;
      const totalPrice = Number((unitPrice * item.quantity).toFixed(2));
      subTotal += totalPrice;

      orderItems.push({
        product: product._id,
        name: product.name,
        quantity: item.quantity,
        unitPrice,
        totalPrice,
      });
    }

    subTotal = Number(subTotal.toFixed(2));
    let discountAmount = 0;
    let couponId: Types.ObjectId | undefined;
    const paymentMethod = dto.paymentMethod || PaymentMethod.CASH;

    if (dto.couponCode) {
      const validCoupon = await this.couponService.validateUsableCoupon(
        dto.couponCode,
      );
      discountAmount = this.couponService.calculateDiscount(
        validCoupon,
        subTotal,
      );
    }

    const totalPrice = Number(Math.max(0, subTotal - discountAmount).toFixed(2));

    // Pre-check wallet balance before deducting stock or burning single-use coupon
    if (paymentMethod === PaymentMethod.WALLET) {
      const freshUser = await this.userRepository.findById(user._id);
      if (!freshUser || freshUser.walletBalance < totalPrice) {
        throw new BadRequestException(
          `Insufficient wallet balance. Required: ${totalPrice}, Available: ${freshUser?.walletBalance ?? 0}`,
        );
      }
    }

    if (dto.couponCode) {
      const redeemedCoupon = await this.couponService.redeemCouponAtomically(
        dto.couponCode,
        user._id,
      );
      couponId = redeemedCoupon._id;
    }

    // Decrement product stock and increment sold count
    for (const item of orderItems) {
      await this.productRepository.findByIdAndUpdate(item.product, {
        $inc: { stock: -item.quantity, sold: item.quantity },
      });
    }

    const order = await this.orderRepository.create({
      user: user._id,
      items: orderItems,
      shippingAddress: dto.shippingAddress,
      phone: dto.phone,
      note: dto.note,
      paymentMethod,
      status: OrderStatus.PENDING,
      isPaid: false,
      coupon: couponId,
      subTotal,
      discountAmount,
      totalPrice,
    });

    if (couponId) {
      await this.couponService.attachOrderToCoupon(couponId, order._id);
    }

    // Clear user's cart
    cart.items = [];
    cart.subTotal = 0;
    await cart.save();

    if (paymentMethod === PaymentMethod.WALLET) {
      const walletPayment = await this.paymentService.payOrderWithWallet(
        order._id.toString(),
        user,
      );
      return {
        message: 'Order placed and paid instantly via wallet',
        order: walletPayment.order,
        payment: walletPayment.payment,
        walletBalance: walletPayment.walletBalance,
      };
    }

    const pendingPayment = await this.paymentService.createPendingPayment(order);

    if (paymentMethod === PaymentMethod.CARD) {
      return {
        message:
          'Card order created. Complete payment via POST /api/v1/orders/:id/pay-card',
        order,
        payment: pendingPayment,
      };
    }

    return {
      message: 'Cash on delivery order placed successfully',
      order,
      payment: pendingPayment,
    };
  }

  async createCashOrder(user: UserDocument, dto: CreateOrderDto) {
    return this.createFromCart(user, {
      ...dto,
      paymentMethod: PaymentMethod.CASH,
    });
  }

  async createDirectOrder(user: UserDocument, dto: CreateDirectOrderDto) {
    const product = await this.productRepository.findOne({
      _id: new Types.ObjectId(dto.productId),
      isDeleted: false,
    });
    if (!product) {
      throw new NotFoundException('Product not found or unavailable');
    }
    if (product.stock < dto.quantity) {
      throw new BadRequestException(
        `Insufficient stock for "${product.name}". Available: ${product.stock}`,
      );
    }

    const unitPrice = product.finalPrice;
    const subTotal = Number((unitPrice * dto.quantity).toFixed(2));
    let discountAmount = 0;
    let couponId: Types.ObjectId | undefined;
    const paymentMethod = dto.paymentMethod || PaymentMethod.CASH;

    if (dto.couponCode) {
      const validCoupon = await this.couponService.validateUsableCoupon(
        dto.couponCode,
      );
      discountAmount = this.couponService.calculateDiscount(
        validCoupon,
        subTotal,
      );
    }

    const totalPrice = Number(Math.max(0, subTotal - discountAmount).toFixed(2));

    if (paymentMethod === PaymentMethod.WALLET) {
      const freshUser = await this.userRepository.findById(user._id);
      if (!freshUser || freshUser.walletBalance < totalPrice) {
        throw new BadRequestException(
          `Insufficient wallet balance. Required: ${totalPrice}, Available: ${freshUser?.walletBalance ?? 0}`,
        );
      }
    }

    if (dto.couponCode) {
      const redeemedCoupon = await this.couponService.redeemCouponAtomically(
        dto.couponCode,
        user._id,
      );
      couponId = redeemedCoupon._id;
    }

    await this.productRepository.findByIdAndUpdate(product._id, {
      $inc: { stock: -dto.quantity, sold: dto.quantity },
    });

    const order = await this.orderRepository.create({
      user: user._id,
      items: [
        {
          product: product._id,
          name: product.name,
          quantity: dto.quantity,
          unitPrice,
          totalPrice: subTotal,
        },
      ],
      shippingAddress: dto.shippingAddress,
      phone: dto.phone,
      note: dto.note,
      paymentMethod,
      status: OrderStatus.PENDING,
      isPaid: false,
      coupon: couponId,
      subTotal,
      discountAmount,
      totalPrice,
    });

    if (couponId) {
      await this.couponService.attachOrderToCoupon(couponId, order._id);
    }

    if (paymentMethod === PaymentMethod.WALLET) {
      const walletPayment = await this.paymentService.payOrderWithWallet(
        order._id.toString(),
        user,
      );
      return {
        message: 'Direct order placed and paid instantly via wallet',
        order: walletPayment.order,
        payment: walletPayment.payment,
        walletBalance: walletPayment.walletBalance,
      };
    }

    const pendingPayment = await this.paymentService.createPendingPayment(order);
    return {
      message: 'Direct order placed successfully',
      order,
      payment: pendingPayment,
    };
  }

  async returnDeliveredOrder(
    id: string,
    user: UserDocument,
    dto?: ReturnOrderDto,
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid order ID');
    }

    const order = await this.orderRepository.findById(id);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (
      order.user.toString() !== user._id.toString() &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException('You are not allowed to return this order');
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        'Only delivered orders can be returned for a refund',
      );
    }

    for (const item of order.items) {
      await this.productRepository.findByIdAndUpdate(item.product, {
        $inc: { stock: item.quantity, sold: -item.quantity },
      });
    }

    await this.paymentService.refundOrderPayment(order);
    order.status = OrderStatus.REFUNDED;
    order.refundedAt = new Date();
    if (dto?.reason) {
      order.note = order.note
        ? `${order.note} | Return reason: ${dto.reason}`
        : `Return reason: ${dto.reason}`;
    }
    await order.save();

    return {
      message: 'Order returned, payment refunded, and stock restored',
      order,
    };
  }

  async payWithCard(
    orderId: string,
    user: UserDocument,
    dto: SimulateCardPaymentDto,
  ) {
    return this.paymentService.payOrderWithCard(orderId, user, dto);
  }

  async payWithWallet(orderId: string, user: UserDocument) {
    return this.paymentService.payOrderWithWallet(orderId, user);
  }

  async findMyOrders(user: UserDocument, page = 1, limit = 10) {
    const result = await this.orderRepository.findPaginated(
      { user: user._id },
      {
        page,
        limit,
        populate: { path: 'items.product', select: 'name slug mainImage' },
      },
    );

    return {
      message: 'Orders retrieved successfully',
      ...result,
    };
  }

  async findAllOrders(page = 1, limit = 20, status?: OrderStatus) {
    const filter: Record<string, any> = {};
    if (status) {
      filter.status = status;
    }

    const result = await this.orderRepository.findPaginated(filter, {
      page,
      limit,
      populate: [
        { path: 'user', select: 'firstName lastName email phone' },
        { path: 'coupon', select: 'code amount discountType' },
      ],
    });

    return {
      message: 'All orders retrieved successfully',
      ...result,
    };
  }

  async findOne(id: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid order ID');
    }

    const order = await this.orderRepository.findById(id, undefined, {
      populate: [
        { path: 'user', select: 'firstName lastName email phone' },
        { path: 'items.product', select: 'name slug mainImage' },
        { path: 'coupon', select: 'code amount discountType' },
      ],
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const ownerId =
      (order.user as any)?._id?.toString() || order.user.toString();
    if (ownerId !== user._id.toString() && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('You are not allowed to view this order');
    }

    return {
      message: 'Order retrieved successfully',
      order,
    };
  }

  async cancelOrder(id: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid order ID');
    }

    const order = await this.orderRepository.findById(id);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (
      order.user.toString() !== user._id.toString() &&
      user.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException('You are not allowed to cancel this order');
    }

    if (
      ![OrderStatus.PENDING, OrderStatus.CONFIRMED].includes(order.status)
    ) {
      throw new BadRequestException(
        `Order cannot be cancelled in "${order.status}" status`,
      );
    }

    // Restore stock
    for (const item of order.items) {
      await this.productRepository.findByIdAndUpdate(item.product, {
        $inc: { stock: item.quantity, sold: -item.quantity },
      });
    }

    if (order.isPaid) {
      await this.paymentService.refundOrderPayment(order);
      order.status = OrderStatus.REFUNDED;
      order.refundedAt = new Date();
      order.cancelledAt = new Date();
      await order.save();

      return {
        message: 'Paid order cancelled, payment refunded, and stock restored',
        order,
      };
    }

    order.status = OrderStatus.CANCELLED;
    order.cancelledAt = new Date();
    await order.save();

    return {
      message: 'Order cancelled and stock restored successfully',
      order,
    };
  }

  async updateStatus(id: string, dto: UpdateOrderStatusDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid order ID');
    }

    const order = await this.orderRepository.findById(id);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    order.status = dto.status;
    if (dto.status === OrderStatus.DELIVERED) {
      order.deliveredAt = new Date();
      order.isPaid = true;
      order.paidAt = order.paidAt || new Date();
      if (order.paymentMethod === PaymentMethod.CASH) {
        await this.paymentService.markCashPaymentCompleted(order);
      }
    } else if (dto.status === OrderStatus.CANCELLED) {
      order.cancelledAt = new Date();
    } else if (dto.status === OrderStatus.REFUNDED) {
      order.refundedAt = order.refundedAt || new Date();
    }

    await order.save();

    return {
      message: 'Order status updated successfully',
      order,
    };
  }
}
