import { NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import {
  createRegisterAttachment,
  getLetterById,
  getOutwardEntryByReferenceNo,
  updateRegisterEntry,
} from '@/lib/db/queries';
import { hasLetterComposerSessionAccess } from '@/lib/letters/letter-composer-access';
import {
  LETTER_PDF_MAX_BYTES,
  letterPdfDownloadFileName,
  wardIssueLabelFromLetterFields,
} from '@/lib/letters/pdf-storage';
import { buildAppUploadPath, uploadAppFile } from '@/lib/storage/app-uploads';
import {
  REGISTER_ENTRY_FIELD_LIMITS,
  registerEntryFormSchema,
  validateForm,
} from '@/lib/validations';

/** e.g. "2026-12-23 14.30" in India time; safe in a file name. */
function editedAtLabel(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(new Date())
    .replace(':', '.');
}

/**
 * Bring a letter's outward register entry in line after the letter is edited.
 *
 * Only the fields sent are changed, so details typed directly in the register
 * survive. The edited PDF is added next to the earlier one, which stays as the
 * record of what was issued (deleting outward attachments is admin-only).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    const modules = (session?.user?.modules as string[]) || [];
    if (!session?.user || !hasLetterComposerSessionAccess(modules)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const letter = await getLetterById(id);
    if (!letter) {
      return NextResponse.json({ error: 'Letter not found' }, { status: 404 });
    }

    const entry = await getOutwardEntryByReferenceNo(letter.referenceNo);
    if (!entry) {
      return NextResponse.json({ registered: false });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'A PDF is required' }, { status: 400 });
    }
    if (file.size > LETTER_PDF_MAX_BYTES) {
      return NextResponse.json(
        { error: 'File size should be less than 10MB' },
        { status: 400 },
      );
    }

    const changed = (key: string): string | undefined => {
      const value = formData.get(key);
      return typeof value === 'string' ? value.trim() : undefined;
    };
    const date = changed('date');
    const fromTo = changed('fromTo');
    const subject = changed('subject');
    const cc = changed('cc');

    const validation = validateForm(registerEntryFormSchema, {
      date: date ?? entry.date,
      fromTo: fromTo ?? entry.fromTo,
      subject: subject ?? entry.subject,
    });
    if (!validation.success) {
      return NextResponse.json(
        { error: Object.values(validation.errors)[0] },
        { status: 400 },
      );
    }
    if (cc && cc.length > REGISTER_ENTRY_FIELD_LIMITS.cc) {
      return NextResponse.json(
        {
          error: `CC details must be at most ${REGISTER_ENTRY_FIELD_LIMITS.cc} characters`,
        },
        { status: 400 },
      );
    }

    await updateRegisterEntry(entry.id, {
      ...(date !== undefined ? { date: validation.data.date } : {}),
      ...(fromTo !== undefined ? { fromTo: validation.data.fromTo } : {}),
      ...(subject !== undefined ? { subject: validation.data.subject } : {}),
      ...(cc !== undefined ? { cc: cc || null } : {}),
    });

    const baseName = letterPdfDownloadFileName(
      letter.title,
      letter.referenceNo,
      wardIssueLabelFromLetterFields(
        letter.letterType,
        letter.fields,
        letter.letterLocale,
      ),
    ).replace(/\.pdf$/i, '');
    const fileName = `${baseName} (edited ${editedAtLabel()}).pdf`;
    const uploaded = await uploadAppFile({
      path: buildAppUploadPath(`register/${entry.id}`, fileName),
      body: await file.arrayBuffer(),
      contentType: file.type,
    });
    await createRegisterAttachment({
      entryId: entry.id,
      fileName,
      fileSizeKb: Math.round(file.size / 1024),
      fileUrl: uploaded.url,
    });

    return NextResponse.json({ registered: true, entryId: entry.id });
  } catch (error) {
    console.error('Error updating outward entry for letter:', error);
    return NextResponse.json(
      { error: 'Failed to update the outward register' },
      { status: 500 },
    );
  }
}
