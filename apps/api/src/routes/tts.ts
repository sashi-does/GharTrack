import type { FastifyInstance } from 'fastify';
import { synthesizeCartesia, TTS_MAX_CHARS, type LangCode } from '@ghartrack/core';
import { z } from 'zod';

const schema = z.object({ text: z.string().trim().min(1).max(TTS_MAX_CHARS), lang: z.enum(['en', 'hi', 'te', 'ta', 'kn']).default('en') });
const cache = new Map<string, Buffer>();
const CACHE_MAX = 300;

/** POST /api/tts → audio/mpeg. Returns 501 when no CARTESIA_API_KEY is configured (client then uses the browser voice). */
export async function ttsRoutes(app: FastifyInstance) {
  app.get('/tts', async () => ({ enabled: !!process.env.CARTESIA_API_KEY, provider: 'cartesia' }));
  app.post('/tts', async (req, reply) => {
    const key = process.env.CARTESIA_API_KEY;
    if (!key) return reply.code(501).send({ error: 'Natural voice is not configured' });
    const { text, lang } = schema.parse(req.body);
    const ck = `${lang}|${text}`;
    let audio = cache.get(ck);
    if (!audio) {
      audio = Buffer.from(await synthesizeCartesia(text, lang as LangCode, key));
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(ck, audio);
    }
    return reply.header('Cache-Control', 'private, max-age=86400').type('audio/mpeg').send(audio);
  });
}
