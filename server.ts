import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
// Accept both text/plain (CORS-safe iPhone Safari format) and application/json
app.use(express.text({ type: ['text/plain', 'text/*'], limit: '5mb' }));
app.use(express.json({ limit: '5mb' }));

const TLC_GAS_URL =
  process.env.TLC_GAS_URL ||
  'https://script.google.com/macros/s/AKfycbxv27LN55uQg2ehxIf_4jN9rHdQganq8nKZz0OabGEhrfigkB2bfJb6FXMhnfqcWBw/exec';

const TLC_API_KEY = process.env.TLC_API_KEY || 'TLC_Pune_2026_Secret!';

// GET proxy for TLC Master Sheet (Schema v2)
app.get('/api/gas', async (req, res) => {
  try {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === 'string' && value !== '') {
        params.set(key, value);
      }
    }
    if (!params.get('api_key')) {
      params.set('api_key', TLC_API_KEY);
    }

    const targetUrl = `${TLC_GAS_URL}?${params.toString()}`;
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
    });

    const text = await upstream.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return res.status(502).json({
        ok: false,
        error: 'Google Apps Script returned a non-JSON response',
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.status(upstream.status).json(parsed);
  } catch (err: any) {
    console.error('TLC GAS GET Error:', err?.message);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Unable to reach TLC Master Sheet API',
    });
  }
});

// POST proxy for TLC Master Sheet (Schema v2) — sends Content-Type: text/plain;charset=utf-8
app.post('/api/gas', async (req, res) => {
  try {
    let bodyObj: Record<string, any> = {};
    if (typeof req.body === 'string') {
      bodyObj = JSON.parse(req.body);
    } else if (req.body && typeof req.body === 'object') {
      bodyObj = { ...req.body };
    }

    if (!bodyObj.api_key) {
      bodyObj.api_key = TLC_API_KEY;
    }

    const upstream = await fetch(TLC_GAS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(bodyObj),
      redirect: 'follow',
    });

    const text = await upstream.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return res.status(502).json({
        ok: false,
        error: 'Google Apps Script returned a non-JSON response',
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.status(upstream.status).json(parsed);
  } catch (err: any) {
    console.error('TLC GAS POST Error:', err?.message);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Unable to post to TLC Master Sheet API',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TLC Schema v2 Server running on http://localhost:${PORT}`);
  });
}

startServer();
