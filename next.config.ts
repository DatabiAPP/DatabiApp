import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Disable Next.js automatic Google font optimization to avoid
  // attempting to download fonts at build/dev time when network
  // access to fonts.gstatic.com is blocked.
  optimizeFonts: false,
};

export default nextConfig;
