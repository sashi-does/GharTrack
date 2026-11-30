// Email + password auth with scrypt hashing and HMAC-signed session tokens.
// No external secrets required: a signing key is generated on first start and kept on the data volume
// (override with AUTH_SECRET).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.js';

const keyFile = path.join(config.dataDir, 'auth.key');
const SECRET: Buffer = process.env.AUTH_SECRET
  ? Buffer.from(process.env.AUTH_SECRET)
  : fs.existsSync(keyFile)
    ? fs.readFileSync(keyFile)
    : (() => { const k = crypto.randomBytes(48); fs.writeFileSync(keyFile, k, { mode: 0o600 }); return k; })();

const TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [scheme, s, h] = stored.split('$');
  if (scheme !== 'scrypt' || !s || !h) return false;
  const expected = Buffer.from(h, 'base64');
  const actual = crypto.scryptSync(pw, Buffer.from(s, 'base64'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const sign = (data: string) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

export function issueToken(userId: string): string {
  const payload = b64u(JSON.stringify({ sub: userId, exp: Date.now() + TOKEN_TTL_MS }));
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (expected.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof sub === 'string' && exp > Date.now() ? sub : null;
  } catch { return null; }
}

declare module 'fastify' {
  interface FastifyRequest { userId: string }
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  const uid = readToken(h?.startsWith('Bearer ') ? h.slice(7) : undefined);
  if (!uid) return reply.code(401).send({ error: 'Please sign in' });
  req.userId = uid;
}
