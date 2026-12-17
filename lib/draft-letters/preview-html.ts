import { escapeHtml } from '@/lib/draft-letters/preview-utils';
import {
  DRAFT_DOCUMENT_TYPES,
  ENCLOSURE_HEADINGS,
  SIGNATURE_BLOCKS,
} from '@/lib/draft-letters/sample-catalog';
import { formatLetterDateDisplay, toLocaleDigits } from '@/lib/draft-letters/numerals';
import type {
  BodyBlock,
  DraftLetterLanguage,
  DraftLetterRecord,
} from '@/lib/draft-letters/types';

function renderSubject(subject: string, language: DraftLetterLanguage): string {
  const lines = subject.split('\n').filter((l) => l.trim());
  if (!lines.length) return '';
  const heading = language === 'en' ? 'Subject :' : 'विषय :';
  const first = escapeHtml(lines[0]);
  const rest = lines
    .slice(1)
    .map(
      (l) =>
        `<div class="dl-hanging">${escapeHtml(l)}</div>`,
    )
    .join('');
  return `<div class="dl-section dl-subject"><div class="dl-label-line"><span class="dl-label">${heading}</span> ${first}</div>${rest}</div>`;
}

function renderReferences(
  draft: DraftLetterRecord,
  language: DraftLetterLanguage,
): string {
  const refs = draft.references.filter((r) => r.text.trim());
  if (!refs.length) return '';
  const heading = language === 'en' ? 'References :' : 'संदर्भ :';
  const items = refs
    .map((r, i) => {
      const n = toLocaleDigits(String(i + 1), language);
      return `<div class="dl-ref-item"><span class="dl-label">${n}.</span> <span class="dl-ref-text">${escapeHtml(r.text)}</span></div>`;
    })
    .join('');
  return `<div class="dl-section dl-references"><div class="dl-label">${heading}</div>${items}</div>`;
}

function renderRecipients(
  draft: DraftLetterRecord,
): string {
  const blocks = draft.primaryRecipients
    .filter((r) => r.addressBlock.trim() || r.holderName.trim())
    .map(
      (r) =>
        `<div class="dl-address">${escapeHtml(r.addressBlock || r.holderName).replace(/\n/g, '<br/>')}</div>`,
    )
    .join('');
  return blocks ? `<div class="dl-section dl-to">${blocks}</div>` : '';
}

function renderTableBlock(block: Extract<BodyBlock, { kind: 'table' }>): string {
  const cols = block.columns.length || 1;
  let html = '<table class="dl-table"><colgroup>';
  for (let c = 0; c < cols; c++) {
    const w = block.columnWidths?.[c];
    html += w ? `<col style="width:${w}%" />` : '<col />';
  }
  html += '</colgroup>';
  if (block.headerRow && block.columns.some((c) => c.trim())) {
    html += '<thead><tr>';
    block.columns.forEach((col) => {
      html += `<th>${col || '&nbsp;'}</th>`;
    });
    html += '</tr></thead>';
  }
  html += '<tbody>';
  block.rows.forEach((row) => {
    html += '<tr>';
    for (let c = 0; c < cols; c++) {
      const cell = row[c] ?? '';
      html += `<td>${cell || '&nbsp;'}</td>`;
    }
    html += '</tr>';
  });
  html += '</tbody></table>';
  if (block.caption?.trim()) {
    html = `<div class="dl-table-caption">${escapeHtml(block.caption)}</div>${html}`;
  }
  return html;
}

function renderBody(blocks: BodyBlock[]): string {
  const inner = blocks
    .map((b) => {
      if (b.kind === 'paragraph') {
        const content = b.html.trim() || '&nbsp;';
        return `<p class="dl-para">${content}</p>`;
      }
      return renderTableBlock(b);
    })
    .join('');
  return `<div class="dl-section dl-body letter-body">${inner}</div>`;
}

function renderSignature(
  draft: DraftLetterRecord,
  language: DraftLetterLanguage,
): string {
  const sig =
    SIGNATURE_BLOCKS.find((s) => s.id === draft.signatureBlockId) ??
    SIGNATURE_BLOCKS[0];
  const closing =
    draft.closingText.trim() ||
    (language === 'en'
      ? sig.closingEn
      : language === 'hi'
        ? sig.closingHi
        : sig.closingMr);
  const designation =
    language === 'en'
      ? sig.designationEn
      : language === 'hi'
        ? sig.designationHi
        : sig.designationMr;
  const align = sig.alignment;
  const space = Array.from({ length: sig.signatureSpaceLines })
    .map(() => '<br/>')
    .join('');
  return `<div class="dl-section dl-closing-wrap" style="text-align:${align}">
    <div class="dl-closing">${escapeHtml(closing)}</div>
    ${space}
    <div class="dl-signatory">${escapeHtml(sig.signatoryName)}</div>
    <div class="dl-designation">${escapeHtml(designation)}</div>
  </div>`;
}

function renderPostSignature(html: string): string {
  if (!html.trim()) return '';
  return `<div class="dl-section dl-post-sig">${html}</div>`;
}

function renderEnclosures(
  draft: DraftLetterRecord,
  language: DraftLetterLanguage,
): string {
  const items = draft.enclosures.filter(
    (e) => e.displayInLetter && e.title.trim(),
  );
  if (!items.length) return '';
  const headingRow = ENCLOSURE_HEADINGS.find((h) => h.id === draft.enclosureHeading);
  const heading = headingRow
    ? language === 'en'
      ? headingRow.en
      : headingRow.mr
    : 'सोबत :';
  const lines = items
    .map((e, i) => {
      const n = toLocaleDigits(String(i + 1), language);
      let text = e.title;
      if (e.documentDate.trim()) {
        const d = formatLetterDateDisplay(e.documentDate, language);
        const dateWord = language === 'en' ? 'dated' : 'दिनांक';
        text = `${dateWord} ${d} ${text}`;
      }
      return `<div>${n}) ${escapeHtml(text)}</div>`;
    })
    .join('');
  return `<div class="dl-section dl-enclosures"><div class="dl-label">${escapeHtml(heading)}</div>${lines}</div>`;
}

function renderCc(
  draft: DraftLetterRecord,
  language: DraftLetterLanguage,
): string {
  const items = draft.ccRecipients.filter(
    (c) => c.addressBlock.trim() || c.holderName.trim(),
  );
  if (!items.length) return '';
  const heading = language === 'en' ? 'CC :' : 'प्रत :';
  const lines = items
    .map((c, i) => {
      const n = toLocaleDigits(String(i + 1), language);
      const addr = (c.addressBlock || c.holderName).replace(/\n/g, ' ');
      const remark = c.remark.trim();
      const tail = remark ? ` – ${remark}` : '';
      return `<div>${n}) ${escapeHtml(addr)}${escapeHtml(tail)}.</div>`;
    })
    .join('');
  return `<div class="dl-section dl-cc"><div class="dl-label">${escapeHtml(heading)}</div>${lines}</div>`;
}

export function buildDraftLetterPreviewHtml(draft: DraftLetterRecord): string {
  const language = draft.language;
  const doc =
    DRAFT_DOCUMENT_TYPES.find((d) => d.code === draft.documentTypeCode) ??
    DRAFT_DOCUMENT_TYPES[0];
  const outward =
    draft.finalOutwardNo?.trim() || draft.provisionalOutwardNo || `${doc.prefix}/—`;
  const dateStr = formatLetterDateDisplay(draft.letterDate, language);
  const refDateLine =
    language === 'en'
      ? `<div class="dl-meta">Ref. ${escapeHtml(outward)} &nbsp;&nbsp; Date: ${escapeHtml(dateStr)}</div>`
      : `<div class="dl-meta">संदर्भ क्र. ${escapeHtml(outward)} &nbsp;&nbsp; दिनांक: ${escapeHtml(dateStr)}</div>`;

  return `
<div class="dl-letter-root">
  ${refDateLine}
  ${renderRecipients(draft)}
  ${renderSubject(draft.subject, language)}
  ${renderReferences(draft, language)}
  ${draft.salutation.trim() ? `<div class="dl-section dl-salutation">${escapeHtml(draft.salutation)}</div>` : ''}
  ${renderBody(draft.bodyBlocks)}
  ${renderSignature(draft, language)}
  ${renderPostSignature(draft.postSignatureHtml)}
  ${renderEnclosures(draft, language)}
  ${renderCc(draft, language)}
</div>`.trim();
}

export const DRAFT_LETTER_PREVIEW_STYLES = `
.dl-letter-root { font-family: "Noto Sans Devanagari", "Arial", sans-serif; color: #000; font-size: 14px; }
.dl-meta { margin-bottom: 0.75rem; }
.dl-section { margin-bottom: 0.75rem; line-height: 1.4; }
.dl-address { white-space: normal; line-height: 1.4; }
.dl-subject .dl-label, .dl-references .dl-label, .dl-enclosures .dl-label, .dl-cc .dl-label { font-weight: 700; }
.dl-label-line .dl-label { font-weight: 700; }
.dl-hanging { padding-left: 3.5em; text-indent: -3.5em; margin-left: 3.5em; }
.dl-ref-item { padding-left: 2em; text-indent: -2em; margin-left: 2em; }
.dl-body.letter-body { line-height: 1; text-align: justify; }
.dl-body.letter-body .dl-para { text-indent: 0.5in; margin: 0; padding: 0; line-height: 1; }
.dl-body.letter-body .dl-table { margin: 0; border-collapse: collapse; width: 100%; }
.dl-body.letter-body .dl-table th, .dl-body.letter-body .dl-table td { border: 1px solid #333; padding: 4px; vertical-align: top; }
.dl-body.letter-body .dl-table th p, .dl-body.letter-body .dl-table td p { text-indent: 0; margin: 0; }
.dl-closing-wrap { margin-top: 1rem; page-break-inside: avoid; }
.dl-post-sig { line-height: 1.4; }
`.trim();