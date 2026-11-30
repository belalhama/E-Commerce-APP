import { MongooseModule, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PaymentMethod, PaymentStatus } from '../../common/enums';
import { User } from './user.model';
import { Order } from './order.model';

@Schema({ timestamps: true })
export class Payment {
  @Prop({ required: true, unique: true, trim: true })
  transactionRef: string;

  @Prop({ type: Types.ObjectId, ref: Order.name, required: true })
  order: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: User.name, required: true })
  user: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ type: String, enum: PaymentMethod, required: true })
  method: PaymentMethod;

  @Prop({
    type: String,
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  @Prop({ trim: true })
  cardLast4?: string;

  @Prop({ trim: true })
  cardBrand?: string;

  @Prop()
  paidAt?: Date;

  @Prop()
  refundedAt?: Date;
}

export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);

export const PaymentModel = MongooseModule.forFeature([
  { name: Payment.name, schema: PaymentSchema },
]);
