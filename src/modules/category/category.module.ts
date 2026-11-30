import { Module } from '@nestjs/common';
import { CategoryController } from './category.controller';
import { CategoryService } from './category.service';
import { CategoryModel } from '../../DB/models/category.model';
import { SubCategoryModel } from '../../DB/models/subCategory.model';
import { CategoryRepository } from '../../DB/repositories/category.repository';
import { SubCategoryRepository } from '../../DB/repositories/subCategory.repository';

@Module({
  imports: [CategoryModel, SubCategoryModel],
  controllers: [CategoryController],
  providers: [CategoryService, CategoryRepository, SubCategoryRepository],
  exports: [CategoryService, CategoryRepository],
})
export class CategoryModule {}
