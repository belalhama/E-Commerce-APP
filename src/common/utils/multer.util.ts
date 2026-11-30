import { BadRequestException } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomBytes } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const multer = require('multer');

export interface UploadedImageFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  destination: string;
  filename: string;
  path: string;
}

const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];

export const localImageUpload = (
  folder: string,
  maxSizeBytes = 5 * 1024 * 1024,
): MulterOptions => {
  const uploadDir = path.join(process.cwd(), 'uploads', folder);

  return {
    storage: multer.diskStorage({
      destination: (
        _req: any,
        _file: UploadedImageFile,
        cb: (err: Error | null, destination: string) => void,
      ) => {
        fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
      },
      filename: (
        _req: any,
        file: UploadedImageFile,
        cb: (err: Error | null, filename: string) => void,
      ) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        const uniqueSuffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
        cb(null, `${folder}-${uniqueSuffix}${ext}`);
      },
    }),
    limits: {
      fileSize: maxSizeBytes,
    },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
        return cb(
          new BadRequestException(
            `Unsupported image type "${file.mimetype}". Allowed: jpg, png, webp, gif`,
          ),
          false,
        );
      }
      cb(null, true);
    },
  };
};

export const toPublicUploadPath = (
  folder: string,
  file?: UploadedImageFile,
): string | undefined => {
  if (!file?.filename) {
    return undefined;
  }
  return `/uploads/${folder}/${file.filename}`;
};
