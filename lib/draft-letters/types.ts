export type DraftLetterLanguage = 'mr' | 'en' | 'hi';

export type DraftLetterStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'outward_registered'
  | 'signed'
  | 'partially_dispatched'
  | 'dispatched'
  | 'reply_awaited'
  | 'reply_received'
  | 'closed'
  | 'cancelled';

export interface StatusHistoryEntry {
  id: string;
  status: DraftLetterStatus;
  at: string;
  by: string;
  note?: string;
}

export interface AddressBlockRecord {
  id: string;
  authorityCategory: string;
  organisation: string;
  department: string;
  office: string;
  designation: string;
  officerName: string;
  addressMr: string;
  addressEn: string;
  addressHi: string;
  preferredSalutation?: string;
  active: boolean;
}

export interface RecipientEntry {
  id: string;
  addressBlockId?: string | null;
  holderName: string;
  addressBlock: string;
  manual: boolean;
}

export interface CcRecipientEntry extends RecipientEntry {
  remark: string;
}

export interface ReferenceEntry {
  id: string;
  text: string;
  linkedOutwardId?: string;
  linkedInwardId?: string;
}

export interface TableCellMerge {
  colSpan: number;
  rowSpan: number;
}

export interface BodyTableBlock {
  id: string;
  kind: 'table';
  caption?: string;
  columns: string[];
  rows: string[][];
  headerRow: boolean;
  columnWidths?: number[];
  mergedCells?: Record<string, TableCellMerge>;
}

export interface BodyParagraphBlock {
  id: string;
  kind: 'paragraph';
  html: string;
}

export type BodyBlock = BodyParagraphBlock | BodyTableBlock;

export interface EnclosureEntry {
  id: string;
  title: string;
  documentNumber: string;
  documentDate: string;
  pageCount: number;
  displayInLetter: boolean;
  includeInDispatch: boolean;
  mergeWithLetterPdf: boolean;
  fileName?: string;
}

export interface InternalAttachmentEntry {
  id: string;
  fileName: string;
  note?: string;
}

export interface DispatchEntry {
  recipientKey: string;
  recipientLabel: string;
  mode: string;
  dispatchedAt: string;
  dispatchedBy: string;
  trackingNumber: string;
  acknowledgement: string;
  deliveryStatus: string;
  remarks: string;
}

export interface OutwardRegisterSnapshot {
  outwardNumber: string;
  registeredAt: string;
  registeredBy: string;
}

export interface DraftLetterRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: DraftLetterStatus;
  statusHistory: StatusHistoryEntry[];
  documentTypeCode: string;
  language: DraftLetterLanguage;
  letterheadTemplateId: string;
  provisionalOutwardNo: string;
  finalOutwardNo?: string;
  letterDate: string;
  primaryRecipients: RecipientEntry[];
  subject: string;
  references: ReferenceEntry[];
  salutation: string;
  bodyBlocks: BodyBlock[];
  closingText: string;
  signatureBlockId: string;
  postSignatureHtml: string;
  enclosureHeading: string;
  enclosures: EnclosureEntry[];
  ccRecipients: CcRecipientEntry[];
  internalAttachments: InternalAttachmentEntry[];
  outward?: OutwardRegisterSnapshot;
  dispatches: DispatchEntry[];
  cancellationReason?: string;
}

export interface DraftLettersPersistedState {
  drafts: DraftLetterRecord[];
  customAddressBlocks: AddressBlockRecord[];
  sequenceByDocumentType: Record<string, number>;
}