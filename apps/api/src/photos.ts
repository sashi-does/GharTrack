// Stores photos (data URLs from the client) as files on the data volume.
import fs from 'node:fs';
import path from 'node:path';
import { newId } from '@ghartrack/core';
import { config } from './config.js';

export const photoDir = path.join(config.dataDir, 'photos');
fs.mkdirSync(photoDir, { recursive: true });

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
export const MIME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));

/** Accepts a data: URL and returns a served URL. Non-data URLs (already stored) pass through. */
export function persistPhoto(photo: string | null | undefined): string | null {
  if (!photo) return null;
  if (!photo.startsWith('data:')) return photo.startsWith('/api/photos/') ? photo : null;
  const m = photo.match(/^data:([\w/+.-]+);base64,(.+)$/);
  if (!m || !EXT[m[1]]) throw Object.assign(new Error('Unsupported photo format'), { statusCode: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > config.maxPhotoBytes) throw Object.assign(new Error('Photo too large'), { statusCode: 413 });
  const file = `${newId()}.${EXT[m[1]]}`;
  fs.writeFileSync(path.join(photoDir, file), buf);
  return `/api/photos/${file}`;
}
