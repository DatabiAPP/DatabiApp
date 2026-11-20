// Envío de correo transaccional. Proveedor: Resend (API HTTP, sin dependencias nuevas).
//
//  - Producción: RESEND_API_KEY es obligatoria; sin ella no se crean cuentas que nadie podría verificar.
//  - Desarrollo sin clave: el mensaje se imprime en consola (con el enlace), no se envía nada.
//  - EMAIL_FROM debe ser un remitente de un dominio verificado en Resend (SPF/DKIM). El valor por
//    defecto de Resend (onboarding@resend.dev) solo entrega al dueño de la cuenta de Resend.

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type MailTransport = (message: MailMessage) => Promise<void>;

const RESEND_URL = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 8000;
const DEFAULT_FROM = 'Databi <onboarding@resend.dev>';

let transportOverride: MailTransport | null = null;

/** Solo para pruebas: reemplaza el transporte real. */
export function setMailTransport(transport: MailTransport | null): void {
  transportOverride = transport;
}

const isProduction = () => process.env.NODE_ENV === 'production';

export function isMailConfigured(): boolean {
  if (transportOverride || !isProduction()) return true;
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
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
    }),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!response.ok) {
    // El cuerpo del error de Resend no incluye secretos; se deja el estado para diagnosticar.
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`Resend respondió ${response.status}: ${detail}`);
  }
}

export async function sendMail(message: MailMessage): Promise<void> {
  if (transportOverride) return transportOverride(message);

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (isProduction() && !apiKey) throw new Error('RESEND_API_KEY no está configurada');
  if (isProduction() && !process.env.EMAIL_FROM?.trim())
    throw new Error('EMAIL_FROM no está configurada');
  if (apiKey) return sendWithResend(message, apiKey);
  console.info(`[mail:dev] Para: ${message.to}\nAsunto: ${message.subject}\n${message.text}`);
}
