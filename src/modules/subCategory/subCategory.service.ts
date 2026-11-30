import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import slugify from 'slugify';
import { SubCategoryRepository } from '../../DB/repositories/subCategory.repository';
import { CategoryRepository } from '../../DB/repositories/category.repository';
import {
  CreateSubCategoryDto,
  UpdateSubCategoryDto,
} from './dto/createSubCategory.dto';
import { UserDocument } from '../../DB/models/user.model';

@Injectable()
export class SubCategoryService {
  constructor(
    private readonly subCategoryRepository: SubCategoryRepository,
    private readonly categoryRepository: CategoryRepository,
  ) {}

  async create(
    dto: CreateSubCategoryDto,
    user: UserDocument,
    uploadedImagePath?: string,
  ) {
    const categoryId = new Types.ObjectId(dto.category);
    const categoryExists = await this.categoryRepository.exists({
      _id: categoryId,
      isDeleted: false,
    });
    if (!categoryExists) {
      throw new NotFoundException('Parent category not found');
    }

    const slug = slugify(dto.name, { lower: true, strict: true });
    const existing = await this.subCategoryRepository.findOne({
      category: categoryId,
      $or: [{ name: dto.name.trim() }, { slug }],
    });
    if (existing) {
      throw new ConflictException(
        'SubCategory with this name already exists in this category',
      );
    }

    const subCategory = await this.subCategoryRepository.create({
      name: dto.name,
      slug,
      description: dto.description,
      image: uploadedImagePath || dto.image,
      category: categoryId,
      createdBy: user._id,
    });

    return {
      message: 'SubCategory created successfully',
      subCategory,
    };
  }

  async findAll(
    page = 1,
    limit = 20,
    categoryId?: string,
    search?: string,
    includeDeleted = false,
  ) {
    const filter: Record<string, any> = {};
    if (!includeDeleted) {
      filter.isDeleted = false;
    }
    if (categoryId) {
      if (!Types.ObjectId.isValid(categoryId)) {
        throw new BadRequestException('Invalid category ID');
      }
      filter.category = new Types.ObjectId(categoryId);
    }
    if (search) {
      filter.name = { $regex: search, $options: 'i' };
    }

    const result = await this.subCategoryRepository.findPaginated(filter, {
      page,
      limit,
      populate: [
        { path: 'category', select: 'name slug' },
        { path: 'createdBy', select: 'firstName lastName email' },
      ],
    });

    return {
      message: 'SubCategories retrieved successfully',
      ...result,
    };
  }

  async findOne(idOrSlug: string) {
    const filter = Types.ObjectId.isValid(idOrSlug)
      ? { _id: new Types.ObjectId(idOrSlug), isDeleted: false }
      : { slug: idOrSlug.toLowerCase(), isDeleted: false };

    const subCategory = await this.subCategoryRepository.findOne(
      filter,
      undefined,
      {
        populate: [
          { path: 'category', select: 'name slug' },
          { path: 'createdBy', select: 'firstName lastName email' },
        ],
      },
    );
    if (!subCategory) {
      throw new NotFoundException('SubCategory not found');
    }

    return {
      message: 'SubCategory retrieved successfully',
      subCategory,
    };
  }

  async update(
    id: string,
    dto: UpdateSubCategoryDto,
    user: UserDocument,
    uploadedImagePath?: string,
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subCategory ID');
    }

    const existing = await this.subCategoryRepository.findById(id);
    if (!existing) {
      throw new NotFoundException('SubCategory not found');
    }

    const updateData: Record<string, any> = {
      ...dto,
      updatedBy: user._id,
    };

    if (uploadedImagePath) {
      updateData.image = uploadedImagePath;
    }

    if (dto.category) {
      const catId = new Types.ObjectId(dto.category);
      const catExists = await this.categoryRepository.exists({
        _id: catId,
        isDeleted: false,
      });
      if (!catExists) {
        throw new NotFoundException('Parent category not found');
      }
      updateData.category = catId;
    }

    if (dto.name) {
      updateData.slug = slugify(dto.name, { lower: true, strict: true });
    }

    const subCategory = await this.subCategoryRepository.findByIdAndUpdate(
      id,
      updateData,
      {
        new: true,
        populate: { path: 'category', select: 'name slug' },
      },
    );

    return {
      message: 'SubCategory updated successfully',
      subCategory,
    };
  }

  async freeze(id: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subCategory ID');
    }
    const subCategory = await this.subCategoryRepository.findByIdAndUpdate(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user._id,
    });
    if (!subCategory) {
      throw new NotFoundException('SubCategory not found');
    }
    return {
      message: 'SubCategory frozen (soft-deleted) successfully',
      subCategory,
    };
  }

  async restore(id: string, user: UserDocument) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subCategory ID');
    }
    const subCategory = await this.subCategoryRepository.findByIdAndUpdate(id, {
      $set: { isDeleted: false, updatedBy: user._id },
      $unset: { deletedAt: 1, deletedBy: 1 },
    });
    if (!subCategory) {
      throw new NotFoundException('SubCategory not found');
    }
    return {
      message: 'SubCategory restored successfully',
      subCategory,
    };
  }

  async remove(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subCategory ID');
    }
    const subCategory = await this.subCategoryRepository.findByIdAndDelete(id);
    if (!subCategory) {
      throw new NotFoundException('SubCategory not found');
    }
    return {
      message: 'SubCategory permanently deleted successfully',
    };
  }
}
