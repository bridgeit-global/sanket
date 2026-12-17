import { getTodayDateStringIST } from '@/lib/ist-date';
import {
  DRAFT_DOCUMENT_TYPES,
  SALUTATION_OPTIONS,
} from '@/lib/draft-letters/sample-catalog';
import type {
  BodyParagraphBlock,
  DraftLetterLanguage,
  DraftLetterRecord,
  DraftLetterStatus,
  StatusHistoryEntry,
} from '@/lib/draft-letters/types';
import { formatProvisionalOutwardNumber } from '@/lib/draft-letters/numerals';

export function newId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function defaultDocType() {
  return DRAFT_DOCUMENT_TYPES[0];
}

export function emptyParagraph(): BodyParagraphBlock {
  return { id: newId(), kind: 'paragraph', html: '' };
}

export function createStatusHistoryEntry(
  status: DraftLetterStatus,
  by: string,
  note?: string,
): StatusHistoryEntry {
  return {
    id: newId(),
    status,
    at: new Date().toISOString(),
    by,
    note,
  };
}

export function createEmptyDraft(
  userDisplayName: string,
  options?: { language?: DraftLetterLanguage; documentTypeCode?: string },
): DraftLetterRecord {
  const doc =
    DRAFT_DOCUMENT_TYPES.find((d) => d.code === options?.documentTypeCode) ??
    defaultDocType();
  const language = options?.language ?? doc.defaultLanguage;
  const now = new Date().toISOString();
  const salutation =
    language === 'en'
      ? SALUTATION_OPTIONS[0].textEn
      : SALUTATION_OPTIONS[3].textMr;

  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    statusHistory: [createStatusHistoryEntry('draft', userDisplayName, 'Created')],
    documentTypeCode: doc.code,
    language,
    letterheadTemplateId: doc.defaultLetterheadId,
    provisionalOutwardNo: formatProvisionalOutwardNumber(doc.prefix, 858, language),
    letterDate: getTodayDateStringIST(),
    primaryRecipients: [
      {
        id: newId(),
        holderName: '',
        addressBlock: '',
        manual: true,
      },
    ],
    subject: '',
    references: [],
    salutation,
    bodyBlocks: [emptyParagraph()],
    closingText: '',
    signatureBlockId: doc.defaultSignatureBlockId,
    postSignatureHtml: '',
    enclosureHeading: 'sobat',
    enclosures: [],
    ccRecipients: [],
    internalAttachments: [],
    dispatches: [],
  };
}