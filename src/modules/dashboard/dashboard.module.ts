import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { ProductModel } from '../../DB/models/product.model';
import { BrandModel } from '../../DB/models/brand.model';
import { CategoryModel } from '../../DB/models/category.model';
import { SubCategoryModel } from '../../DB/models/subCategory.model';
import { OrderModel } from '../../DB/models/order.model';
import { CouponModel } from '../../DB/models/coupon.model';
import { ProductRepository } from '../../DB/repositories/product.repository';
import { BrandRepository } from '../../DB/repositories/brand.repository';
import { CategoryRepository } from '../../DB/repositories/category.repository';
import { SubCategoryRepository } from '../../DB/repositories/subCategory.repository';
import { OrderRepository } from '../../DB/repositories/order.repository';
import { CouponRepository } from '../../DB/repositories/coupon.repository';

@Module({
  imports: [
    ProductModel,
    BrandModel,
    CategoryModel,
    SubCategoryModel,
    OrderModel,
    CouponModel,
  ],
  controllers: [DashboardController],
  providers: [
    DashboardService,
    ProductRepository,
    BrandRepository,
    CategoryRepository,
    SubCategoryRepository,
    OrderRepository,
    CouponRepository,
  ],
})
export class DashboardModule {}
