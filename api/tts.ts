// Vercel serverless function: POST /api/tts → natural speech (Cartesia Sonic). The key stays server-side.
// Self-contained so it deploys without bundling the workspace; voice settings mirror packages/core/src/tts.ts.

const MODEL = 'sonic-3';
const VERSION = '2025-04-16';
const MAX_CHARS = 600;
const VOICES: Record<string, string> = {
  en: 'e6b71342-48f1-4c70-a13a-d197b176ff24', // Sana (Indian English)
  hi: 'e6b71342-48f1-4c70-a13a-d197b176ff24', // Sana
  te: 'cf061d8b-a752-4865-81a2-57570a6e0565', // Ramya
  ta: 'd4470f50-295e-4e11-82a2-158d45bf6abc', // Anitha
  kn: '414a9c07-766e-4eab-87b2-805d424516e8', // Chaitra
};

const clean = (t: string) => t.replace(/₹\s?/g, '').replace(/(\d),(\d)/g, '$1$2').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS);

export async function GET(): Promise<Response> {
  return Response.json({ enabled: !!process.env.CARTESIA_API_KEY, provider: 'cartesia' });
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.CARTESIA_API_KEY;
  if (!key) return Response.json({ error: 'Natural voice is not configured' }, { status: 501 });
  let body: { text?: unknown; lang?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const lang = typeof body.lang === 'string' && VOICES[body.lang] ? body.lang : 'en';
  if (!text || text.length > MAX_CHARS) return Response.json({ error: `Text is required (max ${MAX_CHARS} characters)` }, { status: 400 });

  const res = await fetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST',
    headers: { 'X-API-Key': key, 'Cartesia-Version': VERSION, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_id: MODEL,
      transcript: clean(text),
      voice: { mode: 'id', id: VOICES[lang] },
      language: lang,
      output_format: { container: 'mp3', sample_rate: 44100, bit_rate: 128000 },
    }),
  });
  if (!res.ok) return Response.json({ error: 'Speech service unavailable' }, { status: res.status === 429 ? 429 : 502 });
  return new Response(await res.arrayBuffer(), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=86400' } });
}
