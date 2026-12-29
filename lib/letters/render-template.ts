import { applyLetterLayout } from '@/lib/letters/letter-layout';
import {
  formatIndianAmount,
  toLocaleDigits,
  toWesternDigits,
} from '@/lib/locale-digits';
import {
  formatAddressSoftWrapHtml,
  truncateAddressPincodesForLetter,
} from '@/lib/letters/format-address-master';
import {
  coerceDocumentType,
  documentTypeLabel,
  type DocumentTypeLabelSource,
} from '@/lib/letters/reference-sequence';
import {
  buildWardParagraphs,
  buildWardSubject,
  resolveWardIssueType,
} from '@/lib/letters/ward-issue-presets';
import type {
  BirthCertificateLetterFields,
  DomicileLetterFields,
  FeesLetterFields,
  GeneralLetterFields,
  IncomeLetterFields,
  LetterFields,
  LetterLocale,
  LetterType,
  MedicalAssistanceLetterFields,
  PersonGender,
  RationLetterFields,
  SanjayGandhiNiradharLetterFields,
  CollegeAdmissionLetterFields,
  SchoolAdmissionLetterFields,
  SchoolTransferLetterFields,
  WardLetterFields,
} from '@/lib/letters/templates';
import {
  formatGeneralLetterBodyBlocksHtml,
  formatGeneralLetterTableHtml,
  parseGeneralLetterBodyBlocks,
} from '@/lib/letters/general-letter-table';
import { resolveLetterFormBase } from '@/lib/letters/letter-type-options';
import { collectGeneralLetterCcLines } from '@/lib/letters/general-letter-cc';
import { letterListItems } from '@/lib/letters/general-letter-list';

const PLACEHOLDER_PATTERN = /\{\{(\w+)\}\}/g;

export type LetterheadMode = 'half' | 'full';

export function normalizeLetterheadMode(value: unknown): LetterheadMode {
  return value === 'half' ? 'half' : 'full';
}

export function wrapLetterWithLetterhead(
  contentHtml: string,
  letterheadUrl: string | null | undefined,
  letterheadMode: LetterheadMode = 'full',
): string {
  const trimmedUrl = letterheadUrl?.trim();
  if (!trimmedUrl) {
    return contentHtml;
  }

  const mode = normalizeLetterheadMode(letterheadMode);
  const isFull = mode === 'full';
  const wrapperStyle = isFull
    ? 'margin: -1.5rem -1.5rem 1rem -1.5rem; width: calc(100% + 3rem);'
    : 'margin-bottom: 1rem; text-align: center;';
  const imgStyle = isFull
    ? 'width: 100%; max-width: 100%; height: auto; display: block;'
    : 'width: 50%; max-width: 50%; height: auto; display: block; margin: 0 auto;';
  const modeClass = isFull ? 'letter-letterhead--full' : 'letter-letterhead--half';

  const letterhead = `<div class="letter-letterhead ${modeClass}" style="${wrapperStyle}"><img src="${trimmedUrl}" alt="Letterhead" style="${imgStyle}" /></div>`;
  return `${letterhead}${contentHtml}`;
}

/** Insert "To," / "प्रति," before the recipient block when a general template omitted it. */
function ensureGeneralRecipientToPrefix(
  templateHtml: string,
  locale: LetterLocale,
): string {
  if (/(?:^|>|\n)\s*(?:To|प्रति),/m.test(templateHtml)) {
    return templateHtml;
  }

  const prefix = locale === 'mr' ? 'प्रति,<br>' : 'To,<br>';
  return templateHtml.replace(
    /(<div class="(?:recipient|address)">\{\{toBlock\}\}<\/div>)/,
    `${prefix}\n  $1`,
  );
}

const GENERAL_RECIPIENT_PATTERN =
  /(?:To|प्रति),\s*(?:<br\s*\/?>)?\s*<div class="(?:recipient|address)">\s*\{\{(?:toBlock|to)\}\}\s*<\/div>/i;

function generalDualRecipientHtml(locale: LetterLocale): string {
  const label = locale === 'mr' ? 'प्रति,' : 'To,';
  const cell = (placeholder: 'toBlock' | 'toBlockSecondary', pad: string) =>
    `<td style="width:50%; vertical-align:top; ${pad}"><div>${label}</div><div class="recipient" style="margin-left:0; margin-bottom:0;">{{${placeholder}}}</div></td>`;
  return `<table class="to-pair" style="width:100%; border-collapse:collapse; margin:0 0 12px 0;"><tbody><tr>${cell('toBlock', 'padding:0 16px 0 0;')}${cell('toBlockSecondary', 'padding:0 0 0 8px;')}</tr></tbody></table>`;
}

/** Place a filled secondary recipient to the right of the first To block. */
function applyGeneralDualRecipientLayout(
  templateHtml: string,
  locale: LetterLocale,
): string {
  if (!GENERAL_RECIPIENT_PATTERN.test(templateHtml)) {
    return templateHtml;
  }
  return templateHtml.replace(
    GENERAL_RECIPIENT_PATTERN,
    generalDualRecipientHtml(locale),
  );
}

function htmlHasVisibleText(value: string | undefined): boolean {
  return Boolean(
    (value ?? '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .trim(),
  );
}

/** CC block content: one line for a single CC, numbered lines when there are several. */
function formatCopyToBlockHtml(lines: string[], locale: LetterLocale): string {
  if (lines.length <= 1) return escapeHtmlText(lines[0] ?? '');
  return lines
    .map(
      (line, index) =>
        `<div>${toLocaleDigits(String(index + 1), locale)}) ${escapeHtmlText(line)}</div>`,
    )
    .join('');
}

function appendGeneralCopyToBlock(
  templateHtml: string,
  locale: LetterLocale,
): string {
  const label = locale === 'mr' ? 'प्रत :' : 'CC :';
  const block = `<div class="copy-to" style="margin-top:24px; text-align:left; font-weight:normal; max-width:100%;">${label}<br><div class="recipient-bottom" style="margin-top:0; margin-left:0;">{{copyToBlock}}</div></div>`;
  const close = templateHtml.lastIndexOf('</div>');
  if (close === -1) return `${templateHtml}${block}`;
  return `${templateHtml.slice(0, close)}${block}${templateHtml.slice(close)}`;
}

export function renderLetterTemplate(
  templateHtml: string,
  fields: Record<string, string>,
): string {
  return templateHtml.replace(PLACEHOLDER_PATTERN, (_, key: string) => fields[key] ?? '');
}

function toFieldRecord(fields: LetterFields & Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, String(value ?? '')]),
  );
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** One member per line from the form → HTML line breaks for letter body. */
function formatFamilyMembersBlock(familyMembers: string): string {
  const lines = familyMembers
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map(escapeHtmlText)
    .join('<br>');
  if (!lines) return '';
  // Reset paragraph text-indent so the numbered member list stays flush left.
  return `<span style="display:block;text-indent:0">${lines}</span>`;
}

function formatMultilineHtmlBlock(text: string): string {
  // Explicit newlines / `<br>` from recipient address formatting stay hard breaks.
  return formatAddressSoftWrapHtml(text);
}

function formatSalutationBlock(salutation: string | undefined): string {
  const text = (salutation ?? '').trim();
  if (!text) return '';
  return `<div class="salutation">${escapeHtmlText(text)}</div>`;
}

/**
 * One item prints as plain text. Several print as a numbered list where each
 * item starts on its own line and wraps under its text, not under the number.
 */
function formatLetterListHtml(items: string[], locale: LetterLocale): string {
  if (items.length <= 1) return escapeHtmlText(items[0] ?? '');
  return items
    .map(
      (item, index) =>
        `<div class="letter-list-item" style="display:flex;align-items:flex-start;gap:6px;"><span style="flex:0 0 auto;min-width:1.2em;white-space:nowrap;">${toLocaleDigits(String(index + 1), locale)}.</span><span style="flex:1;min-width:0;overflow-wrap:anywhere;">${escapeHtmlText(item)}</span></div>`,
    )
    .join('');
}

/** "संदर्भ" / "Reference" block under the subject. Empty text omits it. */
function formatSandarbhBlock(
  sandarbh: string | undefined,
  locale: LetterLocale,
): string {
  const items = letterListItems(sandarbh);
  if (items.length === 0) return '';
  const label = locale === 'mr' ? 'संदर्भ:' : 'Reference:';
  return `<div class="subject" style="display:flex;align-items:flex-start;gap:6px;margin-bottom:12px;font-weight:normal;"><span class="subject-label" style="flex:0 0 auto;white-space:nowrap;font-weight:normal;">${label}</span><span class="subject-text" style="flex:1;text-align:left;font-weight:normal;">${formatLetterListHtml(items, locale)}</span></div>`;
}

/** Place the optional sandarbh line after the subject on stored general templates. */
function ensureGeneralSandarbhPlaceholder(templateHtml: string): string {
  if (templateHtml.includes('{{sandarbhBlock}}')) return templateHtml;
  if (templateHtml.includes('{{salutationBlock}}')) {
    return templateHtml.replace(
      '{{salutationBlock}}',
      '{{sandarbhBlock}}\n  {{salutationBlock}}',
    );
  }
  const subjectToken = templateHtml.indexOf('{{subject}}');
  if (subjectToken === -1) return templateHtml;
  const divClose = templateHtml.indexOf('</div>', subjectToken);
  if (divClose === -1) return templateHtml;
  const insertAt = divClose + '</div>'.length;
  return `${templateHtml.slice(0, insertAt)}\n  {{sandarbhBlock}}${templateHtml.slice(insertAt)}`;
}

/** Headings already typed at the start of saved enclosure text. */
const ENCLOSURE_HEADING_RE =
  /^\s*(?:enclosures?|annexures?|सोबत|संलग्नक|सहपत्रे)(?:[^\S\n]*[:：-]|[^\S\n]*(?=\n|$))/i;

/** "सोबत" / "Enclosures" block under the signature. Empty text omits it. */
function formatBelowSignatureBlock(
  text: string | undefined,
  locale: LetterLocale,
): string {
  const normalized = (text ?? '').replace(/\r\n?/g, '\n');
  const typedHeading = normalized.match(ENCLOSURE_HEADING_RE)?.[0] ?? '';
  const items = letterListItems(normalized.slice(typedHeading.length));
  if (items.length === 0) return '';
  const heading =
    typedHeading.trim() || (locale === 'mr' ? 'सोबत :' : 'Enclosures:');
  return `<div class="below-signature" style="display:flex;align-items:flex-start;gap:6px;margin-top:0;text-align:left;text-indent:0;font-weight:normal;max-width:100%;"><span class="enclosure-heading" style="flex:0 0 auto;white-space:nowrap;">${escapeHtmlText(heading)}</span><div style="flex:1;min-width:0;overflow-wrap:anywhere;">${formatLetterListHtml(items, locale)}</div></div>`;
}

/** Place optional text under the signature on stored general templates. */
function ensureGeneralBelowSignaturePlaceholder(templateHtml: string): string {
  if (templateHtml.includes('{{belowSignatureBlock}}')) return templateHtml;
  const close = templateHtml.lastIndexOf('</div>');
  if (close === -1) return `${templateHtml}\n  {{belowSignatureBlock}}`;
  return `${templateHtml.slice(0, close)}  {{belowSignatureBlock}}\n${templateHtml.slice(close)}`;
}

/** Place the optional table after the paragraphs on stored general templates. */
function ensureGeneralTablePlaceholder(templateHtml: string): string {
  if (templateHtml.includes('{{tableBlock}}')) return templateHtml;
  if (templateHtml.includes('{{paragraphsBlock}}')) {
    return templateHtml.replace(
      '{{paragraphsBlock}}',
      '{{paragraphsBlock}}\n  {{tableBlock}}',
    );
  }
  const closing = templateHtml.indexOf('class="right-tab"');
  if (closing !== -1) {
    const divStart = templateHtml.lastIndexOf('<div', closing);
    if (divStart !== -1) {
      return `${templateHtml.slice(0, divStart)}{{tableBlock}}\n  ${templateHtml.slice(divStart)}`;
    }
  }
  return templateHtml;
}

function formatParagraphsBlock(paragraphs: string): string {
  return paragraphs
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text) => `<p class="paragraph">${escapeHtmlText(text)}</p>`)
    .join('');
}

function formatSignatureBlock(signatureParagraphs: string): string {
  const lines = signatureParagraphs
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';

  return lines
    .map((text, index) => {
      const isLast = index === lines.length - 1;
      const className = isLast ? 'right-tab-sign' : 'right-tab';
      const spacer =
        isLast && lines.length > 1
          ? '<div class="right-tab signature-line">&nbsp;</div><div class="right-tab signature-line">&nbsp;</div>'
          : '';
      return `${spacer}<div class="${className} signature-line">${escapeHtmlText(text)}</div>`;
    })
    .join('');
}

function formatAadhaarForLetter(aadhaarNo: string, locale: LetterLocale): string {
  const digits = toWesternDigits(aadhaarNo).replace(/\D/g, '');
  const grouped = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  return toLocaleDigits(grouped, locale);
}

function resolveGenderTokens(gender: PersonGender | undefined, locale: LetterLocale) {
  const resolvedGender: PersonGender = gender ?? 'other';
  if (locale === 'mr') {
    // Marathi honorific demonstratives used in our default templates.
    // male => "हे", female => "या", other => "हे"
    return {
      genderPronounSubject: resolvedGender === 'female' ? 'या' : 'हे',
    };
  }
  return {
    genderPronounSubject:
      resolvedGender === 'male' ? 'he' : resolvedGender === 'female' ? 'she' : 'they',
  };
}

function withLocalizedReferenceFields(
  record: Record<string, string>,
  locale: LetterLocale,
  documentTypes?: DocumentTypeLabelSource[],
): Record<string, string> {
  const storedPrefix =
    coerceDocumentType(record.referencePrefix) ?? record.referencePrefix;
  return {
    ...record,
    referencePrefix: documentTypeLabel(storedPrefix, locale, documentTypes),
    referenceNo: toLocaleDigits(
      toWesternDigits(record.referenceNo ?? ''),
      locale,
    ),
  };
}

export function buildRenderFields(
  type: LetterType | string,
  fields: LetterFields & Record<string, string>,
  locale: LetterLocale,
  documentTypes?: DocumentTypeLabelSource[],
): Record<string, string> {
  const base = toFieldRecord(fields);
  let renderFields: Record<string, string>;
  const formType = resolveLetterFormBase(
    typeof type === 'string' ? type : 'general',
  );

  if (formType === 'general') {
    const generalFields = fields as GeneralLetterFields;
    renderFields = {
      ...base,
      to: generalFields.to,
      subject: generalFields.subject,
      sandarbh: generalFields.sandarbh ?? '',
      salutation: generalFields.salutation ?? '',
      toBlock: formatMultilineHtmlBlock(generalFields.to),
      toBlockSecondary: formatMultilineHtmlBlock(generalFields.toSecondary ?? ''),
      copyTo: generalFields.copyTo ?? '',
      copyToBlock: formatCopyToBlockHtml(
        collectGeneralLetterCcLines(generalFields),
        locale,
      ),
      sandarbhBlock: formatSandarbhBlock(generalFields.sandarbh, locale),
      salutationBlock: formatSalutationBlock(generalFields.salutation),
      paragraphsBlock: formatGeneralLetterBodyBlocksHtml(
        generalFields,
        locale,
        formatParagraphsBlock,
      ),
      letterTable: '',
      tableBlock: parseGeneralLetterBodyBlocks(generalFields.bodyBlocks)
        ? ''
        : formatGeneralLetterTableHtml(generalFields.letterTable, locale),
      signatureBlock: formatSignatureBlock(generalFields.signatureParagraphs),
      belowSignature: generalFields.belowSignature ?? '',
      belowSignatureBlock: formatBelowSignatureBlock(
        generalFields.belowSignature,
        locale,
      ),
    };
  } else if (formType.startsWith('ration-')) {
    const rationFields = fields as RationLetterFields;
    const familyMembersBlock = formatFamilyMembersBlock(rationFields.familyMembers);
    renderFields = {
      ...base,
      ...resolveGenderTokens(rationFields.gender, locale),
      familyMembersBlock,
      rationCardNo: rationFields.rationCardNo ?? '',
      fromRationOffice: rationFields.fromRationOffice ?? '',
      toRationOffice: rationFields.toRationOffice ?? '',
      rationOfficeAddress: formatAddressSoftWrapHtml(
        rationFields.rationOfficeAddress ?? '',
      ),
    };
  } else if (formType === 'income') {
    const incomeFields = fields as IncomeLetterFields;
    renderFields = {
      ...base,
      ...resolveGenderTokens(incomeFields.gender, locale),
      aadhaarNo: toLocaleDigits(
        toWesternDigits(incomeFields.aadhaarNo).replace(/\D/g, ''),
        locale,
      ),
      annualIncome: formatIndianAmount(incomeFields.annualIncome, locale),
      officeName: incomeFields.officeName,
      officeAddress: formatAddressSoftWrapHtml(incomeFields.officeAddress),
    };
  } else if (formType === 'domicile' || formType === 'identity') {
    const domicileFields = fields as DomicileLetterFields;
    const reason = (domicileFields.reason ?? '').trim();
    renderFields = {
      ...base,
      ...resolveGenderTokens(domicileFields.gender, locale),
      aadhaarNo:
        formType === 'identity'
          ? formatAadhaarForLetter(domicileFields.aadhaarNo, locale)
          : toLocaleDigits(
              toWesternDigits(domicileFields.aadhaarNo).replace(/\D/g, ''),
              locale,
            ),
      officeName: domicileFields.officeName,
      officeAddress: formatAddressSoftWrapHtml(domicileFields.officeAddress),
      reason,
    };
  } else if (formType === 'qr-birth-certificate') {
    const birthFields = fields as BirthCertificateLetterFields;
    renderFields = {
      ...base,
      ...birthFields,
      dateOfBirth: toLocaleDigits(toWesternDigits(birthFields.dateOfBirth ?? ''), locale),
      birthRegistrationNo: toLocaleDigits(
        toWesternDigits(birthFields.birthRegistrationNo ?? ''),
        locale,
      ),
      officeName: birthFields.officeName,
      officeAddress: formatAddressSoftWrapHtml(birthFields.officeAddress),
    };
  } else if (formType === 'medical-assistance') {
    const medicalFields = fields as MedicalAssistanceLetterFields;
    renderFields = {
      ...base,
      ...medicalFields,
      age: toLocaleDigits(toWesternDigits(medicalFields.age ?? '').replace(/\D/g, ''), locale),
      hospitalAddress: formatAddressSoftWrapHtml(medicalFields.hospitalAddress),
    };
  } else if (formType === 'sanjay-gandhi-niradhar') {
    const sgnyFields = fields as SanjayGandhiNiradharLetterFields;
    renderFields = {
      ...base,
      ...resolveGenderTokens(sgnyFields.gender, locale),
      officeName: sgnyFields.officeName,
      officeAddress: formatAddressSoftWrapHtml(sgnyFields.officeAddress),
      stoppedFrom: toLocaleDigits(sgnyFields.stoppedFrom ?? '', locale),
      lifeCertificateDate: toLocaleDigits(
        toWesternDigits(sgnyFields.lifeCertificateDate ?? ''),
        locale,
      ),
    };
  } else if (formType === 'school-admission') {
    const schoolFields = fields as SchoolAdmissionLetterFields;
    renderFields = {
      ...base,
      ...schoolFields,
      schoolAddress: formatAddressSoftWrapHtml(schoolFields.schoolAddress),
    };
  } else if (formType === 'college-admission') {
    const collegeFields = fields as CollegeAdmissionLetterFields;
    renderFields = {
      ...base,
      ...collegeFields,
      collegeAddress: formatAddressSoftWrapHtml(collegeFields.collegeAddress),
    };
  } else if (formType === 'school-transfer') {
    const schoolFields = fields as SchoolTransferLetterFields;
    renderFields = {
      ...base,
      ...schoolFields,
      schoolAddress: formatAddressSoftWrapHtml(schoolFields.schoolAddress),
    };
  } else if (formType === 'fees') {
    const fees = fields as FeesLetterFields;
    renderFields = {
      ...base,
      ...fees,
      schoolAddress: formatAddressSoftWrapHtml(fees.schoolAddress),
    };
  } else if (formType === 'ward') {
    const wardFields = fields as WardLetterFields;
    const issueType = resolveWardIssueType(wardFields.issueType);
    const contactDigits = toWesternDigits(wardFields.contactNo ?? '').replace(/\D/g, '');
    const values = {
      location: toLocaleDigits(wardFields.location ?? '', locale),
      complainantName: wardFields.complainantName ?? '',
      contactNo: toLocaleDigits(contactDigits, locale),
      duration: toLocaleDigits(wardFields.duration ?? '', locale),
    };
    const subject = toLocaleDigits(
      buildWardSubject(issueType, locale, values),
      locale,
    );
    const paragraphs = toLocaleDigits(
      buildWardParagraphs(issueType, locale, values),
      locale,
    );
    renderFields = {
      ...base,
      issueType,
      to: wardFields.to,
      complainantName: values.complainantName,
      contactNo: values.contactNo,
      location: values.location,
      duration: values.duration,
      subject,
      toBlock: formatMultilineHtmlBlock(toLocaleDigits(wardFields.to ?? '', locale)),
      paragraphsBlock: formatParagraphsBlock(paragraphs),
    };
  } else {
    renderFields = base;
  }

  // Apply last so type-specific spreads cannot overwrite localized values.
  const localized = withLocalizedReferenceFields(renderFields, locale, documentTypes);
  // Letter preview/print: keep full 6-digit PINs in addresses (e.g. 400043).
  return Object.fromEntries(
    Object.entries(localized).map(([key, value]) => [
      key,
      truncateAddressPincodesForLetter(value, locale),
    ]),
  );
}

/**
 * English subject blocks stored in letter templates put "Subject:" and the
 * subject text in one flow, so wrapped lines return to the left margin.
 * Lay them out like the Marathi "विषय:" block: the label stays on the left and
 * every line of the subject text starts at the same indent.
 */
function applyEnglishSubjectHangingIndent(templateHtml: string): string {
  return templateHtml.replace(
    /<div class="subject"([^>]*)>([\s\S]*?)<\/div>/g,
    (block, attributes: string, inner: string) => {
      if (inner.includes('subject-text')) return block;
      const labelMatch = inner.match(
        /^\s*<span([^>]*)>\s*(Subject\s*:)\s*<\/span>\s*/,
      );
      if (!labelMatch) return block;
      const body = inner.slice(labelMatch[0].length).trim();
      const existingStyle = attributes.match(/\sstyle="([^"]*)"/)?.[1] ?? '';
      const attributesWithoutStyle = attributes.replace(/\sstyle="[^"]*"/, '');
      const layout = 'display:flex;align-items:flex-start;gap:6px;';
      return `<div class="subject"${attributesWithoutStyle} style="${existingStyle}${existingStyle && !existingStyle.trim().endsWith(';') ? ';' : ''}${layout}"><span class="subject-label" style="flex:0 0 auto;white-space:nowrap;font-weight:normal;">${labelMatch[2]}</span><span class="subject-text" style="flex:1;min-width:0;text-align:left;font-weight:bold;overflow-wrap:anywhere;">${body}</span></div>`;
    },
  );
}

export function buildRenderedLetterHtml(
  type: LetterType | string,
  templateHtml: string,
  fields: LetterFields & Record<string, string>,
  locale: LetterLocale,
  letterheadUrl?: string | null,
  letterheadMode: LetterheadMode = 'full',
  documentTypes?: DocumentTypeLabelSource[],
): string {
  const renderFields = buildRenderFields(type, fields, locale, documentTypes);
  const formType = resolveLetterFormBase(typeof type === 'string' ? type : 'general');
  const htmlWithToPrefix =
    formType === 'general'
      ? ensureGeneralBelowSignaturePlaceholder(
          ensureGeneralTablePlaceholder(
            ensureGeneralSandarbhPlaceholder(
              ensureGeneralRecipientToPrefix(templateHtml, locale),
            ),
          ),
        )
      : templateHtml;
  const withDualRecipient =
    formType === 'general' && htmlHasVisibleText(renderFields.toBlockSecondary)
      ? applyGeneralDualRecipientLayout(htmlWithToPrefix, locale)
      : htmlWithToPrefix;
  const htmlForRender =
    formType === 'general' && htmlHasVisibleText(renderFields.copyToBlock)
      ? appendGeneralCopyToBlock(withDualRecipient, locale)
      : withDualRecipient;
  const contentHtml = renderLetterTemplate(
    applyEnglishSubjectHangingIndent(htmlForRender),
    renderFields,
  );
  return wrapLetterWithLetterhead(
    applyLetterLayout(contentHtml, locale),
    letterheadUrl,
    letterheadMode,
  );
}
