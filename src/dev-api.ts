// @ts-nocheck
/**
 * Local-only API used by `npm run dev`.
 *  - /api/sync  forwards the email report to the same SMTP sender as production.
 *  - /api/state keeps the shared document in server/shared-state.local.json so
 *    two local browsers (and the E2E tests) behave exactly like Netlify Blobs.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { sendReport } from '../server/smtp.mjs';

const STATE_FILE = path.resolve(process.cwd(), 'server/shared-state.local.json');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readState() {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeState(state) {
  await fs.mkdir(path.dirname(STATE_FILE), { recursive: true });
  await fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

let stateQueue = Promise.resolve();

function serialized(task) {
  const run = stateQueue.then(task, task);
  stateQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function validData(data) {
  return Boolean(
    data &&
      typeof data === 'object' &&
      Array.isArray(data.tabs) &&
      Array.isArray(data.items) &&
      Array.isArray(data.changeLog),
  );
}

export function localApiPlugin() {
  return {
    name: 'local-api',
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

        const raw = await readBody(req);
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

      server.middlewares.use('/api/state', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method === 'DELETE') {
          await fs.rm(STATE_FILE, { force: true });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        if (req.method === 'GET') {
          const state = await readState();
          res.end(JSON.stringify({ ok: true, state: state || null }));
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ ok: false, error: 'Use GET or POST' }));
          return;
        }

        const raw = await readBody(req);
        if (raw.length > 4 * 1024 * 1024) {
          res.statusCode = 413;
          res.end(JSON.stringify({ ok: false, error: 'state too large' }));
          return;
        }

        let body;
        try {
          body = JSON.parse(raw || '{}');
          if (!validData(body.data)) throw new Error('invalid data');
        } catch (error) {
          res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
          return;
        }

        const result = await serialized(async () => {
          const existing = await readState();
          const base = Number(body.baseRevision) || 0;
          if (existing && Number(existing.revision) !== base) {
            return { status: 409, payload: { ok: false, conflict: true, state: existing } };
          }
          const next = {
            data: body.data,
            revision: (existing ? Number(existing.revision) || 0 : 0) + 1,
            updatedAt: new Date().toISOString(),
          };
          await writeState(next);
          return { status: 200, payload: { ok: true, state: next } };
        });

        res.statusCode = result.status;
        res.end(JSON.stringify(result.payload));
      });
    },
  };
}
