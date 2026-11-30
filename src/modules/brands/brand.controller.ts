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
import { BrandService } from './brand.service';
import { CreateBrandDto, UpdateBrandDto } from './dto/createBrand.dto';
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
@Controller('brands')
export class BrandController {
  constructor(private readonly brandService: BrandService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @UseInterceptors(FileInterceptor('image', localImageUpload('brands')))
  create(
    @Body() dto: CreateBrandDto,
    @CurrentUser() user: UserDocument,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.brandService.create(
      dto,
      user,
      toPublicUploadPath('brands', file),
    );
  }

  @Get()
  @Public()
  findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    return this.brandService.findAll(page, limit, search);
  }

  @Get(':idOrSlug')
  @Public()
  findOne(@Param('idOrSlug') idOrSlug: string) {
    return this.brandService.findOne(idOrSlug);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @UseInterceptors(FileInterceptor('image', localImageUpload('brands')))
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBrandDto,
    @CurrentUser() user: UserDocument,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.brandService.update(
      id,
      dto,
      user,
      toPublicUploadPath('brands', file),
    );
  }

  @Patch(':id/freeze')
  @Roles(UserRole.ADMIN)
  freeze(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.brandService.freeze(id, user);
  }

  @Patch(':id/restore')
  @Roles(UserRole.ADMIN)
  restore(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.brandService.restore(id, user);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.brandService.remove(id);
  }
}
