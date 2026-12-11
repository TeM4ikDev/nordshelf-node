import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { ProductImage } from '@prisma/client';
import { Tx } from '@/prisma/transaction';
import { ImageNotFoundException, UnsupportedImageException } from '../exceptions/product.exceptions';
import { ImageStorageService } from './image-storage.service';
import { ProductsService } from '../products.service';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

@Injectable()
export class ImagesService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly storage: ImageStorageService,
    private readonly products: ProductsService,
  ) {}

  async list(productId: number): Promise<ProductImage[]> {
    await this.products.getById(productId);
    return this.db.productImage.findMany({ where: { productId }, orderBy: [{ position: 'asc' }, { id: 'asc' }] });
  }

  async upload(productId: number, file: UploadedImage | undefined): Promise<ProductImage> {
    await this.products.getById(productId);
    if (
      !file ||
      !this.storage.isSupported(file.mimetype) ||
      file.size > MAX_IMAGE_BYTES ||
      !this.storage.matchesSignature(file.buffer, file.mimetype)
    ) {
      throw new UnsupportedImageException();
    }
    const url = await this.storage.save(file.buffer, file.mimetype);
    const last = await this.db.productImage.aggregate({ where: { productId }, _max: { position: true } });
    return this.db.productImage.create({
      data: {
        productId,
        url,
        originalName: file.originalname,
        mime: file.mimetype,
        sizeBytes: file.size,
        position: (last._max.position ?? -1) + 1,
      },
    });
  }

  async delete(productId: number, imageId: number): Promise<void> {
    await this.products.getById(productId);
    const image = await this.db.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) {
      throw new ImageNotFoundException();
    }
    await this.db.productImage.delete({ where: { id: imageId } });
    await this.storage.remove(image.url);
  }
}
