export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

// El nombre del negocio lo escribe el propio usuario: se escapa para que no inyecte HTML en el correo.
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function verificationEmail(params: { name: string; url: string; ttlHours: number }): RenderedEmail {
  const name = escapeHtml(params.name.slice(0, 100));
  const url = escapeHtml(params.url);
  const subject = 'Confirma tu correo en Databi';

  const text = [
    `Hola, ${params.name.slice(0, 100)}.`,
    '',
    'Para activar tu cuenta de Databi confirma tu correo electrónico abriendo este enlace:',
    params.url,
    '',
    `El enlace vence en ${params.ttlHours} horas y solo puede usarse una vez.`,
    'Si no creaste esta cuenta, ignora este mensaje: no se activará nada.',
  ].join('\n');

  const html = `<!doctype html>
<html lang="es"><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1b2430">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="480" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;padding:32px">
<tr><td>
<h1 style="font-size:20px;margin:0 0 16px">Confirma tu correo</h1>
<p style="font-size:15px;line-height:22px;margin:0 0 16px">Hola, ${name}. Para activar tu cuenta de Databi confirma tu correo electrónico.</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#0f62fe;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">Confirmar mi correo</a></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0 0 8px">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all">${url}</span></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">El enlace vence en ${params.ttlHours} horas y solo puede usarse una vez. Si no creaste esta cuenta, ignora este mensaje: no se activará nada.</p>
</td></tr></table></td></tr></table></body></html>`;

  return { subject, html, text };
}

export function accountInvitationEmail(params: { name: string; url: string; ttlHours: number }): RenderedEmail {
  const name = escapeHtml(params.name.slice(0, 100));
  const url = escapeHtml(params.url);
  const subject = 'Activa tu cuenta de Databi y crea tu contraseña';
  const text = [
    `Hola, ${params.name.slice(0, 100)}.`,
    '',
    'Un administrador creó una cuenta de Databi para ti. Abre este enlace para verificar tu correo y crear tu propia contraseña:',
    params.url,
    '',
    `El enlace vence en ${params.ttlHours} horas y solo puede usarse una vez.`,
    'Si no esperabas esta invitación, ignora este mensaje.',
  ].join('\n');
  const html = layout(
    'Activa tu cuenta',
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">Hola, ${name}. Un administrador creó una cuenta de Databi para ti. Verifica tu correo y crea tu propia contraseña para activarla.</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#0f62fe;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">Crear contraseña y activar cuenta</a></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0 0 8px">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all">${url}</span></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">El enlace vence en ${params.ttlHours} horas y solo puede usarse una vez. Si no esperabas esta invitación, ignora este mensaje.</p>`
  );
  return { subject, html, text };
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="es"><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1b2430">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="480" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;padding:32px">
<tr><td>
<h1 style="font-size:20px;margin:0 0 16px">${title}</h1>
${bodyHtml}
</td></tr></table></td></tr></table></body></html>`;
}

export function passwordResetEmail(params: { name: string; url: string; ttlMinutes: number }): RenderedEmail {
  const name = escapeHtml(params.name.slice(0, 100));
  const url = escapeHtml(params.url);
  const subject = 'Restablece tu contraseña de Databi';

  const text = [
    `Hola, ${params.name.slice(0, 100)}.`,
    '',
    'Recibimos una solicitud para restablecer la contraseña de tu cuenta de Databi. Abre este enlace para elegir una nueva:',
    params.url,
    '',
    `El enlace vence en ${params.ttlMinutes} minutos y solo puede usarse una vez.`,
    'Si no lo solicitaste, ignora este mensaje: tu contraseña no cambiará.',
  ].join('\n');

  const html = layout(
    'Restablece tu contraseña',
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">Hola, ${name}. Recibimos una solicitud para restablecer la contraseña de tu cuenta de Databi.</p>
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#0f62fe;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px">Elegir una contraseña nueva</a></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0 0 8px">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all">${url}</span></p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">El enlace vence en ${params.ttlMinutes} minutos y solo puede usarse una vez. Si no lo solicitaste, ignora este mensaje: tu contraseña no cambiará.</p>`
  );
  return { subject, html, text };
}

export function passwordChangedEmail(params: { name: string }): RenderedEmail {
  const name = escapeHtml(params.name.slice(0, 100));
  const subject = 'Tu contraseña de Databi fue cambiada';

  const text = [
    `Hola, ${params.name.slice(0, 100)}.`,
    '',
    'La contraseña de tu cuenta de Databi acaba de cambiar y se cerraron todas tus sesiones abiertas.',
    'Si fuiste tú, no tienes que hacer nada. Si no reconoces este cambio, restablece tu contraseña de inmediato desde la pantalla de inicio de sesión y avisa al administrador.',
  ].join('\n');

  const html = layout(
    'Tu contraseña fue cambiada',
    `<p style="font-size:15px;line-height:22px;margin:0 0 16px">Hola, ${name}. La contraseña de tu cuenta de Databi acaba de cambiar y se cerraron todas tus sesiones abiertas.</p>
<p style="font-size:13px;line-height:20px;color:#5b6573;margin:0">Si fuiste tú, no tienes que hacer nada. Si no reconoces este cambio, restablece tu contraseña de inmediato desde la pantalla de inicio de sesión y avisa al administrador.</p>`
  );
  return { subject, html, text };
}