import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ProductService } from './product.service';
import {
  CreateProductDto,
  ProductQueryDto,
  UpdateProductDto,
} from './dto/createproduct.dto';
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
@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'mainImage', maxCount: 1 },
        { name: 'subImages', maxCount: 5 },
      ],
      localImageUpload('products'),
    ),
  )
  create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user: UserDocument,
    @UploadedFiles()
    files?: {
      mainImage?: UploadedImageFile[];
      subImages?: UploadedImageFile[];
    },
  ) {
    const mainImage = toPublicUploadPath('products', files?.mainImage?.[0]);
    const subImages = files?.subImages
      ?.map((f) => toPublicUploadPath('products', f))
      .filter((p): p is string => Boolean(p));

    return this.productService.create(dto, user, { mainImage, subImages });
  }

  @Get()
  @Public()
  findAll(@Query() query: ProductQueryDto) {
    return this.productService.findAll(query);
  }

  @Get(':idOrSlug')
  @Public()
  findOne(@Param('idOrSlug') idOrSlug: string) {
    return this.productService.findOne(idOrSlug);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'mainImage', maxCount: 1 },
        { name: 'subImages', maxCount: 5 },
      ],
      localImageUpload('products'),
    ),
  )
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: UserDocument,
    @UploadedFiles()
    files?: {
      mainImage?: UploadedImageFile[];
      subImages?: UploadedImageFile[];
    },
  ) {
    const mainImage = toPublicUploadPath('products', files?.mainImage?.[0]);
    const subImages = files?.subImages
      ?.map((f) => toPublicUploadPath('products', f))
      .filter((p): p is string => Boolean(p));

    return this.productService.update(id, dto, user, { mainImage, subImages });
  }

  @Patch(':id/freeze')
  @Roles(UserRole.ADMIN)
  freeze(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.productService.freeze(id, user);
  }

  @Patch(':id/restore')
  @Roles(UserRole.ADMIN)
  restore(@Param('id') id: string, @CurrentUser() user: UserDocument) {
    return this.productService.restore(id, user);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.productService.remove(id);
  }
}
