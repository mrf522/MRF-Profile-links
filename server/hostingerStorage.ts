import { Readable } from 'node:stream';
import * as ftp from 'basic-ftp';

export type HostingerStorageMode = 'ftp' | 'http' | 'local';
export type HostingerMediaFolder = 'avatars' | 'videos' | 'merchant_qr';

export interface HostingerStorageStatus {
  enabled: boolean;
  mode: HostingerStorageMode;
  publicHost: string | null;
}

const SAFE_MEDIA_FILENAME_RE = /^[a-f0-9-]{36}\.(?:png|jpg|webp|gif|mp4|webm|mov)$/i;

function readFtpConfig() {
  const host = (process.env.HOSTINGER_FTP_HOST || '').trim();
  const user = (process.env.HOSTINGER_FTP_USER || '').trim();
  const password = process.env.HOSTINGER_FTP_PASSWORD || '';
  const publicBaseRaw = (process.env.HOSTINGER_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  const remoteDirRaw = (process.env.HOSTINGER_FTP_REMOTE_DIR || '/public_html/mrfqr-uploads')
    .trim()
    .replace(/\/+$/, '');
  const port = Number(process.env.HOSTINGER_FTP_PORT || 21) || 21;
  const secureEnv = (process.env.HOSTINGER_FTP_SECURE || 'false').trim().toLowerCase();
  const secure: boolean | 'implicit' =
    secureEnv === 'implicit' ? 'implicit' : secureEnv === 'true' || secureEnv === '1';

  if (!host || !user || !password || !/^https?:\/\//i.test(publicBaseRaw)) {
    return null;
  }

  return {
    host,
    port,
    user,
    password,
    secure,
    remoteDir: remoteDirRaw || '/public_html/mrfqr-uploads',
    publicBaseUrl: publicBaseRaw,
  };
}

function readHttpConfig() {
  const uploadUrl = (process.env.HOSTINGER_UPLOAD_URL || '').trim();
  const token = (process.env.HOSTINGER_UPLOAD_TOKEN || '').trim();
  if (!/^https?:\/\//i.test(uploadUrl)) {
    return null;
  }
  return { uploadUrl, token };
}

export function getHostingerStorageStatus(): HostingerStorageStatus {
  const ftpCfg = readFtpConfig();
  if (ftpCfg) {
    let publicHost: string | null = null;
    try {
      publicHost = new URL(ftpCfg.publicBaseUrl).hostname;
    } catch {
      publicHost = null;
    }
    return { enabled: true, mode: 'ftp', publicHost };
  }

  const httpCfg = readHttpConfig();
  if (httpCfg) {
    let publicHost: string | null = null;
    try {
      publicHost = new URL(httpCfg.uploadUrl).hostname;
    } catch {
      publicHost = null;
    }
    return { enabled: true, mode: 'http', publicHost };
  }

  return { enabled: false, mode: 'local', publicHost: null };
}

export function isHostingerConfigured(): boolean {
  return getHostingerStorageStatus().enabled;
}

function resolveFolderPaths(baseRemote: string, basePublic: string, folder: HostingerMediaFolder) {
  const suffix = `/${folder}`;
  const remoteDir = baseRemote.toLowerCase().endsWith(suffix)
    ? baseRemote
    : `${baseRemote}${suffix}`;
  const publicDir = basePublic.toLowerCase().endsWith(suffix)
    ? basePublic
    : `${basePublic}${suffix}`;
  return { remoteDir, publicDir };
}

export async function uploadBufferToHostinger(
  folder: HostingerMediaFolder,
  filename: string,
  buffer: Buffer,
  mimeType: string
): Promise<{ publicUrl: string; mode: 'ftp' | 'http' }> {
  if (!SAFE_MEDIA_FILENAME_RE.test(filename)) {
    throw new Error('Invalid media filename');
  }

  const ftpCfg = readFtpConfig();
  if (ftpCfg) {
    const { remoteDir, publicDir } = resolveFolderPaths(
      ftpCfg.remoteDir,
      ftpCfg.publicBaseUrl,
      folder
    );
    const client = new ftp.Client(15000);
    try {
      await client.access({
        host: ftpCfg.host,
        port: ftpCfg.port,
        user: ftpCfg.user,
        password: ftpCfg.password,
        secure: ftpCfg.secure,
      });
      await client.ensureDir(remoteDir);
      await client.uploadFrom(Readable.from(buffer), filename);
    } finally {
      client.close();
    }

    return {
      publicUrl: `${publicDir}/${filename}?v=${Date.now()}`,
      mode: 'ftp',
    };
  }

  const httpCfg = readHttpConfig();
  if (httpCfg) {
    const form = new FormData();
    form.append('folder', folder);
    form.append('filename', filename);
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), filename);

    const headers: Record<string, string> = {};
    if (httpCfg.token) {
      headers.Authorization = `Bearer ${httpCfg.token}`;
    }

    const res = await fetch(httpCfg.uploadUrl, {
      method: 'POST',
      headers,
      body: form,
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Hostinger HTTP upload failed (${res.status}): ${errText.slice(0, 160)}`);
    }

    const data = (await res.json().catch(() => ({}))) as { url?: unknown };
    const returnedUrl = typeof data.url === 'string' ? data.url.trim() : '';
    if (!/^https?:\/\//i.test(returnedUrl)) {
      throw new Error('Hostinger upload endpoint did not return a valid public URL.');
    }

    return {
      publicUrl: returnedUrl,
      mode: 'http',
    };
  }

  throw new Error('Hostinger storage is not configured.');
}

export async function deleteHostingerAssetByUrl(assetUrl: string | null | undefined): Promise<void> {
  if (!assetUrl || !/^https?:\/\//i.test(assetUrl.trim())) return;

  const cleanUrl = assetUrl.trim().split('?')[0].split('#')[0];

  const ftpCfg = readFtpConfig();
  if (ftpCfg) {
    const baseLower = ftpCfg.publicBaseUrl.toLowerCase();
    if (!cleanUrl.toLowerCase().startsWith(baseLower)) {
      return;
    }

    const remainder = cleanUrl.slice(ftpCfg.publicBaseUrl.length).replace(/^\/+/, '');
    const parts = remainder.split('/').filter(Boolean);
    const filename = parts[parts.length - 1] || '';
    if (!SAFE_MEDIA_FILENAME_RE.test(filename)) {
      return;
    }

    // Determine folder if present in remainder, else let remoteDir serve directly
    let remotePath = `${ftpCfg.remoteDir}/${remainder}`;
    const baseEndsWithFolder = /^\/(?:avatars|videos|merchant_qr)$/i.test(
      ftpCfg.remoteDir.slice(ftpCfg.remoteDir.lastIndexOf('/'))
    );
    if (baseEndsWithFolder && parts.length === 1) {
      remotePath = `${ftpCfg.remoteDir}/${filename}`;
    }

    const client = new ftp.Client(12000);
    try {
      await client.access({
        host: ftpCfg.host,
        port: ftpCfg.port,
        user: ftpCfg.user,
        password: ftpCfg.password,
        secure: ftpCfg.secure,
      });
      await client.remove(remotePath);
    } catch {
      // Best-effort remote cleanup
    } finally {
      client.close();
    }
    return;
  }

  const httpCfg = readHttpConfig();
  if (httpCfg) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (httpCfg.token) {
        headers.Authorization = `Bearer ${httpCfg.token}`;
      }
      await fetch(httpCfg.uploadUrl, {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ url: cleanUrl }),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      // Best-effort remote cleanup
    }
  }
}
