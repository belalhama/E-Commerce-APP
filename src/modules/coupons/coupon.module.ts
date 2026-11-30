import { Module } from '@nestjs/common';
import { CouponController } from './coupon.controller';
import { CouponService } from './coupon.service';
import { CouponModel } from '../../DB/models/coupon.model';
import { CartModel } from '../../DB/models/cart.model';
import { CouponRepository } from '../../DB/repositories/coupon.repository';
import { CartRepository } from '../../DB/repositories/cart.repository';

@Module({
  imports: [CouponModel, CartModel],
  controllers: [CouponController],
  providers: [CouponService, CouponRepository, CartRepository],
  exports: [CouponService, CouponRepository],
})
export class CouponModule {}
