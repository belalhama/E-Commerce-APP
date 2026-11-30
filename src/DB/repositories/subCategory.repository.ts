import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  SubCategory,
  SubCategoryDocument,
} from '../models/subCategory.model';
import { DatabaseRepository } from './database.repository';

@Injectable()
export class SubCategoryRepository extends DatabaseRepository<SubCategoryDocument> {
  constructor(
    @InjectModel(SubCategory.name)
    private readonly subCategoryModel: Model<SubCategoryDocument>,
  ) {
    super(subCategoryModel);
  }
}
