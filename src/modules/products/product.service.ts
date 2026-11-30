import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import slugify from 'slugify';
import { ProductRepository } from '../../DB/repositories/product.repository';
import { CategoryRepository } from '../../DB/repositories/category.repository';
import { SubCategoryRepository } from '../../DB/repositories/subCategory.repository';
import { BrandRepository } from '../../DB/repositories/brand.repository';
import {
  CreateProductDto,
  ProductQueryDto,
  UpdateProductDto,
} from './dto/createproduct.dto';
import { UserDocument } from '../../DB/models/user.model';

@Injectable()
export class ProductService {
  constructor(
    private readonly productRepository: ProductRepository,
    private readonly categoryRepository: CategoryRepository,
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly brandRepository: BrandRepository,
  ) {}

  private parseSort(sortParam?: string): Record<string, 1 | -1> {
    if (!sortParam) {
      return { createdAt: -1 };
    }
    const sortObj: Record<string, 1 | -1> = {};
    for (const part of sortParam.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('-')) {
        sortObj[trimmed.slice(1)] = -1;
      } else {
        sortObj[trimmed.replace(/^\+/, '')] = 1;
      }
    }
    return Object.keys(sortObj).length > 0 ? sortObj : { createdAt: -1 };
  }

  async create(
    dto: CreateProductDto,
    user: UserDocument,
    uploadedImages?: { mainImage?: string; subImages?: string[] },
  ) {
    const categoryId = new Types.ObjectId(dto.category);
    const categoryExists = await this.categoryRepository.exists({
      _id: categoryId,
      isDeleted: false,
    });
    if (!categoryExists) {
      throw new NotFoundException('Category not found');
    }

    let subCategoryId: Types.ObjectId | undefined;
    if (dto.subCategory) {
      subCategoryId = new Types.ObjectId(dto.subCategory);
      const subCat = await this.subCategoryRepository.findOne({
        _id: subCategoryId,
        isDeleted: false,
      });
      if (!subCat) {
        throw new NotFoundException('SubCategory not found');
      }
      if (subCat.category.toString() !== categoryId.toString()) {
        throw new BadRequestException(
          'SubCategory does not belong to the selected category',
        );
      }
    }

    if (dto.brand) {
      const brandExists = await this.brandRepository.exists({
        _id: new Types.ObjectId(dto.brand),
        isDeleted: false,
      });
      if (!brandExists) {
        throw new NotFoundException('Brand not found');
      }
    }

    const discount = dto.discountPercent || 0;
    const finalPrice = Number(
      (dto.price - (dto.price * discount) / 100).toFixed(2),
    );

    const product = await this.productRepository.create({
      name: dto.name,
      slug: slugify(dto.name, { lower: true, strict: true }),
      description: dto.description,
      price: dto.price,
      discountPercent: discount,
      finalPrice,
      stock: dto.stock,
      mainImage: uploadedImages?.mainImage || dto.mainImage,
      subImages:
        uploadedImages?.subImages && uploadedImages.subImages.length > 0
          ? uploadedImages.subImages
          : dto.subImages || [],
      colors: dto.colors || [],
      sizes: dto.sizes || [],
      category: categoryId,
      subCategory: subCategoryId,
      brand: dto.brand ? new Types.ObjectId(dto.brand) : undefined,
      createdBy: user._id,
    });

    return {
      message: 'Product created successfully',
      product,
    };
  }

  async findAll(query: ProductQueryDto) {
    const filter: Record<string, any> = {
      isDeleted: false,
    };

    if (query.search) {
      filter.$or = [
        { name: { $regex: query.search, $options: 'i' } },
        { description: { $regex: query.search, $options: 'i' } },
      ];
    }

    if (query.category) {
      filter.category = new Types.ObjectId(query.category);
    }

    if (query.subCategory) {
      filter.subCategory = new Types.ObjectId(query.subCategory);
    }

    if (query.brand) {
      filter.brand = new Types.ObjectId(query.brand);
    }

    if (query.color) {
      filter.colors = query.color;
    }

    if (query.size) {
      filter.sizes = query.size;
    }

    if (query.inStock === 'true') {
      filter.stock = { $gt: 0 };
    } else if (query.inStock === 'false') {
      filter.stock = 0;
    }

    if (query.minRating !== undefined) {
      filter.avgRating = { $gte: Number(query.minRating) };
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      filter.finalPrice = {};
      if (query.minPrice !== undefined) {
        filter.finalPrice.$gte = Number(query.minPrice);
      }
      if (query.maxPrice !== undefined) {
        filter.finalPrice.$lte = Number(query.maxPrice);
      }
    }

    const result = await this.productRepository.findPaginated(filter, {
      page: query.page,
      limit: query.limit,
      sort: this.parseSort(query.sort),
      populate: [
        { path: 'category', select: 'name slug' },
        { path: 'subCategory', select: 'name slug' },
        { path: 'brand', select: 'name slug' },
        { path: 'createdBy', select: 'firstName lastName email' },
      ],
    });

    return {
      message: 'Products retrieved successfully',
      ...result,
    };
  }

  async findOne(idOrSlug: string) {
    const filter = Types.ObjectId.isValid(idOrSlug)
      ? { _id: new Types.ObjectId(idOrSlug), isDeleted: false }
      : { slug: idOrSlug.toLowerCase(), isDeleted: false };

    const product = await this.productRepository.findOne(filter, undefined, {
      populate: [
        { path: 'category', select: 'name slug' },
        { path: 'subCategory', select: 'name slug' },
        { path: 'brand', select: 'name slug' },
        { path: 'createdBy', select: 'firstName lastName email' },
      ],
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      message: 'Product retrieved successfully',
      product,
    };
  }

  async update(
    id: string,
    dto: UpdateProductDto,
    user?: UserDocument,
    uploadedImages?: { mainImage?: string; subImages?: string[] },
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const existing = await this.productRepository.findById(id);
    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    const targetCategoryId = dto.category
      ? new Types.ObjectId(dto.category)
      : existing.category;

    if (dto.category) {
      const categoryExists = await this.categoryRepository.exists({
        _id: targetCategoryId,
        isDeleted: false,
      });
      if (!categoryExists) {
        throw new NotFoundException('Category not found');
      }
    }

    if (dto.subCategory) {
      const subCat = await this.subCategoryRepository.findOne({
        _id: new Types.ObjectId(dto.subCategory),
        isDeleted: false,
      });
      if (!subCat) {
        throw new NotFoundException('SubCategory not found');
      }
      if (subCat.category.toString() !== targetCategoryId.toString()) {
        throw new BadRequestException(
          'SubCategory does not belong to the selected category',
        );
      }
    }

    if (dto.brand) {
      const brandExists = await this.brandRepository.exists({
        _id: new Types.ObjectId(dto.brand),
        isDeleted: false,
      });
      if (!brandExists) {
        throw new NotFoundException('Brand not found');
      }
    }

    const updateData: Record<string, any> = { ...dto };
    if (user) {
      updateData.updatedBy = user._id;
    }
    if (dto.name) {
      updateData.slug = slugify(dto.name, { lower: true, strict: true });
    }
    if (uploadedImages?.mainImage) {
      updateData.mainImage = uploadedImages.mainImage;
    }
    if (uploadedImages?.subImages && uploadedImages.subImages.length > 0) {
      updateData.subImages = uploadedImages.subImages;
    }

    const newPrice = dto.price !== undefined ? dto.price : existing.price;
    const newDiscount =
      dto.discountPercent !== undefined
        ? dto.discountPercent
        : existing.discountPercent;
    updateData.finalPrice = Number(
      (newPrice - (newPrice * newDiscount) / 100).toFixed(2),
    );

    if (dto.category) {
      updateData.category = targetCategoryId;
    }
    if (dto.subCategory) {
      updateData.subCategory = new Types.ObjectId(dto.subCategory);
    }
    if (dto.brand) {
      updateData.brand = new Types.ObjectId(dto.brand);
    }

    const product = await this.productRepository.findByIdAndUpdate(
      id,
      updateData,
      {
        new: true,
        populate: [
          { path: 'category', select: 'name slug' },
          { path: 'subCategory', select: 'name slug' },
          { path: 'brand', select: 'name slug' },
        ],
      },
    );

    return {
      message: 'Product updated successfully',
      product,
    };
  }

  async freeze(id: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }
    const product = await this.productRepository.findByIdAndUpdate(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user._id,
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return {
      message: 'Product frozen (soft-deleted) successfully',
      product,
    };
  }

  async restore(id: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }
    const product = await this.productRepository.findByIdAndUpdate(id, {
      $set: { isDeleted: false, updatedBy: user._id },
      $unset: { deletedAt: 1, deletedBy: 1 },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return {
      message: 'Product restored successfully',
      product,
    };
  }

  async remove(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productRepository.findByIdAndDelete(id);
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      message: 'Product deleted successfully',
    };
  }
}
