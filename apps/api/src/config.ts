import path from 'node:path';

export const config = {
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '0.0.0.0',
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  maxPhotoBytes: Number(process.env.MAX_PHOTO_BYTES || 6 * 1024 * 1024),
  corsOrigin: process.env.CORS_ORIGIN || true,
};
