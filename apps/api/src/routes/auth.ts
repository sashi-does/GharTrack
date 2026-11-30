import type { FastifyInstance } from 'fastify';
import { demoProject, newId } from '@ghartrack/core';
import { z } from 'zod';
import { hashPassword, issueToken, requireAuth, verifyPassword } from '../auth.js';
import { repo, users } from '../db.js';
import { persistPhoto } from '../photos.js';

const lang = z.enum(['en', 'hi', 'te', 'ta', 'kn']);
const signupSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(60),
  email: z.string().trim().toLowerCase().email('Please enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  lang: lang.default('en'),
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(100) });
const meSchema = z.object({ name: z.string().trim().min(2).max(60).optional(), lang: lang.optional() });

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/signup', async (req, reply) => {
    const body = signupSchema.parse(req.body);
    if (users.byEmail(body.email)) return reply.code(409).send({ error: 'An account with this email already exists. Please sign in.' });
    const user = { id: newId(), name: body.name, email: body.email, lang: body.lang };
    users.create({ ...user, passwordHash: hashPassword(body.password) });
    reply.code(201);
    return { token: issueToken(user.id), user };
  });

  app.post('/auth/login', async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const u = users.byEmail(body.email);
    if (!u || !verifyPassword(body.password, u.passwordHash)) return reply.code(401).send({ error: 'Email or password is incorrect' });
    const { passwordHash: _p, ...user } = u;
    void _p;
    return { token: issueToken(user.id), user };
  });

  /** One-click demo: a fresh account with a sample home already under construction. */
  app.post('/auth/demo', async (_req, reply) => {
    const id = newId();
    const user = { id, name: 'Ravi Kumar', email: `demo-${id}@demo.ghartrack.app`, lang: 'en' };
    users.create({ ...user, passwordHash: hashPassword(newId()) });
    const p = demoProject();
    for (const e of p.entries) e.photo = persistPhoto(e.photo);
    repo.create(p, id);
    reply.code(201);
    return { token: issueToken(id), user };
  });

  app.get('/auth/me', { preHandler: requireAuth }, async (req, reply) => {
    const u = users.byId(req.userId);
    return u ?? reply.code(401).send({ error: 'Please sign in' });
  });

  app.patch('/auth/me', { preHandler: requireAuth }, async (req) => {
    users.update(req.userId, meSchema.parse(req.body));
    return users.byId(req.userId);
  });
}
