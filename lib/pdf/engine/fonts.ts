import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { PDF_FONT_STACK } from '@/lib/pdf/engine/types';

export type PdfFontFace = {
  family: string;
  weight: number;
  fileName: string;
  /** Extra `@font-face` descriptors. */
  metrics?: string;
};

/**
 * Sakal Marathi is drawn about 10% larger than Noto and sits higher in its
 * line, which cuts vowel signs off at the top of a page when lines are tight.
 * These give it Noto's size and vertical position. Keep app/globals.css in step.
 */
const LETTER_FONT_METRICS =
  'size-adjust:90%;ascent-override:118.8%;descent-override:32.6%;line-gap-override:0%;';

export const PDF_FONT_FACES: PdfFontFace[] = [
  {
    family: 'Sakal Marathi',
    weight: 400,
    fileName: 'SakalMarathi-Regular.ttf',
    metrics: LETTER_FONT_METRICS,
  },
  {
    family: 'Sakal Marathi',
    weight: 500,
    fileName: 'SakalMarathi-Regular.ttf',
    metrics: LETTER_FONT_METRICS,
  },
  {
    family: 'Sakal Marathi',
    weight: 600,
    fileName: 'EOfficeMarathi-Bold.ttf',
    metrics: LETTER_FONT_METRICS,
  },
  {
    family: 'Sakal Marathi',
    weight: 700,
    fileName: 'EOfficeMarathi-Bold.ttf',
    metrics: LETTER_FONT_METRICS,
  },
  { family: 'Noto Sans', weight: 400, fileName: 'NotoSans-Regular.ttf' },
  { family: 'Noto Sans', weight: 500, fileName: 'NotoSans-Medium.ttf' },
  { family: 'Noto Sans', weight: 600, fileName: 'NotoSans-Medium.ttf' },
  { family: 'Noto Sans', weight: 700, fileName: 'NotoSans-Bold.ttf' },
  {
    family: 'Noto Sans Devanagari',
    weight: 400,
    fileName: 'NotoSansDevanagari-Regular.ttf',
  },
  {
    family: 'Noto Sans Devanagari',
    weight: 500,
    fileName: 'NotoSansDevanagari-Medium.ttf',
  },
  {
    family: 'Noto Sans Devanagari',
    weight: 600,
    fileName: 'NotoSansDevanagari-Medium.ttf',
  },
  {
    family: 'Noto Sans Devanagari',
    weight: 700,
    fileName: 'NotoSansDevanagari-Bold.ttf',
  },
  {
    family: 'Noto Naskh Arabic',
    weight: 400,
    fileName: 'NotoNaskhArabic-Regular.ttf',
  },
  {
    family: 'Noto Naskh Arabic',
    weight: 500,
    fileName: 'NotoNaskhArabic-Medium.ttf',
  },
  {
    family: 'Noto Naskh Arabic',
    weight: 700,
    fileName: 'NotoNaskhArabic-Bold.ttf',
  },
  {
    family: 'Noto Nastaliq Urdu',
    weight: 400,
    fileName: 'NotoNastaliqUrdu-Regular.ttf',
  },
  {
    family: 'Noto Nastaliq Urdu',
    weight: 500,
    fileName: 'NotoNastaliqUrdu-Medium.ttf',
  },
  {
    family: 'Noto Nastaliq Urdu',
    weight: 700,
    fileName: 'NotoNastaliqUrdu-Bold.ttf',
  },
  {
    family: 'Noto Sans Symbols 2',
    weight: 400,
    fileName: 'NotoSansSymbols2-Regular.ttf',
  },
];

export const REQUIRED_PDF_FONT_FILES = [
  ...new Set(PDF_FONT_FACES.map((face) => face.fileName)),
];

export function pdfFontsDirectory(): string {
  return path.join(process.cwd(), 'public', 'fonts');
}

export function pdfFontFilePath(fileName: string): string {
  return path.join(pdfFontsDirectory(), fileName);
}

let cachedFontCss: string | null = null;

/** `@font-face` rules with fonts inlined so Chromium does not depend on host fonts. */
export async function buildEmbeddedFontCss(): Promise<string> {
  if (cachedFontCss) return cachedFontCss;

  const encoded = new Map<string, string>();
  for (const fileName of REQUIRED_PDF_FONT_FILES) {
    const bytes = await readFile(pdfFontFilePath(fileName));
    if (bytes.byteLength < 4) {
      throw new Error(`PDF font ${fileName} is missing or empty`);
    }
    encoded.set(fileName, bytes.toString('base64'));
  }

  const rules = PDF_FONT_FACES.map((face) => {
    const data = encoded.get(face.fileName);
    if (!data) {
      throw new Error(`PDF font ${face.fileName} was not loaded`);
    }
    return `@font-face{font-family:"${face.family}";src:url("data:font/ttf;base64,${data}") format("truetype");font-weight:${face.weight};font-style:normal;font-display:block;${face.metrics ?? ''}}`;
  });

  cachedFontCss = `${rules.join('\n')}
html,body{font-family:${PDF_FONT_STACK};}`;
  return cachedFontCss;
}

export function clearEmbeddedFontCssCache(): void {
  cachedFontCss = null;
}

let cachedCoverage: Promise<Set<number>> | null = null;

/** Every code point at least one embedded font has a glyph for. */
export function loadPdfFontCoverage(): Promise<Set<number>> {
  cachedCoverage ??= (async () => {
    const fontkit = (await import('@pdf-lib/fontkit')).default;
    const coverage = new Set<number>();
    for (const fileName of REQUIRED_PDF_FONT_FILES) {
      const font = fontkit.create(await readFile(pdfFontFilePath(fileName)));
      for (const codePoint of font.characterSet) coverage.add(codePoint);
    }
    return coverage;
  })();
  cachedCoverage.catch(() => {
    cachedCoverage = null;
  });
  return cachedCoverage;
}
