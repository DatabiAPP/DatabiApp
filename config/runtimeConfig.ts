export interface GoogleAuthConfig {
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  allowedDomain: string;
}

export function getGoogleAuthConfig(env: NodeJS.ProcessEnv = process.env): GoogleAuthConfig {
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_REDIRECT_URI,
    allowedDomain: env.GOOGLE_ALLOWED_DOMAIN ?? '',
  };
}

export function getBlobReadWriteToken(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.BLOB_READ_WRITE_TOKEN?.trim() || undefined;
}
