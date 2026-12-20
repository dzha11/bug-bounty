import type { MailMessage } from './mailer.js';

/**
 * E-mail texts. Each message has a plain-text part and an HTML part with a button.
 * The HTML is plain tables with inline styles, because Gmail, Outlook and Apple Mail
 * ignore most CSS. Every value from users goes through escapeHtml.
 */

const BRAND = 'CyberHunt KZ';
const GREEN = '#047857';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface ActionEmail {
  to: string;
  subject: string;
  greetingName: string;
  intro: string;
  buttonLabel: string;
  link: string;
  validity: string;
  ignoreNote: string;
}

function actionEmail(e: ActionEmail): MailMessage {
  const text = [
    `Hello, ${e.greetingName}.`,
    '',
    e.intro,
    '',
    `${e.buttonLabel}: ${e.link}`,
    '',
    e.validity,
    e.ignoreNote,
    '',
    `— ${BRAND}`,
  ].join('\n');

  const link = escapeHtml(e.link);
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(e.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#18181b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;border:1px solid #e4e4e7;">
<tr><td style="padding:28px 32px 8px;font-size:18px;font-weight:600;">${BRAND}</td></tr>
<tr><td style="padding:8px 32px;font-size:15px;line-height:1.6;">
<p style="margin:0 0 12px;">Hello, ${escapeHtml(e.greetingName)}.</p>
<p style="margin:0 0 24px;">${escapeHtml(e.intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="border-radius:8px;background:${GREEN};">
<a href="${link}" target="_blank" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(e.buttonLabel)}</a>
</td></tr></table>
<p style="margin:24px 0 8px;font-size:13px;color:#52525b;">${escapeHtml(e.validity)}</p>
<p style="margin:0 0 8px;font-size:13px;color:#52525b;">If the button doesn't work, copy this link into your browser:</p>
<p style="margin:0 0 16px;font-size:13px;word-break:break-all;"><a href="${link}" style="color:${GREEN};">${link}</a></p>
<p style="margin:0 0 24px;font-size:13px;color:#71717a;">${escapeHtml(e.ignoreNote)}</p>
</td></tr>
</table>
<p style="margin:16px 0 0;font-size:12px;color:#a1a1aa;">${BRAND}, state bug bounty platform of Kazakhstan. This is an automatic message, please don't reply.</p>
</td></tr>
</table>
</body>
</html>`;

  return { to: e.to, subject: e.subject, text, html };
}

export function verificationEmail(params: {
  to: string;
  fullName: string;
  link: string;
}): MailMessage {
  return actionEmail({
    to: params.to,
    subject: `Confirm your ${BRAND} account`,
    greetingName: params.fullName,
    intro: `Thank you for registering as a researcher on ${BRAND}. Confirm your e-mail address to activate the account.`,
    buttonLabel: 'Confirm e-mail',
    link: params.link,
    validity: 'The link is valid for 24 hours and works once.',
    ignoreNote:
      "If you didn't create this account, ignore this e-mail. Nothing happens without the confirmation.",
  });
}

export function inviteEmail(params: {
  to: string;
  fullName: string;
  link: string;
}): MailMessage {
  return actionEmail({
    to: params.to,
    subject: `You were invited to ${BRAND}`,
    greetingName: params.fullName,
    intro: `An administrator created a staff account for you on ${BRAND}. Set your password to start. On the first sign-in you will set up two-factor authentication.`,
    buttonLabel: 'Set password',
    link: params.link,
    validity: 'The link is valid for 72 hours and works once.',
    ignoreNote:
      "If you didn't expect this invitation, ignore this e-mail and tell the platform administrator.",
  });
}
