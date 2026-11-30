import { Module } from '@nestjs/common';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { PaymentModel } from '../../DB/models/payment.model';
import { OrderModel } from '../../DB/models/order.model';
import { UserModel } from '../../DB/models/user.model';
import { PaymentRepository } from '../../DB/repositories/payment.repository';
import { OrderRepository } from '../../DB/repositories/order.repository';

@Module({
  imports: [PaymentModel, OrderModel, UserModel],
  controllers: [PaymentController],
  providers: [PaymentService, PaymentRepository, OrderRepository],
  exports: [PaymentService, PaymentRepository],
})
export class PaymentModule {}
