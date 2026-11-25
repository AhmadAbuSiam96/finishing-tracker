import { sendReport } from '../../server/smtp.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: 'Use POST' }) };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    if (!body.report) throw new Error('missing report');
    const result = await sendReport(body.report);
    return { statusCode: 200, headers: CORS, body: JSON.stringify(result) };
  } catch (error) {
    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    };
  }
}
