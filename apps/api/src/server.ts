import fs from 'node:fs';
import path from 'node:path';
import cors from '@fastify/cors';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { config } from './config.js';
import { MIME, photoDir } from './photos.js';
import { authRoutes } from './routes/auth.js';
import { projectRoutes } from './routes/projects.js';
import { ttsRoutes } from './routes/tts.js';

export function buildServer() {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' }, bodyLimit: 10 * 1024 * 1024 });
  app.register(cors, { origin: config.corsOrigin });

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    if (err instanceof ZodError) return reply.code(400).send({ error: 'Invalid request', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    const code = (err as { statusCode?: number }).statusCode || 500;
    if (code >= 500) app.log.error(err);
    return reply.code(code).send({ error: code >= 500 ? 'Internal server error' : err.message });
  });

  app.register(async (api) => {
    api.get('/health', async () => ({ ok: true, service: 'ghartrack-api', time: new Date().toISOString() }));
    api.register(authRoutes);
    api.register(projectRoutes);
    api.register(ttsRoutes);
    api.get<{ Params: { file: string } }>('/photos/:file', async (req, reply) => {
      const file = path.basename(req.params.file);
      const full = path.join(photoDir, file);
      if (!/^[\w-]+\.(jpg|png|webp|svg)$/.test(file) || !fs.existsSync(full)) return reply.code(404).send({ error: 'Not found' });
      reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      reply.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      return reply.type(MIME[file.split('.').pop()!]).send(fs.createReadStream(full));
    });
  }, { prefix: '/api' });

  return app;
}

const app = buildServer();
app.listen({ port: config.port, host: config.host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => app.close().then(() => process.exit(0)));
