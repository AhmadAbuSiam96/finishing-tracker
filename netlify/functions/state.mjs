import { getStore } from '@netlify/blobs';

/**
 * Shared state endpoint used by every browser.
 *
 * GET  /api/state -> { ok, state: { data, revision, updatedAt } | null }
 * POST /api/state -> { ok, state } or { ok: false, conflict: true, state }
 *
 * Writes use the blob ETag, so two devices cannot silently overwrite each
 * other: the loser gets the current revision back, merges, and retries.
 */

const STORE_NAME = 'finishing-tracker';
const KEY = 'main';
const MAX_BODY = 4 * 1024 * 1024;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  };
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

function store() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

async function read(blobStore) {
  const entry = await blobStore.getWithMetadata(KEY, { type: 'json', consistency: 'strong' });
  if (!entry || !entry.data) return { state: null, etag: undefined };
  return { state: entry.data, etag: entry.etag };
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return reply(204, null);
  if (event.httpMethod === 'GET') {
    try {
      const { state } = await read(store());
      return reply(200, { ok: true, state: state || null });
    } catch (error) {
      return reply(200, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (event.httpMethod !== 'POST') {
    return reply(405, { ok: false, error: 'Use GET or POST' });
  }

  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : event.body || '{}';
    if (raw.length > MAX_BODY) return reply(413, { ok: false, error: 'state too large' });

    const body = JSON.parse(raw);
    if (!validData(body.data)) throw new Error('invalid data');
    const baseRevision = Number(body.baseRevision) || 0;

    const blobStore = store();
    const { state: existing, etag } = await read(blobStore);
    if (existing && Number(existing.revision) !== baseRevision) {
      return reply(409, { ok: false, conflict: true, state: existing });
    }

    const next = {
      data: body.data,
      revision: (existing ? Number(existing.revision) || 0 : 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    const result = await blobStore.setJSON(KEY, next, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (result && result.modified === false) {
      const latest = await read(blobStore);
      return reply(409, { ok: false, conflict: true, state: latest.state });
    }
    return reply(200, { ok: true, state: next });
  } catch (error) {
    return reply(200, { ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}
