import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CouponService } from './coupon.service';
import {
  ApplyCouponDto,
  CreateCouponDto,
  GenerateBulkCouponsDto,
  UpdateCouponDto,
} from './dto/createCoupon.dto';
import { AuthGuard } from '../../common/guards/auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/enums';
import type { UserDocument } from '../../DB/models/user.model';

@UseGuards(AuthGuard, RolesGuard)
@Controller('coupons')
export class CouponController {
  constructor(private readonly couponService: CouponService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreateCouponDto, @CurrentUser() user: UserDocument) {
    return this.couponService.create(dto, user);
  }

  @Post('bulk')
  @Roles(UserRole.ADMIN)
  generateBulk(
    @Body() dto: GenerateBulkCouponsDto,
    @CurrentUser() user: UserDocument,
  ) {
    return this.couponService.generateBulk(dto, user);
  }

  @Post('apply')
  @HttpCode(HttpStatus.OK)
  previewOnCart(
    @Body() dto: ApplyCouponDto,
    @CurrentUser() user: UserDocument,
  ) {
    return this.couponService.previewOnCart(dto, user);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('isUsed') isUsed?: string,
  ) {
    return this.couponService.findAll(page, limit, isUsed);
  }

  @Get(':code')
  findByCode(@Param('code') code: string) {
    return this.couponService.findByCode(code);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id') id: string, @Body() dto: UpdateCouponDto) {
    return this.couponService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.couponService.remove(id);
  }
}
