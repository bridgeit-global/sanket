import type { NextConfig } from 'next';
import withSerwistInit from '@serwist/next';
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
  // Fonts the PDF engine embeds are read from disk at runtime.
  outputFileTracingIncludes: {
    '/api/pdf/export': ['./public/fonts/Noto*.ttf'],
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

export default withSerwist(nextConfig);
