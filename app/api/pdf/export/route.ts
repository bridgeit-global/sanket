import { NextResponse } from 'next/server';
import { z } from 'zod';

import { auth } from '@/app/(auth)/auth';
import { contentDispositionAttachment } from '@/lib/letters/pdf-storage';
import { PdfValidationError, exportPdf } from '@/lib/pdf/engine';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_BODY_BYTES = 12 * 1024 * 1024;

const marginSchema = z.union([
  z.number().min(0).max(40),
  z.object({
    top: z.number().min(0).max(80),
    right: z.number().min(0).max(40),
    bottom: z.number().min(0).max(40),
    left: z.number().min(0).max(40),
  }),
]);

const requestSchema = z.object({
  documentType: z.string().min(1).max(80),
  html: z.string().min(1),
  css: z.string().optional(),
  fileName: z.string().max(300).optional(),
  format: z.enum(['a4', 'a5', 'b5']).optional(),
  orientation: z.enum(['portrait', 'landscape']).optional(),
  marginMm: marginSchema.optional(),
  header: z
    .object({
      lines: z.array(z.string().max(300)).max(4),
      heightMm: z.number().min(0).max(50).optional(),
      drawRule: z.boolean().optional(),
    })
    .optional(),
  footer: z
    .object({
      heightMm: z.number().min(0).max(30).optional(),
      showPageNumbers: z.boolean().optional(),
    })
    .optional(),
  pageBackground: z
    .object({
      imageUrl: z.string().max(2000).optional(),
      headerHeightMm: z.number().min(0).max(120),
      firstPageOnly: z.boolean().optional(),
    })
    .optional(),
  captureWidthPx: z.number().min(200).max(2400).optional(),
  typeface: z.enum(['default', 'letter']).optional(),
  documentInfo: z
    .object({
      title: z.string().max(500).optional(),
      subject: z.string().max(1000).optional(),
      author: z.string().max(300).optional(),
      keywords: z.string().max(500).optional(),
      creator: z.string().max(300).optional(),
      producer: z.string().max(300).optional(),
    })
    .optional(),
  expectedFields: z
    .array(
      z.object({
        field: z.string().max(120),
        value: z.string(),
        recordId: z.string().max(120).optional(),
      }),
    )
    .max(5000)
    .optional(),
  validateHtmlText: z.boolean().optional(),
});

/** Common PDF export endpoint: every module posts its template here. */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const raw = await request.text();
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Document is too large to export.' },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid export request', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await exportPdf(parsed.data);
    const fileName = `${(parsed.data.fileName ?? 'document').replace(/\.pdf$/i, '')}.pdf`;
    return new NextResponse(Buffer.from(result.pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDispositionAttachment(fileName),
        'Cache-Control': 'private, no-store',
        'X-Pdf-Page-Count': String(result.pageCount),
      },
    });
  } catch (error) {
    if (error instanceof PdfValidationError) {
      return NextResponse.json(
        {
          error:
            'The PDF failed text validation and was not generated. Please report this document to support.',
          issues: error.issues,
        },
        { status: 422 },
      );
    }
    console.error(
      `[pdf-export] generation failed documentType=${parsed.data.documentType}`,
      error,
    );
    return NextResponse.json(
      {
        error: 'Failed to generate PDF',
        ...(process.env.NODE_ENV === 'production'
          ? {}
          : { detail: error instanceof Error ? error.message : String(error) }),
      },
      { status: 500 },
    );
  }
}
