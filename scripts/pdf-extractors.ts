/**
 * The PDF text extractors the export engine is checked against, each behind
 * one function. Whatever is not installed on this machine is skipped.
 *
 *   Poppler          `pdftotext`                    (Linux viewers, pdftotext)
 *   PyMuPDF          `python3 -m pip install pymupdf`
 *   PDFium           `python3 -m pip install pypdfium2`  (Chrome, Edge, Android)
 *   PDFKit           macOS with a Swift toolchain   (Preview, Safari, iOS)
 *   pdf.js           bundled `pdfjs-dist`           (Firefox, most web viewers)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type PdfExtractor = {
  name: string;
  extract: (pdfPath: string) => Promise<string>;
};

const TOOL_DIR = path.join(os.tmpdir(), 'eoffice-pdf-extractors');

const PDFKIT_SOURCE = `import Foundation
import PDFKit
guard let doc = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else { exit(1) }
print(doc.string ?? "")
`;

function run(command: string, args: string[]): string {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 256 * 1024 * 1024,
  });
}

function python(code: string): PdfExtractor['extract'] {
  return async (pdfPath) => run('python3', ['-c', code, pdfPath]);
}

async function pdfjsText(pdfPath: string): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data: new Uint8Array(readFileSync(pdfPath)),
    useSystemFonts: false,
    verbosity: 0,
  });
  const document = await task.promise;
  const pages: string[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const content = await (await document.getPage(number)).getTextContent();
    let text = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      text += item.str + (item.hasEOL ? '\n' : '');
    }
    pages.push(text);
  }
  await task.destroy();
  return pages.join('\n');
}

function pdfkitExtractor(): PdfExtractor | null {
  if (process.platform !== 'darwin') return null;
  const binary = path.join(TOOL_DIR, 'pdfkit-text');
  try {
    if (!existsSync(binary)) {
      mkdirSync(TOOL_DIR, { recursive: true });
      const source = path.join(TOOL_DIR, 'pdfkit-text.swift');
      writeFileSync(source, PDFKIT_SOURCE);
      run('swiftc', ['-O', source, '-o', binary]);
    }
  } catch {
    return null;
  }
  return { name: 'PDFKit (Preview, Safari)', extract: async (pdf) => run(binary, [pdf]) };
}

/** Extractors that work on this machine, probed with `probePdfPath`. */
export async function availablePdfExtractors(
  probePdfPath: string,
): Promise<PdfExtractor[]> {
  const candidates: Array<PdfExtractor | null> = [
    {
      name: 'Poppler pdftotext',
      extract: async (pdf) => run('pdftotext', ['-enc', 'UTF-8', pdf, '-']),
    },
    {
      name: 'PyMuPDF',
      extract: python(
        'import fitz,sys\nsys.stdout.buffer.write("\\n".join(p.get_text() for p in fitz.open(sys.argv[1])).encode("utf-8"))',
      ),
    },
    {
      name: 'PDFium (Chrome, Edge)',
      extract: python(
        'import sys,pypdfium2\nd=pypdfium2.PdfDocument(sys.argv[1])\nsys.stdout.buffer.write("\\n".join(p.get_textpage().get_text_range() for p in d).encode("utf-8"))',
      ),
    },
    pdfkitExtractor(),
    { name: 'pdf.js (Firefox)', extract: pdfjsText },
  ];

  const available: PdfExtractor[] = [];
  for (const extractor of candidates) {
    if (!extractor) continue;
    try {
      await extractor.extract(probePdfPath);
      available.push(extractor);
    } catch {
      console.log(`  (skipped ${extractor.name}: not installed)`);
    }
  }
  return available;
}
