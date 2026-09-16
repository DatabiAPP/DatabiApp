import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

export default function nextConfig(phase: string): NextConfig {
  return {
    // Evita que `next build` sobrescriba los artefactos de un servidor dev activo.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    async rewrites() {
      // Proxy same-origin: el navegador solo habla con el dominio del frontend,
      // por lo que la cookie de sesión del backend se setea como first-party
      // en vez de cross-site (evita el bloqueo de cookies de terceros).
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      return [
        {
          source: '/backend/:path*',
          destination: `${backendUrl}/:path*`,
        },
      ];
    },
  };
}
