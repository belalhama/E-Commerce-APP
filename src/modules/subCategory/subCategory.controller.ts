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
import { SubCategoryService } from './subCategory.service';
import {
  CreateSubCategoryDto,
  UpdateSubCategoryDto,
} from './dto/createSubCategory.dto';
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
@Controller('subcategories')
export class SubCategoryController {
  constructor(private readonly subCategoryService: SubCategoryService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @UseInterceptors(
    FileInterceptor('image', localImageUpload('subcategories')),
  )
  create(
    @Body() dto: CreateSubCategoryDto,
    @CurrentUser() user: UserDocument,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.subCategoryService.create(
      dto,
      user,
      toPublicUploadPath('subcategories', file),
    );
  }

  @Get()
  @Public()
  findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.subCategoryService.findAll(page, limit, category, search);
  }

  @Get(':idOrSlug')
  @Public()
  findOne(@Param('idOrSlug') idOrSlug: string) {
    return this.subCategoryService.findOne(idOrSlug);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @UseInterceptors(
    FileInterceptor('image', localImageUpload('subcategories')),
  )
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSubCategoryDto,
    @CurrentUser() user: UserDocument,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.subCategoryService.update(
      id,
      dto,
      user,
      toPublicUploadPath('subcategories', file),
    );
  }

  @Patch(':id/freeze')
  @Roles(UserRole.ADMIN)
  freeze(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.subCategoryService.freeze(id, user);
  }

  @Patch(':id/restore')
  @Roles(UserRole.ADMIN)
  restore(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.subCategoryService.restore(id, user);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.subCategoryService.remove(id);
  }
}
