import { existsSync } from 'node:fs';

import { chromium, type Browser } from 'playwright-core';

/**
 * True only on a deployed Linux function. `VERCEL` alone is not enough: a
 * `.env.local` pulled with `vercel env pull` sets it on developer machines,
 * where the bundled serverless Chromium (a Linux binary) cannot run.
 */
function isServerlessRuntime(): boolean {
  return (
    process.platform === 'linux' &&
    process.env.NODE_ENV === 'production' &&
    Boolean(
      process.env.VERCEL ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        process.env.AWS_EXECUTION_ENV,
    )
  );
}

/**
 * Chromium binary for non-serverless hosts. `PDF_CHROME_PATH` wins; otherwise
 * a system Chrome/Chromium; otherwise Playwright's own download (undefined).
 */
function localChromePath(): string | undefined {
  const configured = process.env.PDF_CHROME_PATH?.trim();
  if (configured && existsSync(configured)) return configured;

  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

export type LaunchedPdfBrowser = {
  browser: Browser;
  close: () => Promise<void>;
};

/** Launch a throwaway headless Chromium for one export. */
export async function launchPdfBrowser(): Promise<LaunchedPdfBrowser> {
  let browser: Browser;

  if (isServerlessRuntime()) {
    const chromiumPack = (await import('@sparticuz/chromium')).default;
    chromiumPack.setGraphicsMode = false;
    browser = await chromium.launch({
      args: chromiumPack.args,
      executablePath: await chromiumPack.executablePath(),
      headless: true,
    });
  } else {
    browser = await chromium.launch({
      headless: true,
      executablePath: localChromePath(),
    });
  }

  return {
    browser,
    close: async () => {
      await browser.close().catch(() => undefined);
    },
  };
}
