import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CategoryService } from './category.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/createCategory.dto';
import { AuthGuard } from '../../common/guards/auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/enums';
import {
  localImageUpload,
  toPublicUploadPath,
} from '../../common/utils/multer.util';
import type { UploadedImageFile } from '../../common/utils/multer.util';
import type { UserDocument } from '../../DB/models/user.model';

@UseGuards(AuthGuard, RolesGuard)
@Controller('categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('image', localImageUpload('categories')))
  create(
    @Body() dto: CreateCategoryDto,
    @CurrentUser() user: UserDocument,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.categoryService.create(
      dto,
      user,
      toPublicUploadPath('categories', file),
    );
  }

  @Get()
  @Public()
  findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    return this.categoryService.findAll(page, limit, search);
  }

  @Get(':id/subcategories')
  @Public()
  findSubCategories(@Param('id') id: string) {
    return this.categoryService.findSubCategories(id);
  }

  @Get(':idOrSlug')
  @Public()
  findOne(@Param('idOrSlug') idOrSlug: string) {
    return this.categoryService.findOne(idOrSlug);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('image', localImageUpload('categories')))
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() user: UserDocument,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.categoryService.update(
      id,
      dto,
      user,
      toPublicUploadPath('categories', file),
    );
  }

  @Patch(':id/freeze')
  @Roles(UserRole.ADMIN)
  freeze(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.categoryService.freeze(id, user);
  }

  @Patch(':id/restore')
  @Roles(UserRole.ADMIN)
  restore(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.categoryService.restore(id, user);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.categoryService.remove(id);
  }
}
