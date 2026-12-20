import crypto from 'crypto';

const algorithm = 'aes-256-cbc';
const key = Buffer.from(process.env.ENCRYPTION_KEY!, 'hex');
const iv = Buffer.from(process.env.ENCRYPTION_IV!, 'hex');

export function encrypt(text: string): string {
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

export function decrypt(encrypted: string): string {
  if (typeof encrypted !== 'string') return encrypted as any;
  const isHex = /^[0-9a-fA-F]+$/.test(encrypted) && encrypted.length % 2 === 0;
  if (!isHex) return encrypted;

  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

const LOG_NAME_PREFIX = 'log:v1:';

export function encryptLogName(value: string): string {
  if (value.startsWith(LOG_NAME_PREFIX)) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${LOG_NAME_PREFIX}${Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('hex')}`;
}

export function decryptLogName(value: string): string {
  if (!value.startsWith(LOG_NAME_PREFIX)) return value;
  const payload = Buffer.from(value.slice(LOG_NAME_PREFIX.length), 'hex');
  if (payload.length < 28) throw new Error('Invalid encrypted log name');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, payload.subarray(0, 12));
  decipher.setAuthTag(payload.subarray(12, 28));
  return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]).toString('utf8');
}
