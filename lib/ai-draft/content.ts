import {
  generalLetterBodyFirstTable,
  generalLetterBodyParagraphs,
  resolveGeneralLetterBodyBlocks,
  serializeGeneralLetterBodyBlocks,
  type GeneralLetterBodyBlock,
} from '@/lib/letters/general-letter-table';

/** What an approver sees and approves. Number and date are set by eOffice later. */
export const DRAFT_FIELD_KEYS = [
  'to',
  'toName',
  'toAddress',
  'toSecondary',
  'toNameSecondary',
  'toAddressSecondary',
  'copyTo',
  'copyToName',
  'copyToAddress',
  'ccRecipients',
  'subject',
  'sandarbh',
  'salutation',
  'signatureParagraphs',
  'belowSignature',
  'paragraphs',
  'letterTable',
  'bodyBlocks',
] as const;

export type DraftFields = Record<(typeof DRAFT_FIELD_KEYS)[number], string>;

const MAX_FIELD_LENGTH = 60_000;

/** Keep only known text fields from whatever the browser sent. */
export function pickDraftFields(raw: unknown): DraftFields {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(
    DRAFT_FIELD_KEYS.map((key) => {
      const value = source[key];
      return [key, typeof value === 'string' ? value.slice(0, MAX_FIELD_LENGTH) : ''];
    }),
  ) as DraftFields;
}

export function draftParagraphs(fields: DraftFields): string[] {
  return resolveGeneralLetterBodyBlocks(fields).flatMap((block) =>
    block.kind === 'paragraph' && block.text.trim() ? [block.text.trim()] : [],
  );
}

function withBlocks(fields: DraftFields, blocks: GeneralLetterBodyBlock[]): DraftFields {
  return {
    ...fields,
    bodyBlocks: serializeGeneralLetterBodyBlocks(blocks),
    paragraphs: generalLetterBodyParagraphs(blocks),
    letterTable: generalLetterBodyFirstTable(blocks),
  };
}

/** Replace the body text. Tables stay after the same number of paragraphs. */
export function replaceDraftParagraphs(
  fields: DraftFields,
  paragraphs: string[],
): DraftFields {
  const texts = paragraphs.map((text) => text.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  const blocks: GeneralLetterBodyBlock[] = texts.map((text, index) => ({
    id: `body-ai-${index}`,
    kind: 'paragraph',
    text,
  }));
  let before = 0;
  let inserted = 0;
  for (const block of resolveGeneralLetterBodyBlocks(fields)) {
    if (block.kind === 'table') {
      blocks.splice(Math.min(before, texts.length) + inserted, 0, block);
      inserted += 1;
    } else if (block.text.trim()) {
      before += 1;
    }
  }
  return withBlocks(fields, blocks);
}

/** Replace one paragraph and leave every other block exactly as it was. */
export function replaceDraftParagraph(
  fields: DraftFields,
  index: number,
  text: string,
): DraftFields {
  let seen = -1;
  return withBlocks(
    fields,
    resolveGeneralLetterBodyBlocks(fields).map((block) => {
      if (block.kind !== 'paragraph' || !block.text.trim()) return block;
      seen += 1;
      return seen === index
        ? { ...block, text: text.replace(/\s*\n\s*/g, ' ').trim() }
        : block;
    }),
  );
}

/** Stable text for hashing: ignores editor ids and surrounding spaces. */
export function canonicalDraft(fields: DraftFields): string {
  const { bodyBlocks: _b, paragraphs: _p, letterTable: _t, ...rest } = fields;
  const body = resolveGeneralLetterBodyBlocks(fields)
    .map((block) => (block.kind === 'table' ? { table: block.table } : block.text.trim()))
    .filter((block) => block !== '');
  const lines = Object.entries(rest)
    .map(([key, value]): [string, string] => [
      key,
      value.replace(/\r\n?/g, '\n').trim(),
    ])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([lines, body]);
}
