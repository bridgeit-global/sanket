import { type NextRequest, NextResponse } from 'next/server';
import { hasLetterComposerSessionAccess } from '@/lib/letters/letter-composer-access';
import { auth } from '@/app/(auth)/auth';
import {
  getLetterById,
  updateLetterPdfStoragePath,
} from '@/lib/db/queries';
import {
  LETTER_PDF_BUCKET,
  LETTER_PDF_MAX_BYTES,
  contentDispositionAttachment,
  letterPdfDownloadFileName,
  letterPdfStoragePath,
  wardIssueLabelFromLetterFields,
} from '@/lib/letters/pdf-storage';
import { supabase } from '@/lib/supabase/server';

async function requireLetterGenerationAccess() {
  const session = await auth();
  const modules = (session?.user?.modules as string[]) || [];
  if (!session?.user || !hasLetterComposerSessionAccess(modules)) {
    return null;
  }
  return session;
}

/** Upload (or replace) the PDF for a saved letter in private Storage. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireLetterGenerationAccess();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const letter = await getLetterById(id);
    if (!letter) {
      return NextResponse.json({ error: 'Letter not found' }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }
    if (file.type !== 'application/pdf') {
      return NextResponse.json(
        { error: 'Only PDF files are allowed' },
        { status: 400 },
      );
    }
    if (file.size > LETTER_PDF_MAX_BYTES) {
      return NextResponse.json(
        { error: 'File size should be less than 10MB' },
        { status: 400 },
      );
    }

    const storagePath = letterPdfStoragePath(id);
    const fileBuffer = await file.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from(LETTER_PDF_BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType: 'application/pdf',
        upsert: true,
      });

    if (uploadError) {
      console.error('Failed to upload letter PDF:', uploadError);
      return NextResponse.json(
        { error: 'Failed to upload PDF' },
        { status: 500 },
      );
    }

    const updated = await updateLetterPdfStoragePath({
      id,
      pdfStoragePath: storagePath,
    });

    return NextResponse.json({ letter: updated });
  } catch (error) {
    console.error('Error uploading letter PDF:', error);
    return NextResponse.json(
      { error: 'Failed to upload PDF' },
      { status: 500 },
    );
  }
}

/** Stream the stored letter PDF with a Unicode-safe Content-Disposition. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireLetterGenerationAccess();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const letter = await getLetterById(id);
    if (!letter?.pdfStoragePath) {
      return NextResponse.json(
        { error: 'PDF not found for this letter' },
        { status: 404 },
      );
    }

    const { data, error } = await supabase.storage
      .from(LETTER_PDF_BUCKET)
      .download(letter.pdfStoragePath);

    if (error || !data) {
      console.error('Failed to download letter PDF:', error);
      return NextResponse.json(
        { error: 'Failed to download PDF' },
        { status: 500 },
      );
    }

    const fileName = letterPdfDownloadFileName(
      letter.title,
      letter.referenceNo,
      wardIssueLabelFromLetterFields(
        letter.letterType,
        letter.fields,
        letter.letterLocale,
      ),
    );

    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDispositionAttachment(fileName),
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Error fetching letter PDF:', error);
    return NextResponse.json(
      { error: 'Failed to fetch PDF' },
      { status: 500 },
    );
  }
}
