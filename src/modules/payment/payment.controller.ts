import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PaymentService } from './payment.service';
import { SimulateCardPaymentDto, TopUpWalletDto } from './dto/payment.dto';
import { AuthGuard } from '../../common/guards/auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/enums';
import type { UserDocument } from '../../DB/models/user.model';

@UseGuards(AuthGuard, RolesGuard)
@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Get('wallet')
  getWallet(@CurrentUser() user: UserDocument) {
    return this.paymentService.getWallet(user);
  }

  @Post('wallet/topup')
  topUpWallet(
    @CurrentUser() user: UserDocument,
    @Body() dto: TopUpWalletDto,
  ) {
    return this.paymentService.topUpWallet(user, dto);
  }

  @Post('pay-wallet/:orderId')
  payWithWallet(
    @Param('orderId') orderId: string,
    @CurrentUser() user: UserDocument,
  ) {
    return this.paymentService.payOrderWithWallet(orderId, user);
  }

  @Post('pay-card/:orderId')
  payWithCard(
    @Param('orderId') orderId: string,
    @CurrentUser() user: UserDocument,
    @Body() dto: SimulateCardPaymentDto,
  ) {
    return this.paymentService.payOrderWithCard(orderId, user, dto);
  }

  @Get('my-payments')
  findMyPayments(
    @CurrentUser() user: UserDocument,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.paymentService.findMyPayments(user, page, limit);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  findAllPayments(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.paymentService.findAllPayments(page, limit);
  }
}
