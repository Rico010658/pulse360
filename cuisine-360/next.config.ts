import type { NextConfig } from 'next';
const dev = process.env.NODE_ENV !== 'production';
const csp = ["default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "connect-src 'self'", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');
export default {
  poweredByHeader: false, reactStrictMode: true, turbopack: { root: import.meta.dirname },
  // Identifiant de version inséré dans le service worker : un nouveau déploiement déclenche la mise à jour sur l'iPhone.
  env: { NEXT_PUBLIC_VERSION: (process.env.VERCEL_GIT_COMMIT_SHA ?? new Date().toISOString().replace(/\D/g, '')).slice(0, 14) },
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'Content-Security-Policy', value: csp }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), screen-wake-lock=(self)' }, { key: 'Strict-Transport-Security', value: 'max-age=31536000' }] },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }],
} satisfies NextConfig;
