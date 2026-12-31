import type { NextConfig } from 'next';
import withSerwistInit from '@serwist/next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import { assertNotMainDatabase } from './lib/supabase/main-database-guard';
import packageJson from './package.json';

const withSerwist = withSerwistInit({
  swSrc: 'app/sw.ts',
  swDest: 'public/sw.js',
  cacheOnNavigation: true,
  reloadOnOnline: true,
});

const nextConfig: NextConfig = {
  // Chromium for the PDF export engine must stay outside the server bundle.
  serverExternalPackages: ['@sparticuz/chromium', 'playwright-core'],
  // Files the PDF engine needs at runtime that import tracing cannot see: the
  // embedded fonts, @sparticuz/chromium's compressed browser binaries, and
  // playwright-core's lazily required modules. Packages are listed by their
  // real pnpm path, which is where Node resolves them from.
  outputFileTracingIncludes: {
    '/api/pdf/export': [
      './public/fonts/*.ttf',
      './node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/**',
      './node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/lib/*.js',
    ],
  },
  images: {
    remotePatterns: [
      {
        hostname: 'avatar.vercel.sh',
      },
    ],
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
    NEXT_PUBLIC_APP_COMMIT_SHA:
      process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ??
      process.env.VERCEL_GIT_COMMIT_SHA ??
      '',
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    assertNotMainDatabase(process.env, 'The local app');
  }
  return withSerwist(nextConfig);
}
