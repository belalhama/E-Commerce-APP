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
import { UserService } from './user.service';
import { AuthGuard } from '../../common/guards/auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import {
  localImageUpload,
  toPublicUploadPath,
} from '../../common/utils/multer.util';
import type { UploadedImageFile } from '../../common/utils/multer.util';
import type { UserDocument } from '../../DB/models/user.model';
import {
  AddAddressDto,
  ChangePasswordDto,
  UpdateProfileDto,
  UpdateUserRoleDto,
} from './dto/user.dto';

@UseGuards(AuthGuard, RolesGuard)
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('profile')
  getProfile(@CurrentUser() user: UserDocument) {
    return this.userService.getProfile(user);
  }

  @Patch('profile')
  @UseInterceptors(FileInterceptor('avatar', localImageUpload('users')))
  updateProfile(
    @CurrentUser() user: UserDocument,
    @Body() dto: UpdateProfileDto,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    return this.userService.updateProfile(
      user,
      dto,
      toPublicUploadPath('users', file),
    );
  }

  @Patch('change-password')
  changePassword(
    @CurrentUser() user: UserDocument,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.userService.changePassword(user, dto);
  }

  @Get('addresses')
  getAddresses(@CurrentUser() user: UserDocument) {
    return this.userService.getAddresses(user);
  }

  @Post('addresses')
  addAddress(@CurrentUser() user: UserDocument, @Body() dto: AddAddressDto) {
    return this.userService.addAddress(user, dto);
  }

  @Patch('addresses/:addressId/default')
  setDefaultAddress(
    @CurrentUser() user: UserDocument,
    @Param('addressId') addressId: string,
  ) {
    return this.userService.setDefaultAddress(user, addressId);
  }

  @Delete('addresses/:addressId')
  removeAddress(
    @CurrentUser() user: UserDocument,
    @Param('addressId') addressId: string,
  ) {
    return this.userService.removeAddress(user, addressId);
  }

  @Get('wishlist')
  getWishlist(@CurrentUser() user: UserDocument) {
    return this.userService.getWishlist(user);
  }

  @Post('wishlist/:productId')
  toggleWishlist(
    @CurrentUser() user: UserDocument,
    @Param('productId') productId: string,
  ) {
    return this.userService.toggleWishlist(user, productId);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  findAllUsers(@Query('page') page?: number, @Query('limit') limit?: number) {
    return this.userService.findAllUsers(page, limit);
  }

  @Patch(':id/role')
  @Roles(UserRole.ADMIN)
  updateUserRole(@Param('id') id: string, @Body() dto: UpdateUserRoleDto) {
    return this.userService.updateUserRole(id, dto);
  }

  @Patch(':id/restore')
  @Roles(UserRole.ADMIN)
  restoreUser(@Param('id') id: string) {
    return this.userService.restoreUser(id);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  deactivateUser(@Param('id') id: string) {
    return this.userService.deactivateUser(id);
  }
}
