import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { UserRepository } from '../../DB/repositories/user.repository';
import { UserDocument } from '../../DB/models/user.model';
import {
  AddAddressDto,
  ChangePasswordDto,
  UpdateProfileDto,
  UpdateUserRoleDto,
} from './dto/user.dto';
import { comparePassword } from '../../common/utils/hash.util';

@Injectable()
export class UserService {
  constructor(private readonly userRepository: UserRepository) {}

  async getProfile(user: UserDocument) {
    return {
      message: 'User profile retrieved successfully',
      user,
    };
  }

  async updateProfile(
    user: UserDocument,
    dto: UpdateProfileDto,
    uploadedAvatarPath?: string,
  ) {
    const updateData: Record<string, any> = { ...dto };
    if (uploadedAvatarPath) {
      updateData.avatar = uploadedAvatarPath;
    }

    const updated = await this.userRepository.findByIdAndUpdate(
      user._id,
      updateData,
    );
    if (!updated) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'Profile updated successfully',
      user: updated,
    };
  }

  async changePassword(user: UserDocument, dto: ChangePasswordDto) {
    const currentUser = await this.userRepository.findById(user._id);
    if (!currentUser) {
      throw new NotFoundException('User not found');
    }

    const isMatch = await comparePassword(
      dto.oldPassword,
      currentUser.password,
    );
    if (!isMatch) {
      throw new BadRequestException('Current password is incorrect');
    }

    currentUser.password = dto.newPassword;
    await currentUser.save();

    return {
      message: 'Password changed successfully',
    };
  }

  async getAddresses(user: UserDocument) {
    const freshUser = await this.userRepository.findById(user._id);
    return {
      message: 'Shipping addresses retrieved successfully',
      addresses: freshUser?.addresses || [],
    };
  }

  async addAddress(user: UserDocument, dto: AddAddressDto) {
    const freshUser = await this.userRepository.findById(user._id);
    if (!freshUser) {
      throw new NotFoundException('User not found');
    }

    const shouldBeDefault =
      dto.isDefault || freshUser.addresses.length === 0;
    if (shouldBeDefault) {
      freshUser.addresses.forEach((addr) => {
        addr.isDefault = false;
      });
    }

    freshUser.addresses.push({
      ...dto,
      isDefault: shouldBeDefault,
    });
    await freshUser.save();

    return {
      message: 'Shipping address added successfully',
      addresses: freshUser.addresses,
    };
  }

  async setDefaultAddress(user: UserDocument, addressId: string) {
    if (!Types.ObjectId.isValid(addressId)) {
      throw new BadRequestException('Invalid address ID');
    }

    const freshUser = await this.userRepository.findById(user._id);
    if (!freshUser) {
      throw new NotFoundException('User not found');
    }

    const target = freshUser.addresses.find(
      (a) => a._id?.toString() === addressId,
    );
    if (!target) {
      throw new NotFoundException('Address not found');
    }

    freshUser.addresses.forEach((a) => {
      a.isDefault = a._id?.toString() === addressId;
    });
    await freshUser.save();

    return {
      message: 'Default shipping address updated successfully',
      addresses: freshUser.addresses,
    };
  }

  async removeAddress(user: UserDocument, addressId: string) {
    if (!Types.ObjectId.isValid(addressId)) {
      throw new BadRequestException('Invalid address ID');
    }

    const freshUser = await this.userRepository.findById(user._id);
    if (!freshUser) {
      throw new NotFoundException('User not found');
    }

    const beforeCount = freshUser.addresses.length;
    freshUser.addresses = freshUser.addresses.filter(
      (a) => a._id?.toString() !== addressId,
    );

    if (freshUser.addresses.length === beforeCount) {
      throw new NotFoundException('Address not found');
    }

    if (
      freshUser.addresses.length > 0 &&
      !freshUser.addresses.some((a) => a.isDefault)
    ) {
      freshUser.addresses[0].isDefault = true;
    }

    await freshUser.save();

    return {
      message: 'Shipping address removed successfully',
      addresses: freshUser.addresses,
    };
  }

  async toggleWishlist(user: UserDocument, productId: string) {
    if (!Types.ObjectId.isValid(productId)) {
      throw new BadRequestException('Invalid product ID');
    }

    const existsInWishlist = user.wishlist.some(
      (id) => id.toString() === productId,
    );

    const update = existsInWishlist
      ? { $pull: { wishlist: new Types.ObjectId(productId) } }
      : { $addToSet: { wishlist: new Types.ObjectId(productId) } };

    const updated = await this.userRepository.findByIdAndUpdate(
      user._id,
      update,
      { new: true, populate: 'wishlist' },
    );

    return {
      message: existsInWishlist
        ? 'Product removed from wishlist'
        : 'Product added to wishlist',
      wishlist: updated?.wishlist || [],
    };
  }

  async getWishlist(user: UserDocument) {
    const populated = await this.userRepository.findById(user._id, undefined, {
      populate: 'wishlist',
    });
    return {
      message: 'Wishlist retrieved successfully',
      wishlist: populated?.wishlist || [],
    };
  }

  async findAllUsers(page = 1, limit = 10) {
    const result = await this.userRepository.findPaginated(
      { isDeleted: false },
      { page, limit },
    );
    return {
      message: 'Users retrieved successfully',
      ...result,
    };
  }

  async updateUserRole(userId: string, dto: UpdateUserRoleDto) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Invalid user ID');
    }
    const updated = await this.userRepository.findByIdAndUpdate(userId, {
      role: dto.role,
    });
    if (!updated) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'User role updated successfully',
      user: updated,
    };
  }

  async deactivateUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Invalid user ID');
    }
    const updated = await this.userRepository.findByIdAndUpdate(userId, {
      isDeleted: true,
    });
    if (!updated) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'User account deactivated successfully',
    };
  }

  async restoreUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Invalid user ID');
    }
    const updated = await this.userRepository.findByIdAndUpdate(userId, {
      isDeleted: false,
    });
    if (!updated) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'User account restored successfully',
      user: updated,
    };
  }
}
