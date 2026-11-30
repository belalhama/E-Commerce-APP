import { Injectable } from '@nestjs/common';
import { UserRepository } from '../../DB/repositories/user.repository';
import { ProductRepository } from '../../DB/repositories/product.repository';
import { BrandRepository } from '../../DB/repositories/brand.repository';
import { CategoryRepository } from '../../DB/repositories/category.repository';
import { SubCategoryRepository } from '../../DB/repositories/subCategory.repository';
import { OrderRepository } from '../../DB/repositories/order.repository';
import { CouponRepository } from '../../DB/repositories/coupon.repository';
import { OrderStatus } from '../../common/enums';

@Injectable()
export class DashboardService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly productRepository: ProductRepository,
    private readonly brandRepository: BrandRepository,
    private readonly categoryRepository: CategoryRepository,
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly orderRepository: OrderRepository,
    private readonly couponRepository: CouponRepository,
  ) {}

  async getOverviewStats() {
    const [
      totalUsers,
      totalProducts,
      totalBrands,
      totalCategories,
      totalSubCategories,
      unusedCoupons,
      usedCoupons,
      allOrders,
      topSellingProducts,
      lowStockProducts,
    ] = await Promise.all([
      this.userRepository.count({ isDeleted: false }),
      this.productRepository.count({ isDeleted: false }),
      this.brandRepository.count({ isDeleted: false }),
      this.categoryRepository.count({ isDeleted: false }),
      this.subCategoryRepository.count({ isDeleted: false }),
      this.couponRepository.count({ isUsed: false, isActive: true }),
      this.couponRepository.count({ isUsed: true }),
      this.orderRepository.find({}),
      this.productRepository.find(
        { isDeleted: false, sold: { $gt: 0 } },
        'name slug finalPrice stock sold avgRating mainImage',
        { sort: { sold: -1 }, limit: 5 },
      ),
      this.productRepository.find(
        { isDeleted: false, stock: { $lte: 5 } },
        'name slug finalPrice stock sold mainImage',
        { sort: { stock: 1 }, limit: 10 },
      ),
    ]);

    const ordersByStatus: Record<string, number> = {
      [OrderStatus.PENDING]: 0,
      [OrderStatus.CONFIRMED]: 0,
      [OrderStatus.SHIPPED]: 0,
      [OrderStatus.DELIVERED]: 0,
      [OrderStatus.CANCELLED]: 0,
      [OrderStatus.REFUNDED]: 0,
    };

    let totalRevenue = 0;
    let paidOrdersCount = 0;

    for (const order of allOrders) {
      ordersByStatus[order.status] = (ordersByStatus[order.status] || 0) + 1;
      if (
        order.isPaid &&
        order.status !== OrderStatus.REFUNDED &&
        order.status !== OrderStatus.CANCELLED
      ) {
        totalRevenue += order.totalPrice;
        paidOrdersCount++;
      }
    }

    return {
      message: 'Dashboard analytics retrieved successfully',
      revenue: {
        totalRevenue: Number(totalRevenue.toFixed(2)),
        paidOrdersCount,
        totalOrders: allOrders.length,
        ordersByStatus,
      },
      catalog: {
        totalUsers,
        totalProducts,
        totalBrands,
        totalCategories,
        totalSubCategories,
        unusedCoupons,
        usedCoupons,
      },
      topSellingProducts,
      lowStockProducts,
    };
  }
}
