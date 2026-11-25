import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import nodemailer from 'nodemailer';

// Local config is gitignored. Production uses Netlify environment variables.
// Loading is done lazily so this module also bundles as CJS on Netlify.
const DEFAULT_NOTIFY_EMAIL = 'ahmad.abu.siam.pro@gmail.com';
const LOCAL_CONFIG_FILES = [
  path.join(process.cwd(), 'server', 'smtp-config.local.mjs'),
  path.join(process.cwd(), 'server', 'smtp-config.local.cjs'),
];

let configPromise = null;
let transporter = null;

async function readLocalConfig() {
  for (const file of LOCAL_CONFIG_FILES) {
    if (!existsSync(file)) continue;
    try {
      if (file.endsWith('.cjs')) {
        return createRequire(file)(file) || {};
      }
      const imported = await import(pathToFileURL(file).href);
      return imported.default || imported || {};
    } catch (error) {
      console.error(`[smtp] failed to load ${file}:`, error);
    }
  }
  return {};
}

async function getConfig() {
  if (!configPromise) {
    configPromise = readLocalConfig().then((local) => ({
      SMTP_USER: process.env.SMTP_USER || local.SMTP_USER || '',
      SMTP_PASS: process.env.SMTP_PASS || local.SMTP_PASS || '',
      NOTIFY_EMAIL: process.env.NOTIFY_EMAIL || local.NOTIFY_EMAIL || DEFAULT_NOTIFY_EMAIL,
    }));
  }
  return configPromise;
}

function getTransporter(config) {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: config.SMTP_USER, pass: config.SMTP_PASS },
    });
  }
  return transporter;
}

/** Sends the report. In mock mode nothing leaves the machine. */
export async function sendReport({ subject, text, html }) {
  const config = await getConfig();
  if (!config.SMTP_USER || !config.SMTP_PASS) {
    console.log(`[smtp-mock] would send to ${config.NOTIFY_EMAIL}: ${subject}`);
    return { ok: true, mock: true };
  }
  const info = await getTransporter(config).sendMail({
    from: `"Finishing Tracker" <${config.SMTP_USER}>`,
    to: config.NOTIFY_EMAIL,
    subject,
    text,
    html,
  });
  return { ok: true, mock: false, messageId: info.messageId };
}
