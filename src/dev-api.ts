// @ts-nocheck
/**
 * Local-only /api/sync proxy used by `npm run dev`.
 * Fill the two hardcoded values below (or set them in .env.local) to talk to
 * your real Google Apps Script. With no URL/secret it runs a local mock that
 * stores backups in memory and logs the email that would be sent.
 */
import { loadEnv } from 'vite';

export const HARDCODED_APPS_SCRIPT_URL = '';
export const HARDCODED_APPS_SCRIPT_SECRET = '';
export const HARDCODED_EMAIL = 'ahmad.abu.siam.pro@gmail.com';

let backups = [];

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
}

function mockSync(body) {
  const action = body.action || 'save';
  if (action === 'ping') return { ok: true, pong: true, mock: true, email: HARDCODED_EMAIL };
  if (action === 'save') {
    const id = `local-${Date.now()}-${backups.length}`;
    backups.push({
      id,
      name: `finishing-tracker-${stamp()}.json`,
      date: new Date().toISOString(),
      url: '',
      data: body.data,
    });
    console.log(`[local-api] backup saved: ${id}`);
    console.log(`[local-api] report email would be sent to ${HARDCODED_EMAIL}`);
    return { ok: true, fileId: id, emailed: true, mock: true };
  }
  if (action === 'list') {
    return {
      ok: true,
      mock: true,
      backups: backups.slice(-50).reverse().map(({ data, ...meta }) => meta),
    };
  }
  if (action === 'get') {
    const found = backups.find((b) => b.id === body.id);
    return found ? { ok: true, data: found.data, mock: true } : { ok: false, error: 'backup not found', mock: true };
  }
  return { ok: false, error: `unknown action: ${action}`, mock: true };
}

async function callAppsScript(url, secret, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      secret,
      action: body.action || 'save',
      data: body.data,
      change: body.change,
      id: body.id,
    }),
  });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Apps Script returned non-JSON: ${text.slice(0, 200)}`);
  }
}

export function localApiPlugin() {
  return {
    name: 'local-api-proxy',
    configureServer(server) {
      const env = loadEnv('development', '.', '');
      const url = env.APPS_SCRIPT_URL || HARDCODED_APPS_SCRIPT_URL;
      const secret = env.APPS_SCRIPT_SECRET || HARDCODED_APPS_SCRIPT_SECRET;

      server.middlewares.use('/api/sync', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ ok: false, error: 'Use POST' }));
          return;
        }

        let raw = '';
        req.on('data', (chunk) => { raw += chunk; });
        await new Promise((resolve) => req.on('end', resolve));

        let result;
        try {
          const body = JSON.parse(raw || '{}');
          result = url && secret
            ? await callAppsScript(url, secret, body)
            : mockSync(body);
        } catch (error) {
          result = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(result));
      });
    },
  };
}
