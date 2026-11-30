import { Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class TopUpWalletDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount: number;
}

export class SimulateCardPaymentDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9\s-]{13,23}$/, {
    message: 'cardNumber must contain 13 to 19 digits',
  })
  cardNumber: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  cardHolderName: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(12)
  expiryMonth: number;

  @Type(() => Number)
  @IsNumber()
  @Min(2025)
  @Max(2100)
  expiryYear: number;

  @IsString()
  @Matches(/^[0-9]{3,4}$/, {
    message: 'cvv must be 3 or 4 digits',
  })
  cvv: string;
}
