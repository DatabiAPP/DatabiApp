import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

// Cabeceras estáticas. El CSP NO va aquí: lleva un nonce por petición y se
// genera en src/middleware.ts (ver docs/SECURITY_HEADERS.md).
const securityHeaders = [
  // Fuerza HTTPS durante 2 años; evita la degradación a HTTP.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // Anti-clickjacking (frame-ancestors del CSP cubre navegadores modernos; esta es la red de respaldo).
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
];

export default function nextConfig(phase: string): NextConfig {
  return {
    transpilePackages: ['@ikxvxn/databi-sharedtypes'],
    experimental: {
      optimizePackageImports: ['lucide-react', 'recharts', 'cmdk'],
    },
    // Evita que `next build` sobrescriba los artefactos de un servidor dev activo.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    // No revelar el framework en la cabecera X-Powered-By.
    poweredByHeader: false,
    async headers() {
      return [{ source: '/:path*', headers: securityHeaders }];
    },
    async rewrites() {
      // Proxy same-origin: el navegador solo habla con el dominio del frontend,
      // por lo que la cookie de sesión del backend se setea como first-party
      // en vez de cross-site (evita el bloqueo de cookies de terceros).
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001';

      // Solo en Preview: si el Server tiene Vercel Authentication, este proxy recibiría el muro de
      // login de Vercel. El "Protection Bypass for Automation" del proyecto Server lo deja pasar.
      // El secreto es una variable del servidor (sin NEXT_PUBLIC_): nunca llega al navegador, porque
      // el proxy lo agrega en el servidor. Ver docs/PREVIEW_PROTECTION.md.
      const bypassSecret = process.env.SERVER_PROTECTION_BYPASS_SECRET;
      const bypassQuery = bypassSecret
        ? `?x-vercel-protection-bypass=${encodeURIComponent(bypassSecret)}`
        : '';

      return [
        {
          source: '/backend/:path*',
          destination: `${backendUrl}/:path*${bypassQuery}`,
        },
      ];
    },
  };
}
