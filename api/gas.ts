import type { IncomingMessage, ServerResponse } from 'node:http';

const TLC_GAS_URL =
  process.env.TLC_GAS_URL ||
  'https://script.google.com/macros/s/AKfycbxv27LN55uQg2ehxIf_4jN9rHdQganq8nKZz0OabGEhrfigkB2bfJb6FXMhnfqcWBw/exec';

const TLC_API_KEY = process.env.TLC_API_KEY || 'TLC_Pune_2026_Secret!';

type VercelRequest = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function readBody(req: VercelRequest): Promise<string> {
  if (typeof req.body === 'string') return req.body;
  if (req.body !== undefined && req.body !== null) {
    return JSON.stringify(req.body);
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 2_000_000) throw new Error('Request body exceeds 2 MB');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { ok: false, error: 'Method not allowed' });
  }

  try {
    if (req.method === 'GET') {
      const incoming = new URL(req.url || '/api/gas', 'https://localhost');
      const params = new URLSearchParams(incoming.search);
      for (const [key, value] of Object.entries(req.query || {})) {
        if (!params.has(key) && typeof value === 'string' && value !== '') {
          params.set(key, value);
        }
      }
      if (!params.get('api_key')) {
        params.set('api_key', TLC_API_KEY);
      }

      const upstreamUrl = `${TLC_GAS_URL}?${params.toString()}`;
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        redirect: 'follow',
      });
      const rawResponse = await upstream.text();
      try {
        return send(res, upstream.status, JSON.parse(rawResponse));
      } catch {
        return send(res, 502, {
          ok: false,
          error: 'Google Apps Script returned a non-JSON response',
        });
      }
    }

    // POST handler: ensure api_key & action in body, send with Content-Type: text/plain;charset=utf-8
    const raw = await readBody(req);
    let payload: Record<string, any> = {};
    try {
      payload = JSON.parse(raw);
    } catch {
      return send(res, 400, { ok: false, error: 'Invalid JSON payload' });
    }

    if (!payload.api_key) {
      payload.api_key = TLC_API_KEY;
    }

    const upstream = await fetch(TLC_GAS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });

    const rawResponse = await upstream.text();
    try {
      return send(res, upstream.status, JSON.parse(rawResponse));
    } catch {
      return send(res, 502, {
        ok: false,
        error: 'Google Apps Script returned a non-JSON response',
      });
    }
  } catch (error: any) {
    console.error('TLC GAS proxy failed:', error);
    return send(res, 502, {
      ok: false,
      error: error?.message || 'Unable to reach Google Apps Script',
    });
  }
}
