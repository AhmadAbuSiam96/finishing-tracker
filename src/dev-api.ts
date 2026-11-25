// @ts-nocheck
/**
 * Local-only /api/sync proxy used by `npm run dev`.
 * It calls the same shared SMTP sender as the Netlify Function, so local
 * testing behaves exactly like production (including the App Password).
 */
import { sendReport } from '../server/smtp.mjs';

export function localApiPlugin() {
  return {
    name: 'local-smtp-proxy',
    configureServer(server) {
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
          if (!body.report) throw new Error('missing report');
          result = await sendReport(body.report);
        } catch (error) {
          result = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(result));
      });
    },
  };
}
