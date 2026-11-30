import { Module } from '@nestjs/common';
import { SubCategoryController } from './subCategory.controller';
import { SubCategoryService } from './subCategory.service';
import { SubCategoryModel } from '../../DB/models/subCategory.model';
import { CategoryModel } from '../../DB/models/category.model';
import { SubCategoryRepository } from '../../DB/repositories/subCategory.repository';
import { CategoryRepository } from '../../DB/repositories/category.repository';

@Module({
  imports: [SubCategoryModel, CategoryModel],
  controllers: [SubCategoryController],
  providers: [SubCategoryService, SubCategoryRepository, CategoryRepository],
  exports: [SubCategoryService, SubCategoryRepository],
})
export class SubCategoryModule {}
