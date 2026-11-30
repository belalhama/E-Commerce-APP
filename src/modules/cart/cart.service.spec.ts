import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { CartService } from './cart.service';
import { CartRepository } from '../../DB/repositories/cart.repository';
import { ProductRepository } from '../../DB/repositories/product.repository';
import { UserRole } from '../../common/enums';

describe('CartService', () => {
  let service: CartService;
  let mockCartRepo: jest.Mocked<Partial<CartRepository>>;
  let mockProductRepo: jest.Mocked<Partial<ProductRepository>>;

  const userId = new Types.ObjectId();
  const productA = new Types.ObjectId();
  const productB = new Types.ObjectId();

  const mockUser: any = {
    _id: userId,
    email: 'shopper@example.com',
    role: UserRole.USER,
  };

  beforeEach(() => {
    mockCartRepo = {
      findOne: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
    };
    mockProductRepo = {
      findOne: jest.fn(),
    };

    service = new CartService(
      mockCartRepo as CartRepository,
      mockProductRepo as ProductRepository,
    );
  });

  it('adds item to cart and enforces stock limit', async () => {
    (mockProductRepo.findOne as jest.Mock).mockResolvedValue({
      _id: productA,
      finalPrice: 120,
      stock: 3,
      isDeleted: false,
    });

    await expect(
      service.addToCart(mockUser, {
        productId: productA.toString(),
        quantity: 5,
      }),
    ).rejects.toThrow(BadRequestException);

    const createdCart: any = {
      _id: new Types.ObjectId(),
      user: userId,
      items: [{ product: productA, quantity: 2, price: 120 }],
    };
    (mockCartRepo.findOne as jest.Mock).mockResolvedValue(null);
    (mockCartRepo.create as jest.Mock).mockResolvedValue(createdCart);
    (mockCartRepo.findById as jest.Mock).mockResolvedValue(createdCart);

    const res = await service.addToCart(mockUser, {
      productId: productA.toString(),
      quantity: 2,
    });
    expect(res.cart?.items).toHaveLength(1);
    expect(res.cart?.items[0].quantity).toBe(2);
  });

  it('updates item quantity and rejects missing cart item', async () => {
    (mockProductRepo.findOne as jest.Mock).mockResolvedValue({
      _id: productA,
      finalPrice: 120,
      stock: 10,
      isDeleted: false,
    });

    const cartDoc: any = {
      _id: new Types.ObjectId(),
      user: userId,
      items: [{ product: productA, quantity: 1, price: 120 }],
      save: jest.fn().mockResolvedValue(undefined),
    };
    (mockCartRepo.findOne as jest.Mock).mockResolvedValue(cartDoc);
    (mockCartRepo.findById as jest.Mock).mockResolvedValue(cartDoc);

    await service.updateItemQuantity(mockUser, productA.toString(), {
      quantity: 4,
    });
    expect(cartDoc.items[0].quantity).toBe(4);
    expect(cartDoc.save).toHaveBeenCalled();

    await expect(
      service.updateItemQuantity(mockUser, productB.toString(), {
        quantity: 1,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('removes multiple items from cart in one call', async () => {
    const cartDoc: any = {
      _id: new Types.ObjectId(),
      user: userId,
      items: [
        { product: productA, quantity: 1, price: 120 },
        { product: productB, quantity: 2, price: 50 },
      ],
      save: jest.fn().mockResolvedValue(undefined),
    };
    (mockCartRepo.findOne as jest.Mock).mockResolvedValue(cartDoc);
    (mockCartRepo.findById as jest.Mock).mockResolvedValue(cartDoc);

    await service.removeItems(mockUser, {
      productIds: [productA.toString()],
    });

    expect(cartDoc.items).toHaveLength(1);
    expect(cartDoc.items[0].product).toEqual(productB);
    expect(cartDoc.save).toHaveBeenCalled();
  });
});
