import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';

export interface StoredObjectMeta {
  storageKey: string;
  sizeBytes: number;
  sha256Hash: string;
}

export interface StorageAdapter {
  readonly providerCode: string;
  readonly driver: 'local' | 's3';
  putBuffer(storageKey: string, buffer: Buffer): Promise<StoredObjectMeta>;
  getStream(storageKey: string): Readable;
  exists(storageKey: string): Promise<boolean>;
  delete(storageKey: string): Promise<boolean>;
  getSize(storageKey: string): Promise<number>;
  healthCheck(): Promise<boolean>;
}

export class LocalDiskStorageAdapter implements StorageAdapter {
  public readonly providerCode = 'hostinger_local';
  public readonly driver = 'local' as const;
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true, mode: 0o750 });
  }

  private resolveSafePath(storageKey: string): string {
    const cleanKey = storageKey.replace(/^\/+/, '');
    if (!cleanKey || cleanKey.includes('\0')) {
      throw new Error('Invalid storage key');
    }
    const resolved = path.resolve(this.baseDir, cleanKey);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Path traversal rejected');
    }
    return resolved;
  }

  async putBuffer(storageKey: string, buffer: Buffer): Promise<StoredObjectMeta> {
    const targetPath = this.resolveSafePath(storageKey);
    const parentDir = path.dirname(targetPath);
    await fs.promises.mkdir(parentDir, { recursive: true, mode: 0o750 });

    const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.promises.writeFile(tmpPath, buffer, { mode: 0o640 });
    await fs.promises.rename(tmpPath, targetPath);

    const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
    return {
      storageKey,
      sizeBytes: buffer.length,
      sha256Hash,
    };
  }

  getStream(storageKey: string, range?: { start: number; end: number }): Readable {
    const targetPath = this.resolveSafePath(storageKey);
    if (!fs.existsSync(targetPath)) {
      throw new Error('Stored file not found');
    }
    if (range) {
      return fs.createReadStream(targetPath, { start: range.start, end: range.end });
    }
    return fs.createReadStream(targetPath);
  }

  async exists(storageKey: string): Promise<boolean> {
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await fs.promises.access(targetPath, fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  async delete(storageKey: string): Promise<boolean> {
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await fs.promises.unlink(targetPath);
      return true;
    } catch {
      return false;
    }
  }

  async getSize(storageKey: string): Promise<number> {
    const targetPath = this.resolveSafePath(storageKey);
    const stat = await fs.promises.stat(targetPath);
    return stat.size;
  }

  async healthCheck(): Promise<boolean> {
    try {
      await fs.promises.access(this.baseDir, fs.constants.R_OK | fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
}

export function generatePdfStorageKey(): string {
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = crypto.randomUUID();
  return `pdfs/${year}/${month}/${id}.pdf`;
}

export function generateAvatarStorageKey(ext: 'png' | 'jpg' | 'webp' | 'gif'): string {
  const id = crypto.randomUUID();
  return `avatars/${id}.${ext}`;
}

export function generateVideoStorageKey(ext: 'mp4' | 'webm' | 'mov'): string {
  const id = crypto.randomUUID();
  return `videos/${id}.${ext}`;
}

export function generateMerchantQrStorageKey(ext: 'png' | 'jpg' | 'webp' | 'gif'): string {
  const id = crypto.randomUUID();
  return `merchant_qr/${id}.${ext}`;
}

export const PRIVATE_STORAGE_ROOT = path.resolve(process.cwd(), 'private_storage');
export const localStorageAdapter = new LocalDiskStorageAdapter(PRIVATE_STORAGE_ROOT);
