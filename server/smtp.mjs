import nodemailer from 'nodemailer';

// Hardcoded email config (internal). Put the Gmail App Password in SMTP_PASS.
const SMTP_USER = 'ahmad.abu.siam.pro@gmail.com';
const SMTP_PASS = 'tikywholgykqyfdg';
const NOTIFY_EMAIL = 'ahmad.abu.siam.pro@gmail.com';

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
  if (!SMTP_USER || !SMTP_PASS) {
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
