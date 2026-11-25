// Optional hardcoded values for local/self-hosted testing.
// Leave empty in production and use Netlify environment variables instead.
const HARDCODED_URL = '';
const HARDCODED_SECRET = '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(statusCode, obj) {
  return {
    statusCode,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(obj),
  };
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Use POST' });

  try {
    const body = JSON.parse(event.body || '{}');
    const url = process.env.APPS_SCRIPT_URL || HARDCODED_URL;
    const secret = process.env.APPS_SCRIPT_SECRET || HARDCODED_SECRET;
    if (!url || !secret) return json(500, { ok: false, error: 'Missing APPS_SCRIPT_URL or APPS_SCRIPT_SECRET in Netlify environment variables' });

    const payload = {
      secret,
      action: body.action || 'save',
      data: body.data,
      change: body.change,
      id: body.id,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return json(502, { ok: false, error: `Apps Script returned non-JSON: ${text.slice(0, 200)}` });
    }
    return json(200, parsed);
  } catch (err) {
    return json(500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
}
