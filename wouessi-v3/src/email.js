// ── Email Service ─────────────────────────────────────────────────────────────
// Supports Resend (preferred) or SendGrid. Falls back to console log.

const FROM = process.env.FROM_EMAIL || 'noreply@wouessi.com';

async function sendEmail({ to, subject, html, text }) {
  if (process.env.RESEND_API_KEY) return sendViaResend({ to, subject, html });
  if (process.env.SENDGRID_API_KEY) return sendViaSendGrid({ to, subject, html, text });
  console.log(`[EMAIL] No provider configured. Would send to ${to}: ${subject}`);
  return { ok: true, provider: 'console' };
}

async function sendViaResend({ to, subject, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: FROM, to, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend error: ${res.status}`);
  return { ok: true, provider: 'resend' };
}

async function sendViaSendGrid({ to, subject, html, text }) {
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: FROM },
      subject,
      content: [
        { type: 'text/plain', value: text || subject },
        { type: 'text/html', value: html },
      ],
    }),
  });
  if (!res.ok) throw new Error(`SendGrid error: ${res.status}`);
  return { ok: true, provider: 'sendgrid' };
}

// ── Email Templates ────────────────────────────────────────────────────────────

function orderDeliveryEmail({ name, packName, downloadUrl, expiresAt, leadCount }) {
  const expiry = new Date(expiresAt).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
  return {
    subject: `Your ${packName} leads are ready — Wouessi Prospects`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:0;padding:0;background:#f4f4f0">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e0">
        <tr><td style="background:#0a0a0a;padding:32px 40px">
          <p style="margin:0;color:#fff;font-size:20px;font-weight:600;letter-spacing:-0.3px">Wouessi Prospects™</p>
          <p style="margin:4px 0 0;color:#888;font-size:13px">Lead Intelligence Platform</p>
        </td></tr>
        <tr><td style="padding:40px">
          <h1 style="margin:0 0 8px;font-size:26px;font-weight:600;color:#0a0a0a;letter-spacing:-0.5px">Your leads are ready</h1>
          <p style="margin:0 0 24px;color:#666;font-size:15px">Hi ${name || 'there'}, your <strong>${packName}</strong> order has been fulfilled.</p>
          <div style="background:#f8f8f5;border-radius:8px;padding:20px;margin-bottom:24px">
            <p style="margin:0 0 4px;font-size:13px;color:#888;text-transform:uppercase;letter-spacing:0.5px">YOUR ORDER</p>
            <p style="margin:0;font-size:24px;font-weight:600;color:#0a0a0a">${leadCount} leads</p>
            <p style="margin:4px 0 0;font-size:13px;color:#666">Download expires ${expiry}</p>
          </div>
          <a href="${downloadUrl}" style="display:inline-block;background:#0a0a0a;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:500;font-size:15px">Download leads (Excel + CSV)</a>
          <p style="margin:24px 0 0;font-size:13px;color:#999">If the button doesn't work, copy this link: <a href="${downloadUrl}" style="color:#0a0a0a">${downloadUrl}</a></p>
        </td></tr>
        <tr><td style="padding:24px 40px;border-top:1px solid #f0f0ec">
          <p style="margin:0;font-size:12px;color:#999">Wouessi Inc. · Toronto, ON · <a href="https://wouessi.com" style="color:#666">wouessi.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

function welcomeEmail({ name, verifyUrl }) {
  return {
    subject: 'Welcome to Wouessi Prospects — verify your email',
    html: `
<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:0;padding:40px 20px;background:#f4f4f0">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e0">
        <tr><td style="background:#0a0a0a;padding:32px 40px">
          <p style="margin:0;color:#fff;font-size:20px;font-weight:600">Wouessi Prospects™</p>
        </td></tr>
        <tr><td style="padding:40px">
          <h1 style="margin:0 0 12px;font-size:26px;font-weight:600;color:#0a0a0a">Welcome, ${name || 'there'}!</h1>
          <p style="color:#666;font-size:15px">Please verify your email address to get started.</p>
          <a href="${verifyUrl}" style="display:inline-block;background:#0a0a0a;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:500;font-size:15px">Verify email</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

function passwordResetEmail({ name, resetUrl }) {
  return {
    subject: 'Reset your Wouessi Prospects password',
    html: `
<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:0;padding:40px 20px;background:#f4f4f0">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e5e0">
        <tr><td style="background:#0a0a0a;padding:32px 40px">
          <p style="margin:0;color:#fff;font-size:20px;font-weight:600">Wouessi Prospects™</p>
        </td></tr>
        <tr><td style="padding:40px">
          <h1 style="margin:0 0 12px;font-size:26px;font-weight:600;color:#0a0a0a">Reset your password</h1>
          <p style="color:#666;font-size:15px">Hi ${name || 'there'}, click the button below to reset your password. This link expires in 1 hour.</p>
          <a href="${resetUrl}" style="display:inline-block;background:#0a0a0a;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:500;font-size:15px">Reset password</a>
          <p style="margin:24px 0 0;font-size:13px;color:#999">If you didn't request this, ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}

module.exports = { sendEmail, orderDeliveryEmail, welcomeEmail, passwordResetEmail };
