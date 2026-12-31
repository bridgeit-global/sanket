'use client';

import Link from 'next/link';
import { AiDraftPanel } from '@/components/ai-draft/ai-draft-panel';
import { pickDraftFields, type DraftFields } from '@/lib/ai-draft/content';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useRef, useState, useCallback, type Dispatch, type SetStateAction } from 'react';
import { useModalBack } from '@/hooks/use-modal-back';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eraser,
  ExternalLink,
  Eye,
  FileCode2,
  FileDown,
  FileType,
  Calendar,
  Loader2,
  ListTree,
  MapPin,
  Maximize2,
  Minimize2,
  Plus,
  Check,
  Pencil,
  Printer,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  X,
  PhoneCall,
} from 'lucide-react';
import { toast } from '@/components/toast';

import { ConfirmDialog } from '@/components/confirm-dialog';
import {
  createLetterExportElement,
  getLetterPreviewDialogMaxWidthClass,
  LetterPreview,
} from '@/components/letter-preview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { DmyDateInput } from '@/components/ui/dmy-date-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslations } from '@/hooks/use-translations';
import {
  createEmptyGeneralLetterTable,
  createGeneralLetterBodyBlockId,
  filterGeneralLetterBodyBlocks,
  filterGeneralLetterTableText,
  generalLetterBodyFirstTable,
  generalLetterBodyParagraphs,
  resolveGeneralLetterBodyBlocks,
  serializeGeneralLetterBodyBlocks,
  type GeneralLetterBodyBlock,
  GENERAL_LETTER_TABLE_MAX_COLUMNS,
  GENERAL_LETTER_TABLE_MAX_ROWS,
  type GeneralLetterTable,
} from '@/lib/letters/general-letter-table';
import {
  collectGeneralLetterCcLines,
  createGeneralLetterCcId,
  filterGeneralLetterCcRecipients,
  formatCcForRegister,
  parseGeneralLetterCcRecipients,
  serializeGeneralLetterCcRecipients,
  type GeneralLetterCcRecipient,
} from '@/lib/letters/general-letter-cc';
import { letterListItems, letterListRows } from '@/lib/letters/general-letter-list';
import {
  buildLetterBody,
  DEFAULT_BIRTH_CERTIFICATE_OFFICE_NAME,
  DEFAULT_SANJAY_GANDHI_OFFICE_NAME,
  DEFAULT_SIGNATORY,
  DEFAULT_GENERAL_SALUTATION,
  isLetterType,
  isSpecificWardLetterType,
  isWardLetterType,
  LETTER_TYPES,
  wardIssueTypeFromLetterType,
  type CommonLetterFields,
  type BirthCertificateLetterFields,
  type DomicileLetterFields,
  type FeesLetterFields,
  type GeneralLetterFields,
  type IncomeLetterFields,
  type LetterLocale,
  type LetterType,
  type MedicalAssistanceLetterFields,
  type PersonGender,
  type RationLetterFields,
  type SanjayGandhiNiradharLetterFields,
  type CollegeAdmissionLetterFields,
  type SchoolAdmissionLetterFields,
  type SchoolTransferLetterFields,
  type WardLetterFields,
} from '@/lib/letters/templates';
import {
  getDefaultWardIssueType,
  getDefaultWardToAddress,
  getDefaultWardToName,
  getWardIssueLabel,
  getWardIssueOfficerSeedName,
  getWardIssueOptions,
  resolveWardIssueType,
  resolveWardIssueTypeFromServiceName,
  wardIssueRequiresDuration,
} from '@/lib/letters/ward-issue-presets';
import {
  documentTypeForLetterType,
  letterTypeLabel,
  resolveLetterFormBase,
  type LetterTypeOption,
} from '@/lib/letters/letter-type-options';
import {
  getLetterheadContentPaddingMm,
  resolveLetterheadUrl,
} from '@/lib/letters/letterhead';
import { buildRenderedLetterHtml, type LetterheadMode } from '@/lib/letters/render-template';
import {
  DEFAULT_LETTER_TYPOGRAPHY,
  LETTER_FONT_SIZES_PX,
  LETTER_LINE_HEIGHTS,
  applyLetterTypography,
  readLetterTypography,
  withCurrentOption,
  type LetterTypography,
} from '@/lib/letters/typography';
import { getDefaultTemplateHtml } from '@/lib/letters/default-template-html';
import {
  getCustomTemplatePlaceholders,
  humanizePlaceholderKey,
} from '@/lib/letters/template-placeholders';
import {
  getAllowedLetterPaperSizes,
  getDefaultLetterPaperSize,
  getLetterPaperContentWidthPx,
  getLetterPaperLabel,
  isRationLetterPaperType,
  LETTER_PAPER_DIMENSIONS_MM,
  LETTER_PAPER_MARGIN_MM,
  resolveLetterPaperSize,
  type LetterPaperSize,
} from '@/lib/letters/paper-size';
import { letterPdfDownloadFileName, wardIssueLabelFromLetterFields } from '@/lib/letters/pdf-storage';
import { exportElementToPdf, printPdfBlob } from '@/lib/pdf/export-element-to-pdf';
import { DateRangePicker } from '@/components/date-range-picker';
import { ModulePageHeader } from '@/components/module-page-header';
import {
  createEmptyAddressParts,
  LetterAddressField,
  type AddressMasterRow,
} from '@/components/letter-address-field';
import {
  getFallbackAddressType,
  type LetterAddressField as LetterAddressFieldKey,
} from '@/lib/letters/letter-address-fields';
import {
  formatAddressMaster,
  formatAddressMasterMultiline,
  formatAddressMasterRecipient,
  hasAddressContent,
  hasRequiredAddressFields,
  localizeAddressPartsDigits,
  mergeAddressParts,
  parseFreeTextAddressForLocale,
  sanitizeAddressPartsLocations,
  type AddressMasterAddressParts,
  toLetterAddress,
} from '@/lib/letters/format-address-master';
import { restoreLetterAddress } from '@/lib/letters/restore-letter-address';
import { isMinisterAddressType } from '@/lib/letters/address-types';
import { isAddressVisibleForLetterDate } from '@/lib/letters/address-date-visibility';
import {
  findDefaultOfficeAddress,
  findDefaultRationOfficeAddress,
} from '@/lib/letters/default-addresses';
import { filterLocaleText } from '@/lib/letters/locale-text';
import { letterMessage } from '@/lib/letters/letter-messages';
import {
  coerceDocumentType,
  defaultReferencePrefix,
  DOCUMENT_TYPES,
  documentTypeLabel,
  formatReference,
  formatReferenceForDisplay,
  formatReferenceNumberForLocale,
  normalizeReferencePrefix,
  parseReference,
  type DocumentType,
} from '@/lib/letters/reference-sequence';
import type { DocumentTypeMasterRow } from '@/components/document-type-master-page';
import {
  formatIndianAmount,
  toLocaleDigits,
  toWesternDigits,
} from '@/lib/locale-digits';
import {
  formatDisplayDateIST,
  formatDisplayDateTimeIST,
  formatYmdAsDmy,
  getTodayDateStringIST,
  parseFlexibleDateToYmd,
} from '@/lib/ist-date';
import { cn } from '@/lib/utils';

type SavedLetterTypeFilter = string;

const ALL_LETTER_TYPES = 'all' as const;

type FamilyMemberRow = { name: string; relation: string; age: string };

function emptyFamilyMemberRow(): FamilyMemberRow {
  return { name: '', relation: '', age: '' };
}

function normalizeFamilyMemberAge(age: string): string {
  return toWesternDigits(age).replace(/\D/g, '').slice(0, 3);
}

/** Digits-only Aadhaar (max 12). Accepts Devanagari input. */
function normalizeAadhaarNo(value: string): string {
  return toWesternDigits(value).replace(/\D/g, '').slice(0, 12);
}

/** Digits-only mobile contact (max 10). Accepts Devanagari input. */
function normalizeContactNo(value: string): string {
  return toWesternDigits(value).replace(/\D/g, '').slice(0, 10);
}

type LetterWorkflowStatus =
  | 'draft'
  | 'pending_verification'
  | 'approved'
  | 'submitted';

function letterWorkflowStatus(status: string | null | undefined): LetterWorkflowStatus {
  if (
    status === 'draft' ||
    status === 'pending_verification' ||
    status === 'approved' ||
    status === 'submitted'
  ) {
    return status;
  }
  return 'approved';
}

/** Submitted letters are final. Draft, pending verification, and approved stay editable. */
function letterIsSubmitted(status: string | null | undefined): boolean {
  return letterWorkflowStatus(status) === 'submitted';
}

function mergeSavedLetterFields<T extends object>(
  defaults: T,
  saved: Record<string, unknown>,
): T {
  const next = { ...defaults };
  for (const key of Object.keys(defaults) as Array<keyof T>) {
    const value = saved[String(key)];
    if (typeof value === 'string') {
      next[key] = value as T[keyof T];
    }
  }
  return next;
}

function parseFamilyMemberRows(value: string): FamilyMemberRow[] {
  const lines = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [emptyFamilyMemberRow()];
  return lines.map((line) => {
    const match = line.match(
      /^(?:[\d०-९]+)\s*-\s*(.+?)\s+-\s*(\S+)\s+(?:years|वर्षे)\s+-\s*(.+)$/i,
    );
    if (!match) return { name: line, relation: '', age: '' };
    return {
      name: match[1].trim(),
      age: toWesternDigits(match[2]).replace(/\D/g, '').slice(0, 3),
      relation: match[3].trim(),
    };
  });
}

function formatFamilyMembersString(
  members: FamilyMemberRow[],
  locale: LetterLocale,
): string {
  return members
    .filter(
      (member) =>
        member.name.trim() &&
        member.relation.trim() &&
        normalizeFamilyMemberAge(member.age),
    )
    .map((member, index) => {
      const age = toLocaleDigits(normalizeFamilyMemberAge(member.age), locale);
      const yearsLabel = locale === 'mr' ? 'वर्षे' : 'years';
      return `${toLocaleDigits(index + 1, locale)}- ${member.name.trim()} - ${age} ${yearsLabel} - ${member.relation.trim()}`;
    })
    .join('\n');
}

function parseTextRows(value: string): string[] {
  const rows = value.split('\n');
  return rows.length > 0 ? rows : [''];
}

function formatTextRows(rows: string[]): string {
  return rows
    .map((row) => row.trim())
    .filter(Boolean)
    .join('\n');
}

function defaultSignatureParagraphRows(locale: LetterLocale): string[] {
  const signatory = DEFAULT_SIGNATORY[locale];
  if (locale === 'mr') {
    return ['आपली विश्वासू,', `(${signatory})`];
  }
  return ['Yours faithfully,', `(${signatory})`];
}

function isRationLetterType(type: LetterType | string): boolean {
  return typeof type === 'string' && type.startsWith('ration-');
}

function matchesSavedLetterTypeFilter(
  letterType: string,
  filter: SavedLetterTypeFilter,
): boolean {
  if (filter === ALL_LETTER_TYPES) return true;
  if (filter === 'ration') {
    return letterType === 'ration' || letterType.startsWith('ration-');
  }
  if (filter === 'ward') {
    return isWardLetterType(letterType);
  }
  return letterType === filter;
}

function resolveWardIssueForLetterContext(
  letterType: string | null | undefined,
  serviceName: string | null | undefined,
) {
  return (
    wardIssueTypeFromLetterType(letterType ?? undefined) ??
    resolveWardIssueTypeFromServiceName(serviceName) ??
    getDefaultWardIssueType()
  );
}

function getFieldsForLetterType(
  type: LetterType | string,
  fields: {
    generalFields: GeneralLetterFields;
    feesFields: FeesLetterFields;
    schoolAdmissionFields: SchoolAdmissionLetterFields;
    collegeAdmissionFields: CollegeAdmissionLetterFields;
    schoolTransferFields: SchoolTransferLetterFields;
    rationFields: RationLetterFields;
    incomeFields: IncomeLetterFields;
    domicileFields: DomicileLetterFields;
    birthCertificateFields: BirthCertificateLetterFields;
    medicalAssistanceFields: MedicalAssistanceLetterFields;
    sanjayGandhiNiradharFields: SanjayGandhiNiradharLetterFields;
    wardFields: WardLetterFields;
  },
) {
  const formBase = resolveLetterFormBase(type);
  switch (formBase) {
    case 'general':
      return fields.generalFields;
    case 'fees':
      return fields.feesFields;
    case 'school-admission':
      return fields.schoolAdmissionFields;
    case 'college-admission':
      return fields.collegeAdmissionFields;
    case 'school-transfer':
      return fields.schoolTransferFields;
    case 'income':
      return fields.incomeFields;
    case 'domicile':
    case 'identity':
      return fields.domicileFields;
    case 'qr-birth-certificate':
      return fields.birthCertificateFields;
    case 'medical-assistance':
      return fields.medicalAssistanceFields;
    case 'sanjay-gandhi-niradhar':
      return fields.sanjayGandhiNiradharFields;
    case 'ward':
      return fields.wardFields;
    default:
      if (isRationLetterType(formBase)) return fields.rationFields;
      return fields.generalFields;
  }
}

function isLetterWithinDateRange(
  createdAt: string | Date,
  startDate: string,
  endDate: string,
): boolean {
  const date = new Date(createdAt);
  if (startDate) {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    if (date < start) return false;
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    if (date > end) return false;
  }
  return true;
}

function todayDisplay(letterLocale: LetterLocale) {
  return formatIsoForLocaleDisplay(getTodayDateStringIST(), letterLocale);
}

function todayIsoDate() {
  return getTodayDateStringIST();
}

function formatIsoForLocaleDisplay(iso: string, locale: LetterLocale) {
  if (!iso) return '';
  const ymd = parseFlexibleDateToYmd(iso);
  if (!ymd) return '';
  return toLocaleDigits(formatYmdAsDmy(ymd).replace(/-/g, '/'), locale);
}

function tryParseDisplayToIso(displayValue: string): string | null {
  return parseFlexibleDateToYmd(toWesternDigits(displayValue));
}

function LetterDatePicker({
  locale,
  value,
  onValueChange,
  placeholder,
}: {
  locale: LetterLocale;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [tempIso, setTempIso] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    const parsed = tryParseDisplayToIso(value);
    setTempIso(parsed ?? '');
  }, [open, value]);

  const displayText = value?.trim() ? value : placeholder ?? '';

  const handleApply = () => {
    if (!tempIso) {
      onValueChange('');
      setOpen(false);
      return;
    }
    onValueChange(formatIsoForLocaleDisplay(tempIso, locale));
    setOpen(false);
  };

  const handleSetToday = () => {
    const iso = todayIsoDate();
    setTempIso(iso);
    onValueChange(formatIsoForLocaleDisplay(iso, locale));
    setOpen(false);
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-full justify-start text-left font-normal">
          <Calendar className="mr-2 h-4 w-4" aria-hidden />
          <span className={cn('flex-1 text-left', !value?.trim() && 'text-muted-foreground')}>
            {displayText || ' '}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[min(320px,calc(100vw-2rem))] p-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="letterDatePickerValue">Date</Label>
            <DmyDateInput
              id="letterDatePickerValue"
              value={tempIso}
              onChange={(e) => setTempIso(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t">
            <Button variant="outline" size="sm" onClick={handleSetToday}>
              Today
            </Button>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTempIso(tryParseDisplayToIso(value) ?? '');
                  setOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={handleApply}>
                Apply
              </Button>
            </div>
          </div>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function commonDefaults(locale: LetterLocale, letterType?: string | null) {
  return {
    referencePrefix: letterType
      ? documentTypeForLetterType(letterType)
      : defaultReferencePrefix(locale),
    referenceNo: '',
    date: todayDisplay(locale),
    signatory: DEFAULT_SIGNATORY[locale],
  };
}

function feesDefaults(locale: LetterLocale): FeesLetterFields {
  return {
    ...commonDefaults(locale, 'fees'),
    schoolName: '',
    schoolAddress: '',
    standard: '',
    studentName: '',
  };
}

function schoolAdmissionDefaults(locale: LetterLocale): SchoolAdmissionLetterFields {
  return {
    ...commonDefaults(locale, 'school-admission'),
    schoolName: '',
    schoolAddress: '',
    standard: '',
    studentName: '',
    parentName: '',
    address: '',
    reasonText: '',
  };
}

function collegeAdmissionDefaults(locale: LetterLocale): CollegeAdmissionLetterFields {
  return {
    ...commonDefaults(locale, 'college-admission'),
    collegeName: '',
    collegeAddress: '',
    courseName: '',
    studentName: '',
    parentName: '',
    address: '',
    reasonText: '',
  };
}

function schoolTransferDefaults(locale: LetterLocale): SchoolTransferLetterFields {
  return {
    ...commonDefaults(locale, 'school-transfer'),
    schoolName: '',
    schoolAddress: '',
    standard: '',
    studentName: '',
    parentName: '',
    address: '',
    previousSchoolName: '',
    currentStandard: '',
    transferReason: '',
  };
}

function rationDefaults(locale: LetterLocale): RationLetterFields {
  return {
    ...commonDefaults(locale, 'ration-new'),
    gender: 'female',
    salutation: resolveSalutation(locale, 'female'),
    fullName: '',
    address: '',
    familyMembers: '',
    rationOfficeAddress: '',
    rationCardNo: '',
    fromRationOffice: '',
    toRationOffice: '',
  };
}

function incomeDefaults(locale: LetterLocale): IncomeLetterFields {
  return {
    ...commonDefaults(locale, 'income'),
    gender: 'male',
    salutation: resolveSalutation(locale, 'male'),
    fullName: '',
    address: '',
    officeName: '',
    officeAddress: '',
    aadhaarNo: '',
    annualIncome: '',
  };
}

function domicileDefaults(locale: LetterLocale): DomicileLetterFields {
  return {
    ...commonDefaults(locale, 'domicile'),
    gender: 'male',
    salutation: resolveSalutation(locale, 'male'),
    fullName: '',
    address: '',
    officeName: '',
    officeAddress: '',
    aadhaarNo: '',
    reason: '',
  };
}

function birthCertificateDefaults(locale: LetterLocale): BirthCertificateLetterFields {
  return {
    ...commonDefaults(locale, 'qr-birth-certificate'),
    gender: 'male',
    salutation: resolveSalutation(locale, 'male'),
    applicantName: '',
    personName: '',
    dateOfBirth: '',
    birthRegistrationNo: '',
    officeName: DEFAULT_BIRTH_CERTIFICATE_OFFICE_NAME[locale],
    officeAddress: '',
  };
}

function medicalAssistanceDefaults(locale: LetterLocale): MedicalAssistanceLetterFields {
  return {
    ...commonDefaults(locale, 'medical-assistance'),
    gender: 'male',
    salutation: resolveSalutation(locale, 'male'),
    hospitalName: '',
    hospitalAddress: '',
    fullName: '',
    age: '',
    address: '',
    ailment: '',
    treatment: '',
  };
}

function sanjayGandhiNiradharDefaults(
  locale: LetterLocale,
): SanjayGandhiNiradharLetterFields {
  return {
    ...commonDefaults(locale, 'sanjay-gandhi-niradhar'),
    gender: 'female',
    salutation: resolveSalutation(locale, 'female'),
    fullName: '',
    address: '',
    officeName: DEFAULT_SANJAY_GANDHI_OFFICE_NAME[locale],
    officeAddress: '',
    stoppedFrom: '',
    lifeCertificateDate: '',
  };
}

function generalDefaults(locale: LetterLocale): GeneralLetterFields {
  return {
    ...commonDefaults(locale, 'general'),
    to: '',
    toName: '',
    toAddress: '',
    toNameSecondary: '',
    toAddressSecondary: '',
    toSecondary: '',
    copyToName: '',
    copyToAddress: '',
    copyTo: '',
    ccRecipients: '',
    subject: '',
    sandarbh: '',
    salutation: DEFAULT_GENERAL_SALUTATION[locale],
    paragraphs: '',
    signatureParagraphs: formatTextRows(defaultSignatureParagraphRows(locale)),
    belowSignature: '',
    letterTable: '',
    bodyBlocks: '',
  };
}

function getGeneralRecipientName(
  address: Pick<AddressMasterRow, 'name' | 'nameMr'>,
  locale: LetterLocale,
): string {
  return getAddressMasterName(address, locale);
}

/** Minister designation and department, printed as the first line of the address. */
function getGeneralMinisterDesignationLine(
  address: Pick<
    AddressMasterRow,
    | 'addressType'
    | 'typeLabelEn'
    | 'typeLabelMr'
    | 'positionTitleEn'
    | 'positionTitleMr'
  >,
  locale: LetterLocale,
): string {
  if (!isMinisterAddressType(address.addressType)) return '';
  const typeLabel =
    locale === 'mr'
      ? (address.typeLabelMr || address.typeLabelEn || '').trim()
      : (address.typeLabelEn || address.typeLabelMr || '').trim();
  const position =
    locale === 'mr'
      ? (address.positionTitleMr || address.positionTitleEn || '').trim()
      : (address.positionTitleEn || address.positionTitleMr || '').trim();
  const designation = [typeLabel, position].filter(Boolean).join(', ');
  if (!designation) return '';
  return /[,，،]$/.test(designation) ? designation : `${designation},`;
}

function getGeneralRecipientAddress(
  address: Pick<
    AddressMasterRow,
    | 'addressType'
    | 'typeLabelEn'
    | 'typeLabelMr'
    | 'positionTitleEn'
    | 'positionTitleMr'
  > &
    AddressMasterAddressParts,
  locale: LetterLocale,
): string {
  const addressText = addressHtmlBreaksToNewlines(
    formatAddressMasterMultiline(address, locale),
  );
  const designation = getGeneralMinisterDesignationLine(address, locale);
  return [designation, addressText].filter(Boolean).join('\n');
}

function addressHtmlBreaksToNewlines(value: string): string {
  return value.replace(/<br\s*\/?>/gi, '\n');
}

function addressNewlinesToHtmlBreaks(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line, index, lines) => line.length > 0 || (index > 0 && index < lines.length - 1))
    .join('<br>');
}

function syncGeneralCopyLine(name: string, address: string): string {
  const addressLine = address
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim().replace(/,\s*$/, ''))
    .filter(Boolean)
    .join(', ');
  return [name.trim(), addressLine].filter(Boolean).join(', ');
}

function syncGeneralToBlock(toName: string, toAddress: string): string {
  return combineNameAndAddress(
    toName,
    addressNewlinesToHtmlBreaks(toAddress),
    ',<br>',
    { boldName: true },
  );
}

function generalSecondaryHasContent(
  fields: Pick<
    GeneralLetterFields,
    'toNameSecondary' | 'toAddressSecondary' | 'toSecondary'
  >,
): boolean {
  const plain = (fields.toSecondary ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return Boolean(
    fields.toNameSecondary.trim() || fields.toAddressSecondary.trim() || plain,
  );
}

function generalCopyHasContent(
  fields: Pick<GeneralLetterFields, 'copyToName' | 'copyToAddress' | 'copyTo'>,
): boolean {
  const plain = (fields.copyTo ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return Boolean(fields.copyToName.trim() || fields.copyToAddress.trim() || plain);
}

function wardDefaults(
  locale: LetterLocale,
  issueType: ReturnType<typeof resolveWardIssueType> = getDefaultWardIssueType(),
): WardLetterFields {
  const resolved = resolveWardIssueType(issueType);
  return {
    ...commonDefaults(locale, 'ward'),
    issueType: resolved,
    to: getDefaultWardToAddress(resolved, locale),
    toName: getDefaultWardToName(resolved, locale),
    complainantName: '',
    contactNo: '',
    location: '',
    duration: '',
  };
}

function resolveSalutation(locale: LetterLocale, gender: PersonGender): string {
  if (locale === 'en') {
    if (gender === 'female') return 'Mrs.';
    if (gender === 'male') return 'Mr.';
    return 'Mr./Mrs.';
  }
  if (gender === 'female') return 'श्रीमती';
  if (gender === 'male') return 'श्री';
  return 'श्री/श्रीमती';
}

function FieldGroup({
  label,
  serialNo,
  children,
  className,
  required,
  error,
}: {
  label: string;
  /** When set, shows FRD-style numbering (e.g. "4. Outward no.") */
  serialNo?: number;
  children: React.ReactNode;
  className?: string;
  required?: boolean;
  error?: string;
}) {
  const displayLabel =
    serialNo != null ? `${serialNo}. ${label}` : label;
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-sm">
        {displayLabel}
        {required ? ' *' : null}
      </Label>
      {children}
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

/** Input with an inline clear (X) button when it has a value. */
function ClearableInput({
  value,
  onClear,
  className,
  disabled,
  ...props
}: {
  value: string;
  onClear: () => void;
} & Omit<React.ComponentProps<typeof Input>, 'value'>) {
  const showClear = Boolean(value) && !disabled;
  return (
    <div className="relative">
      <Input
        {...props}
        value={value}
        disabled={disabled}
        className={cn(showClear && 'pr-10', className)}
      />
      {showClear ? (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Clear"
          tabIndex={-1}
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

function hasDevanagari(text: string) {
  return /[\u0900-\u097F]/.test(text);
}

function hasLatinLetters(text: string) {
  return /[A-Za-z]/.test(text);
}

/** Phonetic Latin → Marathi Devanagari via /api/translate. Null when skip/fail. */
async function transliterateToMarathi(text: string): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (hasDevanagari(trimmed) || !hasLatinLetters(trimmed)) return null;
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: trimmed, targetLocale: 'mr' }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || 'Failed to translate');
    const translated = String(json?.translated ?? '').trim();
    return translated || null;
  } catch (error) {
    console.error('Failed to transliterate name to Marathi', error);
    return null;
  }
}

/** Text input that only accepts characters for the selected letter language. */
function LocaleTextInput({
  locale,
  value,
  onValueChange,
  ...props
}: {
  locale: LetterLocale;
  value: string;
  onValueChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'>) {
  return (
    <ClearableInput
      {...props}
      value={value}
      lang={locale === 'mr' ? 'mr' : 'en'}
      onChange={(e) => onValueChange(filterLocaleText(e.target.value, locale))}
      onClear={() => onValueChange('')}
    />
  );
}

function LocaleTextarea({
  locale,
  value,
  onValueChange,
  ...props
}: {
  locale: LetterLocale;
  value: string;
  onValueChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Textarea>, 'value' | 'onChange'>) {
  return (
    <Textarea
      {...props}
      value={value}
      lang={locale === 'mr' ? 'mr' : 'en'}
      onChange={(e) => onValueChange(filterLocaleText(e.target.value, locale))}
    />
  );
}

type LetterFieldErrors = Record<string, string | undefined>;

/** Collapse HTML/newline breaks back to a single comma-separated line. */
function addressToSingleLine(value: string): string {
  return value
    .replace(/<span\b[^>]*>/gi, '')
    .replace(/<\/span>/gi, '')
    .split(/\r?\n|<br\s*\/?>/i)
    .map((line) => line.trim().replace(/,\s*$/, ''))
    .filter(Boolean)
    .join(', ');
}

function requireField(
  errors: LetterFieldErrors,
  key: string,
  value: string | undefined,
  message: string,
) {
  if (!value?.trim()) {
    errors[key] = message;
  }
}

function validateRequiredCommonFields(
  referencePrefix: string,
  referenceNo: string,
  date: string,
  t: (key: string) => string,
  existingReferenceNos: string[] = [],
): LetterFieldErrors {
  const errors: LetterFieldErrors = {};
  const trimmedPrefix = normalizeReferencePrefix(referencePrefix);
  const trimmedNumber = toWesternDigits(referenceNo.trim());
  if (!trimmedPrefix) {
    errors.referencePrefix = t('letterGeneration.validation.referencePrefixRequired');
  }
  if (!trimmedNumber) {
    errors.referenceNo = t('letterGeneration.validation.referenceNoRequired');
  } else {
    const fullReference = formatReference(trimmedPrefix, trimmedNumber);
    if (
      existingReferenceNos.some((existing) => existing.trim() === fullReference)
    ) {
      errors.referenceNo = t('letterGeneration.validation.referenceNoDuplicate');
    }
  }
  if (!date.trim()) {
    errors.date = t('letterGeneration.validation.dateRequired');
  }
  return errors;
}

function isAddressProvided(
  selectedId: string | null,
  parts: AddressMasterAddressParts,
  locale: LetterLocale,
  addressText = '',
): boolean {
  if (selectedId) return true;
  if (hasRequiredAddressFields(parts, locale)) return true;
  // Manual free-text only (structured parts empty)
  if (addressText.trim() && !hasAddressContent(parts)) return true;
  return false;
}

type AddressSelectionState = {
  school: string | null;
  applicant: string | null;
  rationOffice: string | null;
  office: string | null;
  to: string | null;
  fromRationOffice: string | null;
  toRationOffice: string | null;
};

type ManualAddressKey = keyof AddressSelectionState;
type ManualAddressParts = Record<ManualAddressKey, AddressMasterAddressParts>;

/** Combobox value for general-letter free-text "To" (not a master address id). */
const GENERAL_TO_MANUAL_VALUE = '__manual__';

// Recipient ("To") blocks use hard line breaks:
//   line1, / line2, city - pin  (or with line3 before city).
// Inline placeholders (applicant address, from/to ration office in body
// text) stay single-line.
const MULTILINE_ADDRESS_KEYS: ReadonlySet<ManualAddressKey> = new Set([
  'school',
  'rationOffice',
  'office',
  'to',
]);

function formatAddressForManualKey(
  parts: AddressMasterAddressParts,
  locale: LetterLocale,
  key?: ManualAddressKey,
): string {
  if (key && MULTILINE_ADDRESS_KEYS.has(key)) {
    return formatAddressMasterMultiline(parts, locale);
  }
  return formatAddressMaster(parts, locale);
}

function getPincodeValidationError(
  parts: AddressMasterAddressParts,
  t: (key: string) => string,
): string | undefined {
  const cleaned = toWesternDigits(parts.pincode).replace(/\D/g, '');
  if (parts.pincode.trim() && cleaned.length !== 6) {
    return t('letterGeneration.addresses.pincodeInvalid');
  }
  return undefined;
}

function getManualAddressValidationError(
  parts: AddressMasterAddressParts,
  locale: LetterLocale,
  t: (key: string) => string,
): string | undefined {
  if (!hasAddressContent(parts)) return undefined;
  if (!hasRequiredAddressFields(parts, locale)) {
    return t('letterGeneration.addresses.fieldsRequired');
  }
  return getPincodeValidationError(parts, t);
}

function getAddressTextFromMaster(
  addresses: AddressMasterRow[],
  masterId: string | null,
  locale: LetterLocale,
  multiline = false,
): string | null {
  if (!masterId) return null;
  const address = addresses.find((item) => item.id === masterId);
  if (!address) return null;
  return multiline
    ? formatAddressMasterMultiline(address, locale)
    : formatAddressMaster(address, locale);
}

function getAddressMasterName(
  address: Pick<AddressMasterRow, 'name' | 'nameMr'>,
  locale: LetterLocale,
): string {
  if (locale === 'mr') {
    return address.nameMr.trim() || address.name;
  }
  return address.name;
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function combineNameAndAddress(
  name: string,
  addressText: string,
  separator = ', ',
  options?: { boldName?: boolean },
): string {
  const trimmedName = name.trim();
  const trimmedAddress = addressText.trim();
  const displayName =
    options?.boldName && trimmedName
      ? `<span class="var">${escapeHtmlText(trimmedName)}</span>`
      : trimmedName;
  if (displayName && trimmedAddress) return `${displayName}${separator}${trimmedAddress}`;
  return displayName || trimmedAddress;
}

function formatRationOfficeWithAddress(
  address: Pick<
    AddressMasterRow,
    | 'name'
    | 'nameMr'
    | 'holderNameEn'
    | 'holderNameMr'
    | 'addressType'
    | 'typeLabelEn'
    | 'typeLabelMr'
    | 'positionTitleEn'
    | 'positionTitleMr'
  > &
    AddressMasterAddressParts,
  locale: LetterLocale,
  /** When true, name sits on its own line above a multiline address (recipient block). */
  nameOnOwnLine = false,
): string {
  if (isMinisterAddressType(address.addressType) || nameOnOwnLine) {
    // Recipient ("To") blocks: bold holder name; ministers also get type + position.
    return formatAddressMasterRecipient(address, locale, {
      multiline: nameOnOwnLine,
      boldHolder: nameOnOwnLine,
    });
  }
  const name = getAddressMasterName(address, locale);
  const addressText = formatAddressMaster(address, locale);
  return combineNameAndAddress(name, addressText, ', ');
}

function formatWardToWithAddress(
  address: Parameters<typeof formatRationOfficeWithAddress>[0],
  locale: LetterLocale,
): string {
  return formatRationOfficeWithAddress(address, locale, true);
}

function findWardOfficerAddress(
  addresses: AddressMasterRow[],
  issueType: ReturnType<typeof resolveWardIssueType>,
  letterDate?: string,
): AddressMasterRow | undefined {
  const seedName = getWardIssueOfficerSeedName(issueType);
  return addresses.find(
    (row) =>
      row.addressType === 'office' &&
      row.isActive !== false &&
      row.name === seedName &&
      isAddressVisibleForLetterDate(row, letterDate),
  );
}

function getRationOfficeLabelById(
  addresses: AddressMasterRow[],
  masterId: string | null,
  locale: LetterLocale,
): string | null {
  if (!masterId) return null;
  const address = addresses.find((item) => item.id === masterId);
  if (!address) return null;
  const label = formatRationOfficeWithAddress(address, locale).trim();
  return label || null;
}

function applyMasterAddressToFields(
  addresses: AddressMasterRow[],
  selections: AddressSelectionState,
  locale: LetterLocale,
  setters: {
    setFeesFields: Dispatch<SetStateAction<FeesLetterFields>>;
    setSchoolAdmissionFields: Dispatch<SetStateAction<SchoolAdmissionLetterFields>>;
    setCollegeAdmissionFields: Dispatch<SetStateAction<CollegeAdmissionLetterFields>>;
    setSchoolTransferFields: Dispatch<SetStateAction<SchoolTransferLetterFields>>;
    setRationFields: Dispatch<SetStateAction<RationLetterFields>>;
    setIncomeFields: Dispatch<SetStateAction<IncomeLetterFields>>;
    setDomicileFields: Dispatch<SetStateAction<DomicileLetterFields>>;
    setMedicalAssistanceFields: Dispatch<SetStateAction<MedicalAssistanceLetterFields>>;
    setSanjayGandhiNiradharFields: Dispatch<
      SetStateAction<SanjayGandhiNiradharLetterFields>
    >;
    setWardFields: Dispatch<SetStateAction<WardLetterFields>>;
  },
) {
  const schoolText = getAddressTextFromMaster(addresses, selections.school, locale, true);
  const applicantText = getAddressTextFromMaster(
    addresses,
    selections.applicant,
    locale,
  );
  const rationOfficeText = getAddressTextFromMaster(
    addresses,
    selections.rationOffice,
    locale,
    true,
  );
  const officeText = getAddressTextFromMaster(addresses, selections.office, locale, true);
  const toText = getAddressTextFromMaster(addresses, selections.to, locale, true);

  if (schoolText) {
    setters.setFeesFields((prev) => ({ ...prev, schoolAddress: schoolText }));
    setters.setSchoolAdmissionFields((prev) => ({
      ...prev,
      schoolAddress: schoolText,
    }));
    setters.setCollegeAdmissionFields((prev) => ({
      ...prev,
      collegeAddress: schoolText,
    }));
    setters.setSchoolTransferFields((prev) => ({
      ...prev,
      schoolAddress: schoolText,
    }));
    setters.setMedicalAssistanceFields((prev) => ({
      ...prev,
      hospitalAddress: schoolText,
    }));
  }

  if (applicantText) {
    setters.setSchoolAdmissionFields((prev) => ({ ...prev, address: applicantText }));
    setters.setCollegeAdmissionFields((prev) => ({ ...prev, address: applicantText }));
    setters.setSchoolTransferFields((prev) => ({ ...prev, address: applicantText }));
    setters.setRationFields((prev) => ({ ...prev, address: applicantText }));
    setters.setIncomeFields((prev) => ({ ...prev, address: applicantText }));
    setters.setDomicileFields((prev) => ({ ...prev, address: applicantText }));
    setters.setMedicalAssistanceFields((prev) => ({ ...prev, address: applicantText }));
    setters.setSanjayGandhiNiradharFields((prev) => ({
      ...prev,
      address: applicantText,
    }));
  }

  if (rationOfficeText) {
    const rationMaster = addresses.find((item) => item.id === selections.rationOffice);
    const rationOfficeAddress = rationMaster
      ? formatRationOfficeWithAddress(rationMaster, locale, true)
      : rationOfficeText;
    setters.setRationFields((prev) => ({
      ...prev,
      rationOfficeAddress,
    }));
  }

  if (officeText) {
    const officeMaster = addresses.find((item) => item.id === selections.office);
    const officeName = officeMaster
      ? getAddressMasterName(officeMaster, locale)
      : '';
    setters.setIncomeFields((prev) => ({
      ...prev,
      officeName: officeName || prev.officeName,
      officeAddress: officeText,
    }));
    setters.setDomicileFields((prev) => ({
      ...prev,
      officeName: officeName || prev.officeName,
      officeAddress: officeText,
    }));
    setters.setSanjayGandhiNiradharFields((prev) => ({
      ...prev,
      officeName: officeName || prev.officeName,
      officeAddress: officeText,
    }));
  }

  if (selections.to) {
    const toMaster = addresses.find((item) => item.id === selections.to);
    if (toMaster) {
      setters.setWardFields((prev) => ({
        ...prev,
        toName: getAddressMasterName(toMaster, locale) || prev.toName,
        to: formatWardToWithAddress(toMaster, locale),
      }));
    } else if (toText) {
      setters.setWardFields((prev) => ({ ...prev, to: toText }));
    }
  }
}

type SavedLetterRow = {
  id: string;
  letterMasterId: string | null;
  letterType: LetterType;
  letterLocale: LetterLocale;
  referenceNo: string;
  title: string;
  fields: unknown;
  renderedHtml: string;
  paperSize: LetterPaperSize;
  pdfStoragePath?: string | null;
  printedAt?: string | Date | null;
  status?: LetterWorkflowStatus;
  createdAt: string | Date;
};

type LetterDraftPayload = {
  letterType: string;
  letterLocale: LetterLocale;
  letterMasterId: string | null;
  referenceNo: string;
  referencePrefix: string;
  autoSequence: boolean;
  title: string;
  fields: Record<string, unknown>;
  renderedHtml: string;
  paperSize: LetterPaperSize;
  beneficiaryServiceId: string | null;
  govFollowUpMatterId: string | null;
};

type LetterMasterRow = {
  id: string;
  name: string;
  letterType: string;
  letterLocale: LetterLocale;
  templateHtml: string;
  letterheadUrl: string | null;
  letterheadMode: LetterheadMode;
  paperSize: LetterPaperSize;
  updatedAt: string | Date;
};

export type BeneficiaryServiceInfo = {
  id: string;
  serviceName: string;
  serviceType: 'individual' | 'community';
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  token: string;
  description: string | null;
  voterId: string | null;
  createdAt: string;
};

export type LetterBeneficiaryPrefill = {
  name?: string;
  contactNo?: string;
  address?: string;
};

export type GovFollowUpLetterPrefill = {
  followUpNo: string;
  subject: string;
  toName: string;
  toAddress: string;
  departmentName?: string;
  departmentCode?: string;
  locationName?: string;
  pendingWith?: string;
};

/** One input per list item, stored as one item per line. */
function LetterListFields({
  locale,
  value,
  onValueChange,
  label,
  placeholder,
  addLabel,
  removeLabel,
}: {
  locale: LetterLocale;
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  placeholder?: string;
  addLabel: string;
  removeLabel: string;
}) {
  const rows = letterListRows(value);
  const commit = (next: string[]) => onValueChange(next.join('\n'));

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        // Rows are plain text lines, so position is their only identity.
        // eslint-disable-next-line react/no-array-index-key
        <div key={index} className="flex items-center gap-2">
          {rows.length > 1 ? (
            <span className="w-6 shrink-0 text-right text-sm text-muted-foreground">
              {toLocaleDigits(String(index + 1), locale)}.
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <LocaleTextInput
              locale={locale}
              value={row}
              onValueChange={(text) =>
                commit(rows.map((item, i) => (i === index ? text : item)))
              }
              onPaste={(event) => {
                // A pasted list fills one row per item.
                const items = letterListItems(
                  filterLocaleText(event.clipboardData.getData('text'), locale),
                );
                if (items.length < 2) return;
                event.preventDefault();
                commit([
                  ...rows.slice(0, row.trim() ? index + 1 : index),
                  ...items,
                  ...rows.slice(index + 1),
                ]);
              }}
              placeholder={placeholder}
              aria-label={`${label} ${index + 1}`}
            />
          </div>
          {rows.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
              onClick={() => commit(rows.filter((_, i) => i !== index))}
              aria-label={`${removeLabel} ${index + 1}`}
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-10 w-full sm:w-auto"
        onClick={() => commit([...rows, ''])}
      >
        <Plus className="mr-1.5 size-4" />
        {addLabel}
      </Button>
    </div>
  );
}

function GeneralLetterTableFields({
  locale,
  blockId,
  table,
  onTableChange,
  onRemove,
  lt,
}: {
  locale: LetterLocale;
  blockId: string;
  table: GeneralLetterTable;
  onTableChange: (table: GeneralLetterTable) => void;
  onRemove: () => void;
  lt: (key: string) => string;
}) {
  const commit = (next: GeneralLetterTable) => {
    onTableChange(next);
  };

  const updateCell = (rowIndex: number, columnIndex: number, value: string) => {
    commit({
      ...table,
      rows: table.rows.map((row, index) =>
        index === rowIndex
          ? row.map((cell, cellIndex) => (cellIndex === columnIndex ? value : cell))
          : row,
      ),
    });
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Label className="text-sm">{lt('letterGeneration.fields.table')}</Label>
          <p className="mt-1 text-xs text-muted-foreground">
            {lt('letterGeneration.fields.tableOptionalHint')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full shrink-0 text-muted-foreground hover:text-destructive sm:w-auto"
          onClick={onRemove}
        >
          <Trash2 className="mr-1.5 size-4 shrink-0" />
          {lt('letterGeneration.fields.removeTable')}
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">{lt('letterGeneration.fields.tableCaption')}</Label>
        <LocaleTextInput
          locale={locale}
          value={table.caption}
          onValueChange={(caption) => commit({ ...table, caption })}
          placeholder={lt('letterGeneration.placeholders.tableCaption')}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`general-letter-table-serial-${blockId}`}
            checked={table.showSerial}
            onChange={(event) =>
              commit({ ...table, showSerial: event.target.checked })
            }
          />
          <label htmlFor={`general-letter-table-serial-${blockId}`} className="text-sm">
            {lt('letterGeneration.fields.tableSerial')}
          </label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id={`general-letter-table-total-${blockId}`}
            checked={table.showTotal}
            onChange={(event) =>
              commit({ ...table, showTotal: event.target.checked })
            }
          />
          <label htmlFor={`general-letter-table-total-${blockId}`} className="text-sm">
            {lt('letterGeneration.fields.tableTotal')}
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs">{lt('letterGeneration.fields.tableColumns')}</Label>
        {table.columns.map((column, columnIndex) => (
          <div
            key={`table-column-${columnIndex}`}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <LocaleTextInput
                locale={locale}
                value={column}
                onValueChange={(value) =>
                  commit({
                    ...table,
                    columns: table.columns.map((heading, index) =>
                      index === columnIndex ? value : heading,
                    ),
                  })
                }
                placeholder={lt('letterGeneration.fields.tableColumnPlaceholder')}
                aria-label={lt('letterGeneration.fields.tableColumns')}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
              disabled={table.columns.length === 1}
              onClick={() =>
                commit({
                  ...table,
                  columns: table.columns.filter((_, index) => index !== columnIndex),
                  rows: table.rows.map((row) =>
                    row.filter((_, index) => index !== columnIndex),
                  ),
                })
              }
              aria-label={lt('letterGeneration.fields.removeTableColumn')}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 w-full sm:w-auto"
          disabled={table.columns.length >= GENERAL_LETTER_TABLE_MAX_COLUMNS}
          onClick={() =>
            commit({
              ...table,
              columns: [...table.columns, ''],
              rows: table.rows.map((row) => [...row, '']),
            })
          }
        >
          <Plus className="mr-1.5 size-4" />
          {lt('letterGeneration.fields.addTableColumn')}
        </Button>
      </div>

      <div className="min-w-0 space-y-3">
        {table.rows.map((row, rowIndex) => (
          <div
            key={`table-row-${rowIndex}`}
            className="space-y-2 rounded-md border p-3 md:border-0 md:p-0"
          >
            <div className="flex items-center justify-between gap-2 md:hidden">
              <span className="text-xs font-medium text-muted-foreground">
                {rowIndex + 1}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
                disabled={table.rows.length === 1}
                onClick={() =>
                  commit({
                    ...table,
                    rows: table.rows.filter((_, index) => index !== rowIndex),
                  })
                }
                aria-label={lt('letterGeneration.fields.removeTableRow')}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-2 md:flex md:items-start">
              {table.columns.map((column, columnIndex) => (
                <div
                  key={`table-cell-${rowIndex}-${columnIndex}`}
                  className="min-w-0 flex-1 space-y-1"
                >
                  <Label className="text-xs md:sr-only">
                    {column.trim() ||
                      lt('letterGeneration.fields.tableColumnPlaceholder')}
                  </Label>
                  <LocaleTextInput
                    locale={locale}
                    value={row[columnIndex] ?? ''}
                    onValueChange={(value) => updateCell(rowIndex, columnIndex, value)}
                    aria-label={
                      column.trim() ||
                      lt('letterGeneration.fields.tableColumnPlaceholder')
                    }
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="hidden size-10 shrink-0 text-muted-foreground hover:text-destructive md:inline-flex"
                disabled={table.rows.length === 1}
                onClick={() =>
                  commit({
                    ...table,
                    rows: table.rows.filter((_, index) => index !== rowIndex),
                  })
                }
                aria-label={lt('letterGeneration.fields.removeTableRow')}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 w-full sm:w-auto"
          disabled={table.rows.length >= GENERAL_LETTER_TABLE_MAX_ROWS}
          onClick={() =>
            commit({
              ...table,
              rows: [...table.rows, table.columns.map(() => '')],
            })
          }
        >
          <Plus className="mr-1.5 size-4" />
          {lt('letterGeneration.fields.addTableRow')}
        </Button>
      </div>
    </div>
  );
}

/** English is only offered on the general letter form. Other types stay Marathi. */
function letterLocaleForType(
  letterType: string,
  locale: string | null | undefined,
): LetterLocale {
  if (resolveLetterFormBase(letterType) !== 'general') return 'mr';
  return locale === 'en' ? 'en' : 'mr';
}

export function LetterGeneration({
  isAdmin = false,
  standalone = false,
  clientOnly = false,
  initialDraftId,
  beneficiaryServiceId,
  govFollowUpMatterId,
  govFollowUpPrefill,
  prefillName,
  prefill,
  initialLetterType,
  initialLetterId,
  initialEditLetter = false,
  catalogServiceId,
  service,
}: {
  isAdmin?: boolean;
  /** All-purpose composer: no beneficiary service (Draft Letters module). */
  standalone?: boolean;
  /**
   * DO letters: no drafts and no address auto-save. A letter is stored only when
   * it is added to the outward register, so it can be edited afterwards.
   */
  clientOnly?: boolean;
  /** Opens this AI draft in the composer. */
  initialDraftId?: string;
  beneficiaryServiceId?: string;
  govFollowUpMatterId?: string;
  govFollowUpPrefill?: GovFollowUpLetterPrefill;
  /** Beneficiary name shown in the service info card. */
  prefillName?: string;
  /** Voter-derived values seeded into letter form fields. */
  prefill?: LetterBeneficiaryPrefill;
  /** Letter type linked on ServiceCatalog.letter_type for this service. */
  initialLetterType?: string;
  /** Saved letter to select when opening the page from a notification. */
  initialLetterId?: string;
  /** Open `initialLetterId` for editing even when it is already submitted. */
  initialEditLetter?: boolean;
  /** ServiceCatalog row id — used to deep-link “link letter type”. */
  catalogServiceId?: string;
  service?: BeneficiaryServiceInfo;
}) {
  const { data: session } = useSession();
  const { t, locale } = useTranslations();
  /** General letters can be English or Marathi. Every other type stays Marathi. */
  const [letterLocale, setLetterLocale] = useState<LetterLocale>('mr');
  /** Field labels / options follow letter language, not UI locale. */
  const lt = useCallback(
    (key: string) => letterMessage(letterLocale, key),
    [letterLocale],
  );
  const prevLetterLocaleRef = useRef<LetterLocale>('mr');
  /** Skip one locale rewrite when a saved general letter is loaded. */
  const skipNextLocaleSyncRef = useRef(false);
  const linkedLetterType = initialLetterType?.trim() || null;
  const lockFixedFields = Boolean(beneficiaryServiceId);
  const voterPrefillName = (prefill?.name ?? prefillName ?? '').trim();
  const voterPrefillContact = (prefill?.contactNo ?? '').replace(/\D/g, '').slice(-10);
  const voterPrefillAddress = (prefill?.address ?? '').trim();
  const lockContactNo = lockFixedFields && Boolean(voterPrefillContact);
  /** Invalidates in-flight person-name Marathi transliteration when the operator edits. */
  const nameTranslateReqIdRef = useRef<Record<string, number>>({});
  const [activeTab, setActiveTab] = useState<string>(
    () => (clientOnly ? 'general' : (linkedLetterType ?? 'general')),
  );
  /** True once service has a linked type, or operator chose General Letter. */
  const [letterTypeReady, setLetterTypeReady] = useState(
  () =>
    Boolean(linkedLetterType) ||
    Boolean(govFollowUpMatterId) ||
    Boolean(standalone),
  );
  const [letterTypeOptions, setLetterTypeOptions] = useState<LetterTypeOption[]>(
    [],
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingLetterId, setEditingLetterId] = useState<string | null>(null);
  const editingLetterIdRef = useRef<string | null>(null);
  editingLetterIdRef.current = editingLetterId;
  const persistInFlightRef = useRef<Promise<SavedLetterRow | null> | null>(null);
  const draftEpochRef = useRef(0);
  const draftPayloadRef = useRef<LetterDraftPayload | null>(null);
  const persistLetterDraftRef = useRef<
    (options?: {
      silent?: boolean;
      selectSaved?: boolean;
    }) => Promise<SavedLetterRow | null>
  >(async () => null);
  const [approvingLetterId, setApprovingLetterId] = useState<string | null>(null);
  const [submittingLetterId, setSubmittingLetterId] = useState<string | null>(null);
  const [verifyingLetterId, setVerifyingLetterId] = useState<string | null>(null);
  const [isSendingForVerification, setIsSendingForVerification] = useState(false);
  const [addingToOutwardLetterId, setAddingToOutwardLetterId] = useState<
    string | null
  >(null);
  const [outwardAddedReferenceNos, setOutwardAddedReferenceNos] = useState<
    Set<string>
  >(() => new Set());
  const [draftOutwardDialogOpen, setDraftOutwardDialogOpen] = useState(false);
  const [addingDraftToOutward, setAddingDraftToOutward] = useState(false);
  const [draftOutwardAddedRefNo, setDraftOutwardAddedRefNo] = useState<
    string | null
  >(null);
  const lastOutwardRegisteredRefNo = useRef('');
  const lastOutwardRegisteredEntryId = useRef('');
  /** Letter as it was opened; register changes are worked out against this. */
  const editBaselineRef = useRef<SavedLetterRow | null>(null);
  /** Paper size of the letter being edited; wins over the template default. */
  const editingPaperSizeRef = useRef<LetterPaperSize | null>(null);
  const [isSavingIssuedEdit, setIsSavingIssuedEdit] = useState(false);
  /** Templates and addresses have loaded, so a saved letter can be opened. */
  const [referenceDataReady, setReferenceDataReady] = useState(false);
  const [downloadingLetterId, setDownloadingLetterId] = useState<string | null>(
    null,
  );
  const [printingLetterId, setPrintingLetterId] = useState<string | null>(null);
  const [printPaperDialogOpen, setPrintPaperDialogOpen] = useState(false);
  const [printPaperSizeInfo, setPrintPaperSizeInfo] = useState('');
  const [reprintDialogOpen, setReprintDialogOpen] = useState(false);
  const [reprintWarning, setReprintWarning] = useState<string>('');
  const [letterPendingPrint, setLetterPendingPrint] =
    useState<SavedLetterRow | null>(null);
  const letterPendingPrintRef = useRef<SavedLetterRow | null>(null);
  const [isGeneratorCollapsed, setIsGeneratorCollapsed] = useState(false);

  const [feesFields, setFeesFields] = useState<FeesLetterFields>(() =>
    feesDefaults('mr'),
  );
  const [generalFields, setGeneralFields] = useState<GeneralLetterFields>(() => {
    const base = generalDefaults('mr');
    if (!govFollowUpPrefill) return base;
    const toName = govFollowUpPrefill.toName.trim();
    const toAddress = govFollowUpPrefill.toAddress.trim();
    return {
      ...base,
      toName,
      toAddress,
      to: syncGeneralToBlock(toName, toAddress),
      subject: govFollowUpPrefill.subject,
    };
  });
  const [aiDraftId, setAiDraftId] = useState<string | null>(null);
  const [paragraphRows, setParagraphRows] = useState<string[]>(() => ['']);
  const paragraphRowsRef = useRef(paragraphRows);
  paragraphRowsRef.current = paragraphRows;
  const [schoolAdmissionFields, setSchoolAdmissionFields] =
    useState<SchoolAdmissionLetterFields>(() => schoolAdmissionDefaults('mr'));
  const [collegeAdmissionFields, setCollegeAdmissionFields] =
    useState<CollegeAdmissionLetterFields>(() => collegeAdmissionDefaults('mr'));
  const [schoolTransferFields, setSchoolTransferFields] =
    useState<SchoolTransferLetterFields>(() => schoolTransferDefaults('mr'));
  const [rationFields, setRationFields] = useState<RationLetterFields>(() =>
    rationDefaults('mr'),
  );
  const [familyMemberRows, setFamilyMemberRows] = useState<FamilyMemberRow[]>(() => [
    emptyFamilyMemberRow(),
  ]);
  const familyMemberRowsRef = useRef(familyMemberRows);
  familyMemberRowsRef.current = familyMemberRows;
  const [incomeFields, setIncomeFields] = useState<IncomeLetterFields>(() =>
    incomeDefaults('mr'),
  );
  const [domicileFields, setDomicileFields] = useState<DomicileLetterFields>(
    () => domicileDefaults('mr'),
  );
  const [birthCertificateFields, setBirthCertificateFields] =
    useState<BirthCertificateLetterFields>(() => birthCertificateDefaults('mr'));
  const [birthOfficeId, setBirthOfficeId] = useState<string | null>(null);
  const [birthOfficeParts, setBirthOfficeParts] = useState<AddressMasterAddressParts>(
    () => createEmptyAddressParts(),
  );
  const [birthOfficePincodeError, setBirthOfficePincodeError] = useState<string | undefined>();
  const birthOfficeTranslateTimerRef = useRef<number | null>(null);
  const birthOfficeTranslateReqRef = useRef(0);
  const [medicalAssistanceFields, setMedicalAssistanceFields] =
    useState<MedicalAssistanceLetterFields>(() => medicalAssistanceDefaults('mr'));
  const [sanjayGandhiNiradharFields, setSanjayGandhiNiradharFields] =
    useState<SanjayGandhiNiradharLetterFields>(() => sanjayGandhiNiradharDefaults('mr'));
  const [wardFields, setWardFields] = useState<WardLetterFields>(() => {
    const base = wardDefaults(
      'mr',
      resolveWardIssueForLetterContext(linkedLetterType, service?.serviceName),
    );
    if (!govFollowUpPrefill) return base;
    const toName = govFollowUpPrefill.toName.trim();
    const toAddress = govFollowUpPrefill.toAddress.trim();
    return {
      ...base,
      toName: toName || base.toName,
      to: toAddress
        ? combineNameAndAddress(
            toName,
            addressNewlinesToHtmlBreaks(toAddress),
            ',<br>',
            { boldName: true },
          )
        : base.to,
      location: govFollowUpPrefill.locationName?.trim() || base.location,
    };
  });
  /** Values for {{placeholders}} in the template that are not on the standard form. */
  const [customPlaceholderValues, setCustomPlaceholderValues] = useState<
    Record<string, string>
  >({});
  const referenceNumberAutoRef = useRef(true);
  const referenceSequenceRequestId = useRef(0);

  const [savedLetters, setSavedLetters] = useState<SavedLetterRow[]>([]);
  const [savedLettersLoading, setSavedLettersLoading] = useState(false);
  const [savedLettersFetched, setSavedLettersFetched] = useState(false);
  const [letterMasters, setLetterMasters] = useState<LetterMasterRow[]>([]);
  const [letterMastersLoading, setLetterMastersLoading] = useState(false);
  const [selectedLetterMasterId, setSelectedLetterMasterId] = useState<
    string | null
  >(null);
  const [addresses, setAddresses] = useState<AddressMasterRow[]>([]);
  const addressTypeForField = useCallback(
    (field: LetterAddressFieldKey) => getFallbackAddressType(activeTab, field),
    [activeTab],
  );
  const [documentTypes, setDocumentTypes] = useState<DocumentTypeMasterRow[]>([]);
  const [addressSelections, setAddressSelections] = useState<AddressSelectionState>({
    school: null,
    applicant: null,
    rationOffice: null,
    office: null,
    to: null,
    fromRationOffice: null,
    toRationOffice: null,
  });
  /** General letter "To" master pick — separate from ward `addressSelections.to`. */
  const [generalToAddressId, setGeneralToAddressId] = useState<string | null>(null);
  const [generalToAddressIdSecondary, setGeneralToAddressIdSecondary] = useState<
    string | null
  >(null);
  const [secondaryToOpen, setSecondaryToOpen] = useState(false);
  const [generalCopyToAddressId, setGeneralCopyToAddressId] = useState<string | null>(
    null,
  );
  const [copyToOpen, setCopyToOpen] = useState(false);
  const [additionalCcAddressIds, setAdditionalCcAddressIds] = useState<
    Record<string, string>
  >({});
  const addressSelectionsRef = useRef(addressSelections);
  addressSelectionsRef.current = addressSelections;
  const activeLetterDate = useMemo(
    () =>
      getFieldsForLetterType(activeTab, {
        generalFields,
        feesFields,
        schoolAdmissionFields,
        collegeAdmissionFields,
        schoolTransferFields,
        rationFields,
        incomeFields,
        domicileFields,
        birthCertificateFields,
        medicalAssistanceFields,
        sanjayGandhiNiradharFields,
        wardFields,
      }).date,
    [
      activeTab,
      birthCertificateFields,
      domicileFields,
      medicalAssistanceFields,
      sanjayGandhiNiradharFields,
      generalFields,
      feesFields,
      incomeFields,
      rationFields,
      schoolAdmissionFields,
      collegeAdmissionFields,
      schoolTransferFields,
      wardFields,
    ],
  );
  const [manualAddressParts, setManualAddressParts] = useState<ManualAddressParts>(() => ({
    school: createEmptyAddressParts(),
    applicant: createEmptyAddressParts(),
    rationOffice: createEmptyAddressParts(),
    office: createEmptyAddressParts(),
    to: createEmptyAddressParts(),
    fromRationOffice: createEmptyAddressParts(),
    toRationOffice: createEmptyAddressParts(),
  }));
  const [addressPincodeErrors, setAddressPincodeErrors] = useState<
    Partial<Record<ManualAddressKey, string>>
  >({});
  // Manual entry names for ration office recipients (institute/office reuse
  // their dedicated schoolName/officeName fields instead).
  const [rationOfficeNames, setRationOfficeNames] = useState<{
    rationOffice: string;
    fromRationOffice: string;
    toRationOffice: string;
  }>({ rationOffice: '', fromRationOffice: '', toRationOffice: '' });
  const rationOfficeNamesRef = useRef(rationOfficeNames);
  rationOfficeNamesRef.current = rationOfficeNames;
  const translateTimersRef = useRef<Partial<Record<ManualAddressKey, number>>>({});
  const translateReqIdRef = useRef<Partial<Record<ManualAddressKey, number>>>({});
  const [paperSizeDraft, setPaperSizeDraft] = useState<LetterPaperSize>(() =>
    getDefaultLetterPaperSize('fees'),
  );
  const [typography, setTypography] = useState<LetterTypography>(
    DEFAULT_LETTER_TYPOGRAPHY,
  );
  const [regeneratingLetterId, setRegeneratingLetterId] = useState<string | null>(null);
  const [selectedSavedLetterId, setSelectedSavedLetterId] = useState<string | null>(
    null,
  );
  useModalBack(!!selectedSavedLetterId, () => setSelectedSavedLetterId(null));
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [livePreviewFullscreen, setLivePreviewFullscreen] = useState(false);
  useModalBack(livePreviewFullscreen, () => setLivePreviewFullscreen(false));
  const [savedPreviewToolbarEl, setSavedPreviewToolbarEl] =
    useState<HTMLDivElement | null>(null);
  const [livePreviewToolbarEl, setLivePreviewToolbarEl] =
    useState<HTMLDivElement | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [letterToDelete, setLetterToDelete] = useState<string | null>(null);
  const [clearAllDialogOpen, setClearAllDialogOpen] = useState(false);
  const [filterLetterType, setFilterLetterType] =
    useState<SavedLetterTypeFilter>(ALL_LETTER_TYPES);
  const [filterReference, setFilterReference] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LetterFieldErrors>({});
  const deriveAddressMasterName = (rawAddress: string, fallback: string) => {
    const firstLine =
      rawAddress
        .split(/\r?\n|<br\s*\/?>/i)
        .map((l) => l.trim())
        .find(Boolean) ?? '';
    const trimmed = firstLine.slice(0, 60);
    return trimmed || fallback;
  };

  const createAddressMasterFromManualEntry = async ({
    addressType,
    name,
    parts,
  }: {
    addressType: AddressMasterRow['addressType'];
    name: string;
    parts: AddressMasterAddressParts;
  }): Promise<AddressMasterRow | null> => {
    const trimmedName = filterLocaleText(name.trim(), letterLocale);
    if (!trimmedName || !hasRequiredAddressFields(parts, letterLocale)) return null;

    // Letters are Marathi-only; translate into English for bilingual address master.
    let nameMr = trimmedName;
    let nameEn = '';
    const targetLocale: LetterLocale = 'en';

    let translatedName = '';
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: trimmedName, targetLocale }),
      });
      const json = await res.json();
      if (res.ok) {
        translatedName = filterLocaleText(String(json?.translated ?? '').trim(), targetLocale);
      }
    } catch (error) {
      console.error('Failed to translate address name for auto-save', error);
    }

    let translatedParts = { ...parts };
    const hasTargetContent = Boolean(
      parts.line1En.trim() ||
      parts.line2En.trim() ||
      parts.line3En.trim() ||
      parts.cityEn.trim() ||
      parts.stateEn.trim(),
    );

    if (!hasTargetContent) {
      const sourceText = formatAddressMaster(parts, letterLocale);
      if (sourceText.trim()) {
        try {
          const res = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text: sourceText, targetLocale }),
          });
          const json = await res.json();
          if (res.ok) {
            const translated = String(json?.translated ?? '').trim();
            if (translated) {
              translatedParts = sanitizeAddressPartsLocations(
                localizeAddressPartsDigits(
                  mergeAddressParts(
                    parts,
                    parseFreeTextAddressForLocale(translated, targetLocale),
                  ),
                  targetLocale,
                ),
              );
            }
          }
        } catch (error) {
          console.error('Failed to translate address for auto-save', error);
        }
      }
    }

    // Translate directly on save — no review modal.
    nameEn = filterLocaleText(translatedName, targetLocale).trim();
    if (!nameEn) nameEn = trimmedName;
    if (!nameMr) nameMr = trimmedName;

    const mergedParts = sanitizeAddressPartsLocations(
      localizeAddressPartsDigits(mergeAddressParts(parts, translatedParts), 'mr'),
    );

    try {
      const res = await fetch('/api/addresses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: nameEn,
          nameMr,
          addressType,
          ...mergedParts,
          isActive: true,
          sortOrder: 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to create address');
      return (json?.address ?? null) as AddressMasterRow | null;
    } catch (error) {
      // Non-blocking: letter save should still proceed even if this fails.
      console.error('Failed to auto-save manual address to address master', error);
      return null;
    }
  };


  useEffect(() => {
    setFieldErrors({});
  }, [activeTab, letterLocale]);

  const updateFamilyMemberRows = useCallback(
    (rows: FamilyMemberRow[]) => {
      const nextRows = rows.length > 0 ? rows : [emptyFamilyMemberRow()];
      setFamilyMemberRows(nextRows);
      setRationFields((prev) => ({
        ...prev,
        familyMembers: formatFamilyMembersString(nextRows, letterLocale),
      }));
      setFieldErrors((prev) =>
        prev.familyMembers ? { ...prev, familyMembers: undefined } : prev,
      );
    },
    [letterLocale],
  );

  const updateGeneralBodyBlocks = useCallback(
    (blocks: GeneralLetterBodyBlock[]) => {
      const nextBlocks =
        blocks.length > 0
          ? blocks
          : [
              {
                id: createGeneralLetterBodyBlockId(),
                kind: 'paragraph' as const,
                text: '',
              },
            ];
      const paragraphs = generalLetterBodyParagraphs(nextBlocks);
      setParagraphRows(
        nextBlocks
          .filter((block) => block.kind === 'paragraph')
          .map((block) => (block.kind === 'paragraph' ? block.text : '')),
      );
      setGeneralFields((prev) => ({
        ...prev,
        bodyBlocks: serializeGeneralLetterBodyBlocks(nextBlocks),
        paragraphs,
        letterTable: generalLetterBodyFirstTable(nextBlocks),
      }));
      if (paragraphs) {
        setFieldErrors((prev) =>
          prev.paragraphs ? { ...prev, paragraphs: undefined } : prev,
        );
      }
    },
    [],
  );

  const applyAiDraft = useCallback(
    (draft: DraftFields, draftLocale: LetterLocale) => {
      if (draftLocale !== letterLocale) {
        skipNextLocaleSyncRef.current = true;
        setLetterLocale(draftLocale);
      }
      const merged = { ...generalFields, ...draft };
      setGeneralFields(merged);
      setSecondaryToOpen(generalSecondaryHasContent(merged));
      setCopyToOpen(
        generalCopyHasContent(merged) ||
          parseGeneralLetterCcRecipients(merged.ccRecipients).length > 0,
      );
      setParagraphRows(
        resolveGeneralLetterBodyBlocks(merged).flatMap((block) =>
          block.kind === 'paragraph' ? [block.text] : [],
        ),
      );
      setFieldErrors({});
    },
    [generalFields, letterLocale],
  );

  const syncReferenceFields = useCallback((prefix: string, number: string) => {
    const patch = {
      referencePrefix: prefix,
      referenceNo: number,
    };
    setFeesFields((prev) => ({ ...prev, ...patch }));
    setGeneralFields((prev) => ({ ...prev, ...patch }));
    setSchoolAdmissionFields((prev) => ({ ...prev, ...patch }));
    setCollegeAdmissionFields((prev) => ({ ...prev, ...patch }));
    setSchoolTransferFields((prev) => ({ ...prev, ...patch }));
    setRationFields((prev) => ({ ...prev, ...patch }));
    setIncomeFields((prev) => ({ ...prev, ...patch }));
    setDomicileFields((prev) => ({ ...prev, ...patch }));
    setBirthCertificateFields((prev) => ({ ...prev, ...patch }));
    setMedicalAssistanceFields((prev) => ({ ...prev, ...patch }));
    setSanjayGandhiNiradharFields((prev) => ({ ...prev, ...patch }));
    setWardFields((prev) => ({ ...prev, ...patch }));
  }, []);

  const refreshReferenceSequence = useCallback(
    async (prefixInput: string, { force = false }: { force?: boolean } = {}) => {
      const prefix = normalizeReferencePrefix(prefixInput);
      if (!prefix) return;
      if (!force && !referenceNumberAutoRef.current) return;

      const requestId = ++referenceSequenceRequestId.current;
      try {
        const res = await fetch(
          `/api/reference-sequence?prefix=${encodeURIComponent(prefix)}`,
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to load reference sequence');
        if (requestId !== referenceSequenceRequestId.current) return;
        // A saved letter keeps its own number while it is being edited.
        if (editingLetterIdRef.current) return;
        if (!force && !referenceNumberAutoRef.current) return;
        referenceNumberAutoRef.current = true;
        syncReferenceFields(
          prefix,
          formatReferenceNumberForLocale(json.nextNumber ?? 1, letterLocale),
        );
      } catch (error) {
        console.error('Failed to load reference sequence', error);
      }
    },
    [letterLocale, syncReferenceFields],
  );

  useEffect(() => {
    if (skipNextLocaleSyncRef.current) {
      skipNextLocaleSyncRef.current = false;
      prevLetterLocaleRef.current = letterLocale;
      return;
    }

    const prevLocale = prevLetterLocaleRef.current;
    // Without a language change this only re-applies defaults and address
    // masters. On a saved letter that would rewrite text nobody touched; the
    // address pickers already update the letter themselves.
    if (editingLetterIdRef.current && prevLocale === letterLocale) return;
    const prevAutoDate = todayDisplay(prevLocale);
    const nextAutoDate = todayDisplay(letterLocale);

    const signatoryDefault = DEFAULT_SIGNATORY[letterLocale];
    const prevSignatoryDefault = DEFAULT_SIGNATORY[prevLocale];
    const filterText = (value: string) => filterLocaleText(value, letterLocale);
    const nextSignatory = (prev: string) => {
      const trimmed = prev.trim();
      if (!trimmed || trimmed === prevSignatoryDefault) return signatoryDefault;
      return filterText(prev);
    };
    const nextPrefix = (prevPrefix: string) => {
      const coerced = coerceDocumentType(prevPrefix);
      if (coerced) return coerced;
      const normalized = normalizeReferencePrefix(prevPrefix);
      return normalized || defaultReferencePrefix();
    };
    const nextReferenceNo = (prevNumber: string) =>
      formatReferenceNumberForLocale(prevNumber, letterLocale);

    // Language only changes on the general letter. Leave other letter forms in Marathi.
    const localeChanged = prevLocale !== letterLocale;
    if (!localeChanged) {
    setFeesFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      schoolName: filterText(prev.schoolName),
      standard: filterText(prev.standard),
      studentName: filterText(prev.studentName),
    }));
    setSchoolAdmissionFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      schoolName: filterText(prev.schoolName),
      standard: filterText(prev.standard),
      studentName: filterText(prev.studentName),
      parentName: filterText(prev.parentName),
      reasonText: filterText(prev.reasonText),
    }));
    setCollegeAdmissionFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      collegeName: filterText(prev.collegeName),
      courseName: filterText(prev.courseName),
      studentName: filterText(prev.studentName),
      parentName: filterText(prev.parentName),
      reasonText: filterText(prev.reasonText),
    }));
    setSchoolTransferFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      schoolName: filterText(prev.schoolName),
      standard: filterText(prev.standard),
      studentName: filterText(prev.studentName),
      parentName: filterText(prev.parentName),
      previousSchoolName: filterText(prev.previousSchoolName),
      currentStandard: filterText(prev.currentStandard),
      transferReason: filterText(prev.transferReason),
    }));
    const nextFamilyMemberRows = familyMemberRowsRef.current.map((row) => ({
      name: filterText(row.name),
      relation: filterText(row.relation),
      age: normalizeFamilyMemberAge(row.age),
    }));
    setFamilyMemberRows(nextFamilyMemberRows);
    setRationFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      salutation: resolveSalutation(letterLocale, prev.gender),
      fullName: filterText(prev.fullName),
      familyMembers:
        formatFamilyMembersString(nextFamilyMemberRows, letterLocale) ||
        prev.familyMembers,
      fromRationOffice:
        getRationOfficeLabelById(
          addresses,
          addressSelections.fromRationOffice,
          letterLocale,
        ) ??
        (!addressSelections.fromRationOffice
          ? formatAddressMaster(manualAddressParts.fromRationOffice, letterLocale) ||
          (prev.fromRationOffice ? filterText(prev.fromRationOffice) : prev.fromRationOffice)
          : prev.fromRationOffice),
      toRationOffice:
        getRationOfficeLabelById(
          addresses,
          addressSelections.toRationOffice,
          letterLocale,
        ) ??
        (!addressSelections.toRationOffice
          ? formatAddressMaster(manualAddressParts.toRationOffice, letterLocale) ||
          (prev.toRationOffice ? filterText(prev.toRationOffice) : prev.toRationOffice)
          : prev.toRationOffice),
    }));
    setIncomeFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      salutation: resolveSalutation(letterLocale, prev.gender),
      fullName: filterText(prev.fullName),
      aadhaarNo: normalizeAadhaarNo(prev.aadhaarNo),
      annualIncome: formatIndianAmount(prev.annualIncome, letterLocale),
    }));
    setDomicileFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      salutation: resolveSalutation(letterLocale, prev.gender),
      fullName: filterText(prev.fullName),
      aadhaarNo: normalizeAadhaarNo(prev.aadhaarNo),
      reason: filterText(prev.reason ?? ''),
    }));
    const birthOfficeAddressText = birthOfficeId
      ? (getAddressTextFromMaster(addresses, birthOfficeId, letterLocale, true) ?? '')
      : formatAddressMasterMultiline(birthOfficeParts, letterLocale);
    setBirthCertificateFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      salutation: resolveSalutation(letterLocale, prev.gender),
      applicantName: filterText(prev.applicantName),
      personName: filterText(prev.personName),
      dateOfBirth: toLocaleDigits(toWesternDigits(prev.dateOfBirth), letterLocale),
      birthRegistrationNo: toLocaleDigits(
        toWesternDigits(prev.birthRegistrationNo),
        letterLocale,
      ),
      officeName:
        !prev.officeName.trim() ||
        prev.officeName.trim() === DEFAULT_BIRTH_CERTIFICATE_OFFICE_NAME[prevLocale] ||
        prev.officeName.trim() === DEFAULT_BIRTH_CERTIFICATE_OFFICE_NAME[letterLocale]
          ? DEFAULT_BIRTH_CERTIFICATE_OFFICE_NAME[letterLocale]
          : filterText(prev.officeName),
      officeAddress: birthOfficeAddressText.trim() ? birthOfficeAddressText : prev.officeAddress,
    }));
    setMedicalAssistanceFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      salutation: resolveSalutation(letterLocale, prev.gender),
      hospitalName: filterText(prev.hospitalName),
      fullName: filterText(prev.fullName),
      age: toLocaleDigits(normalizeFamilyMemberAge(prev.age), letterLocale),
      ailment: filterText(prev.ailment),
      treatment: filterText(prev.treatment),
    }));
    setSanjayGandhiNiradharFields((prev) => ({
      ...prev,
      referencePrefix: nextPrefix(prev.referencePrefix),
      referenceNo: nextReferenceNo(prev.referenceNo),
      signatory: nextSignatory(prev.signatory),
      date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
      salutation: resolveSalutation(letterLocale, prev.gender),
      fullName: filterText(prev.fullName),
      stoppedFrom: filterText(prev.stoppedFrom),
      lifeCertificateDate: toLocaleDigits(
        toWesternDigits(prev.lifeCertificateDate),
        letterLocale,
      ),
      officeName:
        !prev.officeName.trim() ||
        prev.officeName.trim() === DEFAULT_SANJAY_GANDHI_OFFICE_NAME[prevLocale] ||
        prev.officeName.trim() === DEFAULT_SANJAY_GANDHI_OFFICE_NAME[letterLocale]
          ? DEFAULT_SANJAY_GANDHI_OFFICE_NAME[letterLocale]
          : filterText(prev.officeName),
    }));
    setWardFields((prev) => {
      const issueType = resolveWardIssueType(prev.issueType);
      const prevDefaultTo = getDefaultWardToAddress(issueType, prevLocale);
      const nextDefaultTo = getDefaultWardToAddress(issueType, letterLocale);
      const toTrimmed = prev.to.trim();
      const nextTo =
        !toTrimmed || toTrimmed === prevDefaultTo.trim()
          ? nextDefaultTo
          : filterText(prev.to);
      return {
        ...prev,
        referencePrefix: nextPrefix(prev.referencePrefix),
        referenceNo: nextReferenceNo(prev.referenceNo),
        signatory: nextSignatory(prev.signatory),
        date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
        issueType,
        to: nextTo,
        toName:
          !prev.toName.trim() ||
          prev.toName.trim() === getDefaultWardToName(issueType, prevLocale).trim() ||
          prev.toName.trim() === getDefaultWardToName(issueType, letterLocale).trim()
            ? getDefaultWardToName(issueType, letterLocale)
            : filterText(prev.toName),
        complainantName: filterText(prev.complainantName),
        contactNo: normalizeContactNo(prev.contactNo),
        location: filterText(prev.location),
        duration: filterText(prev.duration),
      };
    });
    }
    const nextParagraphRows = paragraphRowsRef.current.map((row) => filterText(row));
    setParagraphRows(nextParagraphRows.length > 0 ? nextParagraphRows : ['']);
    setGeneralFields((prev) => {
      const toName = filterText(prev.toName);
      // Legacy general letters only stored combined `to`; split into address when name is empty.
      const rawAddress =
        prev.toAddress ||
        (!prev.toName.trim()
          ? addressHtmlBreaksToNewlines(prev.to).replace(/<[^>]+>/g, '')
          : '');
      const toAddress = filterText(rawAddress);
      const toNameSecondary = filterText(prev.toNameSecondary ?? '');
      const toAddressSecondary = filterText(prev.toAddressSecondary ?? '');
      const copyToName = filterText(prev.copyToName ?? '');
      const copyToAddress = filterText(prev.copyToAddress ?? '');
      return {
        ...prev,
        referencePrefix: nextPrefix(prev.referencePrefix),
        referenceNo: nextReferenceNo(prev.referenceNo),
        signatory: nextSignatory(prev.signatory),
        date: prev.date.trim() === '' || prev.date === prevAutoDate ? nextAutoDate : prev.date,
        toName,
        toAddress,
        to: syncGeneralToBlock(toName, toAddress),
        toNameSecondary,
        toAddressSecondary,
        toSecondary: syncGeneralToBlock(toNameSecondary, toAddressSecondary),
        copyToName,
        copyToAddress,
        copyTo: syncGeneralCopyLine(copyToName, copyToAddress),
        subject: filterText(prev.subject),
        sandarbh: filterText(prev.sandarbh ?? ''),
        salutation:
          prev.salutation.trim() === DEFAULT_GENERAL_SALUTATION[prevLocale]
            ? DEFAULT_GENERAL_SALUTATION[letterLocale]
            : filterText(prev.salutation),
        paragraphs: formatTextRows(nextParagraphRows),
        signatureParagraphs: formatTextRows(defaultSignatureParagraphRows(letterLocale)),
        belowSignature: filterText(prev.belowSignature ?? ''),
        letterTable: filterGeneralLetterTableText(prev.letterTable ?? '', filterText),
        bodyBlocks: filterGeneralLetterBodyBlocks(prev.bodyBlocks ?? '', filterText),
        ccRecipients: filterGeneralLetterCcRecipients(
          prev.ccRecipients ?? '',
          filterText,
        ),
      };
    });

    if (!localeChanged) {
    applyMasterAddressToFields(addresses, addressSelections, letterLocale, {
      setFeesFields,
      setSchoolAdmissionFields,
      setCollegeAdmissionFields,
      setSchoolTransferFields,
      setRationFields,
      setIncomeFields,
      setDomicileFields,
      setMedicalAssistanceFields,
      setSanjayGandhiNiradharFields,
      setWardFields,
    });

    // For manual entry (no master selection), restore the per-locale formatted text when switching locale.
    if (!addressSelections.school) {
      const text = formatAddressForManualKey(manualAddressParts.school, letterLocale, 'school');
      if (text.trim()) {
        setFeesFields((prev) => ({ ...prev, schoolAddress: text }));
        setSchoolAdmissionFields((prev) => ({ ...prev, schoolAddress: text }));
        setCollegeAdmissionFields((prev) => ({ ...prev, collegeAddress: text }));
        setSchoolTransferFields((prev) => ({ ...prev, schoolAddress: text }));
        setMedicalAssistanceFields((prev) => ({ ...prev, hospitalAddress: text }));
      }
    }
    if (!addressSelections.applicant) {
      const text = formatAddressForManualKey(
        manualAddressParts.applicant,
        letterLocale,
        'applicant',
      );
      if (text.trim()) {
        setSchoolAdmissionFields((prev) => ({ ...prev, address: text }));
        setCollegeAdmissionFields((prev) => ({ ...prev, address: text }));
        setSchoolTransferFields((prev) => ({ ...prev, address: text }));
        setRationFields((prev) => ({ ...prev, address: text }));
        setIncomeFields((prev) => ({ ...prev, address: text }));
        setDomicileFields((prev) => ({ ...prev, address: text }));
        setMedicalAssistanceFields((prev) => ({ ...prev, address: text }));
        setSanjayGandhiNiradharFields((prev) => ({ ...prev, address: text }));
      }
    }
    if (!addressSelections.rationOffice) {
      const text = combineNameAndAddress(
        rationOfficeNamesRef.current.rationOffice,
        formatAddressForManualKey(
          manualAddressParts.rationOffice,
          letterLocale,
          'rationOffice',
        ),
        ',<br>',
        { boldName: true },
      );
      if (text.trim()) {
        setRationFields((prev) => ({ ...prev, rationOfficeAddress: text }));
      }
    }
    if (!addressSelections.office) {
      const text = formatAddressForManualKey(manualAddressParts.office, letterLocale, 'office');
      if (text.trim()) {
        setIncomeFields((prev) => ({ ...prev, officeAddress: text }));
        setDomicileFields((prev) => ({ ...prev, officeAddress: text }));
        setSanjayGandhiNiradharFields((prev) => ({ ...prev, officeAddress: text }));
      }
    }
    if (!addressSelections.to) {
      setWardFields((prev) => {
        const addressText = formatAddressForManualKey(
          manualAddressParts.to,
          letterLocale,
          'to',
        );
        const text = combineNameAndAddress(prev.toName, addressText, ',<br>', {
          boldName: true,
        });
        if (text.trim()) {
          return { ...prev, to: text };
        }
        const issueType = resolveWardIssueType(prev.issueType);
        return {
          ...prev,
          toName: getDefaultWardToName(issueType, letterLocale),
          to: getDefaultWardToAddress(issueType, letterLocale),
        };
      });
    }
    }

    prevLetterLocaleRef.current = letterLocale;
  }, [
    letterLocale,
    addresses,
    addressSelections,
    manualAddressParts,
    birthOfficeId,
    birthOfficeParts,
  ]);

  const triggerAutoTranslateManualAddressParts = (
    key: ManualAddressKey,
    parts: AddressMasterAddressParts,
  ) => {
    const sourceLocale = letterLocale;
    const targetLocale: LetterLocale = 'en';
    const sourceText = formatAddressMaster(parts, sourceLocale);

    if (!sourceText.trim()) return;

    // Pincode-only updates don't need translation and can be mis-parsed.
    const hasAddressLines = Boolean(
      parts.line1Mr.trim() ||
      parts.line2Mr.trim() ||
      parts.line3Mr.trim() ||
      parts.cityMr.trim() ||
      parts.stateMr.trim(),
    );
    if (!hasAddressLines) return;

    const nextReqId = (translateReqIdRef.current[key] ?? 0) + 1;
    translateReqIdRef.current[key] = nextReqId;

    const existingTimer = translateTimersRef.current[key];
    if (existingTimer) window.clearTimeout(existingTimer);

    translateTimersRef.current[key] = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: sourceText, targetLocale }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to translate');

        if (translateReqIdRef.current[key] !== nextReqId) return;

        const translated = String(json?.translated ?? '').trim();
        if (!translated) return;

        setManualAddressParts((prev) => ({
          ...prev,
          [key]: sanitizeAddressPartsLocations(
            localizeAddressPartsDigits(
              mergeAddressParts(
                prev[key],
                parseFreeTextAddressForLocale(translated, targetLocale),
              ),
              targetLocale,
            ),
          ),
        }));
      } catch (error) {
        console.error('Failed to auto-translate address', error);
      }
    }, 450);
  };

  const applyManualAddressToLetterFields = useCallback(
    (key: ManualAddressKey, value: string) => {
      switch (key) {
        case 'school':
          setFeesFields((prev) => ({ ...prev, schoolAddress: value }));
          setSchoolAdmissionFields((prev) => ({ ...prev, schoolAddress: value }));
          setCollegeAdmissionFields((prev) => ({ ...prev, collegeAddress: value }));
          setSchoolTransferFields((prev) => ({ ...prev, schoolAddress: value }));
          setMedicalAssistanceFields((prev) => ({ ...prev, hospitalAddress: value }));
          break;
        case 'applicant':
          setSchoolAdmissionFields((prev) => ({ ...prev, address: value }));
          setCollegeAdmissionFields((prev) => ({ ...prev, address: value }));
          setSchoolTransferFields((prev) => ({ ...prev, address: value }));
          setRationFields((prev) => ({ ...prev, address: value }));
          setIncomeFields((prev) => ({ ...prev, address: value }));
          setDomicileFields((prev) => ({ ...prev, address: value }));
          setMedicalAssistanceFields((prev) => ({ ...prev, address: value }));
          setSanjayGandhiNiradharFields((prev) => ({ ...prev, address: value }));
          break;
        case 'rationOffice':
          setRationFields((prev) => ({ ...prev, rationOfficeAddress: value }));
          break;
        case 'fromRationOffice':
          setRationFields((prev) => ({ ...prev, fromRationOffice: value }));
          break;
        case 'toRationOffice':
          setRationFields((prev) => ({ ...prev, toRationOffice: value }));
          break;
        case 'office':
          setIncomeFields((prev) => ({ ...prev, officeAddress: value }));
          setDomicileFields((prev) => ({ ...prev, officeAddress: value }));
          setSanjayGandhiNiradharFields((prev) => ({ ...prev, officeAddress: value }));
          break;
        case 'to':
          setWardFields((prev) => ({
            ...prev,
            to: combineNameAndAddress(prev.toName, value, ',<br>', {
              boldName: true,
            }),
          }));
          break;
      }
    },
    [],
  );

  const handleManualAddressPartsChange = (
    key: ManualAddressKey,
    parts: AddressMasterAddressParts,
  ) => {
    setManualAddressParts((prev) => ({ ...prev, [key]: parts }));
    setAddressPincodeErrors((prev) => ({
      ...prev,
      [key]: getPincodeValidationError(parts, lt),
    }));
    setFieldErrors((prev) => ({ ...prev, [`${key}Address`]: undefined }));

    // From/To letter fields keep "name, address" when a master is selected.
    if (
      (key === 'fromRationOffice' && addressSelectionsRef.current.fromRationOffice) ||
      (key === 'toRationOffice' && addressSelectionsRef.current.toRationOffice)
    ) {
      triggerAutoTranslateManualAddressParts(key, parts);
      return;
    }

    const formatted = formatAddressForManualKey(parts, letterLocale, key);
    const value =
      key === 'rationOffice' ||
        key === 'fromRationOffice' ||
        key === 'toRationOffice'
        ? combineNameAndAddress(
          rationOfficeNamesRef.current[key],
          formatted,
          key === 'rationOffice' ? ',<br>' : ', ',
          key === 'rationOffice' ? { boldName: true } : undefined,
        )
        : key === 'to'
          ? formatted
          : formatted;
    applyManualAddressToLetterFields(key, value);
    // The beneficiary's (applicant's) address is not translated.
    if (key !== 'applicant') {
      triggerAutoTranslateManualAddressParts(key, parts);
    }
  };

  const handleRationOfficeNameChange = (
    key: 'rationOffice' | 'fromRationOffice' | 'toRationOffice',
    name: string,
  ) => {
    setRationOfficeNames((prev) => ({ ...prev, [key]: name }));
    rationOfficeNamesRef.current = { ...rationOfficeNamesRef.current, [key]: name };
    const addressText = formatAddressForManualKey(manualAddressParts[key], letterLocale, key);
    applyManualAddressToLetterFields(
      key,
      combineNameAndAddress(
        name,
        addressText,
        key === 'rationOffice' ? ',<br>' : ', ',
        key === 'rationOffice' ? { boldName: true } : undefined,
      ),
    );
    setFieldErrors((prev) => ({ ...prev, [`${key}Address`]: undefined }));
  };

  // Manual entry always starts blank — don't prefill from the previously
  // selected master address text.
  const seedManualAddressPartsFromText = (key: ManualAddressKey, _text: string) => {
    handleManualAddressPartsChange(key, createEmptyAddressParts());
  };

  const addressRowToParts = (address: AddressMasterRow): AddressMasterAddressParts => ({
    line1En: address.line1En,
    line1Mr: address.line1Mr,
    line2En: address.line2En,
    line2Mr: address.line2Mr,
    line3En: address.line3En,
    line3Mr: address.line3Mr,
    cityEn: address.cityEn,
    cityMr: address.cityMr,
    stateEn: address.stateEn,
    stateMr: address.stateMr,
    pincode: address.pincode,
  });

  const applySchoolAddressText = (text: string) => {
    setFeesFields((prev) => ({ ...prev, schoolAddress: text }));
    setSchoolAdmissionFields((prev) => ({ ...prev, schoolAddress: text }));
    setCollegeAdmissionFields((prev) => ({ ...prev, collegeAddress: text }));
    setSchoolTransferFields((prev) => ({ ...prev, schoolAddress: text }));
    setMedicalAssistanceFields((prev) => ({ ...prev, hospitalAddress: text }));
  };

  const applyApplicantAddressText = (text: string) => {
    setSchoolAdmissionFields((prev) => ({ ...prev, address: text }));
    setCollegeAdmissionFields((prev) => ({ ...prev, address: text }));
    setSchoolTransferFields((prev) => ({ ...prev, address: text }));
    setRationFields((prev) => ({ ...prev, address: text }));
    setIncomeFields((prev) => ({ ...prev, address: text }));
    setDomicileFields((prev) => ({ ...prev, address: text }));
    setMedicalAssistanceFields((prev) => ({ ...prev, address: text }));
    setSanjayGandhiNiradharFields((prev) => ({ ...prev, address: text }));
  };

  const handleSchoolAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => ({ ...prev, school: id }));
    setFieldErrors((prev) => ({ ...prev, schoolAddress: undefined }));
    if (id) {
      const selected = addresses.find((a) => a.id === id);
      if (selected) {
        const schoolName = getAddressMasterName(selected, letterLocale);
        if (schoolName) {
          setFeesFields((prev) => ({ ...prev, schoolName }));
          setSchoolAdmissionFields((prev) => ({ ...prev, schoolName }));
          setCollegeAdmissionFields((prev) => ({ ...prev, collegeName: schoolName }));
          setSchoolTransferFields((prev) => ({ ...prev, schoolName }));
          setMedicalAssistanceFields((prev) => ({ ...prev, hospitalName: schoolName }));
        }
      }
      const text = getAddressTextFromMaster(addresses, id, letterLocale, true);
      if (text) applySchoolAddressText(text);
      if (selected) {
        setManualAddressParts((prev) => ({ ...prev, school: addressRowToParts(selected) }));
      }
    } else {
      // Manual entry starts blank — don't carry over the previous name.
      setFeesFields((prev) => ({ ...prev, schoolName: '' }));
      setSchoolAdmissionFields((prev) => ({ ...prev, schoolName: '' }));
      setCollegeAdmissionFields((prev) => ({ ...prev, collegeName: '' }));
      setSchoolTransferFields((prev) => ({ ...prev, schoolName: '' }));
      setMedicalAssistanceFields((prev) => ({ ...prev, hospitalName: '' }));
      seedManualAddressPartsFromText('school', seedText);
    }
  };

  const handleApplicantAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => ({ ...prev, applicant: id }));
    setFieldErrors((prev) => ({ ...prev, applicantAddress: undefined }));
    if (id) {
      const text = getAddressTextFromMaster(addresses, id, letterLocale);
      if (text) applyApplicantAddressText(text);
      const selected = addresses.find((a) => a.id === id);
      if (selected) {
        setManualAddressParts((prev) => ({ ...prev, applicant: addressRowToParts(selected) }));
      }
    } else {
      seedManualAddressPartsFromText('applicant', seedText);
    }
  };

  const handleRationOfficeAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => {
      const next = { ...prev, rationOffice: id };
      addressSelectionsRef.current = next;
      return next;
    });
    setFieldErrors((prev) => ({ ...prev, rationOfficeAddress: undefined }));
    if (id) {
      const selected = addresses.find((a) => a.id === id);
      const text = selected
        ? formatRationOfficeWithAddress(selected, letterLocale, true)
        : getAddressTextFromMaster(addresses, id, letterLocale, true);
      if (text) {
        setRationFields((prev) => ({ ...prev, rationOfficeAddress: text }));
      }
      if (selected) {
        setManualAddressParts((prev) => ({
          ...prev,
          rationOffice: addressRowToParts(selected),
        }));
        const officeName = getAddressMasterName(selected, letterLocale);
        setRationOfficeNames((prev) => ({ ...prev, rationOffice: officeName }));
        rationOfficeNamesRef.current = {
          ...rationOfficeNamesRef.current,
          rationOffice: officeName,
        };
      }
    } else {
      // Manual entry starts blank — don't carry over the previous name.
      setRationOfficeNames((prev) => ({ ...prev, rationOffice: '' }));
      rationOfficeNamesRef.current = {
        ...rationOfficeNamesRef.current,
        rationOffice: '',
      };
      seedManualAddressPartsFromText('rationOffice', seedText);
    }
  };

  // Prefill ration office with Anushakti Nagar (400088) once addresses load.
  const defaultRationOfficeAppliedRef = useRef(false);
  useEffect(() => {
    if (defaultRationOfficeAppliedRef.current) return;
    if (addressSelections.rationOffice) {
      defaultRationOfficeAppliedRef.current = true;
      return;
    }
    const preferred = findDefaultRationOfficeAddress(addresses, activeLetterDate);
    if (!preferred) return;
    defaultRationOfficeAppliedRef.current = true;
    handleRationOfficeAddressSelect(preferred.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addresses]);

  const handleFromRationOfficeAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => {
      const next = { ...prev, fromRationOffice: id };
      addressSelectionsRef.current = next;
      return next;
    });
    setFieldErrors((prev) => ({
      ...prev,
      fromRationOffice: undefined,
      fromRationOfficeAddress: undefined,
    }));
    if (id) {
      const selected = addresses.find((a) => a.id === id);
      if (selected) {
        const label = formatRationOfficeWithAddress(selected, letterLocale);
        if (label) {
          setRationFields((prev) => ({ ...prev, fromRationOffice: label }));
        }
        setManualAddressParts((prev) => ({
          ...prev,
          fromRationOffice: addressRowToParts(selected),
        }));
      }
    } else {
      // Manual entry starts blank — don't carry over the previous name.
      setRationOfficeNames((prev) => ({ ...prev, fromRationOffice: '' }));
      rationOfficeNamesRef.current = {
        ...rationOfficeNamesRef.current,
        fromRationOffice: '',
      };
      seedManualAddressPartsFromText('fromRationOffice', seedText);
    }
  };

  const handleToRationOfficeAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => {
      const next = { ...prev, toRationOffice: id };
      addressSelectionsRef.current = next;
      return next;
    });
    setFieldErrors((prev) => ({
      ...prev,
      toRationOffice: undefined,
      toRationOfficeAddress: undefined,
    }));
    if (id) {
      const selected = addresses.find((a) => a.id === id);
      if (selected) {
        const label = formatRationOfficeWithAddress(selected, letterLocale);
        if (label) {
          setRationFields((prev) => ({ ...prev, toRationOffice: label }));
        }
        setManualAddressParts((prev) => ({
          ...prev,
          toRationOffice: addressRowToParts(selected),
        }));
      }
    } else {
      // Manual entry starts blank — don't carry over the previous name.
      setRationOfficeNames((prev) => ({ ...prev, toRationOffice: '' }));
      rationOfficeNamesRef.current = {
        ...rationOfficeNamesRef.current,
        toRationOffice: '',
      };
      seedManualAddressPartsFromText('toRationOffice', seedText);
    }
  };

  const handleOfficeAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => ({ ...prev, office: id }));
    setFieldErrors((prev) => ({ ...prev, officeAddress: undefined }));
    if (id) {
      const text = getAddressTextFromMaster(addresses, id, letterLocale, true);
      if (text) {
        setIncomeFields((prev) => ({ ...prev, officeAddress: text }));
        setDomicileFields((prev) => ({ ...prev, officeAddress: text }));
        setSanjayGandhiNiradharFields((prev) => ({ ...prev, officeAddress: text }));
      }
      const selected = addresses.find((a) => a.id === id);
      if (selected) {
        const officeName = getAddressMasterName(selected, letterLocale);
        if (officeName) {
          setIncomeFields((prev) => ({ ...prev, officeName }));
          setDomicileFields((prev) => ({ ...prev, officeName }));
          setSanjayGandhiNiradharFields((prev) => ({ ...prev, officeName }));
          setFieldErrors((prev) => ({ ...prev, officeName: undefined }));
        }
        setManualAddressParts((prev) => ({ ...prev, office: addressRowToParts(selected) }));
      }
    } else {
      // Manual entry starts blank — don't carry over the previous name.
      setIncomeFields((prev) => ({ ...prev, officeName: '' }));
      setDomicileFields((prev) => ({ ...prev, officeName: '' }));
      setSanjayGandhiNiradharFields((prev) => ({
        ...prev,
        officeName: DEFAULT_SANJAY_GANDHI_OFFICE_NAME[letterLocale],
      }));
      seedManualAddressPartsFromText('office', seedText);
    }
  };

  const applyBirthOfficeAddress = (text: string) => {
    setBirthCertificateFields((prev) => ({ ...prev, officeAddress: text }));
  };

  const translateBirthOfficeParts = (parts: AddressMasterAddressParts) => {
    const sourceText = formatAddressMaster(parts, letterLocale);
    if (!sourceText.trim()) return;
    const hasAddressLines = Boolean(
      parts.line1Mr.trim() ||
      parts.line2Mr.trim() ||
      parts.line3Mr.trim() ||
      parts.cityMr.trim() ||
      parts.stateMr.trim(),
    );
    if (!hasAddressLines) return;

    const nextReqId = birthOfficeTranslateReqRef.current + 1;
    birthOfficeTranslateReqRef.current = nextReqId;
    if (birthOfficeTranslateTimerRef.current) {
      window.clearTimeout(birthOfficeTranslateTimerRef.current);
    }
    birthOfficeTranslateTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: sourceText, targetLocale: 'en' }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to translate');
        if (birthOfficeTranslateReqRef.current !== nextReqId) return;
        const translated = String(json?.translated ?? '').trim();
        if (!translated) return;
        setBirthOfficeParts((prev) =>
          sanitizeAddressPartsLocations(
            localizeAddressPartsDigits(
              mergeAddressParts(prev, parseFreeTextAddressForLocale(translated, 'en')),
              'en',
            ),
          ),
        );
      } catch (error) {
        console.error('Failed to auto-translate birth certificate office address', error);
      }
    }, 450);
  };

  const handleBirthOfficePartsChange = (parts: AddressMasterAddressParts) => {
    setBirthOfficeParts(parts);
    setBirthOfficePincodeError(getPincodeValidationError(parts, lt));
    setFieldErrors((prev) => ({ ...prev, officeAddress: undefined }));
    applyBirthOfficeAddress(formatAddressMasterMultiline(parts, letterLocale));
    translateBirthOfficeParts(parts);
  };

  const handleBirthOfficeSelect = (id: string | null) => {
    setBirthOfficeId(id);
    setFieldErrors((prev) => ({
      ...prev,
      officeAddress: undefined,
      officeName: undefined,
    }));
    if (id) {
      const text = getAddressTextFromMaster(addresses, id, letterLocale, true) ?? '';
      const selected = addresses.find((address) => address.id === id);
      if (selected) {
        setBirthOfficeParts(addressRowToParts(selected));
        const officeName = getAddressMasterName(selected, letterLocale);
        setBirthCertificateFields((prev) => ({
          ...prev,
          officeAddress: text || prev.officeAddress,
          officeName: officeName || prev.officeName,
        }));
      } else if (text) {
        applyBirthOfficeAddress(text);
      }
      return;
    }
    setBirthOfficeParts(createEmptyAddressParts());
    setBirthOfficePincodeError(undefined);
    setBirthCertificateFields((prev) => ({
      ...prev,
      officeName: DEFAULT_BIRTH_CERTIFICATE_OFFICE_NAME[letterLocale],
      officeAddress: '',
    }));
  };

  // Prefill office with Tahsildar Office, Kurla once addresses load.
  const defaultOfficeAppliedRef = useRef(false);
  useEffect(() => {
    if (defaultOfficeAppliedRef.current) return;
    if (addressSelections.office) {
      defaultOfficeAppliedRef.current = true;
      return;
    }
    const preferred = findDefaultOfficeAddress(addresses, activeLetterDate);
    if (!preferred) return;
    defaultOfficeAppliedRef.current = true;
    handleOfficeAddressSelect(preferred.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addresses]);

  const handleWardToAddressSelect = (id: string | null, seedText = '') => {
    setAddressSelections((prev) => {
      const next = { ...prev, to: id };
      addressSelectionsRef.current = next;
      return next;
    });
    setFieldErrors((prev) => ({
      ...prev,
      to: undefined,
      toAddress: undefined,
      toName: undefined,
    }));
    if (id) {
      const selected = addresses.find((a) => a.id === id);
      if (selected) {
        const toName = getAddressMasterName(selected, letterLocale);
        setWardFields((prev) => ({
          ...prev,
          toName,
          to: formatWardToWithAddress(selected, letterLocale),
        }));
        setManualAddressParts((prev) => ({ ...prev, to: addressRowToParts(selected) }));
      }
    } else {
      setWardFields((prev) => ({ ...prev, toName: '', to: '' }));
      seedManualAddressPartsFromText('to', seedText);
    }
  };

  const handleGeneralToAddressSelect = (value: string) => {
    if (!value || value === GENERAL_TO_MANUAL_VALUE) {
      setGeneralToAddressId(null);
      return;
    }
    const selected = addresses.find((a) => a.id === value);
    if (!selected) return;
    setGeneralToAddressId(selected.id);
    const toName = getGeneralRecipientName(selected, letterLocale);
    const toAddress = getGeneralRecipientAddress(selected, letterLocale);
    setGeneralFields((prev) => ({
      ...prev,
      toName,
      toAddress,
      to: syncGeneralToBlock(toName, toAddress),
    }));
    if (fieldErrors.to || fieldErrors.toName || fieldErrors.toAddress) {
      setFieldErrors((prev) => ({
        ...prev,
        to: undefined,
        toName: undefined,
        toAddress: undefined,
      }));
    }
  };

  const handleGeneralSecondaryToAddressSelect = (value: string) => {
    if (!value || value === GENERAL_TO_MANUAL_VALUE) {
      setGeneralToAddressIdSecondary(null);
      return;
    }
    const selected = addresses.find((a) => a.id === value);
    if (!selected) return;
    setGeneralToAddressIdSecondary(selected.id);
    const toNameSecondary = getGeneralRecipientName(selected, letterLocale);
    const toAddressSecondary = getGeneralRecipientAddress(selected, letterLocale);
    setGeneralFields((prev) => ({
      ...prev,
      toNameSecondary,
      toAddressSecondary,
      toSecondary: syncGeneralToBlock(toNameSecondary, toAddressSecondary),
    }));
    if (fieldErrors.toNameSecondary || fieldErrors.toAddressSecondary) {
      setFieldErrors((prev) => ({
        ...prev,
        toNameSecondary: undefined,
        toAddressSecondary: undefined,
      }));
    }
  };

  const clearGeneralSecondaryTo = () => {
    setSecondaryToOpen(false);
    setGeneralToAddressIdSecondary(null);
    setGeneralFields((prev) => ({
      ...prev,
      toNameSecondary: '',
      toAddressSecondary: '',
      toSecondary: '',
    }));
    setFieldErrors((prev) => ({
      ...prev,
      toNameSecondary: undefined,
      toAddressSecondary: undefined,
    }));
  };

  const handleGeneralCopyToAddressSelect = (value: string) => {
    if (!value || value === GENERAL_TO_MANUAL_VALUE) {
      setGeneralCopyToAddressId(null);
      return;
    }
    const selected = addresses.find((a) => a.id === value);
    if (!selected) return;
    setGeneralCopyToAddressId(selected.id);
    const copyToName = getGeneralRecipientName(selected, letterLocale);
    const copyToAddress = getGeneralRecipientAddress(selected, letterLocale);
    setGeneralFields((prev) => ({
      ...prev,
      copyToName,
      copyToAddress,
      copyTo: syncGeneralCopyLine(copyToName, copyToAddress),
    }));
    if (fieldErrors.copyToName || fieldErrors.copyToAddress) {
      setFieldErrors((prev) => ({
        ...prev,
        copyToName: undefined,
        copyToAddress: undefined,
      }));
    }
  };

  const additionalCcRecipients = useMemo(
    () => parseGeneralLetterCcRecipients(generalFields.ccRecipients),
    [generalFields.ccRecipients],
  );

  const setAdditionalCcRecipients = (
    updater: (current: GeneralLetterCcRecipient[]) => GeneralLetterCcRecipient[],
  ) => {
    setGeneralFields((prev) => ({
      ...prev,
      ccRecipients: serializeGeneralLetterCcRecipients(
        updater(parseGeneralLetterCcRecipients(prev.ccRecipients)),
      ),
    }));
  };

  const updateAdditionalCcRecipient = (
    id: string,
    patch: Partial<Pick<GeneralLetterCcRecipient, 'name' | 'address'>>,
  ) => {
    setAdditionalCcRecipients((current) =>
      current.map((recipient) =>
        recipient.id === id ? { ...recipient, ...patch } : recipient,
      ),
    );
    setFieldErrors((prev) => ({
      ...prev,
      [`ccName-${id}`]: patch.name !== undefined ? undefined : prev[`ccName-${id}`],
      [`ccAddress-${id}`]:
        patch.address !== undefined ? undefined : prev[`ccAddress-${id}`],
    }));
  };

  const handleAdditionalCcAddressSelect = (id: string, value: string) => {
    if (!value || value === GENERAL_TO_MANUAL_VALUE) {
      setAdditionalCcAddressIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const selected = addresses.find((address) => address.id === value);
    if (!selected) return;
    setAdditionalCcAddressIds((prev) => ({ ...prev, [id]: selected.id }));
    updateAdditionalCcRecipient(id, {
      name: getGeneralRecipientName(selected, letterLocale),
      address: getGeneralRecipientAddress(selected, letterLocale),
    });
  };

  const addAdditionalCcRecipient = () => {
    if (!copyToOpen && additionalCcRecipients.length === 0) {
      setCopyToOpen(true);
      return;
    }
    setAdditionalCcRecipients((current) => [
      ...current,
      { id: createGeneralLetterCcId(), name: '', address: '' },
    ]);
  };

  const removeAdditionalCcRecipient = (id: string) => {
    setAdditionalCcRecipients((current) =>
      current.filter((recipient) => recipient.id !== id),
    );
    setAdditionalCcAddressIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setFieldErrors((prev) => ({
      ...prev,
      [`ccName-${id}`]: undefined,
      [`ccAddress-${id}`]: undefined,
    }));
  };

  const clearGeneralCopyTo = () => {
    const remaining = parseGeneralLetterCcRecipients(generalFields.ccRecipients);
    setGeneralCopyToAddressId(null);
    setFieldErrors((prev) => ({
      ...prev,
      copyToName: undefined,
      copyToAddress: undefined,
    }));
    if (remaining.length > 0) {
      // Keep the remaining CC recipients together by moving the next one up.
      const [next, ...rest] = remaining;
      setGeneralCopyToAddressId(additionalCcAddressIds[next.id] ?? null);
      setAdditionalCcAddressIds((prev) => {
        const ids = { ...prev };
        delete ids[next.id];
        return ids;
      });
      setGeneralFields((prev) => ({
        ...prev,
        copyToName: next.name,
        copyToAddress: next.address,
        copyTo: syncGeneralCopyLine(next.name, next.address),
        ccRecipients: serializeGeneralLetterCcRecipients(rest),
      }));
      return;
    }
    setCopyToOpen(false);
    setGeneralFields((prev) => ({
      ...prev,
      copyToName: '',
      copyToAddress: '',
      copyTo: '',
    }));
  };

  // Prefill ward recipient with the issue-type officer once addresses load.
  const defaultWardToAppliedRef = useRef(false);
  useEffect(() => {
    if (defaultWardToAppliedRef.current) return;
    if (govFollowUpPrefill?.toName.trim()) {
      defaultWardToAppliedRef.current = true;
      return;
    }
    if (addressSelections.to) {
      defaultWardToAppliedRef.current = true;
      return;
    }
    const preferred = findWardOfficerAddress(
      addresses,
      resolveWardIssueType(wardFields.issueType),
      activeLetterDate,
    );
    if (!preferred) return;
    defaultWardToAppliedRef.current = true;
    handleWardToAddressSelect(preferred.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addresses, wardFields.issueType]);

  // Clear master selection ids that fall outside the letter date window.
  // Keep filled address text so mid-edit content is not wiped.
  useEffect(() => {
    setAddressSelections((prev) => {
      let changed = false;
      const next = { ...prev };
      (Object.keys(prev) as Array<keyof AddressSelectionState>).forEach((key) => {
        const id = prev[key];
        if (!id) return;
        const row = addresses.find((address) => address.id === id);
        if (!row || !isAddressVisibleForLetterDate(row, activeLetterDate)) {
          next[key] = null;
          changed = true;
        }
      });
      if (!changed) return prev;
      addressSelectionsRef.current = next;
      return next;
    });
    setGeneralToAddressId((prev) => {
      if (!prev) return prev;
      const row = addresses.find((address) => address.id === prev);
      if (!row || !isAddressVisibleForLetterDate(row, activeLetterDate)) return null;
      return prev;
    });
    setGeneralToAddressIdSecondary((prev) => {
      if (!prev) return prev;
      const row = addresses.find((address) => address.id === prev);
      if (!row || !isAddressVisibleForLetterDate(row, activeLetterDate)) return null;
      return prev;
    });
    setGeneralCopyToAddressId((prev) => {
      if (!prev) return prev;
      const row = addresses.find((address) => address.id === prev);
      if (!row || !isAddressVisibleForLetterDate(row, activeLetterDate)) return null;
      return prev;
    });
  }, [addresses, activeLetterDate]);

  const refreshLetterMasters = async () => {
    setLetterMastersLoading(true);
    try {
      const res = await fetch('/api/letter-masters');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to fetch letter masters');
      setLetterMasters((json?.letterMasters ?? []) as LetterMasterRow[]);
    } catch (error) {
      console.error('Failed to fetch letter masters', error);
      toast.error(t('letterGeneration.templates.fetchError'));
    } finally {
      setLetterMastersLoading(false);
    }
  };

  const refreshLetterTypes = async () => {
    try {
      const res = await fetch('/api/letter-types');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to fetch letter types');
      setLetterTypeOptions((json?.letterTypes ?? []) as LetterTypeOption[]);
    } catch (error) {
      console.error('Failed to fetch letter types', error);
    }
  };

  const refreshAddresses = async () => {
    try {
      const res = await fetch('/api/addresses?includeInactive=true');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to fetch addresses');
      setAddresses(((json?.addresses ?? []) as AddressMasterRow[]).map(toLetterAddress));
    } catch (error) {
      console.error('Failed to fetch addresses', error);
      toast.error(t('letterGeneration.addresses.fetchError'));
    }
  };

  const refreshDocumentTypes = async () => {
    try {
      const res = await fetch('/api/document-types');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to fetch document types');
      setDocumentTypes((json?.documentTypes ?? []) as DocumentTypeMasterRow[]);
    } catch (error) {
      console.error('Failed to fetch document types', error);
      toast.error(t('letterGeneration.documentTypesMaster.fetchError'));
    }
  };

  const refreshSavedLetters = async () => {
    setSavedLettersLoading(true);
    try {
      const query = govFollowUpMatterId
        ? `/api/letters?govFollowUpMatterId=${encodeURIComponent(govFollowUpMatterId)}`
        : beneficiaryServiceId
          ? `/api/letters?limit=50&beneficiaryServiceId=${encodeURIComponent(beneficiaryServiceId)}`
          : clientOnly
            ? '/api/letters?limit=50&standalone=1'
            : '/api/letters?limit=50';
      const res = await fetch(query);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to fetch letters');
      setSavedLetters((json?.letters ?? []) as SavedLetterRow[]);
    } catch (error) {
      console.error('Failed to fetch letters', error);
      toast.error(t('letterGeneration.savedLetters.fetchError'));
    } finally {
      setSavedLettersLoading(false);
      setSavedLettersFetched(true);
    }
  };

  useEffect(() => {
    void refreshSavedLetters();
    void Promise.all([
      refreshLetterMasters(),
      refreshLetterTypes(),
      refreshAddresses(),
      refreshDocumentTypes(),
    ]).then(() => setReferenceDataReady(true));
    // Preload reference numbers already present in the outward register so the
    // "Add to Outward" action stays disabled across reloads.
    void (async () => {
      try {
        const res = await fetch('/api/register?type=outward');
        if (!res.ok) return;
        const entries = (await res.json()) as Array<{ refNo?: string | null }>;
        const refs = new Set(
          entries
            .map((entry) => entry.refNo)
            .filter((ref): ref is string => Boolean(ref)),
        );
        if (refs.size > 0) setOutwardAddedReferenceNos(refs);
      } catch {
        // best-effort; in-session guard still applies
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formTab = resolveLetterFormBase(activeTab);
  const generalLetterForm = formTab === 'general';
  /** The grant request has no salutation, stoppage month or life certificate. */
  const niradharRestartForm = activeTab === 'sanjay-gandhi-niradhar';

  useEffect(() => {
    const issued = editBaselineRef.current;
    // Service letters used to be issued in English too; editing keeps the language.
    if (
      editingLetterId &&
      issued &&
      letterIsSubmitted(issued.status) &&
      issued.letterType === activeTab
    ) {
      return;
    }
    if (!generalLetterForm && letterLocale !== 'mr') {
      setLetterLocale('mr');
    }
  }, [generalLetterForm, letterLocale, editingLetterId, activeTab]);

  const wardIssueComboboxOptions = useMemo(
    () =>
      getWardIssueOptions(letterLocale).map((option) => ({
        value: option.value,
        label: option.label,
      })),
    [letterLocale],
  );

  const letterTypeSelectOptions = useMemo(() => {
    const active = letterTypeOptions.filter((opt) => opt.isActive);
    if (active.length > 0) return active;
    return LETTER_TYPES.map(
      (code): LetterTypeOption => ({
        code,
        labelEn: code,
        labelMr: code,
        formBase: code,
        isBuiltIn: true,
        isActive: true,
        sortOrder: 0,
      }),
    );
  }, [letterTypeOptions]);

  const letterTypeComboboxOptions = useMemo(
    () =>
      letterTypeSelectOptions.map((type) => ({
        value: type.code,
        label: letterTypeLabel(type, letterLocale),
      })),
    [letterTypeSelectOptions, letterLocale],
  );

  const followUpLetterTypeOptions = useMemo((): ComboboxOption[] => {
    const general: ComboboxOption[] = [];
    const bmc: ComboboxOption[] = [];
    const other: ComboboxOption[] = [];
    for (const opt of letterTypeComboboxOptions) {
      if (opt.value === 'general') {
        general.push({
          ...opt,
          label: t('letterGeneration.letterTypeGroups.general'),
          pinned: true,
        });
      } else if (opt.value === 'ward' || isWardLetterType(opt.value)) {
        bmc.push({
          ...opt,
          label:
            opt.value === 'ward'
              ? t('letterGeneration.letterTypeGroups.bmcGeneral')
              : opt.label,
        });
      } else {
        other.push(opt);
      }
    }
    const grouped: ComboboxOption[] = [];
    if (general.length > 0) {
      grouped.push(...general);
    }
    if (bmc.length > 0) {
      grouped.push({
        value: '__group-bmc__',
        label: t('letterGeneration.letterTypeGroups.bmc'),
        disabled: true,
      });
      grouped.push(...bmc);
    }
    if (other.length > 0) {
      grouped.push({
        value: '__group-all__',
        label: t('letterGeneration.letterTypeGroups.other'),
        disabled: true,
      });
      grouped.push(...other);
    }
    return grouped;
  }, [letterTypeComboboxOptions, t]);

  const savedLetterTypeFilterOptions = useMemo(
    () => [
      {
        value: ALL_LETTER_TYPES,
        label: t('letterGeneration.savedLetters.filters.allTypes'),
      },
      ...letterTypeComboboxOptions.filter(
        (opt) => !isWardLetterType(opt.value) && opt.value !== 'ration',
      ),
      {
        value: 'ration',
        label: t('letterGeneration.tabs.ration'),
      },
      {
        value: 'ward',
        label: t('letterGeneration.tabs.ward'),
      },
    ],
    [letterTypeComboboxOptions, t],
  );

  const wardIssueLocked = isSpecificWardLetterType(activeTab);

  // Keep ward issue type locked to the selected ward-* letter type.
  useEffect(() => {
    const lockedIssue = wardIssueTypeFromLetterType(activeTab);
    if (!lockedIssue || wardFields.issueType === lockedIssue) return;
    defaultWardToAppliedRef.current = false;
    setAddressSelections((prev) => (prev.to ? { ...prev, to: null } : prev));
    setWardFields((prev) => ({
      ...prev,
      issueType: lockedIssue,
      duration: wardIssueRequiresDuration(lockedIssue) ? prev.duration : '',
    }));
  }, [activeTab, wardFields.issueType]);

  const documentTypeComboboxOptions = useMemo(() => {
    const codes =
      documentTypes.length > 0
        ? documentTypes.map((docType) => docType.code)
        : [...DOCUMENT_TYPES];
    return codes.map((docType) => ({
      value: docType,
      label: documentTypeLabel(docType, letterLocale, documentTypes),
    }));
  }, [documentTypes, letterLocale]);

  const resolveTypeLabel = useCallback(
    (code: string) => {
      const option = letterTypeOptions.find((opt) => opt.code === code);
      if (option) return letterTypeLabel(option, letterLocale, code);
      if (isLetterType(code)) return lt(`letterGeneration.tabs.${code}`);
      return code;
    },
    [letterTypeOptions, letterLocale, lt],
  );

  useEffect(() => {
    if (!addressSelections.school) return;
    if (addresses.length === 0) return;

    const selected = addresses.find((a) => a.id === addressSelections.school);
    if (!selected) return;
    const schoolName = getAddressMasterName(selected, letterLocale);
    if (!schoolName.trim()) return;

    setFeesFields((prev) => (prev.schoolName?.trim() ? prev : { ...prev, schoolName }));
    setSchoolAdmissionFields((prev) =>
      prev.schoolName?.trim() ? prev : { ...prev, schoolName },
    );
    setCollegeAdmissionFields((prev) =>
      prev.collegeName?.trim() ? prev : { ...prev, collegeName: schoolName },
    );
    setSchoolTransferFields((prev) =>
      prev.schoolName?.trim() ? prev : { ...prev, schoolName },
    );
    setMedicalAssistanceFields((prev) =>
      prev.hospitalName?.trim() ? prev : { ...prev, hospitalName: schoolName },
    );
  }, [addressSelections.school, addresses, letterLocale]);

  useEffect(() => {
    if (!addressSelections.office) return;
    if (addresses.length === 0) return;

    const selected = addresses.find((a) => a.id === addressSelections.office);
    if (!selected) return;
    const officeName = getAddressMasterName(selected, letterLocale);
    if (!officeName.trim()) return;

    setIncomeFields((prev) => (prev.officeName?.trim() ? prev : { ...prev, officeName }));
    setDomicileFields((prev) =>
      prev.officeName?.trim() ? prev : { ...prev, officeName },
    );
  }, [addressSelections.office, addresses, letterLocale]);

  const mastersForActive = useMemo(() => {
    return letterMasters
      .filter(
        (master) =>
          master.letterType === activeTab && master.letterLocale === letterLocale,
      )
      .sort((a, b) => {
        const aTime = new Date(a.updatedAt).getTime();
        const bTime = new Date(b.updatedAt).getTime();
        return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
      });
  }, [letterMasters, activeTab, letterLocale]);

  const letterMasterComboboxOptions = useMemo(
    () =>
      mastersForActive.map((master) => ({
        value: master.id,
        label: master.name,
      })),
    [mastersForActive],
  );

  const generalToAddressComboboxOptions = useMemo(() => {
    const rows = addresses
      .filter(
        (address) =>
          address.isActive && isAddressVisibleForLetterDate(address, activeLetterDate),
      )
      .map((address) => {
        const holder =
          letterLocale === 'mr'
            ? address.nameMr.trim() || address.name
            : address.name.trim() || address.nameMr;
        const position =
          letterLocale === 'mr'
            ? (address.positionTitleMr || address.positionTitleEn || '').trim()
            : (address.positionTitleEn || address.positionTitleMr || '').trim();
        return {
          value: address.id,
          label: position ? `${holder} — ${position}` : holder,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    return [
      {
        value: GENERAL_TO_MANUAL_VALUE,
        label: t('letterGeneration.addresses.manualEntry'),
        pinned: true,
      },
      ...rows,
    ];
  }, [addresses, activeLetterDate, letterLocale, t]);

  const activeLetterMaster = useMemo(() => {
    if (selectedLetterMasterId) {
      const selected = mastersForActive.find((m) => m.id === selectedLetterMasterId);
      if (selected) return selected;
    }
    return mastersForActive[0] ?? null;
  }, [mastersForActive, selectedLetterMasterId]);

  useEffect(() => {
    if (mastersForActive.length === 0) {
      setSelectedLetterMasterId(null);
      return;
    }
    setSelectedLetterMasterId((prev) => {
      if (prev && mastersForActive.some((m) => m.id === prev)) return prev;
      return mastersForActive[0]?.id ?? null;
    });
  }, [mastersForActive]);

  const templatePaperSize = useMemo(() => {
    // Ward was seeded as A4 before the default moved to A5 — prefer type default
    // until LetterMaster paper_size is synced.
    if (!activeLetterMaster || isWardLetterType(activeTab)) {
      return getDefaultLetterPaperSize(activeTab);
    }
    return resolveLetterPaperSize(activeLetterMaster.paperSize, activeTab);
  }, [activeLetterMaster, activeTab]);

  useEffect(() => {
    setPaperSizeDraft(
      editingPaperSizeRef.current
        ? resolveLetterPaperSize(editingPaperSizeRef.current, activeTab)
        : templatePaperSize,
    );
  }, [activeLetterMaster, activeTab, templatePaperSize]);

  const activeTemplateHtml =
    activeLetterMaster?.templateHtml?.trim() ||
    getDefaultTemplateHtml(activeTab, letterLocale);

  const customPlaceholders = useMemo(
    () => getCustomTemplatePlaceholders(activeTemplateHtml, activeTab),
    [activeTemplateHtml, activeTab],
  );

  useEffect(() => {
    setCustomPlaceholderValues((prev) => {
      const next: Record<string, string> = {};
      let changed = Object.keys(prev).length !== customPlaceholders.length;
      for (const key of customPlaceholders) {
        next[key] = prev[key] ?? '';
        if (!(key in prev)) changed = true;
      }
      return changed ? next : prev;
    });
  }, [customPlaceholders]);

  const existingReferenceNos = useMemo(
    () =>
      savedLetters
        .filter((letter) => letter.id !== editingLetterId)
        .map((letter) => letter.referenceNo),
    [savedLetters, editingLetterId],
  );

  const templateBody = useMemo(() => {
    const fields = {
      ...getFieldsForLetterType(activeTab, {
        generalFields,
        feesFields,
        schoolAdmissionFields,
        collegeAdmissionFields,
        schoolTransferFields,
        rationFields,
        incomeFields,
        domicileFields,
        birthCertificateFields,
        medicalAssistanceFields,
        sanjayGandhiNiradharFields,
        wardFields,
      }),
      ...customPlaceholderValues,
    };

    if (activeTemplateHtml.trim()) {
      return buildRenderedLetterHtml(
        activeTab,
        activeTemplateHtml,
        fields,
        letterLocale,
        null,
        'full',
        documentTypes,
      );
    }

    return buildLetterBody(activeTab, fields, letterLocale);
  }, [
    activeTab,
    letterLocale,
    generalFields,
    feesFields,
    schoolAdmissionFields,
    collegeAdmissionFields,
    schoolTransferFields,
    rationFields,
    incomeFields,
    domicileFields,
    birthCertificateFields,
    medicalAssistanceFields,
    sanjayGandhiNiradharFields,
    wardFields,
    customPlaceholderValues,
    activeTemplateHtml,
    documentTypes,
  ]);

  const activeBody = useMemo(
    () => applyLetterTypography(templateBody, typography),
    [templateBody, typography],
  );

  const activeTitle = (() => {
    const base = resolveTypeLabel(activeTab);
    // Specific ward-* types already include the complaint in the label.
    if (resolveLetterFormBase(activeTab) !== 'ward' || wardIssueLocked) {
      return base;
    }
    const issueLabel = getWardIssueLabel(
      resolveWardIssueType(wardFields.issueType),
      letterLocale,
    );
    return issueLabel ? `${base} — ${issueLabel}` : base;
  })();
  const activePaperSize = paperSizeDraft;
  const activePaperLabel = getLetterPaperLabel(activePaperSize);
  const activeLetterheadUrl = resolveLetterheadUrl(
    activePaperSize,
    activeLetterMaster?.letterheadUrl,
  );

  const activeFields = useMemo(
    () => ({
      ...getFieldsForLetterType(activeTab, {
        generalFields,
        feesFields,
        schoolAdmissionFields,
        collegeAdmissionFields,
        schoolTransferFields,
        rationFields,
        incomeFields,
        domicileFields,
        birthCertificateFields,
        medicalAssistanceFields,
        sanjayGandhiNiradharFields,
        wardFields,
      }),
      ...customPlaceholderValues,
    }),
    [
      activeTab,
      birthCertificateFields,
      customPlaceholderValues,
      domicileFields,
      medicalAssistanceFields,
      sanjayGandhiNiradharFields,
      generalFields,
      feesFields,
      incomeFields,
      rationFields,
      schoolAdmissionFields,
      collegeAdmissionFields,
      schoolTransferFields,
      wardFields,
    ],
  );

  const activeReferencePrefix =
    coerceDocumentType(activeFields.referencePrefix) ??
    activeFields.referencePrefix;
  const activeReferenceNo = activeFields.referenceNo;
  const activeFullReferenceNo = formatReference(
    activeReferencePrefix,
    activeReferenceNo,
  );
  const activeDate = activeFields.date;

  draftPayloadRef.current = {
    letterType: activeTab,
    letterLocale,
    letterMasterId: activeLetterMaster?.id ?? null,
    referenceNo: activeFullReferenceNo,
    referencePrefix: activeReferencePrefix,
    autoSequence: referenceNumberAutoRef.current,
    title: activeTitle,
    fields: activeFields,
    renderedHtml: activeBody,
    paperSize: paperSizeDraft,
    beneficiaryServiceId: beneficiaryServiceId ?? null,
    govFollowUpMatterId: govFollowUpMatterId ?? null,
  };

  useEffect(() => {
    const coercePrefix = <T extends { referencePrefix: string }>(prev: T): T => {
      const next = coerceDocumentType(prev.referencePrefix);
      if (!next || next === prev.referencePrefix) return prev;
      return { ...prev, referencePrefix: next };
    };
    setFeesFields(coercePrefix);
    setGeneralFields(coercePrefix);
    setSchoolAdmissionFields(coercePrefix);
    setCollegeAdmissionFields(coercePrefix);
    setSchoolTransferFields(coercePrefix);
    setRationFields(coercePrefix);
    setIncomeFields(coercePrefix);
    setDomicileFields(coercePrefix);
    setBirthCertificateFields(coercePrefix);
    setMedicalAssistanceFields(coercePrefix);
    setSanjayGandhiNiradharFields(coercePrefix);
    setWardFields(coercePrefix);
  }, []);

  // Beneficiary flow: non-general letters lock document type to letter family.
  // General letters keep a selectable document type (default still from family).
  // Follow-up letters also follow the family default when the type changes.
  useEffect(() => {
    if (editingLetterIdRef.current) return;
    if (!lockFixedFields && !govFollowUpMatterId) return;
    if (lockFixedFields && resolveLetterFormBase(activeTab) === 'general') return;
    const nextPrefix = documentTypeForLetterType(activeTab);
    const patchPrefix = <T extends { referencePrefix: string }>(prev: T): T =>
      prev.referencePrefix === nextPrefix
        ? prev
        : { ...prev, referencePrefix: nextPrefix };
    setFeesFields(patchPrefix);
    setGeneralFields(patchPrefix);
    setSchoolAdmissionFields(patchPrefix);
    setCollegeAdmissionFields(patchPrefix);
    setSchoolTransferFields(patchPrefix);
    setRationFields(patchPrefix);
    setIncomeFields(patchPrefix);
    setDomicileFields(patchPrefix);
    setBirthCertificateFields(patchPrefix);
    setMedicalAssistanceFields(patchPrefix);
    setSanjayGandhiNiradharFields(patchPrefix);
    setWardFields(patchPrefix);
    referenceNumberAutoRef.current = true;
  }, [activeTab, lockFixedFields, govFollowUpMatterId]);

  const bumpNameTranslateReqId = useCallback((fieldKey: string) => {
    nameTranslateReqIdRef.current[fieldKey] =
      (nameTranslateReqIdRef.current[fieldKey] ?? 0) + 1;
  }, []);

  /** Phonetic Latin → Marathi; no-ops if already Devanagari or operator edited mid-flight. */
  const applyNameMarathiIfUnchanged = useCallback(
    async (
      fieldKey: string,
      source: string,
      apply: (translated: string, trimmedSource: string) => void,
    ) => {
      const trimmed = source.trim();
      if (!trimmed || hasDevanagari(trimmed) || !hasLatinLetters(trimmed)) return;

      const reqId = (nameTranslateReqIdRef.current[fieldKey] ?? 0) + 1;
      nameTranslateReqIdRef.current[fieldKey] = reqId;
      const translated = await transliterateToMarathi(trimmed);
      if (!translated) return;
      if (nameTranslateReqIdRef.current[fieldKey] !== reqId) return;

      apply(translated, trimmed);
    },
    [],
  );

  // Seed voter name / contact / address into letter fields once.
  const voterPrefillAppliedRef = useRef(false);
  useEffect(() => {
    if (voterPrefillAppliedRef.current) return;
    if (!lockFixedFields) return;
    if (!voterPrefillName && !voterPrefillContact && !voterPrefillAddress) return;
    voterPrefillAppliedRef.current = true;

    if (voterPrefillName) {
      setWardFields((prev) =>
        prev.complainantName.trim()
          ? prev
          : { ...prev, complainantName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'ward.complainantName',
        voterPrefillName,
        (translated, trimmed) => {
          setWardFields((prev) => {
            if (prev.complainantName.trim() !== trimmed) return prev;
            return { ...prev, complainantName: translated };
          });
        },
      );
      setRationFields((prev) =>
        prev.fullName.trim() ? prev : { ...prev, fullName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'ration.fullName',
        voterPrefillName,
        (translated, trimmed) => {
          setRationFields((prev) => {
            if (prev.fullName.trim() !== trimmed) return prev;
            return { ...prev, fullName: translated };
          });
        },
      );
      setIncomeFields((prev) =>
        prev.fullName.trim() ? prev : { ...prev, fullName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'income.fullName',
        voterPrefillName,
        (translated, trimmed) => {
          setIncomeFields((prev) => {
            if (prev.fullName.trim() !== trimmed) return prev;
            return { ...prev, fullName: translated };
          });
        },
      );
      setDomicileFields((prev) =>
        prev.fullName.trim() ? prev : { ...prev, fullName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'domicile.fullName',
        voterPrefillName,
        (translated, trimmed) => {
          setDomicileFields((prev) => {
            if (prev.fullName.trim() !== trimmed) return prev;
            return { ...prev, fullName: translated };
          });
        },
      );
      setBirthCertificateFields((prev) =>
        prev.applicantName.trim()
          ? prev
          : { ...prev, applicantName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'qr-birth-certificate.applicantName',
        voterPrefillName,
        (translated, trimmed) => {
          setBirthCertificateFields((prev) => {
            if (prev.applicantName.trim() !== trimmed) return prev;
            return { ...prev, applicantName: translated };
          });
        },
      );
      setMedicalAssistanceFields((prev) =>
        prev.fullName.trim() ? prev : { ...prev, fullName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'medical-assistance.fullName',
        voterPrefillName,
        (translated, trimmed) => {
          setMedicalAssistanceFields((prev) => {
            if (prev.fullName.trim() !== trimmed) return prev;
            return { ...prev, fullName: translated };
          });
        },
      );
      setSanjayGandhiNiradharFields((prev) =>
        prev.fullName.trim() ? prev : { ...prev, fullName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'sanjay-gandhi-niradhar.fullName',
        voterPrefillName,
        (translated, trimmed) => {
          setSanjayGandhiNiradharFields((prev) => {
            if (prev.fullName.trim() !== trimmed) return prev;
            return { ...prev, fullName: translated };
          });
        },
      );
      setSchoolAdmissionFields((prev) =>
        prev.parentName.trim()
          ? prev
          : { ...prev, parentName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'school-admission.parentName',
        voterPrefillName,
        (translated, trimmed) => {
          setSchoolAdmissionFields((prev) => {
            if (prev.parentName.trim() !== trimmed) return prev;
            return { ...prev, parentName: translated };
          });
        },
      );
      setCollegeAdmissionFields((prev) =>
        prev.parentName.trim()
          ? prev
          : { ...prev, parentName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'college-admission.parentName',
        voterPrefillName,
        (translated, trimmed) => {
          setCollegeAdmissionFields((prev) => {
            if (prev.parentName.trim() !== trimmed) return prev;
            return { ...prev, parentName: translated };
          });
        },
      );
      setSchoolTransferFields((prev) =>
        prev.parentName.trim()
          ? prev
          : { ...prev, parentName: voterPrefillName },
      );
      void applyNameMarathiIfUnchanged(
        'school-transfer.parentName',
        voterPrefillName,
        (translated, trimmed) => {
          setSchoolTransferFields((prev) => {
            if (prev.parentName.trim() !== trimmed) return prev;
            return { ...prev, parentName: translated };
          });
        },
      );
    }
    if (voterPrefillContact) {
      setWardFields((prev) =>
        prev.contactNo.trim()
          ? prev
          : { ...prev, contactNo: voterPrefillContact },
      );
    }
    if (voterPrefillAddress) {
      setSchoolAdmissionFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setCollegeAdmissionFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setSchoolTransferFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setRationFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setIncomeFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setDomicileFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setMedicalAssistanceFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      setSanjayGandhiNiradharFields((prev) =>
        prev.address.trim() ? prev : { ...prev, address: voterPrefillAddress },
      );
      seedManualAddressPartsFromText('applicant', voterPrefillAddress);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lockFixedFields,
    voterPrefillName,
    voterPrefillContact,
    voterPrefillAddress,
    applyNameMarathiIfUnchanged,
  ]);

  useEffect(() => {
    const prefix = normalizeReferencePrefix(activeReferencePrefix);
    if (!prefix) return;
    const timer = window.setTimeout(() => {
      void refreshReferenceSequence(prefix);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [activeReferencePrefix, refreshReferenceSequence, savedLetters.length]);

  const validateActiveLetterFields = () => {
    const requiredMsg = lt('letterGeneration.validation.fieldRequired');
    const errors = validateRequiredCommonFields(
      activeReferencePrefix,
      activeReferenceNo,
      activeDate,
      lt,
      existingReferenceNos,
    );

    const addressErrors: Partial<Record<ManualAddressKey, string>> = {};
    const requireAddress = (key: ManualAddressKey, addressText: string) => {
      if (
        isAddressProvided(
          addressSelections[key],
          manualAddressParts[key],
          letterLocale,
          addressText,
        )
      ) {
        if (!addressSelections[key] && hasAddressContent(manualAddressParts[key])) {
          const error = getManualAddressValidationError(
            manualAddressParts[key],
            letterLocale,
            lt,
          );
          if (error) {
            addressErrors[key] = error;
            errors[`${key}Address`] = error;
          }
        }
        return;
      }
      addressErrors[key] = lt('letterGeneration.addresses.fieldsRequired');
      errors[`${key}Address`] = lt('letterGeneration.addresses.fieldsRequired');
    };

    if (formTab === 'general') {
      requireField(errors, 'toName', generalFields.toName, requiredMsg);
      // `to` is derived from toName+toAddress; requiring it would let name-only pass.
      requireField(errors, 'toAddress', generalFields.toAddress, requiredMsg);
      if (
        secondaryToOpen &&
        (generalFields.toNameSecondary.trim() ||
          generalFields.toAddressSecondary.trim())
      ) {
        requireField(
          errors,
          'toNameSecondary',
          generalFields.toNameSecondary,
          requiredMsg,
        );
        requireField(
          errors,
          'toAddressSecondary',
          generalFields.toAddressSecondary,
          requiredMsg,
        );
      }
      if (
        copyToOpen &&
        (generalFields.copyToName.trim() || generalFields.copyToAddress.trim())
      ) {
        requireField(errors, 'copyToName', generalFields.copyToName, requiredMsg);
        requireField(
          errors,
          'copyToAddress',
          generalFields.copyToAddress,
          requiredMsg,
        );
      }
      for (const recipient of parseGeneralLetterCcRecipients(
        generalFields.ccRecipients,
      )) {
        if (recipient.name.trim() || recipient.address.trim()) {
          requireField(errors, `ccName-${recipient.id}`, recipient.name, requiredMsg);
          requireField(
            errors,
            `ccAddress-${recipient.id}`,
            recipient.address,
            requiredMsg,
          );
        }
      }
      requireField(errors, 'subject', generalFields.subject, requiredMsg);
      requireField(errors, 'paragraphs', generalFields.paragraphs, requiredMsg);
    } else if (formTab === 'fees') {
      requireField(errors, 'schoolName', feesFields.schoolName, requiredMsg);
      requireField(errors, 'standard', feesFields.standard, requiredMsg);
      requireField(errors, 'studentName', feesFields.studentName, requiredMsg);
      requireAddress('school', feesFields.schoolAddress);
    } else if (formTab === 'school-admission') {
      requireField(errors, 'schoolName', schoolAdmissionFields.schoolName, requiredMsg);
      requireField(errors, 'standard', schoolAdmissionFields.standard, requiredMsg);
      requireField(errors, 'studentName', schoolAdmissionFields.studentName, requiredMsg);
      requireField(errors, 'parentName', schoolAdmissionFields.parentName, requiredMsg);
      requireAddress('school', schoolAdmissionFields.schoolAddress);
      requireAddress('applicant', schoolAdmissionFields.address);
    } else if (formTab === 'college-admission') {
      requireField(errors, 'collegeName', collegeAdmissionFields.collegeName, requiredMsg);
      requireField(errors, 'courseName', collegeAdmissionFields.courseName, requiredMsg);
      requireField(errors, 'studentName', collegeAdmissionFields.studentName, requiredMsg);
      requireField(errors, 'parentName', collegeAdmissionFields.parentName, requiredMsg);
      requireAddress('school', collegeAdmissionFields.collegeAddress);
      requireAddress('applicant', collegeAdmissionFields.address);
    } else if (formTab === 'school-transfer') {
      requireField(errors, 'schoolName', schoolTransferFields.schoolName, requiredMsg);
      requireField(errors, 'standard', schoolTransferFields.standard, requiredMsg);
      requireField(errors, 'studentName', schoolTransferFields.studentName, requiredMsg);
      requireField(errors, 'parentName', schoolTransferFields.parentName, requiredMsg);
      requireField(
        errors,
        'previousSchoolName',
        schoolTransferFields.previousSchoolName,
        requiredMsg,
      );
      requireField(
        errors,
        'currentStandard',
        schoolTransferFields.currentStandard,
        requiredMsg,
      );
      requireField(
        errors,
        'transferReason',
        schoolTransferFields.transferReason,
        requiredMsg,
      );
      requireAddress('school', schoolTransferFields.schoolAddress);
      requireAddress('applicant', schoolTransferFields.address);
    } else if (isRationLetterType(formTab)) {
      requireField(errors, 'salutation', rationFields.salutation, requiredMsg);
      requireField(errors, 'fullName', rationFields.fullName, requiredMsg);
      requireField(errors, 'familyMembers', rationFields.familyMembers, requiredMsg);
      requireAddress('applicant', rationFields.address);
      requireAddress('rationOffice', rationFields.rationOfficeAddress);
      if (formTab !== 'ration-new' && formTab !== 'ration-temporary') {
        requireField(errors, 'rationCardNo', rationFields.rationCardNo, requiredMsg);
      }
      if (formTab === 'ration-transfer') {
        requireAddress('fromRationOffice', rationFields.fromRationOffice ?? '');
        requireAddress('toRationOffice', rationFields.toRationOffice ?? '');
      }
    } else if (formTab === 'income') {
      requireField(errors, 'salutation', incomeFields.salutation, requiredMsg);
      requireField(errors, 'fullName', incomeFields.fullName, requiredMsg);
      requireField(errors, 'aadhaarNo', incomeFields.aadhaarNo, requiredMsg);
      requireField(errors, 'annualIncome', incomeFields.annualIncome, requiredMsg);
      requireField(errors, 'officeName', incomeFields.officeName, requiredMsg);
      requireAddress('applicant', incomeFields.address);
      requireAddress('office', incomeFields.officeAddress);
    } else if (formTab === 'domicile' || formTab === 'identity') {
      requireField(errors, 'salutation', domicileFields.salutation, requiredMsg);
      requireField(errors, 'fullName', domicileFields.fullName, requiredMsg);
      requireField(errors, 'aadhaarNo', domicileFields.aadhaarNo, requiredMsg);
      requireAddress('applicant', domicileFields.address);
      if (formTab === 'identity') {
        requireField(errors, 'reason', domicileFields.reason ?? '', requiredMsg);
      }
      if (formTab === 'domicile') {
        requireField(errors, 'officeName', domicileFields.officeName, requiredMsg);
        requireAddress('office', domicileFields.officeAddress);
      }
    } else if (formTab === 'qr-birth-certificate') {
      requireField(errors, 'officeName', birthCertificateFields.officeName, requiredMsg);
      requireField(errors, 'salutation', birthCertificateFields.salutation, requiredMsg);
      requireField(errors, 'applicantName', birthCertificateFields.applicantName, requiredMsg);
      requireField(errors, 'personName', birthCertificateFields.personName, requiredMsg);
      requireField(
        errors,
        'birthRegistrationNo',
        birthCertificateFields.birthRegistrationNo,
        requiredMsg,
      );
      if (!tryParseDisplayToIso(birthCertificateFields.dateOfBirth)) {
        errors.dateOfBirth = lt('letterGeneration.validation.dateRequired');
      }
      if (
        !isAddressProvided(
          birthOfficeId,
          birthOfficeParts,
          letterLocale,
          birthCertificateFields.officeAddress,
        )
      ) {
        errors.officeAddress = lt('letterGeneration.addresses.fieldsRequired');
      } else if (!birthOfficeId && hasAddressContent(birthOfficeParts)) {
        const addressError = getManualAddressValidationError(
          birthOfficeParts,
          letterLocale,
          lt,
        );
        const pincodeError = getPincodeValidationError(birthOfficeParts, lt);
        if (pincodeError) setBirthOfficePincodeError(pincodeError);
        if (addressError) errors.officeAddress = addressError;
      }
    } else if (formTab === 'medical-assistance') {
      requireField(errors, 'hospitalName', medicalAssistanceFields.hospitalName, requiredMsg);
      requireField(errors, 'salutation', medicalAssistanceFields.salutation, requiredMsg);
      requireField(errors, 'fullName', medicalAssistanceFields.fullName, requiredMsg);
      requireField(errors, 'age', medicalAssistanceFields.age, requiredMsg);
      requireField(errors, 'ailment', medicalAssistanceFields.ailment, requiredMsg);
      requireField(errors, 'treatment', medicalAssistanceFields.treatment, requiredMsg);
      requireAddress('school', medicalAssistanceFields.hospitalAddress);
      requireAddress('applicant', medicalAssistanceFields.address);
    } else if (formTab === 'sanjay-gandhi-niradhar') {
      requireField(
        errors,
        'officeName',
        sanjayGandhiNiradharFields.officeName,
        requiredMsg,
      );
      if (niradharRestartForm) {
        requireField(
          errors,
          'salutation',
          sanjayGandhiNiradharFields.salutation,
          requiredMsg,
        );
        requireField(
          errors,
          'stoppedFrom',
          sanjayGandhiNiradharFields.stoppedFrom,
          requiredMsg,
        );
        if (!tryParseDisplayToIso(sanjayGandhiNiradharFields.lifeCertificateDate)) {
          errors.lifeCertificateDate = lt('letterGeneration.validation.dateRequired');
        }
      }
      requireField(errors, 'fullName', sanjayGandhiNiradharFields.fullName, requiredMsg);
      requireAddress('office', sanjayGandhiNiradharFields.officeAddress);
      requireAddress('applicant', sanjayGandhiNiradharFields.address);
    } else if (formTab === 'ward') {
      requireField(errors, 'toName', wardFields.toName, requiredMsg);
      requireAddress('to', wardFields.to);
      requireField(errors, 'complainantName', wardFields.complainantName, requiredMsg);
      const contactDigits = normalizeContactNo(wardFields.contactNo);
      if (!contactDigits) {
        errors.contactNo = requiredMsg;
      } else if (contactDigits.length !== 10) {
        errors.contactNo = lt('letterGeneration.validation.contactNoInvalid');
      }
      requireField(errors, 'location', wardFields.location, requiredMsg);
      if (wardIssueRequiresDuration(resolveWardIssueType(wardFields.issueType))) {
        requireField(errors, 'duration', wardFields.duration, requiredMsg);
      }
    }

    setFieldErrors(errors);
    setAddressPincodeErrors(addressErrors);

    const firstError =
      Object.values(errors).find(Boolean) ?? Object.values(addressErrors).find(Boolean);
    if (firstError) {
      toast.error(firstError);
      return false;
    }
    return true;
  };

  /** True when any letter content field differs from empty/defaults (not just ref/date). */
  const hasUserFilledContentField = (): boolean => {
    if (
      Object.values(customPlaceholderValues).some((value) => Boolean(value?.trim()))
    ) {
      return true;
    }

    const ignoreKeys = new Set([
      'referencePrefix',
      'referenceNo',
      'date',
      'signatory',
      'gender',
      'issueType',
      'salutation',
      'signatureParagraphs',
    ]);

    // Address-master selections (including auto-prefill) must not alone satisfy
    // "at least one field" — operators still need a real content field.
    if (addressSelections.office) {
      ignoreKeys.add('officeName');
      ignoreKeys.add('officeAddress');
    }
    if (addressSelections.rationOffice) {
      ignoreKeys.add('rationOfficeAddress');
    }
    if (addressSelections.fromRationOffice) {
      ignoreKeys.add('fromRationOffice');
    }
    if (addressSelections.toRationOffice) {
      ignoreKeys.add('toRationOffice');
    }
    if (addressSelections.to) {
      ignoreKeys.add('to');
      ignoreKeys.add('toName');
    }
    if (birthOfficeId) {
      ignoreKeys.add('officeAddress');
    }

    const differsFromDefaults = (
      current: Record<string, unknown>,
      defaults: Record<string, unknown>,
    ) => {
      for (const [key, value] of Object.entries(current)) {
        if (ignoreKeys.has(key)) continue;
        if (typeof value !== 'string') continue;
        const cur = value.trim();
        if (!cur) continue;
        const def =
          typeof defaults[key] === 'string' ? String(defaults[key]).trim() : '';
        if (cur !== def) return true;
      }
      return false;
    };

    if (formTab === 'general') {
      return differsFromDefaults(
        generalFields as unknown as Record<string, unknown>,
        generalDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'fees') {
      return differsFromDefaults(
        feesFields as unknown as Record<string, unknown>,
        feesDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'school-admission') {
      return differsFromDefaults(
        schoolAdmissionFields as unknown as Record<string, unknown>,
        schoolAdmissionDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'college-admission') {
      return differsFromDefaults(
        collegeAdmissionFields as unknown as Record<string, unknown>,
        collegeAdmissionDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'school-transfer') {
      return differsFromDefaults(
        schoolTransferFields as unknown as Record<string, unknown>,
        schoolTransferDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (isRationLetterType(formTab)) {
      return differsFromDefaults(
        rationFields as unknown as Record<string, unknown>,
        rationDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'income') {
      return differsFromDefaults(
        incomeFields as unknown as Record<string, unknown>,
        incomeDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'domicile' || formTab === 'identity') {
      return differsFromDefaults(
        domicileFields as unknown as Record<string, unknown>,
        domicileDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'qr-birth-certificate') {
      return differsFromDefaults(
        birthCertificateFields as unknown as Record<string, unknown>,
        birthCertificateDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'medical-assistance') {
      return differsFromDefaults(
        medicalAssistanceFields as unknown as Record<string, unknown>,
        medicalAssistanceDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'sanjay-gandhi-niradhar') {
      return differsFromDefaults(
        sanjayGandhiNiradharFields as unknown as Record<string, unknown>,
        sanjayGandhiNiradharDefaults(letterLocale) as unknown as Record<string, unknown>,
      );
    }
    if (formTab === 'ward') {
      return differsFromDefaults(
        wardFields as unknown as Record<string, unknown>,
        wardDefaults(
          letterLocale,
          resolveWardIssueType(wardFields.issueType),
        ) as unknown as Record<string, unknown>,
      );
    }
    return false;
  };

  /** Draft / send-for-verification: only need one content field filled. */
  const validateMinimalLetterFields = () => {
    if (!hasUserFilledContentField()) {
      toast.error(lt('letterGeneration.validation.atLeastOneField'));
      return false;
    }

    // Still block duplicate reference numbers when a number is present.
    const trimmedPrefix = normalizeReferencePrefix(activeReferencePrefix);
    const trimmedNumber = toWesternDigits(activeReferenceNo.trim());
    if (trimmedPrefix && trimmedNumber) {
      const fullReference = formatReference(trimmedPrefix, trimmedNumber);
      if (
        existingReferenceNos.some((existing) => existing.trim() === fullReference)
      ) {
        const message = lt('letterGeneration.validation.referenceNoDuplicate');
        setFieldErrors((prev) => ({ ...prev, referenceNo: message }));
        toast.error(message);
        return false;
      }
    }

    setFieldErrors({});
    setAddressPincodeErrors({});
    return true;
  };

  const resolveSavedLetterPaperSize = (letter: SavedLetterRow): LetterPaperSize =>
    resolveLetterPaperSize(letter.paperSize, letter.letterType);

  const deriveLetterSubject = (letter: SavedLetterRow): string => {
    const fields = (letter.fields ?? {}) as Record<string, unknown>;
    if (typeof fields.subject === 'string' && fields.subject.trim()) {
      return fields.subject.trim();
    }
    return letter.title;
  };

  const deriveOutwardRecipient = (letter: SavedLetterRow): string => {
    const fields = (letter.fields ?? {}) as Record<string, unknown>;
    const candidates = [
      fields.schoolName,
      fields.hospitalName,
      fields.officeName,
      fields.applicantName,
      fields.personName,
      fields.toName,
      fields.officeAddress,
      fields.rationOfficeAddress,
      fields.toRationOffice,
      fields.to,
      fields.fullName,
      fields.parentName,
      fields.studentName,
      fields.complainantName,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return addressToSingleLine(candidate);
      }
    }
    return letter.title;
  };

  const resolveLetterPdfFileName = (letter: SavedLetterRow): string =>
    letterPdfDownloadFileName(
      letter.title,
      letter.referenceNo,
      wardIssueLabelFromLetterFields(
        letter.letterType,
        letter.fields,
        letter.letterLocale,
      ),
    );

  const buildLetterPdfDocumentInfo = (letter: SavedLetterRow, pdfFileName: string) => ({
    title: pdfFileName,
    author: DEFAULT_SIGNATORY.en,
    subject: deriveLetterSubject(letter),
    keywords: 'eoffice, sana malik shaikh',
    creator: session?.user?.userId ?? 'eOffice',
    producer: DEFAULT_SIGNATORY.en,
  });

  const generateLetterPdfBlob = async (letter: SavedLetterRow): Promise<Blob> => {
    const paperSize = resolveSavedLetterPaperSize(letter);
    const exportHost = createLetterExportElement(letter.renderedHtml, {
      paperSize,
      letterLocale: letter.letterLocale,
    });
    document.body.appendChild(exportHost);
    try {
      const pdfFileName = resolveLetterPdfFileName(letter).replace(/\.pdf$/i, '');
      return await exportElementToPdf({
        element: exportHost,
        fileName: pdfFileName,
        documentType: 'letter',
        format: paperSize,
        orientation: 'portrait',
        marginMm: LETTER_PAPER_MARGIN_MM[paperSize],
        captureWidthPx: getLetterPaperContentWidthPx(paperSize),
        typeface: 'letter',
        destination: 'blob',
        documentInfo: buildLetterPdfDocumentInfo(letter, pdfFileName),
        pageBackground: {
          headerHeightMm: getLetterheadContentPaddingMm(paperSize),
        },
      });
    } finally {
      exportHost.remove();
    }
  };

  const uploadLetterPdfToStorage = async (
    letter: SavedLetterRow,
    blob: Blob,
  ): Promise<SavedLetterRow | null> => {
    const pdfFileName = resolveLetterPdfFileName(letter);
    const formData = new FormData();
    formData.append('file', blob, pdfFileName);
    const res = await fetch(`/api/letters/${encodeURIComponent(letter.id)}/pdf`, {
      method: 'POST',
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || 'Failed to upload letter PDF');
    }
    const updated = json?.letter as SavedLetterRow | undefined;
    if (updated?.id) {
      setSavedLetters((prev) =>
        prev.map((item) =>
          item.id === letter.id ? { ...item, ...updated } : item,
        ),
      );
      return { ...letter, ...updated };
    }
    return {
      ...letter,
      pdfStoragePath: json?.letter?.pdfStoragePath ?? letter.pdfStoragePath,
    };
  };

  const markOutwardAdded = (referenceNo: string) => {
    if (!referenceNo) return;
    setOutwardAddedReferenceNos((prev) => {
      if (prev.has(referenceNo)) return prev;
      const next = new Set(prev);
      next.add(referenceNo);
      return next;
    });
  };

  // Deep-link into the outward register, pre-filtered to this letter's
  // reference number so the user lands on the matching entry.
  const buildOutwardEntryHref = (letter: SavedLetterRow): string => {
    const params = new URLSearchParams({ tab: 'outward' });
    if (letter.referenceNo) params.set('search', letter.referenceNo);
    return `/modules/io-register?${params.toString()}`;
  };

  /** Outward register values that come from the letter's own content. */
  const deriveOutwardDetails = (letter: SavedLetterRow) => {
    const fields = (letter.fields ?? {}) as Record<string, unknown>;
    const text = (key: string) =>
      typeof fields[key] === 'string' ? (fields[key] as string) : '';
    return {
      date: parseFlexibleDateToYmd(toWesternDigits(text('date'))) ?? '',
      fromTo: deriveOutwardRecipient(letter),
      subject: deriveLetterSubject(letter),
      cc: formatCcForRegister(
        collectGeneralLetterCcLines({
          copyToName: text('copyToName'),
          copyToAddress: text('copyToAddress'),
          copyTo: text('copyTo'),
          ccRecipients: text('ccRecipients'),
        }),
      ),
    };
  };

  /** Create an outward register entry for the saved letter and attach its PDF. */
  const registerLetterInOutward = async (
    letter: SavedLetterRow,
    pdfBlob: Blob,
    options?: { reportForbidden?: boolean },
  ): Promise<boolean> => {
    const parsed = parseReference(letter.referenceNo || '');
    const details = deriveOutwardDetails(letter);
    const hasReferenceNumber = Boolean(parsed.number);
    const documentType = parsed.prefix || defaultReferencePrefix();

    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'outward',
        documentType,
        date: details.date || getTodayDateStringIST(),
        fromTo: details.fromTo,
        subject: details.subject,
        refNo: hasReferenceNumber ? letter.referenceNo : undefined,
        cc: details.cc || undefined,
        // Keep the letter's own reference number. Without one, the register
        // assigns the next number for the document type.
        autoSequence: !hasReferenceNumber,
        ...(letter.id === 'draft-letter' && aiDraftId
          ? { aiDraftId, aiDraftFields: letter.fields }
          : {}),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 403) {
      // User can save letters without outward module access — skip quietly.
      if (options?.reportForbidden) {
        throw new Error(
          t('letterGeneration.savedLetters.addToOutwardForbidden'),
        );
      }
      return false;
    }
    if (!res.ok) {
      throw new Error(json?.error || 'Failed to add letter to outward register');
    }

    const entryId = json?.id as string | undefined;
    if (!entryId) return false;
    const registeredRefNo =
      typeof json?.refNo === 'string' && json.refNo ? json.refNo : letter.referenceNo;

    const formData = new FormData();
    formData.append(
      'file',
      new File([pdfBlob], resolveLetterPdfFileName(letter), {
        type: 'application/pdf',
      }),
    );
    // Best-effort attachment; the register entry is already created.
    const uploadRes = await fetch(`/api/register/${entryId}/attachments`, {
      method: 'POST',
      body: formData,
    });
    if (!uploadRes.ok) {
      const uploadJson = await uploadRes.json().catch(() => ({}));
      throw new Error(
        uploadJson?.error || 'Failed to attach letter PDF to outward register',
      );
    }
    lastOutwardRegisteredRefNo.current = registeredRefNo;
    lastOutwardRegisteredEntryId.current = entryId;
    return true;
  };

  const persistLetterPdf = async (
    letter: SavedLetterRow,
    options?: { registerOutward?: boolean },
  ): Promise<void> => {
    try {
      const blob = await generateLetterPdfBlob(letter);
      try {
        await uploadLetterPdfToStorage(letter, blob);
      } catch (error) {
        console.error('Failed to store letter PDF', error);
        toast.error(t('letterGeneration.savedLetters.pdfStorageError'));
      }

      if (options?.registerOutward) {
        try {
          const registered = await registerLetterInOutward(letter, blob);
          if (registered) {
            markOutwardAdded(letter.referenceNo);
            toast.success(t('letterGeneration.savedLetters.addToOutwardSuccess'));
          }
        } catch (error) {
          console.error('Failed to register letter in outward', error);
          toast.error(t('letterGeneration.savedLetters.addToOutwardError'));
        }
      }
    } catch (error) {
      console.error('Failed to generate letter PDF', error);
      toast.error(t('letterGeneration.savedLetters.pdfStorageError'));
    }
  };

  const handleAddLetterToOutward = async (letter: SavedLetterRow) => {
    if (!letter.referenceNo || outwardAddedReferenceNos.has(letter.referenceNo)) {
      return;
    }
    setAddingToOutwardLetterId(letter.id);
    try {
      const blob = await generateLetterPdfBlob(letter);
      try {
        await uploadLetterPdfToStorage(letter, blob);
      } catch (error) {
        console.error('Failed to store letter PDF', error);
      }
      const registered = await registerLetterInOutward(letter, blob);
      if (registered) {
        markOutwardAdded(letter.referenceNo);
        toast.success(t('letterGeneration.savedLetters.addToOutwardSuccess'));
      }
    } catch (error) {
      console.error('Add letter to outward failed', error);
      toast.error(t('letterGeneration.savedLetters.addToOutwardError'));
    } finally {
      setAddingToOutwardLetterId(null);
    }
  };

  const buildDraftOutwardLetter = (): SavedLetterRow => ({
    id: 'draft-letter',
    letterMasterId: activeLetterMaster?.id ?? null,
    letterType: activeTab as LetterType,
    letterLocale,
    referenceNo: activeFullReferenceNo,
    title: activeTitle,
    fields: activeFields,
    renderedHtml: activeBody,
    paperSize: activePaperSize,
    createdAt: new Date().toISOString(),
  });

  const openDraftOutwardDialog = () => {
    if (!validateActiveLetterFields()) {
      toast.error(t('letterGeneration.savedLetters.addToOutwardIncomplete'));
      return;
    }
    setDraftOutwardDialogOpen(true);
  };

  const handleAddDraftToOutward = async () => {
    if (!validateActiveLetterFields()) {
      toast.error(t('letterGeneration.savedLetters.addToOutwardIncomplete'));
      return;
    }
    setAddingDraftToOutward(true);
    try {
      const letter = buildDraftOutwardLetter();
      const blob = await generateLetterPdfBlob(letter);
      lastOutwardRegisteredRefNo.current = '';
      const registered = await registerLetterInOutward(letter, blob, {
        reportForbidden: true,
      });
      if (!registered) {
        throw new Error(t('letterGeneration.savedLetters.addToOutwardError'));
      }
      const registeredRefNo =
        lastOutwardRegisteredRefNo.current || letter.referenceNo;
      markOutwardAdded(registeredRefNo);
      setDraftOutwardAddedRefNo(registeredRefNo);
      setAiDraftId(null);
      setDraftOutwardDialogOpen(false);
      toast.success(t('letterGeneration.savedLetters.addToOutwardSuccess'));
      // Keep the number shown for this letter when the list below grows.
      referenceNumberAutoRef.current = false;
      try {
        const res = await fetch('/api/letters', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            outwardRegisterEntryId: lastOutwardRegisteredEntryId.current,
            letterType: letter.letterType,
            letterLocale: letter.letterLocale,
            letterMasterId: letter.letterMasterId,
            title: letter.title,
            fields: letter.fields,
            renderedHtml: letter.renderedHtml,
            paperSize: letter.paperSize,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json?.letter) {
          throw new Error(json?.error || 'Failed to store DO letter');
        }
        setSavedLetters((prev) => [json.letter as SavedLetterRow, ...prev]);
      } catch (error) {
        // The register entry and its PDF are already in place.
        console.error('Failed to store DO letter for editing', error);
        toast.error(t('letterGeneration.savedLetters.storeForEditError'));
      }
    } catch (error) {
      console.error('Add draft letter to outward failed', error);
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : t('letterGeneration.savedLetters.addToOutwardError'),
      );
    } finally {
      setAddingDraftToOutward(false);
    }
  };

  persistLetterDraftRef.current = async (options) => {
    if (clientOnly) {
      return null;
    }
    const begin = async (): Promise<SavedLetterRow | null> => {
      const current = draftPayloadRef.current;
      if (!current?.letterType || !current.title || !current.renderedHtml) return null;
      if (!current.referencePrefix) return null;

      const existingId = editingLetterIdRef.current;
      const epoch = draftEpochRef.current;
      const res = await fetch(
        existingId ? `/api/letters/${encodeURIComponent(existingId)}` : '/api/letters',
        {
          method: existingId ? 'PATCH' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            letterType: current.letterType,
            letterLocale: current.letterLocale,
            letterMasterId: current.letterMasterId,
            referenceNo: current.referenceNo,
            referencePrefix: current.referencePrefix,
            autoSequence: current.autoSequence,
            title: current.title,
            fields: current.fields,
            renderedHtml: current.renderedHtml,
            paperSize: current.paperSize,
            beneficiaryServiceId: current.beneficiaryServiceId,
            govFollowUpMatterId: current.govFollowUpMatterId,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        if (
          json?.error === 'referenceNo already exists' ||
          (res.status === 409 && !existingId)
        ) {
          if (!options?.silent) {
            const duplicateMessage = t(
              'letterGeneration.validation.referenceNoDuplicate',
            );
            setFieldErrors((prev) => ({
              ...prev,
              referenceNo: duplicateMessage,
            }));
            toast.error(duplicateMessage);
          }
          return null;
        }
        throw new Error(json?.error || 'Failed to save letter');
      }
      const savedLetter = json?.letter as SavedLetterRow | undefined;
      if (!savedLetter?.id) {
        throw new Error('Failed to save letter');
      }

      referenceNumberAutoRef.current = false;
      setSavedLetters((prev) => {
        const index = prev.findIndex((letter) => letter.id === savedLetter.id);
        if (index === -1) return [savedLetter, ...prev];
        const next = [...prev];
        next[index] = { ...next[index], ...savedLetter };
        return next;
      });

      const stillEditing = draftEpochRef.current === epoch;
      if (stillEditing) {
        const wasCreate = !existingId;
        editingLetterIdRef.current = savedLetter.id;
        setEditingLetterId(savedLetter.id);
        if (options?.selectSaved) {
          setSelectedSavedLetterId(savedLetter.id);
        }
        if (wasCreate && typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.set('letterId', savedLetter.id);
          window.history.replaceState(window.history.state, '', url.toString());
        }
        const savedRef = parseReference(String(savedLetter.referenceNo ?? ''));
        if (savedRef.prefix && savedRef.number) {
          syncReferenceFields(
            savedRef.prefix,
            formatReferenceNumberForLocale(savedRef.number, letterLocale),
          );
        }
      }

      if (!options?.silent) {
        await refreshSavedLetters();
      }
      return savedLetter;
    };

    const previous = persistInFlightRef.current;
    const run = (previous ?? Promise.resolve(null))
      .catch(() => null)
      .then(begin);
    persistInFlightRef.current = run;
    try {
      return await run;
    } catch (error) {
      console.error('Failed to save letter', error);
      if (!options?.silent) {
        toast.error(t('letterGeneration.savedLetters.saveError'));
      }
      return null;
    } finally {
      if (persistInFlightRef.current === run) {
        persistInFlightRef.current = null;
      }
    }
  };

  const handleSaveLetter = async (options?: {
    requireAllFields?: boolean;
    selectSaved?: boolean;
  }) => {
    if (clientOnly) {
      toast.info(t('letterGeneration.clientOnly.noPersistence'));
      return null;
    }
    const requireAllFields = options?.requireAllFields ?? false;
    const selectSaved = options?.selectSaved !== false;
    if (requireAllFields) {
      if (!validateActiveLetterFields()) return;
    } else if (!validateMinimalLetterFields()) {
      return;
    }

    setIsSaving(true);
    try {
      // Auto-save manual addresses to Address Master (so they appear in dropdown next time).
      // This is intentionally done only on "Save Letter" to avoid creating rows on every edit.
      if (!addressSelections.school) {
        const schoolAddressText =
          (formTab === 'fees'
            ? feesFields.schoolAddress
            : formTab === 'school-admission'
              ? schoolAdmissionFields.schoolAddress
              : formTab === 'college-admission'
                ? collegeAdmissionFields.collegeAddress
              : formTab === 'school-transfer'
                ? schoolTransferFields.schoolAddress
                : formTab === 'medical-assistance'
                  ? medicalAssistanceFields.hospitalAddress
                  : '') ?? '';
        const schoolNameValue =
          (formTab === 'fees'
            ? feesFields.schoolName
            : formTab === 'school-admission'
              ? schoolAdmissionFields.schoolName
              : formTab === 'college-admission'
                ? collegeAdmissionFields.collegeName
                : formTab === 'school-transfer'
                  ? schoolTransferFields.schoolName
                  : formTab === 'medical-assistance'
                    ? medicalAssistanceFields.hospitalName
                    : '') ?? '';

        if (schoolAddressText.trim() && schoolNameValue.trim()) {
          const created = await createAddressMasterFromManualEntry({
            addressType: addressTypeForField('school'),
            name: schoolNameValue,
            parts: manualAddressParts.school,
          });
          if (created?.id) {
            setAddresses((prev) =>
              prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
            );
            setAddressSelections((prev) => ({ ...prev, school: created.id }));
          }
        }
      }

      // The beneficiary's (applicant's) address is intentionally not auto-saved
      // to Address Master or translated during letter generation.

      if (!addressSelections.rationOffice && isRationLetterType(formTab)) {
        const rationOfficeText = rationFields.rationOfficeAddress ?? '';
        if (rationOfficeText.trim()) {
          const created = await createAddressMasterFromManualEntry({
            addressType: addressTypeForField('rationOffice'),
            name: deriveAddressMasterName(rationOfficeText, 'Ration Office'),
            parts: manualAddressParts.rationOffice,
          });
          if (created?.id) {
            setAddresses((prev) =>
              prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
            );
            setAddressSelections((prev) => ({ ...prev, rationOffice: created.id }));
          }
        }
      }

      if (formTab === 'ration-transfer') {
        if (!addressSelections.fromRationOffice) {
          const fromText = rationFields.fromRationOffice ?? '';
          if (fromText.trim() && hasAddressContent(manualAddressParts.fromRationOffice)) {
            const created = await createAddressMasterFromManualEntry({
              addressType: addressTypeForField('fromRationOffice'),
              name: deriveAddressMasterName(fromText, 'Ration Office'),
              parts: manualAddressParts.fromRationOffice,
            });
            if (created?.id) {
              setAddresses((prev) =>
                prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
              );
              setAddressSelections((prev) => ({ ...prev, fromRationOffice: created.id }));
            }
          }
        }

        if (!addressSelections.toRationOffice) {
          const toText = rationFields.toRationOffice ?? '';
          if (toText.trim() && hasAddressContent(manualAddressParts.toRationOffice)) {
            const created = await createAddressMasterFromManualEntry({
              addressType: addressTypeForField('toRationOffice'),
              name: deriveAddressMasterName(toText, 'Ration Office'),
              parts: manualAddressParts.toRationOffice,
            });
            if (created?.id) {
              setAddresses((prev) =>
                prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
              );
              setAddressSelections((prev) => ({ ...prev, toRationOffice: created.id }));
            }
          }
        }
      }

      if (!birthOfficeId && formTab === 'qr-birth-certificate') {
        const officeText = birthCertificateFields.officeAddress ?? '';
        if (officeText.trim() && hasAddressContent(birthOfficeParts)) {
          const created = await createAddressMasterFromManualEntry({
            addressType: addressTypeForField('office'),
            name:
              birthCertificateFields.officeName.trim() ||
              deriveAddressMasterName(officeText, 'Office'),
            parts: birthOfficeParts,
          });
          if (created?.id) {
            setAddresses((prev) =>
              prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
            );
            setBirthOfficeId(created.id);
          }
        }
      }

      if (
        !addressSelections.office &&
        (formTab === 'income' ||
          formTab === 'domicile' ||
          formTab === 'sanjay-gandhi-niradhar')
      ) {
        const officeText =
          (formTab === 'income'
            ? incomeFields.officeAddress
            : formTab === 'domicile'
              ? domicileFields.officeAddress
              : sanjayGandhiNiradharFields.officeAddress) ?? '';
        if (officeText.trim()) {
          const created = await createAddressMasterFromManualEntry({
            addressType: addressTypeForField('office'),
            name:
              (formTab === 'sanjay-gandhi-niradhar'
                ? sanjayGandhiNiradharFields.officeName.trim()
                : '') || deriveAddressMasterName(officeText, 'Office Address'),
            parts: manualAddressParts.office,
          });
          if (created?.id) {
            setAddresses((prev) =>
              prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
            );
            setAddressSelections((prev) => ({ ...prev, office: created.id }));
          }
        }
      }

      if (!addressSelections.to && formTab === 'ward') {
        const toText = wardFields.to ?? '';
        if (toText.trim()) {
          const created = await createAddressMasterFromManualEntry({
            addressType: addressTypeForField('to'),
            name: wardFields.toName.trim() || deriveAddressMasterName(toText, 'Ward Officer'),
            parts: manualAddressParts.to,
          });
          if (created?.id) {
            setAddresses((prev) =>
              prev.some((a) => a.id === created.id) ? prev : [created, ...prev],
            );
            setAddressSelections((prev) => ({ ...prev, to: created.id }));
          }
        }
      }

      return await persistLetterDraftRef.current({ selectSaved });
    } catch (error) {
      console.error('Failed to save letter', error);
      toast.error(t('letterGeneration.savedLetters.saveError'));
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Save changes to a letter that is already issued: update the letter, replace
   * its stored PDF, and bring the outward register entry in line.
   */
  const handleSaveIssuedLetter = async () => {
    const original = editingSavedLetter;
    if (!original) return;
    if (clientOnly ? !validateActiveLetterFields() : !validateMinimalLetterFields()) {
      return;
    }

    setIsSavingIssuedEdit(true);
    const toastId = toast({
      type: 'loading',
      description: t('letterGeneration.savedLetters.savingChanges'),
      duration: Number.POSITIVE_INFINITY,
    });
    try {
      const edited: SavedLetterRow = {
        ...original,
        letterMasterId: activeLetterMaster?.id ?? original.letterMasterId,
        letterType: activeTab as LetterType,
        letterLocale,
        title: activeTitle,
        fields: activeFields,
        renderedHtml: activeBody,
        paperSize: activePaperSize,
      };
      // Build the PDF first: if it cannot be made, nothing has changed yet.
      const blob = await generateLetterPdfBlob(edited);

      const res = await fetch(`/api/letters/${encodeURIComponent(original.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          editSubmitted: true,
          letterType: edited.letterType,
          letterLocale: edited.letterLocale,
          letterMasterId: edited.letterMasterId,
          title: edited.title,
          fields: edited.fields,
          renderedHtml: edited.renderedHtml,
          paperSize: edited.paperSize,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.letter) {
        throw new Error(json?.error || 'Failed to save letter');
      }
      const saved = json.letter as SavedLetterRow;
      setSavedLetters((prev) =>
        prev.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)),
      );
      await uploadLetterPdfToStorage(saved, blob);

      // Send only what this edit changed, so details typed directly in the
      // register are kept.
      const before = deriveOutwardDetails(editBaselineRef.current ?? original);
      const after = deriveOutwardDetails(saved);
      const formData = new FormData();
      formData.append(
        'file',
        new File([blob], resolveLetterPdfFileName(saved), {
          type: 'application/pdf',
        }),
      );
      for (const key of ['date', 'fromTo', 'subject', 'cc'] as const) {
        if (after[key] === before[key]) continue;
        if (!after[key] && key !== 'cc') continue;
        formData.append(key, after[key]);
      }
      const outwardRes = await fetch(
        `/api/letters/${encodeURIComponent(saved.id)}/outward`,
        { method: 'POST', body: formData },
      );
      const outwardJson = await outwardRes.json().catch(() => ({}));
      if (!outwardRes.ok) {
        throw new Error(outwardJson?.error || 'Failed to update outward register');
      }

      clearLetterForm();
      setPreviewFullscreen(false);
      setSelectedSavedLetterId(saved.id);
      toast(
        {
          type: 'success',
          description: outwardJson?.registered
            ? t('letterGeneration.savedLetters.changesSavedOutward')
            : t('letterGeneration.savedLetters.changesSaved'),
          duration: 4000,
        },
        toastId,
      );
    } catch (error) {
      // The form stays open, so saving again finishes any step that failed.
      console.error('Failed to save changes to issued letter', error);
      toast(
        {
          type: 'error',
          description: t('letterGeneration.savedLetters.changesSaveError'),
          duration: 6000,
        },
        toastId,
      );
    } finally {
      setIsSavingIssuedEdit(false);
    }
  };

  const handleSaveDraft = async () => {
    const saved = await handleSaveLetter();
    if (!saved) return;
    toast.success(t('letterGeneration.savedLetters.draftSaved'));
  };

  const handleSendForVerification = async () => {
    draftEpochRef.current += 1;
    setIsSendingForVerification(true);
    try {
      const saved = await handleSaveLetter();
      if (!saved) return;
      const res = await fetch(
        `/api/letters/${encodeURIComponent(saved.id)}/verification`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'send_for_verification' }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send letter for verification');
      }
      const verified = (json?.letter ?? saved) as SavedLetterRow;
      toast.success(t('letterGeneration.savedLetters.verificationSuccess'));
      await refreshSavedLetters();
      // Persist PDF for admin review only — do not register outward.
      if (verified.renderedHtml || saved.renderedHtml) {
        await persistLetterPdf({
          ...saved,
          ...verified,
          renderedHtml: verified.renderedHtml || saved.renderedHtml,
        });
      }
      clearLetterForm();
    } catch (error) {
      console.error('Failed to send letter for verification', error);
      toast.error(t('letterGeneration.savedLetters.verificationError'));
    } finally {
      setIsSendingForVerification(false);
    }
  };

  const markLetterSubmitted = async (letterId: string) => {
    const res = await fetch(
      `/api/letters/${encodeURIComponent(letterId)}/verification`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'submit' }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.error || 'Failed to submit letter');
    }
    return (json?.letter ?? null) as SavedLetterRow | null;
  };

  const handleSubmitLetter = async () => {
    draftEpochRef.current += 1;
    setIsSubmitting(true);
    const toastId = toast({
      type: 'loading',
      description: t('letterGeneration.savedLetters.submitting'),
      duration: Number.POSITIVE_INFINITY,
    });
    try {
      const saved = await handleSaveLetter({ selectSaved: false });
      if (!saved) {
        toast.dismiss(toastId);
        return;
      }
      await markLetterSubmitted(saved.id);
      await refreshSavedLetters();
      if (saved.renderedHtml) {
        await persistLetterPdf(saved, { registerOutward: true });
      }
      clearLetterForm();
      setPreviewFullscreen(false);
      setSelectedSavedLetterId(saved.id);
      toast(
        {
          type: 'success',
          description: t('letterGeneration.savedLetters.submitSuccess'),
          duration: 4000,
        },
        toastId,
      );
    } catch (error) {
      console.error('Failed to submit letter', error);
      toast(
        {
          type: 'error',
          description: t('letterGeneration.savedLetters.submitError'),
          duration: 4000,
        },
        toastId,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApproveLetter = async (letter: SavedLetterRow) => {
    setApprovingLetterId(letter.id);
    try {
      const res = await fetch(
        `/api/letters/${encodeURIComponent(letter.id)}/verification`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'approve' }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to approve letter');
      }
      if (editingLetterId === letter.id) {
        setEditingLetterId(null);
      }
      toast.success(t('letterGeneration.savedLetters.approveSuccess'));
      await refreshSavedLetters();
    } catch (error) {
      console.error('Failed to approve letter', error);
      toast.error(t('letterGeneration.savedLetters.approveError'));
    } finally {
      setApprovingLetterId(null);
    }
  };

  const handleSendSavedDraftForVerification = async (letter: SavedLetterRow) => {
    if (letterWorkflowStatus(letter.status) !== 'draft') return;
    setVerifyingLetterId(letter.id);
    try {
      const res = await fetch(
        `/api/letters/${encodeURIComponent(letter.id)}/verification`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'send_for_verification' }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send letter for verification');
      }
      const verified = (json?.letter ?? letter) as SavedLetterRow;
      const wasEditing = editingLetterId === letter.id;
      setSelectedSavedLetterId(null);
      toast.success(t('letterGeneration.savedLetters.verificationSuccess'));
      await refreshSavedLetters();
      if (verified.renderedHtml || letter.renderedHtml) {
        await persistLetterPdf({
          ...letter,
          ...verified,
          renderedHtml: verified.renderedHtml || letter.renderedHtml,
        });
      }
      if (wasEditing) {
        clearLetterForm();
      }
    } catch (error) {
      console.error('Failed to send letter for verification', error);
      toast.error(t('letterGeneration.savedLetters.verificationError'));
    } finally {
      setVerifyingLetterId(null);
    }
  };

  const handleSubmitSavedDraft = async (letter: SavedLetterRow) => {
    if (letterIsSubmitted(letter.status)) return;
    const reopenPreviewOnError = selectedSavedLetterId === letter.id;
    setSubmittingLetterId(letter.id);
    setSelectedSavedLetterId(null);
    setPreviewFullscreen(false);
    const toastId = toast({
      type: 'loading',
      description: t('letterGeneration.savedLetters.submitting'),
      duration: Number.POSITIVE_INFINITY,
    });
    try {
      const wasEditingSubmitted = editingLetterId === letter.id;
      await markLetterSubmitted(letter.id);
      if (letter.renderedHtml) {
        await persistLetterPdf(letter, { registerOutward: true });
      }
      if (wasEditingSubmitted) {
        clearLetterForm();
      }
      await refreshSavedLetters();
      setPreviewFullscreen(false);
      setSelectedSavedLetterId(letter.id);
      toast(
        {
          type: 'success',
          description: t('letterGeneration.savedLetters.submitSuccess'),
          duration: 4000,
        },
        toastId,
      );
    } catch (error) {
      console.error('Failed to submit letter', error);
      if (reopenPreviewOnError) {
        setSelectedSavedLetterId(letter.id);
      }
      toast(
        {
          type: 'error',
          description: t('letterGeneration.savedLetters.submitError'),
          duration: 4000,
        },
        toastId,
      );
    } finally {
      setSubmittingLetterId(null);
    }
  };

  /** Match saved address text to its master, or split it into manual fields. */
  const restoreAddressControls = (
    saved: Record<string, unknown>,
    editLocale: LetterLocale,
  ) => {
    const text = (...keys: string[]) => {
      for (const key of keys) {
        const value = saved[key];
        if (typeof value === 'string' && value.trim()) return value;
      }
      return '';
    };
    const multiline = (row: AddressMasterRow) =>
      formatAddressMasterMultiline(row, editLocale);
    const recipient = (row: AddressMasterRow) =>
      formatRationOfficeWithAddress(row, editLocale, true);
    const inline = (row: AddressMasterRow) =>
      formatRationOfficeWithAddress(row, editLocale);
    const controls: Record<
      ManualAddressKey,
      {
        value: string;
        type: AddressMasterRow['addressType'] | null;
        format: (row: AddressMasterRow) => string;
        name?: string;
      }
    > = {
      school: {
        value: text('schoolAddress', 'collegeAddress', 'hospitalAddress'),
        type: addressTypeForField('school'),
        format: multiline,
        name: text('schoolName', 'collegeName', 'hospitalName'),
      },
      // Typed directly; never picked from the address master.
      applicant: { value: text('address'), type: null, format: multiline },
      rationOffice: {
        value: text('rationOfficeAddress'),
        type: addressTypeForField('rationOffice'),
        format: recipient,
      },
      office: {
        value: text('officeAddress'),
        type: addressTypeForField('office'),
        format: multiline,
        name: text('officeName'),
      },
      to: {
        value: text('to'),
        type: addressTypeForField('to'),
        format: recipient,
      },
      fromRationOffice: {
        value: text('fromRationOffice'),
        type: addressTypeForField('fromRationOffice'),
        format: inline,
      },
      toRationOffice: {
        value: text('toRationOffice'),
        type: addressTypeForField('toRationOffice'),
        format: inline,
      },
    };

    const selections = {} as AddressSelectionState;
    const parts = {} as ManualAddressParts;
    const names = { rationOffice: '', fromRationOffice: '', toRationOffice: '' };
    for (const key of Object.keys(controls) as ManualAddressKey[]) {
      const control = controls[key];
      const value = control.value.trim();
      const master =
        value && control.type
          ? addresses.find(
              (row) =>
                row.isActive &&
                row.addressType === control.type &&
                control.format(row).trim() === value &&
                (!control.name ||
                  getAddressMasterName(row, editLocale).trim() ===
                    control.name.trim()),
            )
          : undefined;
      const restored = restoreLetterAddress(value, editLocale);
      selections[key] = master?.id ?? null;
      parts[key] = master ? addressRowToParts(master) : restored.parts;
      if (key in names) {
        names[key as keyof typeof names] = master
          ? getAddressMasterName(master, editLocale)
          : restored.name;
      }
    }
    addressSelectionsRef.current = selections;
    setAddressSelections(selections);
    setManualAddressParts(parts);
    rationOfficeNamesRef.current = names;
    setRationOfficeNames(names);
    setBirthOfficeId(selections.office);
    setBirthOfficeParts(parts.office);
    setAddressPincodeErrors({});
    setBirthOfficePincodeError(undefined);
  };

  const handleEditLetter = (
    letter: SavedLetterRow,
    options?: { silent?: boolean },
  ) => {
    const saved =
      letter.fields && typeof letter.fields === 'object'
        ? (letter.fields as Record<string, unknown>)
        : {};
    const editLocale: LetterLocale =
      letterIsSubmitted(letter.status) && letter.letterLocale === 'en'
        ? 'en'
        : letterLocaleForType(letter.letterType, letter.letterLocale);
    if (editLocale !== letterLocale) {
      skipNextLocaleSyncRef.current = true;
      setLetterLocale(editLocale);
    }
    draftEpochRef.current += 1;
    referenceNumberAutoRef.current = false;
    editBaselineRef.current = letter;
    editingPaperSizeRef.current = resolveSavedLetterPaperSize(letter);
    // Late defaults and name transliterations must not land on a saved letter.
    defaultWardToAppliedRef.current = true;
    defaultOfficeAppliedRef.current = true;
    defaultRationOfficeAppliedRef.current = true;
    for (const key of Object.keys(nameTranslateReqIdRef.current)) {
      bumpNameTranslateReqId(key);
    }
    restoreAddressControls(saved, editLocale);
    editingLetterIdRef.current = letter.id;
    setEditingLetterId(letter.id);
    setActiveTab(letter.letterType);
    setLetterTypeReady(true);
    setPaperSizeDraft(resolveSavedLetterPaperSize(letter));
    setTypography(readLetterTypography(letter.renderedHtml));
    setSelectedLetterMasterId(letter.letterMasterId);
    setIsGeneratorCollapsed(false);
    setFieldErrors({});

    const formBase = resolveLetterFormBase(letter.letterType);
    if (formBase === 'general') {
      const merged = mergeSavedLetterFields(generalDefaults(editLocale), saved);
      setGeneralFields(merged);
      setSecondaryToOpen(generalSecondaryHasContent(merged));
      setCopyToOpen(
        generalCopyHasContent(merged) ||
          parseGeneralLetterCcRecipients(merged.ccRecipients).length > 0,
      );
      setAdditionalCcAddressIds({});
      setGeneralToAddressId(null);
      setGeneralToAddressIdSecondary(null);
      setGeneralCopyToAddressId(null);
      const rows = String(merged.paragraphs ?? '')
        .split('\n')
        .map((row) => row.trim())
        .filter(Boolean);
      setParagraphRows(rows.length > 0 ? rows : ['']);
    } else if (formBase === 'fees') {
      setFeesFields(mergeSavedLetterFields(feesDefaults(editLocale), saved));
    } else if (formBase === 'school-admission') {
      setSchoolAdmissionFields(
        mergeSavedLetterFields(schoolAdmissionDefaults(editLocale), saved),
      );
    } else if (formBase === 'college-admission') {
      setCollegeAdmissionFields(
        mergeSavedLetterFields(collegeAdmissionDefaults(editLocale), saved),
      );
    } else if (formBase === 'school-transfer') {
      setSchoolTransferFields(
        mergeSavedLetterFields(schoolTransferDefaults(editLocale), saved),
      );
    } else if (formBase === 'income') {
      setIncomeFields(mergeSavedLetterFields(incomeDefaults(editLocale), saved));
    } else if (formBase === 'domicile' || formBase === 'identity') {
      setDomicileFields(mergeSavedLetterFields(domicileDefaults(editLocale), saved));
    } else if (formBase === 'qr-birth-certificate') {
      setBirthCertificateFields(
        mergeSavedLetterFields(birthCertificateDefaults(editLocale), saved),
      );
    } else if (formBase === 'medical-assistance') {
      setMedicalAssistanceFields(
        mergeSavedLetterFields(medicalAssistanceDefaults(editLocale), saved),
      );
    } else if (formBase === 'sanjay-gandhi-niradhar') {
      setSanjayGandhiNiradharFields(
        mergeSavedLetterFields(sanjayGandhiNiradharDefaults(editLocale), saved),
      );
    } else if (formBase === 'ward') {
      setWardFields(
        mergeSavedLetterFields(
          wardDefaults(
            editLocale,
            resolveWardIssueForLetterContext(letter.letterType, service?.serviceName),
          ),
          saved,
        ),
      );
    } else if (isRationLetterType(formBase)) {
      const merged = mergeSavedLetterFields(rationDefaults(editLocale), saved);
      setRationFields(merged);
      setFamilyMemberRows(parseFamilyMemberRows(merged.familyMembers ?? ''));
    } else {
      const merged = mergeSavedLetterFields(generalDefaults(editLocale), saved);
      setGeneralFields(merged);
      setSecondaryToOpen(generalSecondaryHasContent(merged));
      setCopyToOpen(
        generalCopyHasContent(merged) ||
          parseGeneralLetterCcRecipients(merged.ccRecipients).length > 0,
      );
      setAdditionalCcAddressIds({});
      setGeneralToAddressId(null);
      setGeneralToAddressIdSecondary(null);
      setGeneralCopyToAddressId(null);
    }

    const known = new Set(
      Object.keys(
        getFieldsForLetterType(letter.letterType, {
          generalFields: generalDefaults(editLocale),
          feesFields: feesDefaults(editLocale),
          schoolAdmissionFields: schoolAdmissionDefaults(editLocale),
          collegeAdmissionFields: collegeAdmissionDefaults(editLocale),
          schoolTransferFields: schoolTransferDefaults(editLocale),
          rationFields: rationDefaults(editLocale),
          incomeFields: incomeDefaults(editLocale),
          domicileFields: domicileDefaults(editLocale),
          birthCertificateFields: birthCertificateDefaults(editLocale),
          medicalAssistanceFields: medicalAssistanceDefaults(editLocale),
          sanjayGandhiNiradharFields: sanjayGandhiNiradharDefaults(editLocale),
          wardFields: wardDefaults(
            editLocale,
            resolveWardIssueForLetterContext(letter.letterType, service?.serviceName),
          ),
        }),
      ),
    );
    const custom: Record<string, string> = {};
    for (const [key, value] of Object.entries(saved)) {
      if (!known.has(key) && typeof value === 'string') custom[key] = value;
    }
    setCustomPlaceholderValues(custom);
    setSelectedSavedLetterId(null);
    if (!options?.silent) {
      toast.success(t('letterGeneration.savedLetters.loaded'));
      document.getElementById('letter-generator-header')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const draftAutoOpenedRef = useRef(false);
  useEffect(() => {
    if (
      !initialLetterId ||
      !savedLettersFetched ||
      !referenceDataReady ||
      draftAutoOpenedRef.current
    ) {
      return;
    }
    draftAutoOpenedRef.current = true;
    const open = (letter: SavedLetterRow) => {
      if (!letterIsSubmitted(letter.status) || initialEditLetter) {
        handleEditLetter(letter, { silent: true });
      } else {
        setSelectedSavedLetterId(letter.id);
      }
    };
    const listed = savedLetters.find((row) => row.id === initialLetterId);
    if (listed) {
      open(listed);
      return;
    }
    // Older than the letters in the list.
    void (async () => {
      try {
        const res = await fetch(
          `/api/letters/${encodeURIComponent(initialLetterId)}`,
        );
        const json = await res.json();
        if (!res.ok || !json?.letter) {
          throw new Error(json?.error || 'Failed to fetch letter');
        }
        const letter = json.letter as SavedLetterRow;
        setSavedLetters((prev) =>
          prev.some((row) => row.id === letter.id) ? prev : [...prev, letter],
        );
        open(letter);
      } catch (error) {
        console.error('Failed to open linked letter', error);
        toast.error(t('letterGeneration.savedLetters.fetchError'));
      }
    })();
    // Open a linked letter once, after the first list load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedLettersFetched, referenceDataReady, savedLetters, initialLetterId]);

  const handleRegenerateSavedLetter = async (letter: SavedLetterRow) => {
    setRegeneratingLetterId(letter.id);
    try {
      const res = await fetch(
        `/api/letters/${encodeURIComponent(letter.id)}/regenerate`,
        { method: 'POST' },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to regenerate letter');
      toast.success(t('letterGeneration.savedLetters.regenerateSuccess'));
      const updated = json.letter as SavedLetterRow;
      setSavedLetters((prev) =>
        prev.map((item) => (item.id === letter.id ? { ...item, ...updated } : item)),
      );
      if (updated?.id && updated.renderedHtml) {
        void persistLetterPdf(updated);
      }
    } catch (error) {
      console.error('Failed to regenerate letter', error);
      toast.error(t('letterGeneration.savedLetters.regenerateError'));
    } finally {
      setRegeneratingLetterId(null);
    }
  };

  const handleDeleteSavedLetter = (id: string) => {
    setLetterToDelete(id);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteSavedLetter = async () => {
    if (!letterToDelete) return;
    const id = letterToDelete;
    try {
      const res = await fetch(`/api/letters/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to delete letter');
      toast.success(t('letterGeneration.savedLetters.deleteSuccess'));
      const deletedWasOpen = editingLetterIdRef.current === id;
      setSavedLetters((prev) => prev.filter((l) => l.id !== id));
      setSelectedSavedLetterId((prev) => (prev === id ? null : prev));
      setEditingLetterId((prev) => (prev === id ? null : prev));
      if (deletedWasOpen) {
        editingLetterIdRef.current = null;
        referenceNumberAutoRef.current = true;
      }
      if (deletedWasOpen || referenceNumberAutoRef.current) {
        void refreshReferenceSequence(activeReferencePrefix, { force: true });
      }
    } catch (error) {
      console.error('Failed to delete letter', error);
      toast.error(t('letterGeneration.savedLetters.deleteError'));
    } finally {
      setLetterToDelete(null);
      setDeleteDialogOpen(false);
    }
  };

  const clearLetterForm = (options?: { announce?: boolean }) => {
    setFeesFields(feesDefaults(letterLocale));
    const nextGeneral = generalDefaults(letterLocale);
    if (govFollowUpPrefill) {
      const toName = govFollowUpPrefill.toName.trim();
      const toAddress = govFollowUpPrefill.toAddress.trim();
      setGeneralFields({
        ...nextGeneral,
        toName,
        toAddress,
        to: syncGeneralToBlock(toName, toAddress),
        subject: govFollowUpPrefill.subject,
      });
    } else {
      setGeneralFields(nextGeneral);
    }
    setSchoolAdmissionFields(schoolAdmissionDefaults(letterLocale));
    setCollegeAdmissionFields(collegeAdmissionDefaults(letterLocale));
    setSchoolTransferFields(schoolTransferDefaults(letterLocale));
    setRationFields(rationDefaults(letterLocale));
    setIncomeFields(incomeDefaults(letterLocale));
    setDomicileFields(domicileDefaults(letterLocale));
    setBirthCertificateFields(birthCertificateDefaults(letterLocale));
    setBirthOfficeId(null);
    setBirthOfficeParts(createEmptyAddressParts());
    setBirthOfficePincodeError(undefined);
    setMedicalAssistanceFields(medicalAssistanceDefaults(letterLocale));
    setSanjayGandhiNiradharFields(sanjayGandhiNiradharDefaults(letterLocale));
    const nextWard = wardDefaults(
      letterLocale,
      resolveWardIssueForLetterContext(activeTab, service?.serviceName),
    );
    if (govFollowUpPrefill) {
      const toName = govFollowUpPrefill.toName.trim();
      const toAddress = govFollowUpPrefill.toAddress.trim();
      setWardFields({
        ...nextWard,
        toName: toName || nextWard.toName,
        to: toAddress
          ? combineNameAndAddress(
              toName,
              addressNewlinesToHtmlBreaks(toAddress),
              ',<br>',
              { boldName: true },
            )
          : nextWard.to,
        location: govFollowUpPrefill.locationName?.trim() || nextWard.location,
      });
    } else {
      setWardFields(nextWard);
    }
    setCustomPlaceholderValues(
      Object.fromEntries(customPlaceholders.map((key) => [key, ''])),
    );
    setParagraphRows(['']);
    setFamilyMemberRows([emptyFamilyMemberRow()]);
    setAddressSelections({
      school: null,
      applicant: null,
      rationOffice: null,
      office: null,
      to: null,
      fromRationOffice: null,
      toRationOffice: null,
    });
    setGeneralToAddressId(null);
    setGeneralToAddressIdSecondary(null);
    setSecondaryToOpen(false);
    setGeneralCopyToAddressId(null);
    setCopyToOpen(false);
    setAdditionalCcAddressIds({});
    setManualAddressParts({
      school: createEmptyAddressParts(),
      applicant: createEmptyAddressParts(),
      rationOffice: createEmptyAddressParts(),
      office: createEmptyAddressParts(),
      to: createEmptyAddressParts(),
      fromRationOffice: createEmptyAddressParts(),
      toRationOffice: createEmptyAddressParts(),
    });
    setAddressPincodeErrors({});
    setRationOfficeNames({
      rationOffice: '',
      fromRationOffice: '',
      toRationOffice: '',
    });
    setFieldErrors({});
    setTypography(DEFAULT_LETTER_TYPOGRAPHY);
    draftEpochRef.current += 1;
    if (editingLetterIdRef.current) {
      editBaselineRef.current = null;
      editingPaperSizeRef.current = null;
      setPaperSizeDraft(templatePaperSize);
    }
    editingLetterIdRef.current = null;
    setEditingLetterId(null);
    setSelectedSavedLetterId(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('letterId')) {
        url.searchParams.delete('letterId');
        url.searchParams.delete('edit');
        window.history.replaceState(window.history.state, '', url.toString());
      }
    }
    referenceNumberAutoRef.current = true;
    void refreshReferenceSequence(defaultReferencePrefix(letterLocale), {
      force: true,
    });
    const preferredRationOffice = findDefaultRationOfficeAddress(addresses, activeLetterDate);
    if (preferredRationOffice) {
      handleRationOfficeAddressSelect(preferredRationOffice.id);
    }
    const preferredOffice = findDefaultOfficeAddress(addresses, activeLetterDate);
    if (preferredOffice) {
      handleOfficeAddressSelect(preferredOffice.id);
    }
    defaultWardToAppliedRef.current = false;
    if (govFollowUpPrefill?.toName.trim()) {
      // Keep matter recipient; don't overwrite with address-master default.
      defaultWardToAppliedRef.current = true;
    } else {
      const clearedWardIssue = resolveWardIssueForLetterContext(
        activeTab,
        service?.serviceName,
      );
      const preferredWardTo = findWardOfficerAddress(
        addresses,
        clearedWardIssue,
        activeLetterDate,
      );
      if (preferredWardTo) {
        defaultWardToAppliedRef.current = true;
        handleWardToAddressSelect(preferredWardTo.id);
      }
    }
    if (options?.announce) {
      toast.success(t('letterGeneration.clearAllSuccess'));
    }
  };

  const confirmClearAll = () => {
    clearLetterForm({ announce: true });
    setClearAllDialogOpen(false);
  };

  const executePrintSavedLetter = async (letter: SavedLetterRow) => {
    setPrintingLetterId(letter.id);
    try {
      // Print via PDF so Chrome cannot stamp URL/date headers (HTML @page cannot suppress them).
      const blob = await generateLetterPdfBlob(letter);
      // Stop loader as soon as the print dialog can open — cancel does not always fire afterprint.
      setPrintingLetterId(null);
      await printPdfBlob(blob);

      // Draft letters are not stored, so there is no saved letter to mark printed.
      if (letter.id === 'draft-letter') return;

      // Best-effort: record print so reprints can be detected.
      try {
        const res = await fetch(
          `/api/letters/${encodeURIComponent(letter.id)}/print`,
          { method: 'POST' },
        );
        if (res.ok) {
          const json = (await res.json()) as { letter?: SavedLetterRow };
          if (json.letter) {
            setSavedLetters((prev) =>
              prev.map((row) =>
                row.id === letter.id
                  ? {
                      ...row,
                      printedAt:
                        json.letter?.printedAt ?? new Date().toISOString(),
                    }
                  : row,
              ),
            );
          }
        }
      } catch (markError) {
        console.error('Failed to mark letter as printed', markError);
      }
    } catch (error) {
      console.error('Saved letter print failed', error);
      toast.error(t('letterGeneration.printPopupBlocked'));
    } finally {
      setPrintingLetterId(null);
    }
  };

  const handlePrintSavedLetter = (letter: SavedLetterRow) => {
    letterPendingPrintRef.current = letter;
    setLetterPendingPrint(letter);
    setReprintDialogOpen(false);
    setReprintWarning('');
    setPrintPaperDialogOpen(false);

    const paperSize = resolveSavedLetterPaperSize(letter);
    const dims = LETTER_PAPER_DIMENSIONS_MM[paperSize];
    const paperInfo = t('letterGeneration.printPaperSize.description', {
      size: t(`letterGeneration.paperSize.options.${paperSize}`),
      widthMm: dims.widthMm,
      heightMm: dims.heightMm,
      marginMm: LETTER_PAPER_MARGIN_MM[paperSize],
    });
    setPrintPaperSizeInfo(paperInfo);

    // Already printed → one dialog with reprint warning + paper size, then print.
    if (letter.printedAt) {
      setReprintWarning(
        `${t('letterGeneration.savedLetters.reprintConfirmDescription', {
          voterId: service?.voterId || '—',
          serviceName: service?.serviceName || '—',
          date: new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
          }).format(new Date(letter.printedAt)),
          referenceNos: letter.referenceNo || '—',
        })}\n\n${paperInfo}`,
      );
      setReprintDialogOpen(true);
      toast.info(t('letterGeneration.printDuplicateWarning'));
      return;
    }

    // First print → paper size info only.
    setPrintPaperDialogOpen(true);
  };

  const confirmPrintPaperSize = () => {
    const letter = letterPendingPrintRef.current ?? letterPendingPrint;
    setPrintPaperDialogOpen(false);
    setLetterPendingPrint(null);
    if (!letter) return;
    setSelectedSavedLetterId(null);
    window.setTimeout(() => {
      void executePrintSavedLetter(letter);
    }, 450);
  };

  const confirmReprintSavedLetter = () => {
    const letter = letterPendingPrintRef.current ?? letterPendingPrint;
    setReprintDialogOpen(false);
    setReprintWarning('');
    setLetterPendingPrint(null);
    if (!letter) return;
    setSelectedSavedLetterId(null);
    window.setTimeout(() => {
      void executePrintSavedLetter(letter);
    }, 450);
  };

  const triggerPdfDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSavedLetter = async (letter: SavedLetterRow) => {
    setDownloadingLetterId(letter.id);
    try {
      const pdfFileName = letterPdfDownloadFileName(
        letter.title,
        letter.referenceNo,
        wardIssueLabelFromLetterFields(
          letter.letterType,
          letter.fields,
          letter.letterLocale,
        ),
      );

      if (letter.pdfStoragePath) {
        const res = await fetch(
          `/api/letters/${encodeURIComponent(letter.id)}/pdf`,
        );
        if (res.ok) {
          const blob = await res.blob();
          triggerPdfDownload(blob, pdfFileName);
          toast.success(t('letterGeneration.pdfSuccess'));
          return;
        }
      }

      const blob = await generateLetterPdfBlob(letter);
      triggerPdfDownload(blob, pdfFileName);
      toast.success(t('letterGeneration.pdfSuccess'));
      void uploadLetterPdfToStorage(letter, blob).catch((error) => {
        console.error('Failed to store letter PDF after download', error);
      });
    } catch (error) {
      console.error('Saved letter PDF export failed', error);
      toast.error(t('letterGeneration.pdfError'));
    } finally {
      setDownloadingLetterId(null);
    }
  };

  const filteredSavedLetters = useMemo(() => {
    const referenceQuery = filterReference.trim().toLowerCase();
    return savedLetters.filter((letter) => {
      if (
        filterLetterType !== ALL_LETTER_TYPES &&
        !matchesSavedLetterTypeFilter(letter.letterType, filterLetterType)
      ) {
        return false;
      }
      if (
        referenceQuery &&
        !(letter.referenceNo ?? '').toLowerCase().includes(referenceQuery)
      ) {
        return false;
      }
      if (
        !isLetterWithinDateRange(letter.createdAt, filterStartDate, filterEndDate)
      ) {
        return false;
      }
      return true;
    });
  }, [
    savedLetters,
    filterLetterType,
    filterReference,
    filterStartDate,
    filterEndDate,
  ]);

  const hasActiveSavedLetterFilters =
    filterLetterType !== ALL_LETTER_TYPES ||
    filterReference.trim() !== '' ||
    filterStartDate !== '' ||
    filterEndDate !== '';

  useEffect(() => {
    if (
      selectedSavedLetterId &&
      !filteredSavedLetters.some((letter) => letter.id === selectedSavedLetterId)
    ) {
      setSelectedSavedLetterId(null);
    }
  }, [filteredSavedLetters, selectedSavedLetterId]);

  const selectedSavedLetter = useMemo(() => {
    if (!selectedSavedLetterId) return null;
    return filteredSavedLetters.find((l) => l.id === selectedSavedLetterId) ?? null;
  }, [filteredSavedLetters, selectedSavedLetterId]);

  const editingSavedLetter = useMemo(() => {
    if (!editingLetterId) return null;
    return savedLetters.find((letter) => letter.id === editingLetterId) ?? null;
  }, [editingLetterId, savedLetters]);

  const showComposerVerification =
    !editingSavedLetter ||
    letterWorkflowStatus(editingSavedLetter.status) === 'draft';
  const showComposerSubmit = !letterIsSubmitted(editingSavedLetter?.status);
  /** DO letters are listed only once registered, whatever refs this user can see. */
  const isInOutward = (letter: SavedLetterRow) =>
    clientOnly || outwardAddedReferenceNos.has(letter.referenceNo);
  /** The open letter is already issued, so saving must update the register too. */
  const editingIssuedLetter =
    editingSavedLetter &&
    (letterIsSubmitted(editingSavedLetter.status) || isInOutward(editingSavedLetter))
      ? editingSavedLetter
      : null;

  const renderSavedLetterActions = (
    letter: SavedLetterRow,
    layout: 'stack' | 'inline' = 'inline',
  ) => {
    const iconButtonClass = 'h-10 w-10 shrink-0';
    const verifyDisabled =
      verifyingLetterId === letter.id || submittingLetterId === letter.id;
    const submitDisabled =
      submittingLetterId === letter.id || verifyingLetterId === letter.id;

    return (
      <div
        className={cn(
          'flex flex-wrap gap-2',
          layout === 'stack' ? 'justify-start' : 'justify-end',
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className={iconButtonClass}
              onClick={() => handleEditLetter(letter)}
              aria-label={t('letterGeneration.savedLetters.actions.edit')}
            >
              <Pencil className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('letterGeneration.savedLetters.actions.edit')}
          </TooltipContent>
        </Tooltip>
        {letterWorkflowStatus(letter.status) === 'draft' ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className={iconButtonClass}
                  onClick={() =>
                    void handleSendSavedDraftForVerification(letter)
                  }
                  disabled={verifyDisabled}
                  aria-label={t(
                    'letterGeneration.savedLetters.sendForVerification',
                  )}
                >
                  {verifyingLetterId === letter.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-4" />
                  )}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {t('letterGeneration.savedLetters.sendForVerification')}
            </TooltipContent>
          </Tooltip>
        ) : null}
        {isAdmin &&
        letterWorkflowStatus(letter.status) === 'pending_verification' ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  type="button"
                  size="icon"
                  className={iconButtonClass}
                  onClick={() => void handleApproveLetter(letter)}
                  disabled={approvingLetterId === letter.id}
                  aria-label={t('letterGeneration.savedLetters.actions.approve')}
                >
                  {approvingLetterId === letter.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Check className="size-4" />
                  )}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {t('letterGeneration.savedLetters.actions.approve')}
            </TooltipContent>
          </Tooltip>
        ) : null}
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className={iconButtonClass}
                onClick={() => void handlePrintSavedLetter(letter)}
                disabled={printingLetterId === letter.id}
                aria-label={t('letterGeneration.savedLetters.actions.print')}
              >
                {printingLetterId === letter.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Printer className="size-4" />
                )}
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {t('letterGeneration.savedLetters.actions.print')}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className={iconButtonClass}
                onClick={() => void handleDownloadSavedLetter(letter)}
                disabled={downloadingLetterId === letter.id}
                aria-label={t('letterGeneration.savedLetters.actions.download')}
              >
                {downloadingLetterId === letter.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileDown className="size-4" />
                )}
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {t('letterGeneration.savedLetters.actions.download')}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className={iconButtonClass}
              onClick={() => setSelectedSavedLetterId(letter.id)}
              aria-label={t('letterGeneration.savedLetters.actions.preview')}
            >
              <Eye className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('letterGeneration.savedLetters.actions.preview')}
          </TooltipContent>
        </Tooltip>
        {isInOutward(letter) ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                size="icon"
                variant="outline"
                className={iconButtonClass}
              >
                <Link
                  href={buildOutwardEntryHref(letter)}
                  aria-label={t(
                    'letterGeneration.savedLetters.actions.goToOutward',
                  )}
                >
                  <ExternalLink className="size-4" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t('letterGeneration.savedLetters.actions.goToOutward')}
            </TooltipContent>
          </Tooltip>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className={iconButtonClass}
                  onClick={() => void handleAddLetterToOutward(letter)}
                  disabled={addingToOutwardLetterId === letter.id}
                  aria-label={t(
                    'letterGeneration.savedLetters.actions.addToOutward',
                  )}
                >
                  {addingToOutwardLetterId === letter.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {t('letterGeneration.savedLetters.actions.addToOutward')}
            </TooltipContent>
          </Tooltip>
        )}
        {/* A DO letter is followed up from its outward register entry. */}
        {clientOnly ? null : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                size="icon"
                variant="outline"
                className={iconButtonClass}
              >
                <Link
                  href={`/modules/gov-follow-up?new=1&letterId=${letter.id}`}
                  aria-label={t('govFollowUp.startFollowUp')}
                >
                  <PhoneCall className="size-4" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t('govFollowUp.startFollowUp')}</TooltipContent>
          </Tooltip>
        )}
        {!letterIsSubmitted(letter.status) ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="destructive"
                className={iconButtonClass}
                onClick={() => handleDeleteSavedLetter(letter.id)}
                aria-label={t('letterGeneration.savedLetters.actions.delete')}
              >
                <Trash2 className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t('letterGeneration.savedLetters.actions.delete')}
            </TooltipContent>
          </Tooltip>
        ) : null}
        {!letterIsSubmitted(letter.status) ? (
          <Button
            type="button"
            size="sm"
            className="h-10 w-auto"
            onClick={() => void handleSubmitSavedDraft(letter)}
            disabled={submitDisabled}
          >
            {submittingLetterId === letter.id ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Check className="mr-2 size-4" />
            )}
            {t('letterGeneration.savedLetters.actions.submit')}
          </Button>
        ) : null}
      </div>
    );
  };

  const renderCommonFields = <T extends CommonLetterFields>(
    fields: T,
    setFields: React.Dispatch<React.SetStateAction<T>>,
  ) => {
    // Beneficiary flow: document type is selectable only for general letters.
    // A saved letter keeps the reference it was given.
    const lockReference = lockFixedFields || Boolean(editingLetterId);
    const canSelectDocumentType =
      !editingLetterId && (!lockFixedFields || formTab === 'general');
    const sr = (n: number) => (clientOnly ? n : undefined);

    return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
        <FieldGroup
          label={lt('letterGeneration.fields.referencePrefix')}
          serialNo={sr(2)}
          required
          error={fieldErrors.referencePrefix}
        >
          {canSelectDocumentType ? (
            <Combobox
              value={
                coerceDocumentType(fields.referencePrefix) ??
                (fields.referencePrefix || defaultReferencePrefix())
              }
              onValueChange={(value) => {
                const nextPrefix = value as DocumentType;
                referenceNumberAutoRef.current = true;
                syncReferenceFields(nextPrefix, fields.referenceNo);
                if (fieldErrors.referencePrefix || fieldErrors.referenceNo) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    referencePrefix: undefined,
                    referenceNo: undefined,
                  }));
                }
              }}
              options={documentTypeComboboxOptions}
              placeholder={lt('letterGeneration.placeholders.referencePrefix')}
              aria-invalid={!!fieldErrors.referencePrefix}
              aria-required
            />
          ) : (
            <Input
              value={documentTypeLabel(
                coerceDocumentType(fields.referencePrefix) ??
                  fields.referencePrefix,
                letterLocale,
                documentTypes,
              )}
              readOnly
              disabled
              aria-required
            />
          )}
        </FieldGroup>
        <FieldGroup
          label={lt('letterGeneration.fields.referenceNo')}
          serialNo={sr(3)}
          required
          error={fieldErrors.referenceNo}
        >
          <ClearableInput
            value={fields.referenceNo}
            onChange={(e) => {
              if (lockReference) return;
              const nextNumber = formatReferenceNumberForLocale(
                e.target.value,
                letterLocale,
              );
              referenceNumberAutoRef.current = false;
              syncReferenceFields(fields.referencePrefix, nextNumber);
              if (fieldErrors.referenceNo) {
                setFieldErrors((prev) => ({ ...prev, referenceNo: undefined }));
              }
            }}
            onClear={() => {
              if (lockReference) return;
              referenceNumberAutoRef.current = false;
              syncReferenceFields(fields.referencePrefix, '');
              if (fieldErrors.referenceNo) {
                setFieldErrors((prev) => ({ ...prev, referenceNo: undefined }));
              }
            }}
            placeholder={lt('letterGeneration.placeholders.referenceNo')}
            required
            readOnly={lockReference}
            disabled={lockReference}
            inputMode="numeric"
            lang={letterLocale === 'mr' ? 'mr' : 'en'}
            aria-invalid={!!fieldErrors.referenceNo}
          />
        </FieldGroup>
        <FieldGroup
          label={lt('letterGeneration.fields.date')}
          serialNo={sr(4)}
          required
          error={fieldErrors.date}
        >
          {lockFixedFields ? (
            <Input value={fields.date} readOnly disabled aria-required />
          ) : (
            <LetterDatePicker
              locale={letterLocale}
              value={fields.date}
              onValueChange={(next) => {
                setFields({ ...fields, date: next });
                if (fieldErrors.date) {
                  setFieldErrors((prev) => ({ ...prev, date: undefined }));
                }
              }}
              placeholder={lt('letterGeneration.placeholders.date')}
            />
          )}
        </FieldGroup>
      </div>
    </>
    );
  };

  const renderHoistedCommonFieldsForClientOnly = () => {
    if (!clientOnly) return null;
    const bag = {
      generalFields,
      feesFields,
      schoolAdmissionFields,
      collegeAdmissionFields,
      schoolTransferFields,
      rationFields,
      incomeFields,
      domicileFields,
      birthCertificateFields,
      medicalAssistanceFields,
      sanjayGandhiNiradharFields,
      wardFields,
    };
    const base = resolveLetterFormBase(activeTab);
    switch (base) {
      case 'general':
        return renderCommonFields(generalFields, setGeneralFields);
      case 'fees':
        return renderCommonFields(feesFields, setFeesFields);
      case 'school-admission':
        return renderCommonFields(
          schoolAdmissionFields,
          setSchoolAdmissionFields,
        );
      case 'college-admission':
        return renderCommonFields(
          collegeAdmissionFields,
          setCollegeAdmissionFields,
        );
      case 'school-transfer':
        return renderCommonFields(
          schoolTransferFields,
          setSchoolTransferFields,
        );
      case 'income':
        return renderCommonFields(incomeFields, setIncomeFields);
      case 'domicile':
      case 'identity':
        return renderCommonFields(domicileFields, setDomicileFields);
      case 'qr-birth-certificate':
        return renderCommonFields(
          birthCertificateFields,
          setBirthCertificateFields,
        );
      case 'medical-assistance':
        return renderCommonFields(
          medicalAssistanceFields,
          setMedicalAssistanceFields,
        );
      case 'sanjay-gandhi-niradhar':
        return renderCommonFields(
          sanjayGandhiNiradharFields,
          setSanjayGandhiNiradharFields,
        );
      case 'ward':
        return renderCommonFields(wardFields, setWardFields);
      default:
        if (isRationLetterType(base)) {
          return renderCommonFields(rationFields, setRationFields);
        }
        return renderCommonFields(generalFields, setGeneralFields);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <ModulePageHeader
        title={
          standalone
            ? t('modules.draftLetters.label')
            : t('letterGeneration.title')
        }
        description={
          standalone
            ? t('modules.draftLetters.description')
            : t('letterGeneration.description')
        }
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button variant="outline" asChild className="h-10 w-full sm:w-auto">
          <Link
            href={
              beneficiaryServiceId
                ? `/modules/letter-generation/service-catalog?beneficiaryServiceId=${encodeURIComponent(beneficiaryServiceId)}`
                : '/modules/letter-generation/service-catalog'
            }
          >
            <ListTree className="mr-2 size-4 shrink-0" />
            {t('letterGeneration.serviceCatalogMaster.manageLink')}
          </Link>
        </Button>
        <Button variant="outline" asChild className="h-10 w-full sm:w-auto">
          <Link
            href={
              beneficiaryServiceId
                ? `/modules/letter-generation/document-types?beneficiaryServiceId=${encodeURIComponent(beneficiaryServiceId)}`
                : '/modules/letter-generation/document-types'
            }
          >
            <FileType className="mr-2 size-4 shrink-0" />
            {t('letterGeneration.documentTypesMaster.manageLink')}
          </Link>
        </Button>
        <Button variant="outline" asChild className="h-10 w-full sm:w-auto">
          <Link
            href={
              beneficiaryServiceId
                ? `/modules/letter-generation/addresses?beneficiaryServiceId=${encodeURIComponent(beneficiaryServiceId)}`
                : '/modules/letter-generation/addresses'
            }
          >
            <MapPin className="mr-2 size-4 shrink-0" />
            {t('letterGeneration.addresses.manageLink')}
          </Link>
        </Button>
        {isAdmin ? (
          <Button variant="outline" asChild className="h-10 w-full sm:w-auto">
            <Link
              href={
                beneficiaryServiceId
                  ? `/modules/letter-generation/templates?beneficiaryServiceId=${encodeURIComponent(beneficiaryServiceId)}&letterType=${encodeURIComponent(activeTab)}&letterLocale=${encodeURIComponent(letterLocale)}`
                  : `/modules/letter-generation/templates?letterType=${encodeURIComponent(activeTab)}&letterLocale=${encodeURIComponent(letterLocale)}`
              }
            >
              <FileCode2 className="mr-2 size-4 shrink-0" />
              {t('letterGeneration.templates.manageLink')}
            </Link>
          </Button>
        ) : null}
      </div>
      {govFollowUpMatterId && govFollowUpPrefill ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                <CardTitle className="text-base">
                  {t('letterGeneration.followUpInfo.title')}
                </CardTitle>
                <CardDescription>
                  {t('letterGeneration.followUpInfo.description')}
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-10 w-full shrink-0 sm:w-auto"
              >
                <Link
                  href={`/modules/gov-follow-up?matter=${encodeURIComponent(govFollowUpMatterId)}`}
                >
                  <ArrowLeft className="mr-2 size-4" />
                  {t('letterGeneration.backToFollowUp')}
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2 lg:grid-cols-3">
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('govFollowUp.fields.followUpNo')}
                </dt>
                <dd className="break-words text-sm font-medium">
                  {govFollowUpPrefill.followUpNo}
                </dd>
              </div>
              <div className="min-w-0 md:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('govFollowUp.fields.subject')}
                </dt>
                <dd className="break-words text-sm font-medium">
                  {govFollowUpPrefill.subject}
                </dd>
              </div>
              {govFollowUpPrefill.departmentName ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('govFollowUp.fields.department')}
                  </dt>
                  <dd className="text-sm font-medium">
                    {govFollowUpPrefill.departmentName}
                  </dd>
                </div>
              ) : null}
              {govFollowUpPrefill.pendingWith ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('govFollowUp.pendingWith')}
                  </dt>
                  <dd className="text-sm font-medium">
                    {govFollowUpPrefill.pendingWith}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      ) : null}

      {service ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                <CardTitle className="text-base">
                  {t('letterGeneration.serviceInfo.title')}
                </CardTitle>
                <CardDescription>
                  {t('letterGeneration.serviceInfo.description')}
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-10 w-full shrink-0 sm:w-auto"
              >
                <Link href="/modules/operator?tab=manage">
                  <ArrowLeft className="mr-2 size-4" />
                  {t('letterGeneration.backToBeneficiary')}
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2 lg:grid-cols-3">
              {prefillName ? (
                <div className="min-w-0">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('letterGeneration.serviceInfo.beneficiaryName')}
                  </dt>
                  <dd className="break-words text-sm font-medium">{prefillName}</dd>
                </div>
              ) : null}
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('letterGeneration.serviceInfo.serviceName')}
                </dt>
                <dd className="break-words text-sm font-medium">{service.serviceName}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('letterGeneration.serviceInfo.serviceType')}
                </dt>
                <dd className="text-sm font-medium">
                  {t(`letterGeneration.serviceInfo.types.${service.serviceType}`)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('letterGeneration.serviceInfo.token')}
                </dt>
                <dd className="break-words text-sm font-medium">{service.token}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('letterGeneration.serviceInfo.status')}
                </dt>
                <dd className="text-sm font-medium">
                  {t(`letterGeneration.serviceInfo.statuses.${service.status}`)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('letterGeneration.serviceInfo.priority')}
                </dt>
                <dd className="text-sm font-medium">
                  {t(`letterGeneration.serviceInfo.priorities.${service.priority}`)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('letterGeneration.serviceInfo.createdAt')}
                </dt>
                <dd className="text-sm font-medium">
                  {formatDisplayDateIST(service.createdAt)}
                </dd>
              </div>
              {service.description ? (
                <div className="min-w-0 md:col-span-2 lg:col-span-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('letterGeneration.serviceInfo.notes')}
                  </dt>
                  <dd className="break-words text-sm">{service.description}</dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          className="cursor-pointer select-none p-4 transition-colors hover:bg-muted/50 sm:p-6 rounded-t-lg"
          onClick={() => setIsGeneratorCollapsed((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsGeneratorCollapsed((v) => !v);
            }
          }}
          role="button"
          tabIndex={0}
          aria-expanded={!isGeneratorCollapsed}
          aria-controls="letter-generator-content"
          id="letter-generator-header"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-lg">{t('letterGeneration.title')}</CardTitle>
              <CardDescription className="break-words">
                {t('letterGeneration.formDescription')}
              </CardDescription>
            </div>
            {isGeneratorCollapsed ? (
              <ChevronDown className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
            ) : (
              <ChevronUp className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
            )}
          </div>
        </CardHeader>

        {isGeneratorCollapsed ? null : (
          <CardContent
            id="letter-generator-content"
            aria-labelledby="letter-generator-header"
            className="p-4 sm:p-6"
          >
            <Tabs
              value={formTab === 'identity' ? 'domicile' : formTab}
              onValueChange={(value) => {
                if (formTab === 'identity') return;
                setActiveTab(value);
              }}
            >
              {!letterTypeReady ? (
                <Card className="mb-6 border-amber-500/40 bg-amber-500/5">
                  <CardHeader className="p-4 sm:p-6">
                    <CardTitle className="text-base">
                      {t('letterGeneration.letterTypeLink.title')}
                    </CardTitle>
                    <CardDescription>
                      {t('letterGeneration.letterTypeLink.description', {
                        serviceName: service?.serviceName ?? '',
                      })}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2 p-4 pt-0 sm:flex-row sm:flex-wrap sm:p-6 sm:pt-0">
                    <Button variant="default" asChild className="h-10 w-full sm:w-auto">
                      <Link
                        href={(() => {
                          const params = new URLSearchParams();
                          if (beneficiaryServiceId) {
                            params.set(
                              'beneficiaryServiceId',
                              beneficiaryServiceId,
                            );
                          }
                          if (catalogServiceId) {
                            params.set('editId', catalogServiceId);
                          } else if (service?.serviceName) {
                            params.set('serviceName', service.serviceName);
                          }
                          const qs = params.toString();
                          return qs
                            ? `/modules/letter-generation/service-catalog?${qs}`
                            : '/modules/letter-generation/service-catalog';
                        })()}
                      >
                        <ListTree className="mr-2 size-4 shrink-0" />
                        {t('letterGeneration.letterTypeLink.linkService')}
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      className="h-10 w-full sm:w-auto"
                      onClick={() => {
                        setActiveTab('general');
                        setLetterTypeReady(true);
                      }}
                    >
                      {t('letterGeneration.letterTypeLink.useGeneral')}
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <>
              {clientOnly && activeTab === 'general' && !editingIssuedLetter ? (
                <AiDraftPanel
                  fields={pickDraftFields(generalFields)}
                  locale={letterLocale}
                  draftId={aiDraftId}
                  initialDraftId={initialDraftId}
                  onDraftIdChange={setAiDraftId}
                  onApply={applyAiDraft}
                />
              ) : null}
              {editingIssuedLetter ? (
                <div
                  className="mb-6 flex flex-col gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                  role="status"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="break-words font-medium">
                      {t('letterGeneration.savedLetters.editingIssuedTitle', {
                        referenceNo: formatReferenceForDisplay(
                          editingIssuedLetter.referenceNo,
                          locale,
                        ),
                      })}
                    </p>
                    <p className="break-words text-muted-foreground">
                      {t('letterGeneration.savedLetters.editingIssuedDescription')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 w-full shrink-0 sm:w-auto"
                    onClick={() => clearLetterForm()}
                    disabled={isSavingIssuedEdit}
                  >
                    {t('letterGeneration.savedLetters.cancelEdit')}
                  </Button>
                </div>
              ) : null}
              {(() => {
                const hs = (n: number) => (clientOnly ? n : undefined);
                const letterTypeField = (
                  <FieldGroup
                    label={lt('letterGeneration.fields.letterType')}
                    serialNo={hs(1)}
                  >
                    {lockFixedFields ? (
                      <div className="flex h-10 items-center rounded-md border bg-muted/40 px-3 text-sm font-medium">
                        {resolveTypeLabel(activeTab)}
                      </div>
                    ) : (
                      <Combobox
                        value={activeTab}
                        onValueChange={(value) => {
                          if (!value) return;
                          setActiveTab(value);
                          setLetterTypeReady(true);
                        }}
                        options={followUpLetterTypeOptions}
                        placeholder={lt(
                          'letterGeneration.placeholders.letterType',
                        )}
                        aria-required
                      />
                    )}
                  </FieldGroup>
                );
                const languageField =
                  generalLetterForm ? (
                    <FieldGroup
                      label={lt('letterGeneration.fields.letterLanguage')}
                      serialNo={hs(clientOnly ? 1 : 2)}
                    >
                      <Select
                        value={letterLocale}
                        onValueChange={(value: LetterLocale) => {
                          if (value !== 'en' && value !== 'mr') return;
                          setLetterLocale(value);
                        }}
                      >
                        <SelectTrigger className="h-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mr">
                            {lt('letterGeneration.letterLanguage.mr')}
                          </SelectItem>
                          <SelectItem value="en">
                            {lt('letterGeneration.letterLanguage.en')}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </FieldGroup>
                  ) : null;
                const templateField =
                  mastersForActive.length > (clientOnly || editingLetterId ? 0 : 1) ? (
                    <FieldGroup
                      label={t('letterGeneration.templates.selectTemplate')}
                      serialNo={hs(6)}
                    >
                      <Combobox
                        value={activeLetterMaster?.id ?? undefined}
                        onValueChange={(value) => {
                          if (value !== activeLetterMaster?.id) {
                            // A new template brings its own paper size.
                            editingPaperSizeRef.current = null;
                          }
                          setSelectedLetterMasterId(value);
                        }}
                        disabled={letterMastersLoading}
                        options={letterMasterComboboxOptions}
                        placeholder={t(
                          'letterGeneration.templates.selectTemplatePlaceholder',
                        )}
                      />
                    </FieldGroup>
                  ) : null;
                const paperField =
                  editingLetterId ||
                  formTab === 'general' ||
                  isRationLetterPaperType(formTab) ? (
                    <FieldGroup
                      label={lt('letterGeneration.fields.paperSize')}
                      serialNo={hs(clientOnly ? 5 : 7)}
                    >
                      <Select
                        value={paperSizeDraft}
                        onValueChange={(value: LetterPaperSize) => {
                          if (editingLetterId) editingPaperSizeRef.current = value;
                          setPaperSizeDraft(value);
                        }}
                      >
                        <SelectTrigger className="h-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {getAllowedLetterPaperSizes(formTab).map((size) => (
                            <SelectItem key={size} value={size}>
                              {t(`letterGeneration.paperSize.options.${size}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FieldGroup>
                  ) : null;
                const fontSizeField = (
                  <FieldGroup label={lt('letterGeneration.fields.fontSize')}>
                    <Select
                      value={String(typography.fontSizePx)}
                      onValueChange={(value) =>
                        setTypography((prev) => ({
                          ...prev,
                          fontSizePx: Number(value),
                        }))
                      }
                    >
                      <SelectTrigger
                        className="h-10"
                        aria-label={lt('letterGeneration.fields.fontSize')}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {withCurrentOption(
                          LETTER_FONT_SIZES_PX,
                          typography.fontSizePx,
                        ).map((size) => (
                          <SelectItem key={size} value={String(size)}>
                            {size}px
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FieldGroup>
                );
                const lineSpacingField = (
                  <FieldGroup label={lt('letterGeneration.fields.lineSpacing')}>
                    <Select
                      value={String(typography.lineHeight)}
                      onValueChange={(value) =>
                        setTypography((prev) => ({
                          ...prev,
                          lineHeight: Number(value),
                        }))
                      }
                    >
                      <SelectTrigger
                        className="h-10"
                        aria-label={lt('letterGeneration.fields.lineSpacing')}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {withCurrentOption(
                          LETTER_LINE_HEIGHTS,
                          typography.lineHeight,
                        ).map((spacing) => (
                          <SelectItem key={spacing} value={String(spacing)}>
                            {spacing.toFixed(2)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FieldGroup>
                );

                if (clientOnly) {
                  return (
                    <div className="mb-6 w-full max-w-3xl space-y-4">
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
                        {languageField}
                      </div>
                      {renderHoistedCommonFieldsForClientOnly()}
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        {paperField}
                        <div className="grid grid-cols-2 gap-3 md:gap-4">
                          {fontSizeField}
                          {lineSpacingField}
                        </div>
                        {editingLetterId ? templateField : null}
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="grid w-full max-w-3xl grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
                    {letterTypeField}
                    {languageField}
                    {paperField}
                    {fontSizeField}
                    {lineSpacingField}
                    {templateField}
                  </div>
                );
              })()}

              <div className="mt-6 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
                <Card className="min-w-0">
                  <CardHeader className="p-4 sm:p-6">
                    <CardTitle className="text-lg">
                      {t('letterGeneration.formTitle')}
                    </CardTitle>
                    <CardDescription className="break-words">
                      {t('letterGeneration.formDescription')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="min-w-0 p-4 pt-0 sm:p-6 sm:pt-0">
                    <TabsContent value="general" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(generalFields, setGeneralFields)
                        : null}
                      <div>
                        {secondaryToOpen ? null : (
                          <Label className="mb-1.5 block text-sm">
                            {lt('letterGeneration.fields.to')} *
                          </Label>
                        )}
                        <div
                          className={cn(
                            'grid grid-cols-1 items-start gap-4',
                            secondaryToOpen && 'md:grid-cols-2',
                          )}
                        >
                          <div className="min-w-0 space-y-2">
                            {secondaryToOpen ? (
                              <Label className="mb-1.5 block text-sm">
                                {lt('letterGeneration.fields.to')} *
                              </Label>
                            ) : null}
                            <Combobox
                              value={generalToAddressId ?? GENERAL_TO_MANUAL_VALUE}
                              onValueChange={handleGeneralToAddressSelect}
                              options={generalToAddressComboboxOptions}
                              placeholder={lt(
                                'letterGeneration.addresses.selectPlaceholder',
                              )}
                              emptyMessage={lt('letterGeneration.addresses.empty')}
                              aria-invalid={
                                !!fieldErrors.toName ||
                                !!fieldErrors.toAddress ||
                                !!fieldErrors.to
                              }
                            />
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {lt('letterGeneration.addresses.columns.holder')} *
                              </Label>
                              <LocaleTextInput
                                locale={letterLocale}
                                value={generalFields.toName}
                                onValueChange={(toName) => {
                                  if (generalToAddressId) setGeneralToAddressId(null);
                                  setGeneralFields({
                                    ...generalFields,
                                    toName,
                                    to: syncGeneralToBlock(
                                      toName,
                                      generalFields.toAddress,
                                    ),
                                  });
                                  if (fieldErrors.toName || fieldErrors.to) {
                                    setFieldErrors((prev) => ({
                                      ...prev,
                                      toName: undefined,
                                      to: undefined,
                                    }));
                                  }
                                }}
                                placeholder={lt(
                                  'letterGeneration.placeholders.toName',
                                )}
                                required
                                aria-invalid={!!fieldErrors.toName}
                              />
                              {fieldErrors.toName ? (
                                <p className="text-xs text-destructive">
                                  {fieldErrors.toName}
                                </p>
                              ) : null}
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <Label className="text-xs">
                                  {lt('letterGeneration.fields.address')} *
                                </Label>
                                {secondaryToOpen ? null : (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    className="h-10 w-full sm:w-auto"
                                    onClick={() => setSecondaryToOpen(true)}
                                  >
                                    <Plus className="mr-1.5 size-4 shrink-0" />
                                    {lt(
                                      'letterGeneration.fields.addSecondaryAddress',
                                    )}
                                  </Button>
                                )}
                              </div>
                              <LocaleTextarea
                                locale={letterLocale}
                                value={generalFields.toAddress}
                                onValueChange={(toAddress) => {
                                  if (generalToAddressId) setGeneralToAddressId(null);
                                  setGeneralFields({
                                    ...generalFields,
                                    toAddress,
                                    to: syncGeneralToBlock(
                                      generalFields.toName,
                                      toAddress,
                                    ),
                                  });
                                  if (fieldErrors.toAddress || fieldErrors.to) {
                                    setFieldErrors((prev) => ({
                                      ...prev,
                                      toAddress: undefined,
                                      to: undefined,
                                    }));
                                  }
                                }}
                                rows={4}
                                required
                                aria-invalid={!!fieldErrors.toAddress}
                              />
                              {fieldErrors.toAddress || fieldErrors.to ? (
                                <p className="text-xs text-destructive">
                                  {fieldErrors.toAddress ?? fieldErrors.to}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          {secondaryToOpen ? (
                            <div className="min-w-0 space-y-2">
                              <Label className="mb-1.5 block text-sm">
                                {lt('letterGeneration.fields.secondaryTo')}
                              </Label>
                              <Combobox
                                value={
                                  generalToAddressIdSecondary ??
                                  GENERAL_TO_MANUAL_VALUE
                                }
                                onValueChange={handleGeneralSecondaryToAddressSelect}
                                options={generalToAddressComboboxOptions}
                                placeholder={lt(
                                  'letterGeneration.addresses.selectPlaceholder',
                                )}
                                emptyMessage={lt('letterGeneration.addresses.empty')}
                              />
                              <div className="space-y-1.5">
                                <Label className="text-xs">
                                  {lt('letterGeneration.addresses.columns.holder')}
                                  {generalFields.toNameSecondary.trim() ||
                                  generalFields.toAddressSecondary.trim()
                                    ? ' *'
                                    : ''}
                                </Label>
                                <div className="flex items-center gap-2">
                                  <div className="min-w-0 flex-1">
                                  <LocaleTextInput
                                    locale={letterLocale}
                                    value={generalFields.toNameSecondary}
                                    onValueChange={(toNameSecondary) => {
                                      if (generalToAddressIdSecondary) {
                                        setGeneralToAddressIdSecondary(null);
                                      }
                                      setGeneralFields({
                                        ...generalFields,
                                        toNameSecondary,
                                        toSecondary: syncGeneralToBlock(
                                          toNameSecondary,
                                          generalFields.toAddressSecondary,
                                        ),
                                      });
                                      if (fieldErrors.toNameSecondary) {
                                        setFieldErrors((prev) => ({
                                          ...prev,
                                          toNameSecondary: undefined,
                                        }));
                                      }
                                    }}
                                    placeholder={lt(
                                      'letterGeneration.placeholders.toName',
                                    )}
                                    aria-invalid={!!fieldErrors.toNameSecondary}
                                  />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
                                    onClick={clearGeneralSecondaryTo}
                                    aria-label={lt(
                                      'letterGeneration.fields.removeSecondaryAddress',
                                    )}
                                  >
                                    <Trash2 className="size-4" />
                                  </Button>
                                </div>
                                {fieldErrors.toNameSecondary ? (
                                  <p className="text-xs text-destructive">
                                    {fieldErrors.toNameSecondary}
                                  </p>
                                ) : null}
                              </div>
                              <div className="space-y-1.5">
                                <Label className="text-xs">
                                  {lt('letterGeneration.fields.address')}
                                  {generalFields.toNameSecondary.trim() ||
                                  generalFields.toAddressSecondary.trim()
                                    ? ' *'
                                    : ''}
                                </Label>
                                <LocaleTextarea
                                  locale={letterLocale}
                                  value={generalFields.toAddressSecondary}
                                  onValueChange={(toAddressSecondary) => {
                                    if (generalToAddressIdSecondary) {
                                      setGeneralToAddressIdSecondary(null);
                                    }
                                    setGeneralFields({
                                      ...generalFields,
                                      toAddressSecondary,
                                      toSecondary: syncGeneralToBlock(
                                        generalFields.toNameSecondary,
                                        toAddressSecondary,
                                      ),
                                    });
                                    if (fieldErrors.toAddressSecondary) {
                                      setFieldErrors((prev) => ({
                                        ...prev,
                                        toAddressSecondary: undefined,
                                      }));
                                    }
                                  }}
                                  rows={4}
                                  aria-invalid={!!fieldErrors.toAddressSecondary}
                                />
                                {fieldErrors.toAddressSecondary ? (
                                  <p className="text-xs text-destructive">
                                    {fieldErrors.toAddressSecondary}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                        </div>
                        {copyToOpen ? (
                          <div className="mt-4 min-w-0 space-y-2">
                            <Label className="mb-1.5 block text-sm">
                              {lt('letterGeneration.fields.copyTo')}
                            </Label>
                            <Combobox
                              value={generalCopyToAddressId ?? GENERAL_TO_MANUAL_VALUE}
                              onValueChange={handleGeneralCopyToAddressSelect}
                              options={generalToAddressComboboxOptions}
                              placeholder={lt(
                                'letterGeneration.addresses.selectPlaceholder',
                              )}
                              emptyMessage={lt('letterGeneration.addresses.empty')}
                            />
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {lt('letterGeneration.addresses.columns.holder')}
                                {generalFields.copyToName.trim() ||
                                generalFields.copyToAddress.trim()
                                  ? ' *'
                                  : ''}
                              </Label>
                              <div className="flex items-center gap-2">
                                <div className="min-w-0 flex-1">
                                  <LocaleTextInput
                                    locale={letterLocale}
                                    value={generalFields.copyToName}
                                    onValueChange={(copyToName) => {
                                      if (generalCopyToAddressId) {
                                        setGeneralCopyToAddressId(null);
                                      }
                                      setGeneralFields({
                                        ...generalFields,
                                        copyToName,
                                        copyTo: syncGeneralCopyLine(
                                          copyToName,
                                          generalFields.copyToAddress,
                                        ),
                                      });
                                      if (fieldErrors.copyToName) {
                                        setFieldErrors((prev) => ({
                                          ...prev,
                                          copyToName: undefined,
                                        }));
                                      }
                                    }}
                                    placeholder={lt(
                                      'letterGeneration.placeholders.toName',
                                    )}
                                    aria-invalid={!!fieldErrors.copyToName}
                                  />
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
                                  onClick={clearGeneralCopyTo}
                                  aria-label={lt(
                                    'letterGeneration.fields.removeCopyAddress',
                                  )}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                              {fieldErrors.copyToName ? (
                                <p className="text-xs text-destructive">
                                  {fieldErrors.copyToName}
                                </p>
                              ) : null}
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {lt('letterGeneration.fields.address')}
                                {generalFields.copyToName.trim() ||
                                generalFields.copyToAddress.trim()
                                  ? ' *'
                                  : ''}
                              </Label>
                              <LocaleTextarea
                                locale={letterLocale}
                                value={generalFields.copyToAddress}
                                onValueChange={(copyToAddress) => {
                                  if (generalCopyToAddressId) {
                                    setGeneralCopyToAddressId(null);
                                  }
                                  setGeneralFields({
                                    ...generalFields,
                                    copyToAddress,
                                    copyTo: syncGeneralCopyLine(
                                      generalFields.copyToName,
                                      copyToAddress,
                                    ),
                                  });
                                  if (fieldErrors.copyToAddress) {
                                    setFieldErrors((prev) => ({
                                      ...prev,
                                      copyToAddress: undefined,
                                    }));
                                  }
                                }}
                                rows={3}
                                aria-invalid={!!fieldErrors.copyToAddress}
                              />
                              {fieldErrors.copyToAddress ? (
                                <p className="text-xs text-destructive">
                                  {fieldErrors.copyToAddress}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                        {additionalCcRecipients.map((recipient, index) => (
                          <div
                            key={recipient.id}
                            className="mt-4 min-w-0 space-y-2 border-t pt-4"
                          >
                            <Label className="mb-1.5 block text-sm">
                              {lt('letterGeneration.fields.ccNumber').replace(
                                '{number}',
                                toLocaleDigits(
                                  String(index + (copyToOpen ? 2 : 1)),
                                  letterLocale,
                                ),
                              )}
                            </Label>
                            <Combobox
                              value={
                                additionalCcAddressIds[recipient.id] ??
                                GENERAL_TO_MANUAL_VALUE
                              }
                              onValueChange={(value) =>
                                handleAdditionalCcAddressSelect(recipient.id, value)
                              }
                              options={generalToAddressComboboxOptions}
                              placeholder={lt(
                                'letterGeneration.addresses.selectPlaceholder',
                              )}
                              emptyMessage={lt('letterGeneration.addresses.empty')}
                            />
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {lt('letterGeneration.addresses.columns.holder')}
                                {recipient.name.trim() || recipient.address.trim()
                                  ? ' *'
                                  : ''}
                              </Label>
                              <div className="flex items-center gap-2">
                                <div className="min-w-0 flex-1">
                                  <LocaleTextInput
                                    locale={letterLocale}
                                    value={recipient.name}
                                    onValueChange={(name) => {
                                      setAdditionalCcAddressIds((prev) => {
                                        const next = { ...prev };
                                        delete next[recipient.id];
                                        return next;
                                      });
                                      updateAdditionalCcRecipient(recipient.id, {
                                        name,
                                      });
                                    }}
                                    placeholder={lt(
                                      'letterGeneration.placeholders.toName',
                                    )}
                                    aria-invalid={
                                      !!fieldErrors[`ccName-${recipient.id}`]
                                    }
                                  />
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-10 shrink-0 text-muted-foreground hover:text-destructive"
                                  onClick={() =>
                                    removeAdditionalCcRecipient(recipient.id)
                                  }
                                  aria-label={lt(
                                    'letterGeneration.fields.removeCopyAddress',
                                  )}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                              {fieldErrors[`ccName-${recipient.id}`] ? (
                                <p className="text-xs text-destructive">
                                  {fieldErrors[`ccName-${recipient.id}`]}
                                </p>
                              ) : null}
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {lt('letterGeneration.fields.address')}
                                {recipient.name.trim() || recipient.address.trim()
                                  ? ' *'
                                  : ''}
                              </Label>
                              <LocaleTextarea
                                locale={letterLocale}
                                value={recipient.address}
                                onValueChange={(address) => {
                                  setAdditionalCcAddressIds((prev) => {
                                    const next = { ...prev };
                                    delete next[recipient.id];
                                    return next;
                                  });
                                  updateAdditionalCcRecipient(recipient.id, {
                                    address,
                                  });
                                }}
                                rows={3}
                                aria-invalid={
                                  !!fieldErrors[`ccAddress-${recipient.id}`]
                                }
                              />
                              {fieldErrors[`ccAddress-${recipient.id}`] ? (
                                <p className="text-xs text-destructive">
                                  {fieldErrors[`ccAddress-${recipient.id}`]}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          className="mt-3 h-10 w-full sm:w-auto"
                          onClick={addAdditionalCcRecipient}
                        >
                          <Plus className="mr-1.5 size-4 shrink-0" />
                          {copyToOpen || additionalCcRecipients.length > 0
                            ? lt('letterGeneration.fields.addAnotherCc')
                            : lt('letterGeneration.fields.addCopyAddress')}
                        </Button>
                      </div>
                      <FieldGroup
                        label={lt('letterGeneration.fields.subject')}
                        required
                        error={fieldErrors.subject}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={generalFields.subject}
                          onValueChange={(subject) => {
                            setGeneralFields({ ...generalFields, subject });
                            if (fieldErrors.subject) {
                              setFieldErrors((prev) => ({ ...prev, subject: undefined }));
                            }
                          }}
                          required
                        />
                      </FieldGroup>
                      <FieldGroup label={lt('letterGeneration.fields.sandarbh')}>
                        <LetterListFields
                          locale={letterLocale}
                          value={generalFields.sandarbh ?? ''}
                          onValueChange={(sandarbh) =>
                            setGeneralFields((prev) => ({ ...prev, sandarbh }))
                          }
                          label={lt('letterGeneration.fields.sandarbh')}
                          placeholder={lt('letterGeneration.placeholders.sandarbh')}
                          addLabel={lt('letterGeneration.fields.addSandarbh')}
                          removeLabel={lt('letterGeneration.fields.removeSandarbh')}
                        />
                      </FieldGroup>
                      <FieldGroup
                        label={lt('letterGeneration.fields.salutation')}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={generalFields.salutation}
                          onValueChange={(salutation) => {
                            setGeneralFields({ ...generalFields, salutation });
                          }}
                          placeholder={lt(
                            'letterGeneration.placeholders.generalSalutation',
                          )}
                        />
                      </FieldGroup>
                      <FieldGroup
                        label={lt('letterGeneration.fields.paragraph')}
                        required
                        error={fieldErrors.paragraphs}
                      >
                        <div className="space-y-3">
                          {(() => {
                            const bodyBlocks = resolveGeneralLetterBodyBlocks(
                              generalFields,
                            );
                            const paragraphCount = bodyBlocks.filter(
                              (block) => block.kind === 'paragraph',
                            ).length;
                            return (
                              <>
                                {bodyBlocks.map((block, index) =>
                                  block.kind === 'table' ? (
                                    <GeneralLetterTableFields
                                      key={block.id}
                                      locale={letterLocale}
                                      blockId={block.id}
                                      table={block.table}
                                      onTableChange={(table) =>
                                        updateGeneralBodyBlocks(
                                          bodyBlocks.map((item) =>
                                            item.id === block.id &&
                                            item.kind === 'table'
                                              ? { ...item, table }
                                              : item,
                                          ),
                                        )
                                      }
                                      onRemove={() =>
                                        updateGeneralBodyBlocks(
                                          bodyBlocks.filter(
                                            (item) => item.id !== block.id,
                                          ),
                                        )
                                      }
                                      lt={lt}
                                    />
                                  ) : (
                                    <div
                                      key={block.id}
                                      className="flex flex-col gap-2 sm:flex-row sm:items-start"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <LocaleTextarea
                                          locale={letterLocale}
                                          value={block.text}
                                          onValueChange={(value) => {
                                            updateGeneralBodyBlocks(
                                              bodyBlocks.map((item) =>
                                                item.id === block.id &&
                                                item.kind === 'paragraph'
                                                  ? { ...item, text: value }
                                                  : item,
                                              ),
                                            );
                                          }}
                                          rows={3}
                                          aria-label={lt(
                                            'letterGeneration.fields.paragraph',
                                          )}
                                          required={
                                            index ===
                                            bodyBlocks.findIndex(
                                              (item) => item.kind === 'paragraph',
                                            )
                                          }
                                        />
                                      </div>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="shrink-0 text-muted-foreground hover:text-destructive"
                                        disabled={paragraphCount === 1}
                                        onClick={() => {
                                          updateGeneralBodyBlocks(
                                            bodyBlocks.filter(
                                              (item) => item.id !== block.id,
                                            ),
                                          );
                                        }}
                                        aria-label={lt(
                                          'letterGeneration.fields.removeParagraph',
                                        )}
                                      >
                                        <Trash2 className="size-4" />
                                      </Button>
                                    </div>
                                  ),
                                )}
                                <div className="flex flex-col gap-2 sm:flex-row">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-10 w-full sm:w-auto"
                                    onClick={() => {
                                      updateGeneralBodyBlocks([
                                        ...bodyBlocks,
                                        {
                                          id: createGeneralLetterBodyBlockId(),
                                          kind: 'paragraph',
                                          text: '',
                                        },
                                      ]);
                                    }}
                                  >
                                    <Plus className="mr-1.5 size-4" />
                                    {lt('letterGeneration.fields.addParagraph')}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-10 w-full sm:w-auto"
                                    onClick={() => {
                                      updateGeneralBodyBlocks([
                                        ...bodyBlocks,
                                        {
                                          id: createGeneralLetterBodyBlockId(),
                                          kind: 'table',
                                          table: createEmptyGeneralLetterTable(),
                                        },
                                      ]);
                                    }}
                                  >
                                    <Plus className="mr-1.5 size-4" />
                                    {lt('letterGeneration.fields.addTable')}
                                  </Button>
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </FieldGroup>
                      <FieldGroup label={lt('letterGeneration.fields.belowSignature')}>
                        <LetterListFields
                          locale={letterLocale}
                          value={generalFields.belowSignature ?? ''}
                          onValueChange={(belowSignature) =>
                            setGeneralFields((prev) => ({ ...prev, belowSignature }))
                          }
                          label={lt('letterGeneration.fields.belowSignature')}
                          addLabel={lt('letterGeneration.fields.addEnclosure')}
                          removeLabel={lt('letterGeneration.fields.removeEnclosure')}
                        />
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {lt('letterGeneration.fields.belowSignatureHint')}
                        </p>
                      </FieldGroup>
                    </TabsContent>

                    <TabsContent value="fees" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(feesFields, setFeesFields)
                        : null}
                      <LetterAddressField
                        label={letterLocale === 'mr' ? 'संस्था पत्ता' : 'Institute Address'}
                        addressType={addressTypeForField('school')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.school}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.school}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('school', parts)
                        }
                        pincodeError={addressPincodeErrors.school}
                        error={fieldErrors.schoolAddress}
                        required
                        nameLabel={letterLocale === 'mr' ? 'संस्था नाव' : 'Institute Name'}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'संस्था नाव टाइप करा'
                            : 'Type institute name'
                        }
                        nameValue={feesFields.schoolName}
                        nameRequired
                        nameError={fieldErrors.schoolName}
                        onNameChange={(value) => {
                          setFeesFields((prev) => ({ ...prev, schoolName: value }));
                          if (fieldErrors.schoolName) {
                            setFieldErrors((prev) => ({ ...prev, schoolName: undefined }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleSchoolAddressSelect(id, feesFields.schoolAddress)
                        }
                      />
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup
                          label={lt('letterGeneration.fields.standard')}
                          required
                          error={fieldErrors.standard}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={feesFields.standard}
                            onValueChange={(standard) => {
                              setFeesFields({ ...feesFields, standard });
                              if (fieldErrors.standard) {
                                setFieldErrors((prev) => ({ ...prev, standard: undefined }));
                              }
                            }}
                            placeholder={lt('letterGeneration.placeholders.standard')}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.studentName')}
                          required
                          error={fieldErrors.studentName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={feesFields.studentName}
                            onValueChange={(studentName) => {
                              bumpNameTranslateReqId('fees.studentName');
                              setFeesFields({ ...feesFields, studentName });
                              if (fieldErrors.studentName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  studentName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'fees.studentName',
                                feesFields.studentName,
                                (translated, trimmed) => {
                                  setFeesFields((prev) => {
                                    if (prev.studentName.trim() !== trimmed) return prev;
                                    return { ...prev, studentName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                    </TabsContent>

                    <TabsContent value="school-admission" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(
                            schoolAdmissionFields,
                            setSchoolAdmissionFields,
                          )
                        : null}
                      <LetterAddressField
                        label={letterLocale === 'mr' ? 'संस्था पत्ता' : 'Institute Address'}
                        addressType={addressTypeForField('school')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.school}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.school}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('school', parts)
                        }
                        pincodeError={addressPincodeErrors.school}
                        error={fieldErrors.schoolAddress}
                        required
                        nameLabel={letterLocale === 'mr' ? 'संस्था नाव' : 'Institute Name'}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'संस्था नाव टाइप करा'
                            : 'Type institute name'
                        }
                        nameValue={schoolAdmissionFields.schoolName}
                        nameRequired
                        nameError={fieldErrors.schoolName}
                        onNameChange={(value) => {
                          setSchoolAdmissionFields((prev) => ({
                            ...prev,
                            schoolName: value,
                          }));
                          if (fieldErrors.schoolName) {
                            setFieldErrors((prev) => ({ ...prev, schoolName: undefined }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleSchoolAddressSelect(id, schoolAdmissionFields.schoolAddress)
                        }
                      />
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup
                          label={lt('letterGeneration.fields.standard')}
                          required
                          error={fieldErrors.standard}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={schoolAdmissionFields.standard}
                            onValueChange={(standard) => {
                              setSchoolAdmissionFields({
                                ...schoolAdmissionFields,
                                standard,
                              });
                              if (fieldErrors.standard) {
                                setFieldErrors((prev) => ({ ...prev, standard: undefined }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.studentName')}
                          required
                          error={fieldErrors.studentName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={schoolAdmissionFields.studentName}
                            onValueChange={(studentName) => {
                              bumpNameTranslateReqId('school-admission.studentName');
                              setSchoolAdmissionFields({
                                ...schoolAdmissionFields,
                                studentName,
                              });
                              if (fieldErrors.studentName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  studentName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'school-admission.studentName',
                                schoolAdmissionFields.studentName,
                                (translated, trimmed) => {
                                  setSchoolAdmissionFields((prev) => {
                                    if (prev.studentName.trim() !== trimmed) return prev;
                                    return { ...prev, studentName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                      <FieldGroup
                        label={lt('letterGeneration.fields.parentName')}
                        required
                        error={fieldErrors.parentName}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={schoolAdmissionFields.parentName}
                          onValueChange={(parentName) => {
                            bumpNameTranslateReqId('school-admission.parentName');
                            setSchoolAdmissionFields({
                              ...schoolAdmissionFields,
                              parentName,
                            });
                            if (fieldErrors.parentName) {
                              setFieldErrors((prev) => ({ ...prev, parentName: undefined }));
                            }
                          }}
                          onBlur={() => {
                            void applyNameMarathiIfUnchanged(
                              'school-admission.parentName',
                              schoolAdmissionFields.parentName,
                              (translated, trimmed) => {
                                setSchoolAdmissionFields((prev) => {
                                  if (prev.parentName.trim() !== trimmed) return prev;
                                  return { ...prev, parentName: translated };
                                });
                              },
                            );
                          }}
                          required
                        />
                      </FieldGroup>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(id, schoolAdmissionFields.address)
                        }
                      />
                      <FieldGroup
                        label={lt('letterGeneration.fields.reasonText')}
                        error={fieldErrors.reasonText}
                      >
                        <LocaleTextarea
                          locale={letterLocale}
                          value={schoolAdmissionFields.reasonText}
                          onValueChange={(reasonText) => {
                            setSchoolAdmissionFields({
                              ...schoolAdmissionFields,
                              reasonText,
                            });
                            if (fieldErrors.reasonText) {
                              setFieldErrors((prev) => ({ ...prev, reasonText: undefined }));
                            }
                          }}
                          rows={3}
                        />
                      </FieldGroup>
                    </TabsContent>

                    <TabsContent value="college-admission" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(
                            collegeAdmissionFields,
                            setCollegeAdmissionFields,
                          )
                        : null}
                      <LetterAddressField
                        label={letterLocale === 'mr' ? 'महाविद्यालय पत्ता' : 'College Address'}
                        addressType={addressTypeForField('school')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.school}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.school}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('school', parts)
                        }
                        pincodeError={addressPincodeErrors.school}
                        error={fieldErrors.schoolAddress}
                        required
                        nameLabel={letterLocale === 'mr' ? 'महाविद्यालय नाव' : 'College Name'}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'महाविद्यालय नाव टाइप करा'
                            : 'Type college name'
                        }
                        nameValue={collegeAdmissionFields.collegeName}
                        nameRequired
                        nameError={fieldErrors.collegeName}
                        onNameChange={(value) => {
                          setCollegeAdmissionFields((prev) => ({
                            ...prev,
                            collegeName: value,
                          }));
                          if (fieldErrors.collegeName) {
                            setFieldErrors((prev) => ({ ...prev, collegeName: undefined }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleSchoolAddressSelect(id, collegeAdmissionFields.collegeAddress)
                        }
                      />
                      <FieldGroup
                        label={lt('letterGeneration.fields.courseName')}
                        required
                        error={fieldErrors.courseName}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={collegeAdmissionFields.courseName}
                          onValueChange={(courseName) => {
                            setCollegeAdmissionFields({
                              ...collegeAdmissionFields,
                              courseName,
                            });
                            if (fieldErrors.courseName) {
                              setFieldErrors((prev) => ({ ...prev, courseName: undefined }));
                            }
                          }}
                          required
                        />
                      </FieldGroup>
                      <FieldGroup
                        label={lt('letterGeneration.fields.studentName')}
                        required
                        error={fieldErrors.studentName}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={collegeAdmissionFields.studentName}
                          onValueChange={(studentName) => {
                            bumpNameTranslateReqId('college-admission.studentName');
                            setCollegeAdmissionFields({
                              ...collegeAdmissionFields,
                              studentName,
                            });
                            if (fieldErrors.studentName) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                studentName: undefined,
                              }));
                            }
                          }}
                          onBlur={() => {
                            void applyNameMarathiIfUnchanged(
                              'college-admission.studentName',
                              collegeAdmissionFields.studentName,
                              (translated, trimmed) => {
                                setCollegeAdmissionFields((prev) => {
                                  if (prev.studentName.trim() !== trimmed) return prev;
                                  return { ...prev, studentName: translated };
                                });
                              },
                            );
                          }}
                          required
                        />
                      </FieldGroup>
                      <FieldGroup
                        label={lt('letterGeneration.fields.parentName')}
                        required
                        error={fieldErrors.parentName}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={collegeAdmissionFields.parentName}
                          onValueChange={(parentName) => {
                            bumpNameTranslateReqId('college-admission.parentName');
                            setCollegeAdmissionFields({
                              ...collegeAdmissionFields,
                              parentName,
                            });
                            if (fieldErrors.parentName) {
                              setFieldErrors((prev) => ({ ...prev, parentName: undefined }));
                            }
                          }}
                          onBlur={() => {
                            void applyNameMarathiIfUnchanged(
                              'college-admission.parentName',
                              collegeAdmissionFields.parentName,
                              (translated, trimmed) => {
                                setCollegeAdmissionFields((prev) => {
                                  if (prev.parentName.trim() !== trimmed) return prev;
                                  return { ...prev, parentName: translated };
                                });
                              },
                            );
                          }}
                          required
                        />
                      </FieldGroup>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(id, collegeAdmissionFields.address)
                        }
                      />
                      <FieldGroup
                        label={lt('letterGeneration.fields.reasonText')}
                        error={fieldErrors.reasonText}
                      >
                        <LocaleTextarea
                          locale={letterLocale}
                          value={collegeAdmissionFields.reasonText}
                          onValueChange={(reasonText) => {
                            setCollegeAdmissionFields({
                              ...collegeAdmissionFields,
                              reasonText,
                            });
                            if (fieldErrors.reasonText) {
                              setFieldErrors((prev) => ({ ...prev, reasonText: undefined }));
                            }
                          }}
                          rows={3}
                        />
                      </FieldGroup>
                    </TabsContent>

                    <TabsContent value="school-transfer" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(
                            schoolTransferFields,
                            setSchoolTransferFields,
                          )
                        : null}
                      <LetterAddressField
                        label={letterLocale === 'mr' ? 'संस्था पत्ता' : 'Institute Address'}
                        addressType={addressTypeForField('school')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.school}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.school}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('school', parts)
                        }
                        pincodeError={addressPincodeErrors.school}
                        error={fieldErrors.schoolAddress}
                        required
                        nameLabel={letterLocale === 'mr' ? 'संस्था नाव' : 'Institute Name'}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'संस्था नाव टाइप करा'
                            : 'Type institute name'
                        }
                        nameValue={schoolTransferFields.schoolName}
                        nameRequired
                        nameError={fieldErrors.schoolName}
                        onNameChange={(value) => {
                          setSchoolTransferFields((prev) => ({
                            ...prev,
                            schoolName: value,
                          }));
                          if (fieldErrors.schoolName) {
                            setFieldErrors((prev) => ({ ...prev, schoolName: undefined }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleSchoolAddressSelect(id, schoolTransferFields.schoolAddress)
                        }
                      />
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup
                          label={lt('letterGeneration.fields.standard')}
                          required
                          error={fieldErrors.standard}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={schoolTransferFields.standard}
                            onValueChange={(standard) => {
                              setSchoolTransferFields({
                                ...schoolTransferFields,
                                standard,
                              });
                              if (fieldErrors.standard) {
                                setFieldErrors((prev) => ({ ...prev, standard: undefined }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.studentName')}
                          required
                          error={fieldErrors.studentName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={schoolTransferFields.studentName}
                            onValueChange={(studentName) => {
                              bumpNameTranslateReqId('school-transfer.studentName');
                              setSchoolTransferFields({
                                ...schoolTransferFields,
                                studentName,
                              });
                              if (fieldErrors.studentName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  studentName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'school-transfer.studentName',
                                schoolTransferFields.studentName,
                                (translated, trimmed) => {
                                  setSchoolTransferFields((prev) => {
                                    if (prev.studentName.trim() !== trimmed) return prev;
                                    return { ...prev, studentName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                      <FieldGroup
                        label={lt('letterGeneration.fields.parentName')}
                        required
                        error={fieldErrors.parentName}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={schoolTransferFields.parentName}
                          onValueChange={(parentName) => {
                            bumpNameTranslateReqId('school-transfer.parentName');
                            setSchoolTransferFields({
                              ...schoolTransferFields,
                              parentName,
                            });
                            if (fieldErrors.parentName) {
                              setFieldErrors((prev) => ({ ...prev, parentName: undefined }));
                            }
                          }}
                          onBlur={() => {
                            void applyNameMarathiIfUnchanged(
                              'school-transfer.parentName',
                              schoolTransferFields.parentName,
                              (translated, trimmed) => {
                                setSchoolTransferFields((prev) => {
                                  if (prev.parentName.trim() !== trimmed) return prev;
                                  return { ...prev, parentName: translated };
                                });
                              },
                            );
                          }}
                          required
                        />
                      </FieldGroup>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(id, schoolTransferFields.address)
                        }
                      />
                      <FieldGroup
                        label={lt('letterGeneration.fields.previousSchoolName')}
                        required
                        error={fieldErrors.previousSchoolName}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={schoolTransferFields.previousSchoolName}
                          onValueChange={(previousSchoolName) => {
                            setSchoolTransferFields({
                              ...schoolTransferFields,
                              previousSchoolName,
                            });
                            if (fieldErrors.previousSchoolName) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                previousSchoolName: undefined,
                              }));
                            }
                          }}
                          required
                        />
                      </FieldGroup>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup
                          label={lt('letterGeneration.fields.currentStandard')}
                          required
                          error={fieldErrors.currentStandard}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={schoolTransferFields.currentStandard}
                            onValueChange={(currentStandard) => {
                              setSchoolTransferFields({
                                ...schoolTransferFields,
                                currentStandard,
                              });
                              if (fieldErrors.currentStandard) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  currentStandard: undefined,
                                }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.transferReason')}
                          required
                          error={fieldErrors.transferReason}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={schoolTransferFields.transferReason}
                            onValueChange={(transferReason) => {
                              setSchoolTransferFields({
                                ...schoolTransferFields,
                                transferReason,
                              });
                              if (fieldErrors.transferReason) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  transferReason: undefined,
                                }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                    </TabsContent>

                    {(
                      [
                        'ration-new',
                        'ration-temporary',
                        'ration-duplicate',
                        'ration-add-members',
                        'ration-delete-members',
                        'ration-transfer',
                      ] as const
                    ).map((rationType) => (
                      <TabsContent key={rationType} value={rationType} className="mt-0 space-y-4">
                        {!clientOnly
                          ? renderCommonFields(rationFields, setRationFields)
                          : null}
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                          <FieldGroup label={lt('letterGeneration.fields.gender')} required>
                            <Select
                              value={rationFields.gender}
                              onValueChange={(value: PersonGender) =>
                                setRationFields((prev) => ({
                                  ...prev,
                                  gender: value,
                                  salutation: resolveSalutation(letterLocale, value),
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="male">
                                  {lt('letterGeneration.gender.male')}
                                </SelectItem>
                                <SelectItem value="female">
                                  {lt('letterGeneration.gender.female')}
                                </SelectItem>
                                <SelectItem value="other">
                                  {lt('letterGeneration.gender.other')}
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </FieldGroup>
                          <FieldGroup
                            label={lt('letterGeneration.fields.salutation')}
                            required
                            error={fieldErrors.salutation}
                          >
                            <LocaleTextInput
                              locale={letterLocale}
                              value={rationFields.salutation}
                              onValueChange={(salutation) => {
                                setRationFields({ ...rationFields, salutation });
                                if (fieldErrors.salutation) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    salutation: undefined,
                                  }));
                                }
                              }}
                              required
                            />
                          </FieldGroup>
                          <FieldGroup
                            label={lt('letterGeneration.fields.fullName')}
                            required
                            error={fieldErrors.fullName}
                          >
                            <LocaleTextInput
                              locale={letterLocale}
                              value={rationFields.fullName}
                              onValueChange={(fullName) => {
                                bumpNameTranslateReqId('ration.fullName');
                                setRationFields({ ...rationFields, fullName });
                                if (fieldErrors.fullName) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    fullName: undefined,
                                  }));
                                }
                              }}
                              onBlur={() => {
                                void applyNameMarathiIfUnchanged(
                                  'ration.fullName',
                                  rationFields.fullName,
                                  (translated, trimmed) => {
                                    setRationFields((prev) => {
                                      if (prev.fullName.trim() !== trimmed) return prev;
                                      return { ...prev, fullName: translated };
                                    });
                                  },
                                );
                              }}
                              required
                            />
                          </FieldGroup>
                        </div>
                        <LetterAddressField
                          label={lt('letterGeneration.fields.address')}
                          addressType={addressTypeForField('applicant')}
                          entryMode="structured"
                          locale={letterLocale}
                          selectedAddressId={addressSelections.applicant}
                          addresses={addresses}
                          letterDate={activeLetterDate}
                          addressParts={manualAddressParts.applicant}
                          onAddressPartsChange={(parts) =>
                            handleManualAddressPartsChange('applicant', parts)
                          }
                          pincodeError={addressPincodeErrors.applicant}
                          error={fieldErrors.applicantAddress}
                          required
                          onSelectedAddressIdChange={(id) =>
                            handleApplicantAddressSelect(id, rationFields.address)
                          }
                        />
                        {rationType !== 'ration-new' &&
                        rationType !== 'ration-temporary' ? (
                          <FieldGroup
                            label={lt('letterGeneration.fields.rationCardNo')}
                            required
                            error={fieldErrors.rationCardNo}
                          >
                            <Input
                              value={rationFields.rationCardNo ?? ''}
                              onChange={(e) => {
                                setRationFields({
                                  ...rationFields,
                                  rationCardNo: e.target.value,
                                });
                                if (fieldErrors.rationCardNo) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    rationCardNo: undefined,
                                  }));
                                }
                              }}
                              required
                            />
                          </FieldGroup>
                        ) : null}
                        {rationType === 'ration-transfer' ? (
                          <div className="flex flex-col gap-4">
                            <LetterAddressField
                              label={lt('letterGeneration.fields.fromRationOffice')}
                              addressType={addressTypeForField('fromRationOffice')}
                              locale={letterLocale}
                              selectedAddressId={addressSelections.fromRationOffice}
                              addresses={addresses}
                              letterDate={activeLetterDate}
                              addressParts={manualAddressParts.fromRationOffice}
                              onAddressPartsChange={(parts) =>
                                handleManualAddressPartsChange('fromRationOffice', parts)
                              }
                              pincodeError={addressPincodeErrors.fromRationOffice}
                              error={
                                fieldErrors.fromRationOfficeAddress ??
                                fieldErrors.fromRationOffice
                              }
                              required
                              nameLabel={
                                letterLocale === 'mr'
                                  ? 'शिधावाटप कार्यालयाचे नाव'
                                  : 'Ration Office Name'
                              }
                              namePlaceholder={
                                letterLocale === 'mr'
                                  ? 'शिधावाटप कार्यालयाचे नाव टाइप करा'
                                  : 'Type ration office name'
                              }
                              nameValue={rationOfficeNames.fromRationOffice}
                              onNameChange={(value) =>
                                handleRationOfficeNameChange('fromRationOffice', value)
                              }
                              onSelectedAddressIdChange={(id) =>
                                handleFromRationOfficeAddressSelect(
                                  id,
                                  rationFields.fromRationOffice,
                                )
                              }
                            />
                            <LetterAddressField
                              label={lt('letterGeneration.fields.toRationOffice')}
                              addressType={addressTypeForField('toRationOffice')}
                              locale={letterLocale}
                              selectedAddressId={addressSelections.toRationOffice}
                              addresses={addresses}
                              letterDate={activeLetterDate}
                              addressParts={manualAddressParts.toRationOffice}
                              onAddressPartsChange={(parts) =>
                                handleManualAddressPartsChange('toRationOffice', parts)
                              }
                              pincodeError={addressPincodeErrors.toRationOffice}
                              error={
                                fieldErrors.toRationOfficeAddress ??
                                fieldErrors.toRationOffice
                              }
                              required
                              nameLabel={
                                letterLocale === 'mr'
                                  ? 'शिधावाटप कार्यालयाचे नाव'
                                  : 'Ration Office Name'
                              }
                              namePlaceholder={
                                letterLocale === 'mr'
                                  ? 'शिधावाटप कार्यालयाचे नाव टाइप करा'
                                  : 'Type ration office name'
                              }
                              nameValue={rationOfficeNames.toRationOffice}
                              onNameChange={(value) =>
                                handleRationOfficeNameChange('toRationOffice', value)
                              }
                              onSelectedAddressIdChange={(id) =>
                                handleToRationOfficeAddressSelect(
                                  id,
                                  rationFields.toRationOffice,
                                )
                              }
                            />
                          </div>
                        ) : null}
                        <FieldGroup
                          label={lt('letterGeneration.fields.familyMembers')}
                          required
                          error={fieldErrors.familyMembers}
                        >
                          <div className="space-y-2">
                            {familyMemberRows.map((member, index) => (
                              <div
                                key={`family-member-${index}`}
                                className="flex flex-col gap-2 md:flex-row md:items-start"
                              >
                                <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 md:grid-cols-[1fr_7rem_8rem]">
                                  <LocaleTextInput
                                    locale={letterLocale}
                                    value={member.name}
                                    onValueChange={(name) => {
                                      bumpNameTranslateReqId(
                                        `ration.familyMember.${index}`,
                                      );
                                      const next = familyMemberRows.map((row, i) =>
                                        i === index ? { ...row, name } : row,
                                      );
                                      updateFamilyMemberRows(next);
                                    }}
                                    onBlur={() => {
                                      const fieldKey = `ration.familyMember.${index}`;
                                      const source = member.name;
                                      void applyNameMarathiIfUnchanged(
                                        fieldKey,
                                        source,
                                        (translated, trimmed) => {
                                          const current = familyMemberRowsRef.current;
                                          if (
                                            !current[index] ||
                                            current[index].name.trim() !== trimmed
                                          ) {
                                            return;
                                          }
                                          updateFamilyMemberRows(
                                            current.map((row, i) =>
                                              i === index
                                                ? { ...row, name: translated }
                                                : row,
                                            ),
                                          );
                                        },
                                      );
                                    }}
                                    placeholder={lt(
                                      'letterGeneration.placeholders.familyMemberName',
                                    )}
                                    aria-label={lt(
                                      'letterGeneration.fields.familyMemberName',
                                    )}
                                    required={index === 0}
                                  />
                                  <Input
                                    value={
                                      member.age
                                        ? toLocaleDigits(member.age, letterLocale)
                                        : ''
                                    }
                                    onChange={(e) => {
                                      const age = normalizeFamilyMemberAge(e.target.value);
                                      const next = familyMemberRows.map((row, i) =>
                                        i === index ? { ...row, age } : row,
                                      );
                                      updateFamilyMemberRows(next);
                                    }}
                                    inputMode="numeric"
                                    placeholder={lt(
                                      'letterGeneration.placeholders.familyMemberAge',
                                    )}
                                    aria-label={lt(
                                      'letterGeneration.fields.familyMemberAge',
                                    )}
                                    required={index === 0}
                                  />
                                  <LocaleTextInput
                                    locale={letterLocale}
                                    value={member.relation}
                                    onValueChange={(relation) => {
                                      const next = familyMemberRows.map((row, i) =>
                                        i === index ? { ...row, relation } : row,
                                      );
                                      updateFamilyMemberRows(next);
                                    }}
                                    placeholder={lt(
                                      'letterGeneration.placeholders.familyMemberRelation',
                                    )}
                                    aria-label={lt(
                                      'letterGeneration.fields.familyMemberRelation',
                                    )}
                                    required={index === 0}
                                  />
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="shrink-0 text-muted-foreground hover:text-destructive"
                                  disabled={familyMemberRows.length === 1}
                                  onClick={() => {
                                    updateFamilyMemberRows(
                                      familyMemberRows.filter((_, i) => i !== index),
                                    );
                                  }}
                                  aria-label={lt(
                                    'letterGeneration.fields.removeFamilyMember',
                                  )}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            ))}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                updateFamilyMemberRows([
                                  ...familyMemberRows,
                                  emptyFamilyMemberRow(),
                                ]);
                              }}
                            >
                              <Plus className="mr-1.5 size-4" />
                              {lt('letterGeneration.fields.addFamilyMember')}
                            </Button>
                          </div>
                        </FieldGroup>
                        <LetterAddressField
                          label={lt('letterGeneration.fields.rationOfficeAddress')}
                          addressType={addressTypeForField('rationOffice')}
                          locale={letterLocale}
                          selectedAddressId={addressSelections.rationOffice}
                          addresses={addresses}
                          letterDate={activeLetterDate}
                          addressParts={manualAddressParts.rationOffice}
                          onAddressPartsChange={(parts) =>
                            handleManualAddressPartsChange('rationOffice', parts)
                          }
                          pincodeError={addressPincodeErrors.rationOffice}
                          error={fieldErrors.rationOfficeAddress}
                          required
                          nameLabel={
                            letterLocale === 'mr'
                              ? 'शिधावाटप कार्यालयाचे नाव'
                              : 'Ration Office Name'
                          }
                          namePlaceholder={
                            letterLocale === 'mr'
                              ? 'शिधावाटप कार्यालयाचे नाव टाइप करा'
                              : 'Type ration office name'
                          }
                          nameValue={rationOfficeNames.rationOffice}
                          onNameChange={(value) =>
                            handleRationOfficeNameChange('rationOffice', value)
                          }
                          onSelectedAddressIdChange={(id) =>
                            handleRationOfficeAddressSelect(id, rationFields.rationOfficeAddress)
                          }
                        />
                      </TabsContent>
                    ))}

                    <TabsContent value="income" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(incomeFields, setIncomeFields)
                        : null}
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup label={lt('letterGeneration.fields.gender')} required>
                          <Select
                            value={incomeFields.gender}
                            onValueChange={(value: PersonGender) =>
                              setIncomeFields((prev) => ({
                                ...prev,
                                gender: value,
                                salutation: resolveSalutation(letterLocale, value),
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="male">
                                {lt('letterGeneration.gender.male')}
                              </SelectItem>
                              <SelectItem value="female">
                                {lt('letterGeneration.gender.female')}
                              </SelectItem>
                              <SelectItem value="other">
                                {lt('letterGeneration.gender.other')}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.salutation')}
                          required
                          error={fieldErrors.salutation}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={incomeFields.salutation}
                            onValueChange={(salutation) => {
                              setIncomeFields({ ...incomeFields, salutation });
                              if (fieldErrors.salutation) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  salutation: undefined,
                                }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.fullName')}
                          required
                          error={fieldErrors.fullName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={incomeFields.fullName}
                            onValueChange={(fullName) => {
                              bumpNameTranslateReqId('income.fullName');
                              setIncomeFields({ ...incomeFields, fullName });
                              if (fieldErrors.fullName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  fullName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'income.fullName',
                                incomeFields.fullName,
                                (translated, trimmed) => {
                                  setIncomeFields((prev) => {
                                    if (prev.fullName.trim() !== trimmed) return prev;
                                    return { ...prev, fullName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(id, incomeFields.address)
                        }
                      />
                      <LetterAddressField
                        label={lt('letterGeneration.fields.officeAddress')}
                        addressType={addressTypeForField('office')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.office}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.office}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('office', parts)
                        }
                        pincodeError={addressPincodeErrors.office}
                        error={fieldErrors.officeAddress}
                        required
                        nameLabel={letterLocale === 'mr' ? 'कार्यालय नाव' : 'Office Name'}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'कार्यालय नाव टाइप करा'
                            : 'Type office name'
                        }
                        nameValue={incomeFields.officeName}
                        nameRequired
                        nameError={fieldErrors.officeName}
                        onNameChange={(value) => {
                          setIncomeFields((prev) => ({ ...prev, officeName: value }));
                          if (fieldErrors.officeName) {
                            setFieldErrors((prev) => ({ ...prev, officeName: undefined }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleOfficeAddressSelect(id, incomeFields.officeAddress)
                        }
                      />
                      <FieldGroup
                        label={lt('letterGeneration.fields.aadhaarNo')}
                        required
                        error={fieldErrors.aadhaarNo}
                      >
                        <Input
                          value={
                            incomeFields.aadhaarNo
                              ? toLocaleDigits(incomeFields.aadhaarNo, letterLocale)
                              : ''
                          }
                          onChange={(e) => {
                            setIncomeFields({
                              ...incomeFields,
                              aadhaarNo: normalizeAadhaarNo(e.target.value),
                            });
                            if (fieldErrors.aadhaarNo) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                aadhaarNo: undefined,
                              }));
                            }
                          }}
                          inputMode="numeric"
                          required
                        />
                      </FieldGroup>
                      <FieldGroup
                        label={lt('letterGeneration.fields.annualIncome')}
                        required
                        error={fieldErrors.annualIncome}
                      >
                        <Input
                          value={incomeFields.annualIncome}
                          onChange={(e) => {
                            setIncomeFields({
                              ...incomeFields,
                              annualIncome: formatIndianAmount(
                                e.target.value,
                                letterLocale,
                              ),
                            });
                            if (fieldErrors.annualIncome) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                annualIncome: undefined,
                              }));
                            }
                          }}
                          inputMode="numeric"
                          placeholder={lt('letterGeneration.placeholders.income')}
                          required
                        />
                      </FieldGroup>
                    </TabsContent>

                    <TabsContent value="domicile" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(domicileFields, setDomicileFields)
                        : null}
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup label={lt('letterGeneration.fields.gender')} required>
                          <Select
                            value={domicileFields.gender}
                            onValueChange={(value: PersonGender) =>
                              setDomicileFields((prev) => ({
                                ...prev,
                                gender: value,
                                salutation: resolveSalutation(letterLocale, value),
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="male">
                                {lt('letterGeneration.gender.male')}
                              </SelectItem>
                              <SelectItem value="female">
                                {lt('letterGeneration.gender.female')}
                              </SelectItem>
                              <SelectItem value="other">
                                {lt('letterGeneration.gender.other')}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.salutation')}
                          required
                          error={fieldErrors.salutation}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={domicileFields.salutation}
                            onValueChange={(salutation) => {
                              setDomicileFields({ ...domicileFields, salutation });
                              if (fieldErrors.salutation) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  salutation: undefined,
                                }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.fullName')}
                          required
                          error={fieldErrors.fullName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={domicileFields.fullName}
                            onValueChange={(fullName) => {
                              bumpNameTranslateReqId('domicile.fullName');
                              setDomicileFields({ ...domicileFields, fullName });
                              if (fieldErrors.fullName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  fullName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'domicile.fullName',
                                domicileFields.fullName,
                                (translated, trimmed) => {
                                  setDomicileFields((prev) => {
                                    if (prev.fullName.trim() !== trimmed) return prev;
                                    return { ...prev, fullName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(id, domicileFields.address)
                        }
                      />
                      {activeTab === 'identity' ? null : (
                        <LetterAddressField
                          label={lt('letterGeneration.fields.officeAddress')}
                          addressType={addressTypeForField('office')}
                          locale={letterLocale}
                          selectedAddressId={addressSelections.office}
                          addresses={addresses}
                          letterDate={activeLetterDate}
                          addressParts={manualAddressParts.office}
                          onAddressPartsChange={(parts) =>
                            handleManualAddressPartsChange('office', parts)
                          }
                          pincodeError={addressPincodeErrors.office}
                          error={fieldErrors.officeAddress}
                          required
                          nameLabel={letterLocale === 'mr' ? 'कार्यालय नाव' : 'Office Name'}
                          namePlaceholder={
                            letterLocale === 'mr'
                              ? 'कार्यालय नाव टाइप करा'
                              : 'Type office name'
                          }
                          nameValue={domicileFields.officeName}
                          nameRequired
                          nameError={fieldErrors.officeName}
                          onNameChange={(value) => {
                            setDomicileFields((prev) => ({ ...prev, officeName: value }));
                            if (fieldErrors.officeName) {
                              setFieldErrors((prev) => ({ ...prev, officeName: undefined }));
                            }
                          }}
                          onSelectedAddressIdChange={(id) =>
                            handleOfficeAddressSelect(id, domicileFields.officeAddress)
                          }
                        />
                      )}
                      <FieldGroup
                        label={lt('letterGeneration.fields.aadhaarNo')}
                        required
                        error={fieldErrors.aadhaarNo}
                      >
                        <Input
                          value={
                            domicileFields.aadhaarNo
                              ? toLocaleDigits(domicileFields.aadhaarNo, letterLocale)
                              : ''
                          }
                          onChange={(e) => {
                            setDomicileFields({
                              ...domicileFields,
                              aadhaarNo: normalizeAadhaarNo(e.target.value),
                            });
                            if (fieldErrors.aadhaarNo) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                aadhaarNo: undefined,
                              }));
                            }
                          }}
                          inputMode="numeric"
                          required
                        />
                      </FieldGroup>
                      {activeTab === 'identity' ? (
                        <FieldGroup
                          label={lt('letterGeneration.fields.reason')}
                          required
                          error={fieldErrors.reason}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={domicileFields.reason ?? ''}
                            onValueChange={(reason) => {
                              setDomicileFields({ ...domicileFields, reason });
                              if (fieldErrors.reason) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  reason: undefined,
                                }));
                              }
                            }}
                            placeholder={lt('letterGeneration.placeholders.reason')}
                            required
                          />
                        </FieldGroup>
                      ) : null}
                    </TabsContent>

                    <TabsContent value="qr-birth-certificate" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(
                            birthCertificateFields,
                            setBirthCertificateFields,
                          )
                        : null}
                      <LetterAddressField
                        label={lt('letterGeneration.fields.officeAddress')}
                        addressType={addressTypeForField('office')}
                        locale={letterLocale}
                        selectedAddressId={birthOfficeId}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={birthOfficeParts}
                        onAddressPartsChange={handleBirthOfficePartsChange}
                        pincodeError={birthOfficePincodeError}
                        error={fieldErrors.officeAddress}
                        required
                        nameLabel={lt('letterGeneration.fields.officeName')}
                        namePlaceholder={lt('letterGeneration.placeholders.officeName')}
                        nameValue={birthCertificateFields.officeName}
                        nameRequired
                        nameError={fieldErrors.officeName}
                        onNameChange={(value) => {
                          setBirthCertificateFields((prev) => ({
                            ...prev,
                            officeName: value,
                          }));
                          if (fieldErrors.officeName) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              officeName: undefined,
                            }));
                          }
                        }}
                        onSelectedAddressIdChange={handleBirthOfficeSelect}
                      />
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <FieldGroup label={lt('letterGeneration.fields.gender')} required>
                          <Select
                            value={birthCertificateFields.gender}
                            onValueChange={(value: PersonGender) =>
                              setBirthCertificateFields((prev) => ({
                                ...prev,
                                gender: value,
                                salutation: resolveSalutation(letterLocale, value),
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="male">
                                {lt('letterGeneration.gender.male')}
                              </SelectItem>
                              <SelectItem value="female">
                                {lt('letterGeneration.gender.female')}
                              </SelectItem>
                              <SelectItem value="other">
                                {lt('letterGeneration.gender.other')}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.salutation')}
                          required
                          error={fieldErrors.salutation}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={birthCertificateFields.salutation}
                            onValueChange={(salutation) => {
                              setBirthCertificateFields((prev) => ({
                                ...prev,
                                salutation,
                              }));
                              if (fieldErrors.salutation) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  salutation: undefined,
                                }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.applicantName')}
                          required
                          error={fieldErrors.applicantName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={birthCertificateFields.applicantName}
                            onValueChange={(applicantName) => {
                              bumpNameTranslateReqId('qr-birth-certificate.applicantName');
                              setBirthCertificateFields((prev) => ({
                                ...prev,
                                applicantName,
                              }));
                              if (fieldErrors.applicantName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  applicantName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'qr-birth-certificate.applicantName',
                                birthCertificateFields.applicantName,
                                (translated, trimmed) => {
                                  setBirthCertificateFields((prev) => {
                                    if (prev.applicantName.trim() !== trimmed) return prev;
                                    return { ...prev, applicantName: translated };
                                  });
                                },
                              );
                            }}
                            placeholder={lt('letterGeneration.placeholders.applicantName')}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.personName')}
                          required
                          error={fieldErrors.personName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={birthCertificateFields.personName}
                            onValueChange={(personName) => {
                              bumpNameTranslateReqId('qr-birth-certificate.personName');
                              setBirthCertificateFields((prev) => ({
                                ...prev,
                                personName,
                              }));
                              if (fieldErrors.personName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  personName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'qr-birth-certificate.personName',
                                birthCertificateFields.personName,
                                (translated, trimmed) => {
                                  setBirthCertificateFields((prev) => {
                                    if (prev.personName.trim() !== trimmed) return prev;
                                    return { ...prev, personName: translated };
                                  });
                                },
                              );
                            }}
                            placeholder={lt('letterGeneration.placeholders.personName')}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.dateOfBirth')}
                          required
                          error={fieldErrors.dateOfBirth}
                        >
                          <LetterDatePicker
                            locale={letterLocale}
                            value={birthCertificateFields.dateOfBirth}
                            onValueChange={(dateOfBirth) => {
                              setBirthCertificateFields((prev) => ({
                                ...prev,
                                dateOfBirth,
                              }));
                              if (fieldErrors.dateOfBirth) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  dateOfBirth: undefined,
                                }));
                              }
                            }}
                            placeholder={lt('letterGeneration.placeholders.dateOfBirth')}
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.birthRegistrationNo')}
                          required
                          error={fieldErrors.birthRegistrationNo}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={birthCertificateFields.birthRegistrationNo}
                            onValueChange={(birthRegistrationNo) => {
                              setBirthCertificateFields((prev) => ({
                                ...prev,
                                birthRegistrationNo,
                              }));
                              if (fieldErrors.birthRegistrationNo) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  birthRegistrationNo: undefined,
                                }));
                              }
                            }}
                            placeholder={lt(
                              'letterGeneration.placeholders.birthRegistrationNo',
                            )}
                            required
                          />
                        </FieldGroup>
                      </div>
                    </TabsContent>

                    <TabsContent value="medical-assistance" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(
                            medicalAssistanceFields,
                            setMedicalAssistanceFields,
                          )
                        : null}
                      <LetterAddressField
                        label={lt('letterGeneration.fields.hospitalAddress')}
                        addressType={addressTypeForField('school')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.school}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.school}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('school', parts)
                        }
                        pincodeError={addressPincodeErrors.school}
                        error={fieldErrors.schoolAddress}
                        required
                        nameLabel={lt('letterGeneration.fields.hospitalName')}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'हॉस्पिटल नाव टाइप करा'
                            : 'Type hospital name'
                        }
                        nameValue={medicalAssistanceFields.hospitalName}
                        nameRequired
                        nameError={fieldErrors.hospitalName}
                        onNameChange={(value) => {
                          setMedicalAssistanceFields((prev) => ({
                            ...prev,
                            hospitalName: value,
                          }));
                          if (fieldErrors.hospitalName) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              hospitalName: undefined,
                            }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleSchoolAddressSelect(
                            id,
                            medicalAssistanceFields.hospitalAddress,
                          )
                        }
                      />
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup label={lt('letterGeneration.fields.gender')} required>
                          <Select
                            value={medicalAssistanceFields.gender}
                            onValueChange={(value: PersonGender) =>
                              setMedicalAssistanceFields((prev) => ({
                                ...prev,
                                gender: value,
                                salutation: resolveSalutation(letterLocale, value),
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="male">
                                {lt('letterGeneration.gender.male')}
                              </SelectItem>
                              <SelectItem value="female">
                                {lt('letterGeneration.gender.female')}
                              </SelectItem>
                              <SelectItem value="other">
                                {lt('letterGeneration.gender.other')}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.salutation')}
                          required
                          error={fieldErrors.salutation}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={medicalAssistanceFields.salutation}
                            onValueChange={(salutation) => {
                              setMedicalAssistanceFields({
                                ...medicalAssistanceFields,
                                salutation,
                              });
                              if (fieldErrors.salutation) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  salutation: undefined,
                                }));
                              }
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.fullName')}
                          required
                          error={fieldErrors.fullName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={medicalAssistanceFields.fullName}
                            onValueChange={(fullName) => {
                              bumpNameTranslateReqId('medical-assistance.fullName');
                              setMedicalAssistanceFields({
                                ...medicalAssistanceFields,
                                fullName,
                              });
                              if (fieldErrors.fullName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  fullName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'medical-assistance.fullName',
                                medicalAssistanceFields.fullName,
                                (translated, trimmed) => {
                                  setMedicalAssistanceFields((prev) => {
                                    if (prev.fullName.trim() !== trimmed) return prev;
                                    return { ...prev, fullName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.age')}
                          required
                          error={fieldErrors.age}
                        >
                          <Input
                            value={
                              medicalAssistanceFields.age
                                ? toLocaleDigits(
                                    medicalAssistanceFields.age,
                                    letterLocale,
                                  )
                                : ''
                            }
                            onChange={(e) => {
                              setMedicalAssistanceFields({
                                ...medicalAssistanceFields,
                                age: normalizeFamilyMemberAge(e.target.value),
                              });
                              if (fieldErrors.age) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  age: undefined,
                                }));
                              }
                            }}
                            inputMode="numeric"
                            placeholder={lt(
                              'letterGeneration.placeholders.familyMemberAge',
                            )}
                            required
                          />
                        </FieldGroup>
                      </div>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(
                            id,
                            medicalAssistanceFields.address,
                          )
                        }
                      />
                      <FieldGroup
                        label={lt('letterGeneration.fields.ailment')}
                        required
                        error={fieldErrors.ailment}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={medicalAssistanceFields.ailment}
                          onValueChange={(ailment) => {
                            setMedicalAssistanceFields({
                              ...medicalAssistanceFields,
                              ailment,
                            });
                            if (fieldErrors.ailment) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                ailment: undefined,
                              }));
                            }
                          }}
                          placeholder={lt('letterGeneration.placeholders.ailment')}
                          required
                        />
                      </FieldGroup>
                      <FieldGroup
                        label={lt('letterGeneration.fields.treatment')}
                        required
                        error={fieldErrors.treatment}
                      >
                        <LocaleTextInput
                          locale={letterLocale}
                          value={medicalAssistanceFields.treatment}
                          onValueChange={(treatment) => {
                            setMedicalAssistanceFields({
                              ...medicalAssistanceFields,
                              treatment,
                            });
                            if (fieldErrors.treatment) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                treatment: undefined,
                              }));
                            }
                          }}
                          placeholder={lt(
                            'letterGeneration.placeholders.treatment',
                          )}
                          required
                        />
                      </FieldGroup>
                    </TabsContent>

                    <TabsContent value="sanjay-gandhi-niradhar" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(
                            sanjayGandhiNiradharFields,
                            setSanjayGandhiNiradharFields,
                          )
                        : null}
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        {niradharRestartForm ? (
                          <>
                            <FieldGroup label={lt('letterGeneration.fields.gender')} required>
                              <Select
                                value={sanjayGandhiNiradharFields.gender}
                                onValueChange={(value: PersonGender) =>
                                  setSanjayGandhiNiradharFields((prev) => ({
                                    ...prev,
                                    gender: value,
                                    salutation: resolveSalutation(letterLocale, value),
                                  }))
                                }
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="male">
                                    {lt('letterGeneration.gender.male')}
                                  </SelectItem>
                                  <SelectItem value="female">
                                    {lt('letterGeneration.gender.female')}
                                  </SelectItem>
                                  <SelectItem value="other">
                                    {lt('letterGeneration.gender.other')}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </FieldGroup>
                            <FieldGroup
                              label={lt('letterGeneration.fields.salutation')}
                              required
                              error={fieldErrors.salutation}
                            >
                              <LocaleTextInput
                                locale={letterLocale}
                                value={sanjayGandhiNiradharFields.salutation}
                                onValueChange={(salutation) => {
                                  setSanjayGandhiNiradharFields((prev) => ({
                                    ...prev,
                                    salutation,
                                  }));
                                  if (fieldErrors.salutation) {
                                    setFieldErrors((prev) => ({
                                      ...prev,
                                      salutation: undefined,
                                    }));
                                  }
                                }}
                                required
                              />
                            </FieldGroup>
                          </>
                        ) : null}
                        <FieldGroup
                          label={lt('letterGeneration.fields.fullName')}
                          required
                          error={fieldErrors.fullName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={sanjayGandhiNiradharFields.fullName}
                            onValueChange={(fullName) => {
                              bumpNameTranslateReqId('sanjay-gandhi-niradhar.fullName');
                              setSanjayGandhiNiradharFields((prev) => ({
                                ...prev,
                                fullName,
                              }));
                              if (fieldErrors.fullName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  fullName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'sanjay-gandhi-niradhar.fullName',
                                sanjayGandhiNiradharFields.fullName,
                                (translated, trimmed) => {
                                  setSanjayGandhiNiradharFields((prev) => {
                                    if (prev.fullName.trim() !== trimmed) return prev;
                                    return { ...prev, fullName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                      </div>
                      <LetterAddressField
                        label={lt('letterGeneration.fields.address')}
                        addressType={addressTypeForField('applicant')}
                        entryMode="structured"
                        locale={letterLocale}
                        selectedAddressId={addressSelections.applicant}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.applicant}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('applicant', parts)
                        }
                        pincodeError={addressPincodeErrors.applicant}
                        error={fieldErrors.applicantAddress}
                        required
                        onSelectedAddressIdChange={(id) =>
                          handleApplicantAddressSelect(
                            id,
                            sanjayGandhiNiradharFields.address,
                          )
                        }
                      />
                      <LetterAddressField
                        label={lt('letterGeneration.fields.officeAddress')}
                        addressType={addressTypeForField('office')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.office}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.office}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('office', parts)
                        }
                        pincodeError={addressPincodeErrors.office}
                        error={fieldErrors.officeAddress}
                        required
                        nameLabel={letterLocale === 'mr' ? 'कार्यालय नाव' : 'Office Name'}
                        namePlaceholder={
                          letterLocale === 'mr'
                            ? 'कार्यालय नाव टाइप करा'
                            : 'Type office name'
                        }
                        nameValue={sanjayGandhiNiradharFields.officeName}
                        nameRequired
                        nameError={fieldErrors.officeName}
                        onNameChange={(value) => {
                          setSanjayGandhiNiradharFields((prev) => ({
                            ...prev,
                            officeName: value,
                          }));
                          if (fieldErrors.officeName) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              officeName: undefined,
                            }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleOfficeAddressSelect(
                            id,
                            sanjayGandhiNiradharFields.officeAddress,
                          )
                        }
                      />
                      {niradharRestartForm ? (
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                          <FieldGroup
                            label={lt('letterGeneration.fields.stoppedFrom')}
                            required
                            error={fieldErrors.stoppedFrom}
                          >
                            <LocaleTextInput
                              locale={letterLocale}
                              value={sanjayGandhiNiradharFields.stoppedFrom}
                              onValueChange={(stoppedFrom) => {
                                setSanjayGandhiNiradharFields((prev) => ({
                                  ...prev,
                                  stoppedFrom,
                                }));
                                if (fieldErrors.stoppedFrom) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    stoppedFrom: undefined,
                                  }));
                                }
                              }}
                              placeholder={lt('letterGeneration.placeholders.stoppedFrom')}
                              required
                            />
                          </FieldGroup>
                          <FieldGroup
                            label={lt('letterGeneration.fields.lifeCertificateDate')}
                            required
                            error={fieldErrors.lifeCertificateDate}
                          >
                            <LetterDatePicker
                              locale={letterLocale}
                              value={sanjayGandhiNiradharFields.lifeCertificateDate}
                              onValueChange={(lifeCertificateDate) => {
                                setSanjayGandhiNiradharFields((prev) => ({
                                  ...prev,
                                  lifeCertificateDate,
                                }));
                                if (fieldErrors.lifeCertificateDate) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    lifeCertificateDate: undefined,
                                  }));
                                }
                              }}
                              placeholder={lt(
                                'letterGeneration.placeholders.lifeCertificateDate',
                              )}
                            />
                          </FieldGroup>
                        </div>
                      ) : null}
                    </TabsContent>

                    <TabsContent value="ward" className="mt-0 space-y-4">
                      {!clientOnly
                        ? renderCommonFields(wardFields, setWardFields)
                        : null}
                      {wardIssueLocked ? null : (
                      <FieldGroup
                        label={lt('letterGeneration.fields.issueType')}
                        required
                      >
                        <Combobox
                          value={wardFields.issueType}
                          onValueChange={(value) => {
                            const issueType = resolveWardIssueType(value);
                            setFieldErrors((prev) => ({
                              ...prev,
                              duration: undefined,
                            }));
                            const preferred = findWardOfficerAddress(
                              addresses,
                              issueType,
                              activeLetterDate,
                            );
                            if (preferred) {
                              setWardFields((prev) => ({
                                ...prev,
                                issueType,
                                duration: wardIssueRequiresDuration(issueType)
                                  ? prev.duration
                                  : '',
                              }));
                              handleWardToAddressSelect(preferred.id);
                              return;
                            }
                            setWardFields((prev) => ({
                              ...prev,
                              issueType,
                              toName: addressSelections.to
                                ? prev.toName
                                : getDefaultWardToName(issueType, letterLocale),
                              to: addressSelections.to
                                ? prev.to
                                : getDefaultWardToAddress(issueType, letterLocale),
                              duration: wardIssueRequiresDuration(issueType)
                                ? prev.duration
                                : '',
                            }));
                          }}
                          options={wardIssueComboboxOptions}
                          placeholder={lt('letterGeneration.placeholders.issueType')}
                        />
                      </FieldGroup>
                      )}
                      <LetterAddressField
                        label={lt('letterGeneration.fields.to')}
                        addressType={addressTypeForField('to')}
                        locale={letterLocale}
                        selectedAddressId={addressSelections.to}
                        addresses={addresses}
                        letterDate={activeLetterDate}
                        addressParts={manualAddressParts.to}
                        onAddressPartsChange={(parts) =>
                          handleManualAddressPartsChange('to', parts)
                        }
                        pincodeError={addressPincodeErrors.to}
                        error={fieldErrors.toAddress ?? fieldErrors.to}
                        required
                        nameLabel={lt('letterGeneration.fields.toName')}
                        namePlaceholder={lt('letterGeneration.placeholders.toName')}
                        nameValue={wardFields.toName}
                        nameRequired
                        nameError={fieldErrors.toName}
                        onNameChange={(value) => {
                          setWardFields((prev) => {
                            const addressText = formatAddressForManualKey(
                              manualAddressParts.to,
                              letterLocale,
                              'to',
                            );
                            return {
                              ...prev,
                              toName: value,
                              to: combineNameAndAddress(value, addressText, ',<br>', {
                                boldName: true,
                              }),
                            };
                          });
                          if (fieldErrors.toName) {
                            setFieldErrors((prev) => ({ ...prev, toName: undefined }));
                          }
                        }}
                        onSelectedAddressIdChange={(id) =>
                          handleWardToAddressSelect(id, wardFields.to)
                        }
                      />
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                        <FieldGroup
                          label={lt('letterGeneration.fields.complainantName')}
                          required
                          error={fieldErrors.complainantName}
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={wardFields.complainantName}
                            onValueChange={(complainantName) => {
                              bumpNameTranslateReqId('ward.complainantName');
                              setWardFields((prev) => ({ ...prev, complainantName }));
                              if (fieldErrors.complainantName) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  complainantName: undefined,
                                }));
                              }
                            }}
                            onBlur={() => {
                              void applyNameMarathiIfUnchanged(
                                'ward.complainantName',
                                wardFields.complainantName,
                                (translated, trimmed) => {
                                  setWardFields((prev) => {
                                    if (prev.complainantName.trim() !== trimmed) return prev;
                                    return { ...prev, complainantName: translated };
                                  });
                                },
                              );
                            }}
                            required
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.contactNo')}
                          required
                          error={fieldErrors.contactNo}
                        >
                          <Input
                            value={
                              wardFields.contactNo
                                ? toLocaleDigits(wardFields.contactNo, letterLocale)
                                : ''
                            }
                            onChange={(e) => {
                              if (lockContactNo) return;
                              setWardFields((prev) => ({
                                ...prev,
                                contactNo: normalizeContactNo(e.target.value),
                              }));
                              if (fieldErrors.contactNo) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  contactNo: undefined,
                                }));
                              }
                            }}
                            inputMode="numeric"
                            maxLength={10}
                            placeholder={lt('letterGeneration.placeholders.contactNo')}
                            required
                            readOnly={lockContactNo}
                            disabled={lockContactNo}
                          />
                        </FieldGroup>
                        <FieldGroup
                          label={lt('letterGeneration.fields.location')}
                          required
                          error={fieldErrors.location}
                          className="md:col-span-2"
                        >
                          <LocaleTextInput
                            locale={letterLocale}
                            value={wardFields.location}
                            onValueChange={(location) => {
                              setWardFields((prev) => ({ ...prev, location }));
                              if (fieldErrors.location) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  location: undefined,
                                }));
                              }
                            }}
                            placeholder={lt('letterGeneration.placeholders.location')}
                            required
                          />
                        </FieldGroup>
                        {wardIssueRequiresDuration(
                          resolveWardIssueType(wardFields.issueType),
                        ) ? (
                          <FieldGroup
                            label={lt('letterGeneration.fields.duration')}
                            required
                            error={fieldErrors.duration}
                            className="md:col-span-2"
                          >
                            <LocaleTextInput
                              locale={letterLocale}
                              value={wardFields.duration}
                              onValueChange={(duration) => {
                                setWardFields((prev) => ({ ...prev, duration }));
                                if (fieldErrors.duration) {
                                  setFieldErrors((prev) => ({
                                    ...prev,
                                    duration: undefined,
                                  }));
                                }
                              }}
                              placeholder={lt('letterGeneration.placeholders.duration')}
                              required
                            />
                          </FieldGroup>
                        ) : null}
                      </div>
                    </TabsContent>

                    {customPlaceholders.length > 0 ? (
                      <div className="mt-6 space-y-4 border-t pt-4">
                        <div className="space-y-1">
                          <h3 className="text-sm font-medium">
                            {t('letterGeneration.customFields.title')}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {t('letterGeneration.customFields.description')}
                          </p>
                        </div>
                        {customPlaceholders.map((key) => (
                          <FieldGroup
                            key={key}
                            label={humanizePlaceholderKey(key)}
                          >
                            <LocaleTextInput
                              locale={letterLocale}
                              value={customPlaceholderValues[key] ?? ''}
                              onValueChange={(value) => {
                                setCustomPlaceholderValues((prev) => ({
                                  ...prev,
                                  [key]: value,
                                }));
                              }}
                              placeholder={t(
                                'letterGeneration.customFields.placeholder',
                                { key },
                              )}
                            />
                          </FieldGroup>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                <div className="min-w-0 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-lg font-semibold">
                        {t('letterGeneration.previewTitle')}
                      </h2>
                      <p className="break-words text-sm text-muted-foreground">
                        {t('letterGeneration.paperSize.label', {
                          size: activePaperLabel,
                        })}
                        {formTab === 'general' ||
                        isRationLetterPaperType(formTab) ? (
                          <>
                            {' · '}
                            {t('letterGeneration.paperSize.hint')}
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-end gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 shrink-0"
                            onClick={() => setLivePreviewFullscreen(true)}
                            aria-label={t(
                              'letterGeneration.savedLetters.actions.fullscreen',
                            )}
                          >
                            <Maximize2 className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t('letterGeneration.savedLetters.actions.fullscreen')}
                        </TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 shrink-0"
                            onClick={() => setClearAllDialogOpen(true)}
                            aria-label={t('letterGeneration.clearAll')}
                          >
                            <Eraser className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t('letterGeneration.clearAll')}
                        </TooltipContent>
                      </Tooltip>
                      {clientOnly && !editingSavedLetter ? (
                        draftOutwardAddedRefNo &&
                        draftOutwardAddedRefNo === activeFullReferenceNo &&
                        parseReference(activeFullReferenceNo).number ? (
                          <>
                            <Button
                              asChild
                              type="button"
                              variant="outline"
                              className="h-10 w-full sm:w-auto"
                            >
                              <Link
                                href={`/modules/io-register?tab=outward&search=${encodeURIComponent(draftOutwardAddedRefNo)}`}
                              >
                                <ExternalLink className="mr-2 size-4 shrink-0" />
                                {t('letterGeneration.savedLetters.actions.goToOutward')}
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="h-10 w-full sm:w-auto"
                              onClick={() =>
                                handlePrintSavedLetter(buildDraftOutwardLetter())
                              }
                              disabled={printingLetterId === 'draft-letter'}
                            >
                              {printingLetterId === 'draft-letter' ? (
                                <Loader2 className="mr-2 size-4 shrink-0 animate-spin" />
                              ) : (
                                <Printer className="mr-2 size-4 shrink-0" />
                              )}
                              {t('letterGeneration.savedLetters.actions.print')}
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 w-full sm:w-auto"
                            onClick={openDraftOutwardDialog}
                            disabled={addingDraftToOutward}
                          >
                            {addingDraftToOutward ? (
                              <Loader2 className="mr-2 size-4 shrink-0 animate-spin" />
                            ) : (
                              <Send className="mr-2 size-4 shrink-0" />
                            )}
                            {t('letterGeneration.savedLetters.actions.addToOutward')}
                          </Button>
                        )
                      ) : null}
                      {!clientOnly && !editingIssuedLetter ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-10 w-10 shrink-0"
                              onClick={() => void handleSaveDraft()}
                              disabled={
                                isSaving ||
                                isSubmitting ||
                                isSendingForVerification
                              }
                              aria-label={t(
                                'letterGeneration.savedLetters.saveDraft',
                              )}
                            >
                              {isSaving &&
                              !isSubmitting &&
                              !isSendingForVerification ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Save className="size-4" />
                              )}
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t('letterGeneration.savedLetters.saveDraft')}
                        </TooltipContent>
                      </Tooltip>
                      ) : null}
                      {editingSavedLetter && !editingIssuedLetter ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-10 w-10 shrink-0"
                                onClick={() =>
                                  void handlePrintSavedLetter(editingSavedLetter)
                                }
                                disabled={
                                  isSaving ||
                                  isSubmitting ||
                                  isSendingForVerification ||
                                  printingLetterId === editingSavedLetter.id
                                }
                                aria-label={t(
                                  'letterGeneration.savedLetters.actions.print',
                                )}
                              >
                                {printingLetterId === editingSavedLetter.id ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <Printer className="size-4" />
                                )}
                              </Button>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t('letterGeneration.savedLetters.actions.print')}
                          </TooltipContent>
                        </Tooltip>
                      ) : null}
                      {showComposerVerification && !clientOnly && !editingIssuedLetter ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-10 w-10 shrink-0"
                              onClick={() => void handleSendForVerification()}
                              disabled={
                                isSaving ||
                                isSubmitting ||
                                isSendingForVerification
                              }
                              aria-label={t(
                                'letterGeneration.savedLetters.sendForVerification',
                              )}
                            >
                              {isSendingForVerification ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <ShieldCheck className="size-4" />
                              )}
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t(
                            'letterGeneration.savedLetters.sendForVerification',
                          )}
                        </TooltipContent>
                      </Tooltip>
                      ) : null}
                      {editingIssuedLetter ? (
                        <Button
                          type="button"
                          className="h-10 w-full sm:w-auto"
                          onClick={() => void handleSaveIssuedLetter()}
                          disabled={isSavingIssuedEdit}
                        >
                          {isSavingIssuedEdit ? (
                            <Loader2 className="mr-2 size-4 animate-spin" />
                          ) : (
                            <Save className="mr-2 size-4" />
                          )}
                          {t('letterGeneration.savedLetters.saveChanges')}
                        </Button>
                      ) : null}
                      {showComposerSubmit && !clientOnly && !editingIssuedLetter ? (
                      <Button
                        type="button"
                        className="h-10 w-full sm:w-auto"
                        onClick={() => void handleSubmitLetter()}
                        disabled={
                          isSaving || isSubmitting || isSendingForVerification
                        }
                      >
                        {isSubmitting ? (
                          <Loader2 className="mr-2 size-4 animate-spin" />
                        ) : (
                          <Check className="mr-2 size-4" />
                        )}
                        {t('letterGeneration.savedLetters.actions.submit')}
                      </Button>
                      ) : null}
                    </div>
                  </div>
                  <LetterPreview
                    html={activeBody}
                    paperSize={activePaperSize}
                    letterheadUrl={activeLetterheadUrl}
                    letterLocale={letterLocale}
                    variant="inline"
                  />
                </div>
              </div>
                </>
              )}
            </Tabs>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader className="p-4 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
            <div className="space-y-1">
              <CardTitle className="text-lg">
                {clientOnly
                  ? t('letterGeneration.clientOnly.issuedTitle')
                  : t('letterGeneration.savedLetters.title')}
              </CardTitle>
              <CardDescription>
                {clientOnly
                  ? t('letterGeneration.clientOnly.issuedDescription')
                  : t('letterGeneration.savedLetters.description')}
              </CardDescription>
            </div>
            <div className="text-sm text-muted-foreground sm:shrink-0 sm:text-right">
              {savedLettersLoading
                ? t('common.loading')
                : hasActiveSavedLetterFilters
                  ? t('letterGeneration.savedLetters.filteredCount', {
                    filtered: filteredSavedLetters.length,
                    total: savedLetters.length,
                  })
                  : t('letterGeneration.savedLetters.count', {
                    count: savedLetters.length,
                  })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6">
          {savedLetters.length === 0 ? (
            <div className="py-6 text-sm text-muted-foreground">
              {clientOnly
                ? t('letterGeneration.clientOnly.issuedEmpty')
                : t('letterGeneration.savedLetters.empty')}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-4">
                <FieldGroup label={t('letterGeneration.fields.letterType')}>
                  <Combobox
                    value={filterLetterType}
                    onValueChange={(value: SavedLetterTypeFilter) =>
                      setFilterLetterType(value)
                    }
                    options={savedLetterTypeFilterOptions}
                  />
                </FieldGroup>

                <FieldGroup label={t('letterGeneration.fields.referenceNo')}>
                  <Input
                    value={filterReference}
                    onChange={(e) => setFilterReference(e.target.value)}
                    placeholder={t('letterGeneration.placeholders.referenceNo')}
                  />
                </FieldGroup>

                <FieldGroup
                  label={t('letterGeneration.savedLetters.filters.dateRange')}
                  className="md:col-span-2"
                >
                  <DateRangePicker
                    startDate={filterStartDate}
                    endDate={filterEndDate}
                    onDateRangeChange={(start, end) => {
                      setFilterStartDate(start);
                      setFilterEndDate(end);
                    }}
                  />
                </FieldGroup>
              </div>

              {filteredSavedLetters.length === 0 ? (
                <div className="py-6 text-sm text-muted-foreground">
                  {t('letterGeneration.savedLetters.noFilterResults')}
                </div>
              ) : (
                <>
                  <div className="flex justify-stretch sm:justify-end">
                    <Button
                      variant="outline"
                      className="h-10 w-full sm:w-auto"
                      onClick={() => void refreshSavedLetters()}
                      disabled={savedLettersLoading}
                    >
                      {t('letterGeneration.savedLetters.refresh')}
                    </Button>
                  </div>

                  <div className="space-y-3 md:hidden">
                    {filteredSavedLetters.map((letter) => (
                      <div
                        key={letter.id}
                        className="space-y-3 rounded-lg border bg-card p-4 shadow-sm"
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <p className="break-all whitespace-normal font-medium">
                              {letter.referenceNo
                                ? formatReferenceForDisplay(letter.referenceNo, locale)
                                : '—'}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className="font-normal">
                                {t(
                                  `letterGeneration.savedLetters.status.${letterWorkflowStatus(letter.status)}`,
                                )}
                              </Badge>
                              {letter.printedAt ? (
                                <span className="text-xs font-normal text-amber-700 dark:text-amber-400">
                                  {t('letterGeneration.savedLetters.printedBadge')}
                                </span>
                              ) : null}
                            </div>
                            <p className="break-words text-sm text-muted-foreground">
                              {resolveTypeLabel(letter.letterType)} ·{' '}
                              {getLetterPaperLabel(resolveSavedLetterPaperSize(letter))}
                            </p>
                          </div>
                          <p className="shrink-0 text-xs text-muted-foreground sm:text-right">
                            {formatDisplayDateTimeIST(letter.createdAt)}
                          </p>
                        </div>
                        {renderSavedLetterActions(letter, 'stack')}
                      </div>
                    ))}
                  </div>

                  <div className="hidden min-w-0 overflow-x-auto md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>
                            {t('letterGeneration.savedLetters.columns.referenceNo')}
                          </TableHead>
                          <TableHead>{t('letterGeneration.savedLetters.columns.type')}</TableHead>
                          <TableHead>
                            {t('letterGeneration.savedLetters.columns.createdAt')}
                          </TableHead>
                          <TableHead className="text-right">
                            {t('letterGeneration.savedLetters.columns.actions')}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredSavedLetters.map((letter) => (
                          <TableRow key={letter.id}>
                            <TableCell className="font-medium">
                              {letter.referenceNo
                                ? formatReferenceForDisplay(letter.referenceNo, locale)
                                : '—'}
                              <Badge variant="outline" className="ml-2 align-middle font-normal">
                                {t(
                                  `letterGeneration.savedLetters.status.${letterWorkflowStatus(letter.status)}`,
                                )}
                              </Badge>
                              {letter.printedAt ? (
                                <span className="ml-2 text-xs font-normal text-amber-700 dark:text-amber-400">
                                  ({t('letterGeneration.savedLetters.printedBadge')})
                                </span>
                              ) : null}
                            </TableCell>
                            <TableCell>
                              {resolveTypeLabel(letter.letterType)}{' '}
                              <span className="text-muted-foreground">
                                ({getLetterPaperLabel(resolveSavedLetterPaperSize(letter))})
                              </span>
                            </TableCell>
                            <TableCell>
                              {formatDisplayDateTimeIST(letter.createdAt)}
                            </TableCell>
                            <TableCell className="text-right">
                              {renderSavedLetterActions(letter)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <Dialog
                    open={!!selectedSavedLetter}
                    onOpenChange={(open) => {
                      if (!open) {
                        setSelectedSavedLetterId(null);
                        setPreviewFullscreen(false);
                      }
                    }}
                  >
                    <DialogContent
                      className={cn(
                        'flex min-w-0 flex-col gap-3 overflow-hidden p-4 sm:gap-4 sm:p-6',
                        previewFullscreen
                          ? 'left-0 top-0 h-[100dvh] max-h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 rounded-none border-0 sm:rounded-none'
                          : 'h-[90dvh] max-h-[90dvh] w-[calc(100%-2rem)]',
                        !previewFullscreen &&
                          (selectedSavedLetter
                            ? getLetterPreviewDialogMaxWidthClass(
                                resolveSavedLetterPaperSize(selectedSavedLetter),
                              )
                            : 'max-w-3xl'),
                      )}
                    >
                      {selectedSavedLetter ? (
                        <>
                          <DialogHeader className="shrink-0 space-y-3 pr-12 text-left">
                            <div className="min-w-0 space-y-1.5">
                              <DialogTitle className="break-words text-base leading-snug sm:text-lg">
                                {selectedSavedLetter.title}{' '}
                                {selectedSavedLetter.referenceNo
                                  ? `- ${formatReferenceForDisplay(selectedSavedLetter.referenceNo, locale)}`
                                  : ''}
                              </DialogTitle>
                              <DialogDescription className="break-words">
                                {resolveTypeLabel(selectedSavedLetter.letterType)} ·{' '}
                                {t('letterGeneration.paperSize.label', {
                                  size: getLetterPaperLabel(
                                    resolveSavedLetterPaperSize(selectedSavedLetter),
                                  ),
                                })}
                                {' · '}
                                {t(
                                  `letterGeneration.savedLetters.status.${letterWorkflowStatus(selectedSavedLetter.status)}`,
                                )}
                              </DialogDescription>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <div
                                ref={setSavedPreviewToolbarEl}
                                className="flex items-center"
                              />
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="h-10 w-10 shrink-0"
                                    aria-label={
                                      previewFullscreen
                                        ? t(
                                            'letterGeneration.savedLetters.actions.exitFullscreen',
                                          )
                                        : t(
                                            'letterGeneration.savedLetters.actions.fullscreen',
                                          )
                                    }
                                    onClick={() =>
                                      setPreviewFullscreen((value) => !value)
                                    }
                                  >
                                    {previewFullscreen ? (
                                      <Minimize2 className="size-4" />
                                    ) : (
                                      <Maximize2 className="size-4" />
                                    )}
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {previewFullscreen
                                    ? t(
                                        'letterGeneration.savedLetters.actions.exitFullscreen',
                                      )
                                    : t(
                                        'letterGeneration.savedLetters.actions.fullscreen',
                                      )}
                                </TooltipContent>
                              </Tooltip>
                              {isInOutward(selectedSavedLetter) ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      asChild
                                      size="icon"
                                      variant="outline"
                                      className="h-10 w-10 shrink-0"
                                    >
                                      <Link
                                        href={buildOutwardEntryHref(
                                          selectedSavedLetter,
                                        )}
                                        aria-label={t(
                                          'letterGeneration.savedLetters.actions.goToOutward',
                                        )}
                                      >
                                        <ExternalLink className="size-4" />
                                      </Link>
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t(
                                      'letterGeneration.savedLetters.actions.goToOutward',
                                    )}
                                  </TooltipContent>
                                </Tooltip>
                              ) : (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex">
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        className="h-10 w-10 shrink-0"
                                        aria-label={t(
                                          'letterGeneration.savedLetters.actions.addToOutward',
                                        )}
                                        onClick={() =>
                                          void handleAddLetterToOutward(
                                            selectedSavedLetter,
                                          )
                                        }
                                        disabled={
                                          addingToOutwardLetterId ===
                                          selectedSavedLetter.id
                                        }
                                      >
                                        {addingToOutwardLetterId ===
                                        selectedSavedLetter.id ? (
                                          <Loader2 className="size-4 animate-spin" />
                                        ) : (
                                          <Send className="size-4" />
                                        )}
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t(
                                      'letterGeneration.savedLetters.actions.addToOutward',
                                    )}
                                  </TooltipContent>
                                </Tooltip>
                              )}
                              {clientOnly ? null : (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      asChild
                                      size="icon"
                                      variant="outline"
                                      className="h-10 w-10 shrink-0"
                                    >
                                      <Link
                                        href={`/modules/gov-follow-up?new=1&letterId=${selectedSavedLetter.id}`}
                                        aria-label={t('govFollowUp.startFollowUp')}
                                      >
                                        <PhoneCall className="size-4" />
                                      </Link>
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t('govFollowUp.startFollowUp')}
                                  </TooltipContent>
                                </Tooltip>
                              )}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="h-10 w-10 shrink-0"
                                    aria-label={t(
                                      'letterGeneration.savedLetters.actions.edit',
                                    )}
                                    onClick={() =>
                                      handleEditLetter(selectedSavedLetter)
                                    }
                                  >
                                    <Pencil className="size-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {t(
                                    'letterGeneration.savedLetters.actions.edit',
                                  )}
                                </TooltipContent>
                              </Tooltip>
                              {!letterIsSubmitted(selectedSavedLetter.status) ? (
                                <>
                                  {letterWorkflowStatus(selectedSavedLetter.status) ===
                                  'draft' ? (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="inline-flex">
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="outline"
                                          className="h-10 w-10 shrink-0"
                                          aria-label={t(
                                            'letterGeneration.savedLetters.sendForVerification',
                                          )}
                                          onClick={() =>
                                            void handleSendSavedDraftForVerification(
                                              selectedSavedLetter,
                                            )
                                          }
                                          disabled={
                                            verifyingLetterId ===
                                              selectedSavedLetter.id ||
                                            submittingLetterId ===
                                              selectedSavedLetter.id
                                          }
                                        >
                                          {verifyingLetterId ===
                                          selectedSavedLetter.id ? (
                                            <Loader2 className="size-4 animate-spin" />
                                          ) : (
                                            <ShieldCheck className="size-4" />
                                          )}
                                        </Button>
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      {t(
                                        'letterGeneration.savedLetters.sendForVerification',
                                      )}
                                    </TooltipContent>
                                  </Tooltip>
                                  ) : null}
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="inline-flex">
                                        <Button
                                          type="button"
                                          size="icon"
                                          className="h-10 w-10 shrink-0"
                                          aria-label={t(
                                            'letterGeneration.savedLetters.actions.submit',
                                          )}
                                          onClick={() =>
                                            void handleSubmitSavedDraft(
                                              selectedSavedLetter,
                                            )
                                          }
                                          disabled={
                                            submittingLetterId ===
                                              selectedSavedLetter.id ||
                                            verifyingLetterId ===
                                              selectedSavedLetter.id
                                          }
                                        >
                                          {submittingLetterId ===
                                          selectedSavedLetter.id ? (
                                            <Loader2 className="size-4 animate-spin" />
                                          ) : (
                                            <Check className="size-4" />
                                          )}
                                        </Button>
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      {t(
                                        'letterGeneration.savedLetters.actions.submit',
                                      )}
                                    </TooltipContent>
                                  </Tooltip>
                                </>
                              ) : null}
                              {isAdmin &&
                              letterWorkflowStatus(selectedSavedLetter.status) ===
                                'pending_verification' ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex">
                                      <Button
                                        type="button"
                                        size="icon"
                                        className="h-10 w-10 shrink-0"
                                        aria-label={t(
                                          'letterGeneration.savedLetters.actions.approve',
                                        )}
                                        onClick={() =>
                                          void handleApproveLetter(
                                            selectedSavedLetter,
                                          )
                                        }
                                        disabled={
                                          approvingLetterId ===
                                          selectedSavedLetter.id
                                        }
                                      >
                                        {approvingLetterId ===
                                        selectedSavedLetter.id ? (
                                          <Loader2 className="size-4 animate-spin" />
                                        ) : (
                                          <Check className="size-4" />
                                        )}
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t(
                                      'letterGeneration.savedLetters.actions.approve',
                                    )}
                                  </TooltipContent>
                                </Tooltip>
                              ) : null}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-flex">
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="outline"
                                      className="h-10 w-10 shrink-0"
                                      aria-label={t(
                                        'letterGeneration.savedLetters.actions.print',
                                      )}
                                      onClick={() =>
                                        void handlePrintSavedLetter(
                                          selectedSavedLetter,
                                        )
                                      }
                                      disabled={
                                        printingLetterId === selectedSavedLetter.id
                                      }
                                    >
                                      {printingLetterId ===
                                      selectedSavedLetter.id ? (
                                        <Loader2 className="size-4 animate-spin" />
                                      ) : (
                                        <Printer className="size-4" />
                                      )}
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {t(
                                    'letterGeneration.savedLetters.actions.print',
                                  )}
                                </TooltipContent>
                              </Tooltip>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-flex">
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="outline"
                                      className="h-10 w-10 shrink-0"
                                      aria-label={t(
                                        'letterGeneration.savedLetters.actions.download',
                                      )}
                                      onClick={() =>
                                        void handleDownloadSavedLetter(
                                          selectedSavedLetter,
                                        )
                                      }
                                      disabled={
                                        downloadingLetterId ===
                                        selectedSavedLetter.id
                                      }
                                    >
                                      {downloadingLetterId ===
                                      selectedSavedLetter.id ? (
                                        <Loader2 className="size-4 animate-spin" />
                                      ) : (
                                        <FileDown className="size-4" />
                                      )}
                                    </Button>
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {t(
                                    'letterGeneration.savedLetters.actions.download',
                                  )}
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </DialogHeader>
                          <div className="min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overflow-y-auto">
                            <LetterPreview
                              html={selectedSavedLetter.renderedHtml}
                              paperSize={resolveSavedLetterPaperSize(selectedSavedLetter)}
                              letterheadUrl={resolveLetterheadUrl(
                                resolveSavedLetterPaperSize(selectedSavedLetter),
                                letterMasters.find(
                                  (m) => m.id === selectedSavedLetter.letterMasterId,
                                )?.letterheadUrl,
                              )}
                              letterLocale={selectedSavedLetter.letterLocale}
                              variant="modal"
                              toolbarTarget={savedPreviewToolbarEl}
                            />
                          </div>
                        </>
                      ) : null}
                    </DialogContent>
                  </Dialog>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {clientOnly ? (
        <p className="text-sm text-muted-foreground">
          {t('letterGeneration.clientOnly.hint')}
        </p>
      ) : null}

      {clientOnly ? (
        <Dialog
          open={draftOutwardDialogOpen}
          onOpenChange={(open) => {
            if (!addingDraftToOutward) setDraftOutwardDialogOpen(open);
          }}
        >
          <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {t('letterGeneration.savedLetters.actions.addToOutward')}
              </DialogTitle>
              <DialogDescription>
                {t('letterGeneration.savedLetters.addToOutwardDescription')}
              </DialogDescription>
            </DialogHeader>
            {(() => {
              const draftLetter = buildDraftOutwardLetter();
              const ccLines =
                formTab === 'general'
                  ? collectGeneralLetterCcLines(generalFields)
                  : [];
              const rows: Array<[string, string]> = [
                [
                  t('letterGeneration.fields.referenceNo'),
                  activeFullReferenceNo || '—',
                ],
                [t('register.to'), deriveOutwardRecipient(draftLetter)],
                [
                  t('letterGeneration.fields.subject'),
                  deriveLetterSubject(draftLetter),
                ],
              ];
              return (
                <dl className="grid min-w-0 grid-cols-1 gap-3 text-sm">
                  {rows.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="break-words font-medium">{value}</dd>
                    </div>
                  ))}
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      {t('register.cc')}
                    </dt>
                    <dd className="break-words">
                      {ccLines.length > 0 ? (
                        <ol className="list-decimal space-y-1 pl-5">
                          {ccLines.map((line, index) => (
                            <li key={`${index}-${line}`}>{line}</li>
                          ))}
                        </ol>
                      ) : (
                        <span className="text-muted-foreground">
                          {t('letterGeneration.savedLetters.addToOutwardNoCc')}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              );
            })()}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full sm:w-auto"
                onClick={() => setDraftOutwardDialogOpen(false)}
                disabled={addingDraftToOutward}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                className="h-10 w-full sm:w-auto"
                onClick={() => void handleAddDraftToOutward()}
                disabled={addingDraftToOutward}
              >
                {addingDraftToOutward ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Send className="mr-2 size-4" />
                )}
                {t('letterGeneration.savedLetters.actions.addToOutward')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}

      <Dialog
        open={livePreviewFullscreen}
        onOpenChange={setLivePreviewFullscreen}
      >
        <DialogContent className="left-0 top-0 flex h-[100dvh] max-h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-3 overflow-hidden rounded-none border-0 p-3 sm:gap-4 sm:rounded-none sm:p-4">
          <DialogHeader className="shrink-0 space-y-3 pr-12 text-left">
            <div className="min-w-0 space-y-1">
              <DialogTitle className="text-base sm:text-lg">
                {t('letterGeneration.previewTitle')}
              </DialogTitle>
              <DialogDescription className="break-words">
                {t('letterGeneration.paperSize.label', {
                  size: activePaperLabel,
                })}
              </DialogDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                ref={setLivePreviewToolbarEl}
                className="flex items-center"
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-10 w-10 shrink-0"
                    aria-label={t(
                      'letterGeneration.savedLetters.actions.exitFullscreen',
                    )}
                    onClick={() => setLivePreviewFullscreen(false)}
                  >
                    <Minimize2 className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t('letterGeneration.savedLetters.actions.exitFullscreen')}
                </TooltipContent>
              </Tooltip>
            </div>
          </DialogHeader>
          <div className="min-h-0 min-w-0 w-full flex-1 overflow-x-hidden overflow-y-auto">
            <LetterPreview
              html={activeBody}
              paperSize={activePaperSize}
              letterheadUrl={activeLetterheadUrl}
              letterLocale={letterLocale}
              variant="modal"
              toolbarTarget={livePreviewToolbarEl}
            />
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={clearAllDialogOpen}
        onOpenChange={setClearAllDialogOpen}
        title={t('letterGeneration.clearAllConfirmTitle')}
        description={t('letterGeneration.clearAllConfirmDescription')}
        confirmText={t('letterGeneration.clearAll')}
        cancelText={t('common.cancel')}
        variant="destructive"
        onConfirm={confirmClearAll}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) setLetterToDelete(null);
        }}
        title={t('letterGeneration.savedLetters.deleteConfirmTitle')}
        description={t('letterGeneration.savedLetters.deleteConfirmDescription')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="destructive"
        onConfirm={() => void confirmDeleteSavedLetter()}
      />

      <ConfirmDialog
        open={printPaperDialogOpen}
        onOpenChange={(open) => {
          setPrintPaperDialogOpen(open);
          if (!open) setLetterPendingPrint(null);
        }}
        title={t('letterGeneration.printPaperSize.title')}
        description={printPaperSizeInfo}
        confirmText={t('letterGeneration.printPaperSize.confirm')}
        cancelText={t('common.cancel')}
        onConfirm={confirmPrintPaperSize}
      />

      <ConfirmDialog
        open={reprintDialogOpen}
        onOpenChange={(open) => {
          setReprintDialogOpen(open);
          if (!open) {
            setLetterPendingPrint(null);
            setReprintWarning('');
          }
        }}
        title={t('letterGeneration.savedLetters.reprintConfirmTitle')}
        description={reprintWarning}
        confirmText={t('letterGeneration.savedLetters.actions.reprintConfirm')}
        cancelText={t('common.cancel')}
        onConfirm={confirmReprintSavedLetter}
      />
    </div>
  );
}
