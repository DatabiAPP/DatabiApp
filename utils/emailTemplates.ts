import { getServerTexts } from '../i18n/index.js';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const EMAIL_NAME_MAX_LENGTH = 100;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function verificationEmail(
  params: { name: string; url: string; ttlHours: number },
  lang?: string
): RenderedEmail {
  const templates = getServerTexts(lang).EMAIL_TEMPLATES;
  const copy = templates.verification;
  const plainName = params.name.slice(0, EMAIL_NAME_MAX_LENGTH);
  const name = escapeHtml(plainName);
  const url = escapeHtml(params.url);
  const expiresIn = copy.expiresIn(params.ttlHours);
  const text = [
    copy.textGreeting(plainName),
    '',
    copy.textIntro,
    params.url,
    '',
    expiresIn,
    copy.footer,
  ].join('\n');
  const html = layout(
    copy.heading,
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">${copy.htmlIntro(name)}</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#0f62fe;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">${copy.action}</a></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0 0 8px">${copy.copyLink}<br><span style="word-break:break-all">${url}</span></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">${expiresIn} ${copy.footer}</p>`,
    templates.htmlLang
  );
  return { subject: copy.subject, html, text };
}

export function accountInvitationEmail(
  params: { name: string; url: string; ttlHours: number },
  lang?: string
): RenderedEmail {
  const templates = getServerTexts(lang).EMAIL_TEMPLATES;
  const copy = templates.companyInvitation;
  const plainName = params.name.slice(0, EMAIL_NAME_MAX_LENGTH);
  const name = escapeHtml(plainName);
  const url = escapeHtml(params.url);
  const expiresIn = copy.expiresIn(params.ttlHours);
  const text = [
    copy.textGreeting(plainName),
    '',
    copy.textIntro,
    params.url,
    '',
    expiresIn,
    copy.footer,
  ].join('\n');
  const html = layout(
    copy.heading,
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">${copy.htmlIntro(name)}</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#0f62fe;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">${copy.action}</a></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0 0 8px">${copy.copyLink}<br><span style="word-break:break-all">${url}</span></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">${expiresIn} ${copy.footer}</p>`,
    templates.htmlLang
  );
  return { subject: copy.subject, html, text };
}

export function passwordResetEmail(
  params: { name: string; url: string; ttlMinutes: number },
  lang?: string
): RenderedEmail {
  const templates = getServerTexts(lang).EMAIL_TEMPLATES;
  const copy = templates.passwordReset;
  const plainName = params.name.slice(0, EMAIL_NAME_MAX_LENGTH);
  const name = escapeHtml(plainName);
  const url = escapeHtml(params.url);
  const expiresIn = copy.expiresIn(params.ttlMinutes);
  const text = [
    copy.textGreeting(plainName),
    '',
    copy.textIntro,
    params.url,
    '',
    expiresIn,
    copy.footer,
  ].join('\n');
  const html = layout(
    copy.heading,
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">${copy.htmlIntro(name)}</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#0f62fe;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">${copy.action}</a></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0 0 8px">${copy.copyLink}<br><span style="word-break:break-all">${url}</span></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">${expiresIn} ${copy.footer}</p>`,
    templates.htmlLang
  );
  return { subject: copy.subject, html, text };
}

export function passwordChangedEmail(params: { name: string }, lang?: string): RenderedEmail {
  const templates = getServerTexts(lang).EMAIL_TEMPLATES;
  const copy = templates.passwordChanged;
  const plainName = params.name.slice(0, EMAIL_NAME_MAX_LENGTH);
  const name = escapeHtml(plainName);
  const html = layout(
    copy.heading,
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">${copy.htmlBody(name)}</p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">${copy.securityNotice}</p>`,
    templates.htmlLang
  );
  return { subject: copy.subject, html, text: copy.textBody(plainName) };
}

function layout(title: string, bodyHtml: string, lang: string): string {
  return `<!doctype html>
<html lang="${escapeHtml(lang)}"><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1b2430">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="480" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;padding:32px">
<tr><td>
<h1 style="font-size:20px;margin:0 0 16px">${title}</h1>
${bodyHtml}
</td></tr></table></td></tr></table></body></html>`;
}
