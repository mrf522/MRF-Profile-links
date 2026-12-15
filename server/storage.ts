import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  deleteStoredFileFromMySql,
  isMySqlConfigured,
  loadStoredFileFromMySql,
  saveStoredFileToMySql,
} from './mysql.ts';

function inferMimeTypeFromKey(storageKey: string): string {
  const lower = storageKey.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  return 'application/octet-stream';
}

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
  private readonly inFlightHydrations = new Map<string, Promise<boolean>>();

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

  private async writeLocalAtomic(targetPath: string, buffer: Buffer): Promise<void> {
    const parentDir = path.dirname(targetPath);
    await fs.promises.mkdir(parentDir, { recursive: true, mode: 0o750 });
    const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.promises.writeFile(tmpPath, buffer, { mode: 0o640 });
    await fs.promises.rename(tmpPath, targetPath);
  }

  async putBuffer(storageKey: string, buffer: Buffer): Promise<StoredObjectMeta> {
    const targetPath = this.resolveSafePath(storageKey);
    const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

    if (isMySqlConfigured()) {
      await saveStoredFileToMySql(
        storageKey,
        buffer,
        inferMimeTypeFromKey(storageKey),
        sha256Hash
      );
    }

    await this.writeLocalAtomic(targetPath, buffer);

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
    let targetPath: string;
    try {
      targetPath = this.resolveSafePath(storageKey);
    } catch {
      return false;
    }

    try {
      await fs.promises.access(targetPath, fs.constants.R_OK);
      return true;
    } catch {
      // Cache miss on local disk: re-hydrate from MySQL if configured
    }

    if (!isMySqlConfigured()) {
      return false;
    }

    const existingPromise = this.inFlightHydrations.get(storageKey);
    if (existingPromise) {
      return existingPromise;
    }

    const hydrationPromise = (async () => {
      try {
        const buffer = await loadStoredFileFromMySql(storageKey);
        if (!buffer) return false;
        await this.writeLocalAtomic(targetPath, buffer);
        return true;
      } catch (err) {
        console.error(`Failed to re-hydrate stored file ${storageKey} from MySQL:`, err);
        return false;
      } finally {
        this.inFlightHydrations.delete(storageKey);
      }
    })();

    this.inFlightHydrations.set(storageKey, hydrationPromise);
    return hydrationPromise;
  }

  async delete(storageKey: string): Promise<boolean> {
    let deletedLocal = false;
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await fs.promises.unlink(targetPath);
      deletedLocal = true;
    } catch {
      deletedLocal = false;
    }

    if (isMySqlConfigured()) {
      await deleteStoredFileFromMySql(storageKey).catch((err) => {
        console.error(`Failed to delete stored file ${storageKey} from MySQL:`, err);
      });
    }

    return deletedLocal;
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
