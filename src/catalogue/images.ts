import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { AuthError } from '../auth/service.js';

export const MAX_UPLOAD = 5 * 1024 * 1024;
export async function normalizeImage(input: Buffer, mime: string) {
  if (!Buffer.isBuffer(input) || input.length === 0) throw new AuthError(400, 'INVALID_IMAGE');
  if (input.length > MAX_UPLOAD) throw new AuthError(413, 'IMAGE_TOO_LARGE');
  const formats: Record<string, string> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!formats[mime]) throw new AuthError(415, 'UNSUPPORTED_IMAGE_TYPE');
  try {
    const decoder = sharp(input, { limitInputPixels: 16_000_000, failOn: 'warning', animated: false });
    const metadata = await decoder.metadata();
    if (metadata.format !== formats[mime] || (metadata.pages ?? 1) !== 1) throw new Error('Unsupported image');
    const { data, info } = await decoder.rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
    if (data.length > MAX_UPLOAD) throw new Error('Image too large');
    return { data, width: info.width, height: info.height, mime: 'image/webp', byteSize: data.length,
      contentHash: createHash('sha256').update(data).digest('hex') };
  } catch { throw new AuthError(400, 'INVALID_IMAGE'); }
}
