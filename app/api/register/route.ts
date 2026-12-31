import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import {
  getRegisterEntriesWithAttachments,
  createRegisterEntry,
  getDocumentTypeByCode,
  resolveDocumentTypeReferenceForSave,
  getLetterSourcesByReferenceNos,
  registerReferenceExists,
  hasModuleAccess,
} from '@/lib/db/queries';
import { isUserAdmin } from '@/lib/db/cadre-queries';
import { pickDraftFields } from '@/lib/ai-draft/content';
import {
  DraftError,
  claimApprovedDraft,
  finishDraftRegistration,
  hasUnapprovedDraftWithSubject,
  releaseClaimedDraft,
} from '@/lib/ai-draft/service';
import { parseReference } from '@/lib/letters/reference-sequence';
import { canAccessInwardRegister } from '@/lib/register/access';
import { hasLetterComposerModuleAccess } from '@/lib/letters/letter-composer-access';
import {
  REGISTER_ENTRY_FIELD_LIMITS,
  registerEntryFormSchema,
  validateForm,
} from '@/lib/validations';

function normalizeRegisterCc(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return null;
  const lines = value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines.join('\n') : null;
}

/** Add an edit link to outward entries whose letter the user may edit. */
async function withLetterEditLinks<
  T extends { type: 'inward' | 'outward'; refNo: string | null },
>(entries: T[], userId: string): Promise<Array<T & { letterEditHref?: string }>> {
  const refs = entries.flatMap((entry) =>
    entry.type === 'outward' && entry.refNo ? [entry.refNo] : [],
  );
  if (refs.length === 0) return entries;

  const [canEditServiceLetters, canEditDoLetters] = await Promise.all([
    hasModuleAccess(userId, 'letter-generation'),
    hasModuleAccess(userId, 'draft-letters'),
  ]);
  if (!canEditServiceLetters && !canEditDoLetters) return entries;

  const letters = await getLetterSourcesByReferenceNos(refs);
  return entries.map((entry) => {
    const letter =
      entry.type === 'outward' && entry.refNo
        ? letters.get(entry.refNo)
        : undefined;
    if (!letter) return entry;
    const canEdit = letter.isDoLetter ? canEditDoLetters : canEditServiceLetters;
    if (!canEdit) return entry;
    const page = letter.isDoLetter ? 'draft-letters' : 'letter-generation';
    return {
      ...entry,
      letterEditHref: `/modules/${page}?letterId=${encodeURIComponent(letter.letterId)}&edit=1`,
    };
  });
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') as 'inward' | 'outward' | null;
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');
    const projectIdsParam = searchParams.get('projectIds');
    const projectStatusParam = searchParams.get('projectStatus') as
      | 'Concept'
      | 'Proposal'
      | 'In Progress'
      | 'Completed'
      | null;
    const documentTypeParam = searchParams.get('documentType')?.trim();
    const assignedPersonParam = searchParams.get('assignedPerson')?.trim();
    const ccParam = searchParams.get('cc')?.trim();
    const cc = type === 'outward' && ccParam ? ccParam : undefined;
    const documentType =
      documentTypeParam && documentTypeParam !== 'all' ? documentTypeParam : undefined;
    const assignedPerson =
      assignedPersonParam && assignedPersonParam !== 'all' ? assignedPersonParam : undefined;
    const search = searchParams.get('search')?.trim() || undefined;
    const limitParam = searchParams.get('limit');
    const limit = limitParam
      ? Math.min(Math.max(Number.parseInt(limitParam, 10) || 100, 1), 200)
      : 100;

    // Check module access based on type (ADM users may search/create inward for linking)
    if (type === 'inward') {
      const hasAccess = await canAccessInwardRegister(session.user.id);
      if (!hasAccess) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (type === 'outward') {
      const hasAccess = await hasModuleAccess(session.user.id, 'outward');
      if (!hasAccess) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      const [hasInward, hasOutward, hasAdm] = await Promise.all([
        hasModuleAccess(session.user.id, 'inward'),
        hasModuleAccess(session.user.id, 'outward'),
        hasModuleAccess(session.user.id, 'adm'),
      ]);
      if (!hasInward && !hasOutward && !hasAdm) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      // ADM-only users (no I/O modules) may only list inward
      if (!hasInward && !hasOutward && hasAdm) {
        const entries = await getRegisterEntriesWithAttachments({
          type: 'inward',
          startDate: startDateParam ? new Date(startDateParam) : undefined,
          endDate: endDateParam ? new Date(endDateParam) : undefined,
          projectIds: projectIdsParam
            ? projectIdsParam.split(',').filter(Boolean)
            : undefined,
          projectStatus: projectStatusParam || undefined,
          documentType,
          assignedPerson,
          search,
          limit,
        });
        return NextResponse.json(entries.filter((entry) => !entry.restricted));
      }
    }

    const startDate = startDateParam ? new Date(startDateParam) : undefined;
    const endDate = endDateParam ? new Date(endDateParam) : undefined;
    const projectIds = projectIdsParam
      ? projectIdsParam.split(',').filter(Boolean)
      : undefined;
    const projectStatus = projectStatusParam || undefined;

    // ADM users may list inward letters without having the register module.
    const canOpenRegister = await hasModuleAccess(session.user.id, 'io-register');
    const entries = await getRegisterEntriesWithAttachments({
      type: type || undefined,
      startDate,
      endDate,
      projectIds,
      projectStatus,
      documentType,
      assignedPerson,
      cc,
      search,
      limit,
    });

    return NextResponse.json(
      type === 'inward'
        ? entries.filter((entry) => !entry.restricted || canOpenRegister)
        : await withLetterEditLinks(entries, session.user.id),
    );
  } catch (error) {
    console.error('Error fetching register entries:', error);
    return NextResponse.json(
      { error: 'Failed to fetch register entries' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  let claimedDraftId: string | null = null;
  try {
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      type,
      documentType,
      date,
      fromTo,
      subject,
      projectId,
      mode,
      refNo,
      officer,
      assignedPerson,
      assignedPhone,
      remark,
      cc: ccInput,
      autoSequence,
      aiDraftId,
      aiDraftFields,
    } = body;

    const cc = normalizeRegisterCc(ccInput);
    if (cc && cc.length > REGISTER_ENTRY_FIELD_LIMITS.cc) {
      return NextResponse.json(
        { error: `CC details must be at most ${REGISTER_ENTRY_FIELD_LIMITS.cc} characters` },
        { status: 400 },
      );
    }

    if (!type || !date || !fromTo || !subject) {
      return NextResponse.json(
        { error: 'type, date, fromTo, and subject are required' },
        { status: 400 },
      );
    }

    if (type !== 'inward' && type !== 'outward') {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }

    const requestedType = String(documentType ?? '').trim();
    let docTypeCode: string | null = null;
    if (requestedType) {
      const docType = await getDocumentTypeByCode(requestedType, {
        activeOnly: true,
      });
      if (!docType) {
        return NextResponse.json(
          { error: 'documentType is invalid or inactive' },
          { status: 400 },
        );
      }
      docTypeCode = docType.code;
    } else if (type === 'outward') {
      // Outward reference sequencing requires a document type.
      return NextResponse.json(
        { error: 'documentType is required for outward entries' },
        { status: 400 },
      );
    }

    // Check module access based on type (ADM may create inward for sanction linking)
    if (type === 'inward') {
      const hasAccess = await canAccessInwardRegister(session.user.id);
      if (!hasAccess) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      // Letters can be added to the outward register from Letter Generation
      // and Draft Letters, including by users without the outward module.
      const hasAccess =
        (await hasModuleAccess(session.user.id, 'outward')) ||
        (await hasLetterComposerModuleAccess(session.user.id));
      if (!hasAccess) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    let resolvedRefNo = refNo ? String(refNo).trim() || undefined : undefined;
    if (type === 'outward') {
      const parsed = parseReference(resolvedRefNo ?? '');
      const resolved = await resolveDocumentTypeReferenceForSave({
        code: docTypeCode!,
        autoSequence: autoSequence !== false,
        clientNumber: parsed.number || undefined,
      });
      resolvedRefNo = resolved.fullReference;
    }

    const validation = validateForm(registerEntryFormSchema, {
      date,
      fromTo,
      subject,
      projectId: projectId || undefined,
      mode: mode || undefined,
      refNo: resolvedRefNo,
      officer: officer || undefined,
      assignedPerson: assignedPerson || undefined,
      assignedPhone: assignedPhone || undefined,
      remark: remark || undefined,
    });
    if (!validation.success) {
      const firstError = Object.values(validation.errors)[0];
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    if (
      validation.data.refNo &&
      (await registerReferenceExists({
        type,
        documentType: docTypeCode,
        refNo: validation.data.refNo,
      }))
    ) {
      return NextResponse.json(
        {
          error: `Reference number "${validation.data.refNo}" already exists under this document type in the ${type} register`,
        },
        { status: 409 },
      );
    }

    // An AI draft may be registered only in the exact form a person approved.
    let draftProjectId: string | null = null;
    if (type === 'outward' && typeof aiDraftId === 'string' && aiDraftId) {
      const fields = pickDraftFields(aiDraftFields);
      if (fields.subject.trim() !== validation.data.subject.trim()) {
        throw new DraftError('content_changed');
      }
      const claimed = await claimApprovedDraft(
        aiDraftId,
        {
          id: session.user.id,
          isAdmin: await isUserAdmin(session.user.id),
        },
        fields,
      );
      claimedDraftId = aiDraftId;
      draftProjectId = claimed.projectId;
    } else if (
      type === 'outward' &&
      (await hasUnapprovedDraftWithSubject(session.user.id, validation.data.subject))
    ) {
      throw new DraftError('not_approved');
    }

    const entry = await createRegisterEntry({
      type,
      documentType: docTypeCode ?? undefined,
      date: new Date(date),
      fromTo: validation.data.fromTo,
      subject: validation.data.subject,
      projectId: projectId || draftProjectId || undefined,
      mode: validation.data.mode,
      refNo: validation.data.refNo,
      officer: validation.data.officer,
      assignedPerson: validation.data.assignedPerson,
      assignedPhone: validation.data.assignedPhone,
      remark: validation.data.remark,
      cc: type === 'outward' ? cc || undefined : undefined,
      createdBy: session.user.id,
    });

    if (claimedDraftId) {
      const draftId = claimedDraftId;
      // The entry exists from here on, so the draft must stay registered.
      claimedDraftId = null;
      await finishDraftRegistration(draftId, entry.id, session.user.id);
    }

    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    if (claimedDraftId) await releaseClaimedDraft(claimedDraftId).catch(() => {});
    if (error instanceof DraftError) {
      return NextResponse.json(
        {
          error:
            error.code === 'content_changed'
              ? 'The letter was changed after approval. Send it for approval again.'
              : 'This AI draft must be approved before it can be registered.',
          code: error.code,
        },
        { status: 409 },
      );
    }
    console.error('Error creating register entry:', error);
    const message = error instanceof Error ? error.message : '';
    const cause =
      error instanceof Error && 'cause' in error && typeof error.cause === 'string'
        ? error.cause
        : '';
    const detail = `${message} ${cause}`;
    if (
      detail.includes('Document type not found') ||
      detail.includes('inactive') ||
      detail.includes('Reference number is required')
    ) {
      return NextResponse.json(
        { error: cause || message || 'Invalid document type or reference' },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: 'Failed to create register entry' },
      { status: 500 },
    );
  }
}
