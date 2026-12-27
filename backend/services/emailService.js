const { logSecurityEvent } = require('../utils/securityLogger');

let resendClient = null;

const getResendClient = () => {
  const apiKey = typeof process.env.RESEND_API_KEY === 'string' ? process.env.RESEND_API_KEY.trim() : '';
  if (!apiKey) return null;
  if (!resendClient) {
    // eslint-disable-next-line global-require
    const { Resend } = require('resend');
    resendClient = new Resend(apiKey);
  }
  return resendClient;
};

const isEmailConfigured = () => {
  const apiKey = typeof process.env.RESEND_API_KEY === 'string' ? process.env.RESEND_API_KEY.trim() : '';
  const fromEmail = typeof process.env.EMAIL_FROM === 'string' ? process.env.EMAIL_FROM.trim() : '';
  return apiKey.length > 0 && fromEmail.length > 0;
};

const escapeHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getFrontendBaseUrl = () => {
  const configured = (process.env.APP_URL || process.env.CORS_ORIGIN || '').split(',')[0].trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:5173';
};

const renderEmailLayout = ({ heading, bodyHtml, ctaLabel, ctaUrl, footerNote }) => `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#F7F5F0;font-family:Inter,Arial,sans-serif;color:#292B28;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #D5CFC4;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#EAE3D8;padding:20px 28px;border-bottom:1px solid #D5CFC4;">
              <span style="font-size:18px;font-weight:700;color:#292B28;letter-spacing:-0.01em;">AlumniSphere</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#292B28;">${escapeHtml(heading)}</h1>
              <div style="font-size:14px;line-height:1.6;color:#4E514C;">${bodyHtml}</div>
              ${
                ctaUrl
                  ? `<div style="margin:24px 0;">
                      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background-color:#51604F;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:8px;">${escapeHtml(ctaLabel)}</a>
                    </div>`
                  : ''
              }
              <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#6E706B;">${escapeHtml(footerNote)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`.trim();

/**
 * Sends email via Resend when RESEND_API_KEY and EMAIL_FROM are configured.
 * In local development without credentials, records a non-sensitive notice without
 * logging tokens, verification links, or pretending an email was delivered.
 */
const sendEmail = async ({ to, subject, html, text, eventTag = 'EMAIL_SEND' }) => {
  const client = getResendClient();
  const from = (process.env.EMAIL_FROM || '').trim();

  if (!client || !from) {
    logSecurityEvent({
      event: `${eventTag}_SKIPPED_NOT_CONFIGURED`,
      level: 'info',
      outcome: 'skipped',
      reason: 'Resend credentials not configured',
    });
    return { delivered: false, reason: 'provider_not_configured' };
  }

  try {
    const result = await client.emails.send({
      from,
      to,
      subject,
      html,
      text,
    });

    if (result && result.error) {
      logSecurityEvent({
        event: `${eventTag}_FAILED`,
        level: 'error',
        outcome: 'error',
        reason: 'Email provider returned an error',
      });
      return { delivered: false, reason: 'provider_error' };
    }

    logSecurityEvent({
      event: `${eventTag}_SENT`,
      level: 'info',
      outcome: 'success',
    });
    return { delivered: true, id: result?.data?.id || null };
  } catch {
    logSecurityEvent({
      event: `${eventTag}_FAILED`,
      level: 'error',
      outcome: 'error',
      reason: 'Email provider request failed',
    });
    return { delivered: false, reason: 'provider_exception' };
  }
};

const sendVerificationEmail = async ({ to, name, rawToken }) => {
  const verifyUrl = `${getFrontendBaseUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const safeName = escapeHtml(name || 'Member');
  const html = renderEmailLayout({
    heading: 'Verify your email address',
    bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p><p style="margin:0;">Please confirm your email address to complete your AlumniSphere account setup. This verification link expires in 24 hours and can only be used once.</p>`,
    ctaLabel: 'Verify email',
    ctaUrl: verifyUrl,
    footerNote: 'If you did not create an AlumniSphere account, you can safely ignore this email.',
  });
  const text = `Hi ${name || 'Member'},\n\nPlease verify your AlumniSphere email address using the link below (expires in 24 hours):\n${verifyUrl}\n\nIf you did not create an account, you can ignore this email.`;
  return sendEmail({
    to,
    subject: 'Verify your AlumniSphere email address',
    html,
    text,
    eventTag: 'EMAIL_VERIFY',
  });
};

const sendPasswordResetEmail = async ({ to, name, rawToken }) => {
  const resetUrl = `${getFrontendBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const safeName = escapeHtml(name || 'Member');
  const html = renderEmailLayout({
    heading: 'Reset your password',
    bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName},</p><p style="margin:0;">We received a request to reset your AlumniSphere password. This link expires in 15 minutes and can only be used once.</p>`,
    ctaLabel: 'Reset password',
    ctaUrl: resetUrl,
    footerNote: 'If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.',
  });
  const text = `Hi ${name || 'Member'},\n\nReset your AlumniSphere password using the link below (expires in 15 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`;
  return sendEmail({
    to,
    subject: 'Reset your AlumniSphere password',
    html,
    text,
    eventTag: 'EMAIL_RESET',
  });
};

module.exports = {
  isEmailConfigured,
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  getFrontendBaseUrl,
};
