import { existsSync } from 'node:fs';
import nodemailer from 'nodemailer';

// This file is gitignored and holds your hardcoded Gmail App Password.
// It is read by the local dev proxy and by the Netlify Function.
let local = {};
const localConfigUrl = new URL('./smtp-config.local.mjs', import.meta.url);
if (existsSync(localConfigUrl)) {
  try {
    const imported = await import('./smtp-config.local.mjs');
    local = imported.default || imported;
  } catch (error) {
    console.error('[smtp] failed to load server/smtp-config.local.mjs:', error);
  }
}

export const SMTP_USER = process.env.SMTP_USER || local.SMTP_USER || '';
export const SMTP_PASS = process.env.SMTP_PASS || local.SMTP_PASS || '';
export const NOTIFY_EMAIL = process.env.NOTIFY_EMAIL || local.NOTIFY_EMAIL || 'ahmad.abu.siam.pro@gmail.com';
export const SMTP_CONFIGURED = Boolean(SMTP_USER && SMTP_PASS);

let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transporter;
}

/** Sends the report. In mock mode nothing leaves the machine. */
export async function sendReport({ subject, text, html }) {
  if (!SMTP_CONFIGURED) {
    console.log(`[smtp-mock] would send to ${NOTIFY_EMAIL}: ${subject}`);
    return { ok: true, mock: true };
  }
  const info = await getTransporter().sendMail({
    from: `"Finishing Tracker" <${SMTP_USER}>`,
    to: NOTIFY_EMAIL,
    subject,
    text,
    html,
  });
  return { ok: true, mock: false, messageId: info.messageId };
}
