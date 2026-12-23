import nodemailer, { type Transporter } from 'nodemailer';

// Resend es el proveedor predeterminado; Gmail SMTP está disponible como opción temporal.
//
//  - Producción: las credenciales dependen de EMAIL_PROVIDER.
//  - Desarrollo sin clave: el mensaje se imprime en consola (con el enlace), no se envía nada.
//  - Gmail SMTP debe usar una contraseña de aplicación y enviar desde GMAIL_USER.

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}

export type MailTransport = (message: MailMessage) => Promise<void>;

const RESEND_URL = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 8000;
const DEFAULT_FROM = 'Databi <onboarding@resend.dev>';
const DEFAULT_EMAIL_PROVIDER = 'resend';

let transportOverride: MailTransport | null = null;
let gmailTransporter: Transporter | null = null;

/** Solo para pruebas: reemplaza el transporte real. */
export function setMailTransport(transport: MailTransport | null): void {
  transportOverride = transport;
  if (!transport) {
    gmailTransporter?.close();
    gmailTransporter = null;
  }
}

const isProduction = () => process.env.NODE_ENV === 'production';

function emailProvider() {
  return process.env.EMAIL_PROVIDER?.trim() || DEFAULT_EMAIL_PROVIDER;
}

export function isMailConfigured(): boolean {
  if (transportOverride || !isProduction()) return true;
  if (emailProvider() === 'resend') {
    return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
  }
  if (emailProvider() === 'gmail-smtp') {
    const credentials = gmailCredentials();
    return Boolean(credentials && credentials.appPassword.length === 16);
  }
  return false;
}

async function sendWithResend(message: MailMessage, apiKey: string): Promise<void> {
  const from = process.env.EMAIL_FROM?.trim();
  if (isProduction() && !from) throw new Error('EMAIL_FROM no está configurada');

  const response = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: from || DEFAULT_FROM,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(message.attachments?.length
        ? {
            attachments: message.attachments.map(attachment => ({
              filename: attachment.filename,
              content: attachment.content.toString('base64'),
            })),
          }
        : {}),
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  }) as unknown as {
    ok: boolean;
    status: number;
    text(): Promise<string>;
  };
  if (!response.ok) {
    // El cuerpo del error de Resend no incluye secretos; se deja el estado para diagnosticar.
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`Resend respondió ${response.status}: ${detail}`);
  }
}

async function sendWithGmail(message: MailMessage, user: string, appPassword: string): Promise<void> {
  if (appPassword.length !== 16) {
    throw new Error('GMAIL_APP_PASSWORD debe tener 16 caracteres; revisa la contraseña de aplicación configurada');
  }
  if (!gmailTransporter) {
    gmailTransporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass: appPassword },
      connectionTimeout: SEND_TIMEOUT_MS,
      greetingTimeout: SEND_TIMEOUT_MS,
      socketTimeout: SEND_TIMEOUT_MS,
    });
  }
  const mail = {
    from: `Databi <${user}>`,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
<<<<<<< HEAD
    ...(message.attachments?.length ? { attachments: message.attachments } : {}),
  };
  await gmailTransporter.sendMail(mail);
=======
    attachments: message.attachments,
  });
>>>>>>> e3980be284eb0f0bf31d08e09b5ee0979c616804
}

function gmailCredentials() {
  const user = process.env.GMAIL_USER?.trim();
  const appPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!user || !appPassword) {
    return null;
  }
  return { user, appPassword };
}

export async function sendMail(message: MailMessage): Promise<void> {
  if (transportOverride) return transportOverride(message);

  const provider = emailProvider();
  if (provider === 'gmail-smtp') {
    const credentials = gmailCredentials();
    if (!credentials) {
      if (isProduction()) throw new Error('GMAIL_USER y GMAIL_APP_PASSWORD deben estar configuradas');
      console.info(`[mail:dev] Para: ${message.to}\nAsunto: ${message.subject}\n${message.text}`);
      return;
    }
    return sendWithGmail(message, credentials.user, credentials.appPassword);
  }

  if (provider !== 'resend') {
    throw new Error('EMAIL_PROVIDER debe ser "resend" o "gmail-smtp"');
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || !process.env.EMAIL_FROM?.trim()) {
    if (isProduction()) {
      if (!apiKey) throw new Error('RESEND_API_KEY no está configurada');
      throw new Error('EMAIL_FROM no está configurada');
    }
    console.info(`[mail:dev] Para: ${message.to}\nAsunto: ${message.subject}\n${message.text}`);
    return;
  }
  return sendWithResend(message, apiKey);
}
