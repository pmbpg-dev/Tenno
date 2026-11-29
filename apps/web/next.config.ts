import path from 'path';
import type { NextConfig } from 'next';

// Server-only values (never exposed to the browser).
const INTERNAL_API_URL = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
const media = new URL(process.env.MEDIA_ORIGIN ?? 'http://localhost:4000');
const mediaIsLocal = ['localhost', '127.0.0.1'].includes(media.hostname);

// Browsers enforce these. A full script CSP needs per-request nonces (middleware); the directives below are the
// ones that are safe without nonces and block clickjacking, base-tag injection, plugin content and form hijacking.
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
];

const config: NextConfig = {
  // `standalone` produces a small self-contained server for Docker deployments (set NEXT_OUTPUT=standalone).
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '../../') } : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Local development images are already resized WebP from the API, so skip the optimizer there.
    unoptimized: mediaIsLocal,
    remotePatterns: [
      { protocol: media.protocol.replace(':', '') as 'http' | 'https', hostname: media.hostname, ...(media.port ? { port: media.port } : {}) },
    ],
  },
  // The browser only ever talks to its own origin. Next forwards /api to the NestJS API, so the refresh-token
  // cookie is first-party (SameSite=Lax works) and no CORS or third-party-cookie problems exist.
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      // The worker file must never be served from a stale HTTP cache, or users could not receive updates.
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/' }] },
    ];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${INTERNAL_API_URL}/api/:path*` }];
  },
};

export default config;
