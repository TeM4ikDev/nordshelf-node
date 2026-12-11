import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const UPLOADS_URL_PREFIX = '/api/uploads/';
const UPLOADS_DIRECTORY = 'uploads';
type SignatureByte = number | null;

const SIGNATURES: Record<string, SignatureByte[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/webp': [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
};

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

@Injectable()
export class ImageStorageService {
  private readonly logger = new Logger(ImageStorageService.name);
  private readonly root = join(process.cwd(), UPLOADS_DIRECTORY);

  isSupported(mime: string): boolean {
    return mime in EXTENSIONS;
  }

  matchesSignature(content: Buffer, mime: string): boolean {
    const signature = SIGNATURES[mime];
    if (!signature) {
      return false;
    }
    const head = content.subarray(0, signature.length);
    return signature.every((byte, index) => byte === null || head[index] === byte);
  }

  async save(content: Buffer, mime: string): Promise<string> {
    const fileName = `${randomUUID()}.${EXTENSIONS[mime]}`;
    await mkdir(this.root, { recursive: true });
    await writeFile(join(this.root, fileName), content);
    return `${UPLOADS_URL_PREFIX}${fileName}`;
  }

  async remove(url: string): Promise<void> {
    if (!url.startsWith(UPLOADS_URL_PREFIX)) {
      return;
    }
    try {
      await unlink(join(this.root, url.slice(UPLOADS_URL_PREFIX.length)));
    } catch (error) {
      this.logger.warn(`Could not remove ${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
