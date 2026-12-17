import type { NextRequest } from 'next/server';
import { hasLetterComposerSessionAccess } from '@/lib/letters/letter-composer-access';
import { NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { isUserAdmin } from '@/lib/db/cadre-queries';
import {
  createLetterMaster,
  getLetterMasters,
  getLetterTypeMasterByCode,
} from '@/lib/db/queries';
import {
  isValidLetterTypeCode,
  normalizeLetterTypeCode,
} from '@/lib/letters/letter-type-options';
import { resolveLetterPaperSize } from '@/lib/letters/paper-size';
import { normalizeLetterheadMode } from '@/lib/letters/render-template';
import {
  isLetterType,
  type LetterLocale,
} from '@/lib/letters/templates';

const LETTER_LOCALES: LetterLocale[] = ['en', 'mr'];

export async function GET(_request: NextRequest) {
  try {
    const session = await auth();
    const modules = (session?.user?.modules as string[]) || [];
    if (!session?.user || !hasLetterComposerSessionAccess(modules)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const letterMasters = await getLetterMasters();
    return NextResponse.json({ letterMasters });
  } catch (error) {
    console.error('Error fetching letter masters:', error);
    return NextResponse.json(
      { error: 'Failed to fetch letter masters' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const modules = (session?.user?.modules as string[]) || [];
    if (!session?.user || !hasLetterComposerSessionAccess(modules)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = await isUserAdmin(session.user.id);
    if (!admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      letterType,
      letterLocale,
      templateHtml,
      letterheadUrl,
      letterheadMode,
      paperSize,
    } = body ?? {};

    if (!name || !letterType || !letterLocale || !templateHtml) {
      return NextResponse.json(
        { error: 'name, letterType, letterLocale, and templateHtml are required' },
        { status: 400 },
      );
    }

    const normalizedType = normalizeLetterTypeCode(String(letterType));
    if (!isValidLetterTypeCode(normalizedType)) {
      return NextResponse.json({ error: 'Invalid letter type' }, { status: 400 });
    }

    if (!isLetterType(normalizedType)) {
      const custom = await getLetterTypeMasterByCode(normalizedType);
      if (!custom || !custom.isActive) {
        return NextResponse.json(
          { error: 'Unknown letter type. Create the letter type first.' },
          { status: 400 },
        );
      }
    }

    if (!LETTER_LOCALES.includes(letterLocale)) {
      return NextResponse.json({ error: 'Invalid letter locale' }, { status: 400 });
    }

    const letterMaster = await createLetterMaster({
      name: String(name),
      letterType: normalizedType,
      letterLocale: String(letterLocale),
      templateHtml: String(templateHtml),
      letterheadUrl: letterheadUrl ? String(letterheadUrl) : null,
      letterheadMode: normalizeLetterheadMode(letterheadMode),
      paperSize: resolveLetterPaperSize(paperSize, normalizedType),
      createdBy: session.user.id,
    });

    return NextResponse.json({ letterMaster }, { status: 201 });
  } catch (error) {
    console.error('Error creating letter master:', error);
    return NextResponse.json(
      { error: 'Failed to create letter master' },
      { status: 500 },
    );
  }
}
