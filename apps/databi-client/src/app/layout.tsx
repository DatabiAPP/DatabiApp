import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';

import ReduxProvider from './ReduxProvider';
import { Toaster } from '@/components/ui/sonner';

// Use system font fallbacks instead of remote Google fonts to avoid
// Next.js attempting to download fonts at build/dev time.
const fontCssVars = {
  '--font-geist-sans':
    "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
  '--font-geist-mono':
    "ui-monospace, SFMono-Regular, Menlo, Monaco, 'Roboto Mono', 'Courier New', monospace",
} as React.CSSProperties;

export const metadata: Metadata = {
  title: 'DATABI',
  description: 'Plataforma de análisis e inteligencia de negocios para tu empresa.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Leer los headers fuerza el renderizado dinámico: el nonce del CSP cambia en
  // cada petición y una página prerenderizada no podría llevarlo en sus scripts.
  await headers();

  return (
    <html lang="es" style={fontCssVars}>
      <body className={`antialiased databi-default`}>
        <ReduxProvider>{children}</ReduxProvider>
        <Toaster position="top-center" theme="light" closeButton />
      </body>
    </html>
  );
}
