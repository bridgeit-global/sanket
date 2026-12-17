import type { DraftLetterLanguage } from '@/lib/draft-letters/types';

type LabelKey =
  | 'title'
  | 'newDraft'
  | 'backToList'
  | 'search'
  | 'documentType'
  | 'language'
  | 'letterhead'
  | 'outwardNo'
  | 'date'
  | 'primaryRecipient'
  | 'holderName'
  | 'address'
  | 'addRecipient'
  | 'subject'
  | 'references'
  | 'addReference'
  | 'salutation'
  | 'body'
  | 'addParagraph'
  | 'addTable'
  | 'closing'
  | 'signatureBlock'
  | 'postSignature'
  | 'enclosures'
  | 'addEnclosure'
  | 'cc'
  | 'addCc'
  | 'internalAttachments'
  | 'addInternal'
  | 'preview'
  | 'formTitle'
  | 'provisionalNote'
  | 'saveToMaster'
  | 'manualAddress'
  | 'authorityCategory'
  | 'organisation'
  | 'department'
  | 'office'
  | 'designation'
  | 'addressBlock'
  | 'universalSearch'
  | 'all'
  | 'duplicateRecipient'
  | 'statusHistory'
  | 'outwardCard'
  | 'dispatchTitle'
  | 'actions'
  | 'mockDownload';

const LABELS: Record<LabelKey, { en: string; mr: string; hi: string }> = {
  title: {
    en: 'Draft Letters',
    mr: 'मसुदा पत्रे',
    hi: 'Draft Letters',
  },
  newDraft: { en: 'New draft', mr: 'नवीन मसुदा', hi: 'New draft' },
  backToList: { en: 'All drafts', mr: 'सर्व मसुदे', hi: 'All drafts' },
  search: { en: 'Search drafts', mr: 'मसुदे शोधा', hi: 'Search drafts' },
  documentType: { en: 'Document type', mr: 'दस्तऐवज प्रकार', hi: 'Document type' },
  language: { en: 'Language', mr: 'भाषा', hi: 'Language' },
  letterhead: { en: 'Letterhead', mr: 'पत्रशीर्ष', hi: 'Letterhead' },
  outwardNo: { en: 'Outward no.', mr: 'संदर्भ क्र.', hi: 'Outward no.' },
  date: { en: 'Date', mr: 'दिनांक', hi: 'Date' },
  primaryRecipient: { en: 'To', mr: 'प्रति', hi: 'To' },
  holderName: { en: 'Holder name', mr: 'धारक नाव', hi: 'Holder name' },
  address: { en: 'Address', mr: 'पत्ता', hi: 'Address' },
  addRecipient: {
    en: 'Add recipient',
    mr: 'दुसरा पत्ता जोडा',
    hi: 'Add recipient',
  },
  subject: { en: 'Subject', mr: 'विषय', hi: 'Subject' },
  references: { en: 'References', mr: 'संदर्भ', hi: 'References' },
  addReference: { en: 'Add reference', mr: 'संदर्भ जोडा', hi: 'Add reference' },
  salutation: { en: 'Salutation', mr: 'संबोधन', hi: 'Salutation' },
  body: { en: 'Letter body', mr: 'पत्राचा मजकूर', hi: 'Letter body' },
  addParagraph: { en: 'Add paragraph', mr: 'परिच्छेद जोडा', hi: 'Add paragraph' },
  addTable: { en: 'Add table', mr: 'तक्ता जोडा', hi: 'Add table' },
  closing: { en: 'Closing', mr: 'पत्राचा शेवट', hi: 'Closing' },
  signatureBlock: {
    en: 'Signature block',
    mr: 'स्वाक्षरी ब्लॉक',
    hi: 'Signature block',
  },
  postSignature: {
    en: 'Below signature',
    mr: 'स्वाक्षरीखालील मजकूर',
    hi: 'Below signature',
  },
  enclosures: { en: 'Enclosures', mr: 'सोबत / संलग्नक', hi: 'Enclosures' },
  addEnclosure: { en: 'Add enclosure', mr: 'संलग्नक जोडा', hi: 'Add enclosure' },
  cc: { en: 'CC', mr: 'प्रत', hi: 'CC' },
  addCc: { en: 'Add CC recipient', mr: 'प्रत पत्ता जोडा', hi: 'Add CC recipient' },
  internalAttachments: {
    en: 'Internal attachments',
    mr: 'कार्यालयीन संलग्नक',
    hi: 'Internal attachments',
  },
  addInternal: { en: 'Add file', mr: 'फाईल जोडा', hi: 'Add file' },
  preview: { en: 'Live preview', mr: 'पूर्वावलोकन', hi: 'Live preview' },
  formTitle: { en: 'Letter details', mr: 'पत्र तपशील', hi: 'Letter details' },
  provisionalNote: {
    en: 'Provisional — final number on outward registration',
    mr: 'तात्कालिक — अंतिम क्रमांक बाह्य नोंदीवर',
    hi: 'Provisional — final number on outward registration',
  },
  saveToMaster: {
    en: 'Save to address catalog (this browser)',
    mr: 'पत्ता नोंदवहीमध्ये जतन करा (या ब्राउझरमध्ये)',
    hi: 'Save to address catalog (this browser)',
  },
  manualAddress: { en: 'Manual entry', mr: 'स्वतः लिहा', hi: 'Manual entry' },
  authorityCategory: {
    en: 'Authority category',
    mr: 'अधिकार प्रकार',
    hi: 'Authority category',
  },
  organisation: { en: 'Organisation', mr: 'संघटना', hi: 'Organisation' },
  department: { en: 'Department', mr: 'विभाग', hi: 'Department' },
  office: { en: 'Office / jurisdiction', mr: 'कार्यालय', hi: 'Office / jurisdiction' },
  designation: { en: 'Designation', mr: 'पदनाम', hi: 'Designation' },
  addressBlock: { en: 'Address block', mr: 'पत्ता ब्लॉक', hi: 'Address block' },
  universalSearch: {
    en: 'Search all addresses',
    mr: 'सर्व पत्ते शोधा',
    hi: 'Search all addresses',
  },
  all: { en: 'All', mr: 'सर्व', hi: 'All' },
  duplicateRecipient: {
    en: 'This recipient is already on the letter',
    mr: 'हा पत्ता आधीच जोडलेला आहे',
    hi: 'This recipient is already on the letter',
  },
  statusHistory: { en: 'Status history', mr: 'स्थिती इतिहास', hi: 'Status history' },
  outwardCard: {
    en: 'Outward register (mock)',
    mr: 'बाह्य नोंद (नमुना)',
    hi: 'Outward register (mock)',
  },
  dispatchTitle: { en: 'Dispatch', mr: 'प्रेषण', hi: 'Dispatch' },
  actions: { en: 'Actions', mr: 'क्रिया', hi: 'Actions' },
  mockDownload: {
    en: 'File export is not connected in this UI mock.',
    mr: 'या नमुना स्क्रीनवर फाईल निर्मिती जोडलेली नाही.',
    hi: 'File export is not connected in this UI mock.',
  },
};

export function draftLabel(
  language: DraftLetterLanguage,
  key: LabelKey,
): string {
  const row = LABELS[key];
  if (language === 'mr') return row.mr;
  if (language === 'hi') return row.hi;
  return row.en;
}