/**
 * How well do common PDF readers extract Devanagari from the engine's output?
 *
 * Renders every word of scripts/fixtures/marathi-words.txt as
 * "word, word (word) word word." and checks each extractor returns that line
 * exactly — a stray space, repeated matra or dropped glyph fails the word.
 *
 *   npx tsx scripts/pdf-extractor-bench.ts [--raw] [--show 20]
 *
 * `--raw` also benches Chromium's untouched output for comparison.
 * The extractors are listed in scripts/pdf-extractors.ts; those not installed
 * are skipped.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { PDFDocument } from 'pdf-lib';

import { launchPdfBrowser } from '../lib/pdf/engine/chromium';
import { buildPdfDocumentHtml } from '../lib/pdf/engine/html';
import {
  extractTextLayer,
  repairTextLayer,
} from '../lib/pdf/engine/text-layer';
import { availablePdfExtractors } from './pdf-extractors';

const WORK_DIR = path.join(os.tmpdir(), 'eoffice-pdf-bench');

async function main() {
  mkdirSync(WORK_DIR, { recursive: true });
  const showIndex = process.argv.indexOf('--show');
  const show = showIndex > 0 ? Number(process.argv[showIndex + 1]) : 12;
  const words = readFileSync(
    path.join(__dirname, 'fixtures', 'marathi-words.txt'),
    'utf8',
  )
    .split(/\s+/)
    .filter(Boolean);
  const lineOf = (word: string) =>
    `${word}, ${word} (${word}) ${word} ${word}.`;

  const html = await buildPdfDocumentHtml({
    documentType: 'bench',
    html: words
      .map((word) => `<p style="margin:4px 0">${lineOf(word)}</p>`)
      .join(''),
  });
  const { browser, close } = await launchPdfBrowser();
  let raw: Buffer;
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    raw = await page.pdf({ preferCSSPageSize: true, tagged: true });
  } finally {
    await close();
  }
  const probe = path.join(WORK_DIR, 'chromium-raw.pdf');
  writeFileSync(probe, raw);

  const variants: Array<{ name: string; bytes: Uint8Array }> = [];
  if (process.argv.includes('--raw')) {
    variants.push({ name: 'chromium raw', bytes: raw });
  }
  const repaired = await PDFDocument.load(raw, { updateMetadata: false });
  repairTextLayer(repaired);
  variants.push({
    name: 'engine',
    bytes: await repaired.save({ useObjectStreams: false }),
  });

  const extractors = await availablePdfExtractors(probe);
  let failures = 0;
  for (const variant of variants) {
    const pdfPath = path.join(WORK_DIR, `${variant.name.replace(/\s+/g, '-')}.pdf`);
    writeFileSync(pdfPath, variant.bytes);
    const document = await PDFDocument.load(variant.bytes, { updateMetadata: false });
    const texts: Array<{ name: string; text: string }> = [];
    for (const extractor of extractors) {
      texts.push({ name: extractor.name, text: await extractor.extract(pdfPath) });
    }
    texts.push({
      name: 'glyph map only',
      text: extractTextLayer(document, { ignoreActualText: true }).text,
    });
    for (const { name, text } of texts) {
      const lines = new Set(
        text.normalize('NFC').split(/[\r\n\f]+/).map((line) => line.trim()),
      );
      const bad = words.filter((word) => !lines.has(lineOf(word).normalize('NFC')));
      console.log(
        `${variant.name.padEnd(13)} ${name.padEnd(25)} ${words.length - bad.length}/${words.length}  ${bad.slice(0, show).join(' ')}`,
      );
      if (variant.name === 'engine') failures += bad.length;
    }
  }
  console.log(`\nPDFs kept in ${WORK_DIR}`);
  if (failures > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
