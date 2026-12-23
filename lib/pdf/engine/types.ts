export type PdfPaperFormat = 'a4' | 'a5' | 'b5';

export type PdfTypeface = 'default' | 'letter';

export type PdfOrientation = 'portrait' | 'landscape';

export type PdfExpectedField = {
  field: string;
  value: string;
  recordId?: string;
};

export type PdfDocumentInfo = {
  title?: string;
  subject?: string;
  author?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
};

export type PdfHeaderOptions = {
  lines: string[];
  heightMm?: number;
  drawRule?: boolean;
};

export type PdfFooterOptions = {
  heightMm?: number;
  showPageNumbers?: boolean;
};

export type PdfPageBackground = {
  /** Same-origin path such as `/images/letterheads/sana-malik-a4.jpg`. */
  imageUrl?: string;
  headerHeightMm: number;
  firstPageOnly?: boolean;
};

export type PdfMarginMm =
  | number
  | {
      top: number;
      right: number;
      bottom: number;
      left: number;
    };

export type PdfExportRequest = {
  documentType: string;
  html: string;
  css?: string;
  fileName?: string;
  format?: PdfPaperFormat;
  orientation?: PdfOrientation;
  marginMm?: PdfMarginMm;
  header?: PdfHeaderOptions;
  footer?: PdfFooterOptions;
  pageBackground?: PdfPageBackground;
  captureWidthPx?: number;
  /** `letter` uses the letter font (default: the common Noto stack). */
  typeface?: PdfTypeface;
  documentInfo?: PdfDocumentInfo;
  expectedFields?: PdfExpectedField[];
  /**
   * Compare every rendered line with the extracted PDF text (default true).
   * `expectedFields` are always checked.
   */
  validateHtmlText?: boolean;
};

export type PdfValidationIssue = {
  documentType: string;
  field: string;
  recordId?: string;
  message: string;
};

export class PdfValidationError extends Error {
  readonly issues: PdfValidationIssue[];

  constructor(issues: PdfValidationIssue[]) {
    super(
      issues[0]?.message ??
        'PDF export validation failed. The document was not generated.',
    );
    this.name = 'PdfValidationError';
    this.issues = issues;
  }
}

export const PDF_FONT_STACK =
  '"Noto Sans", "Noto Sans Devanagari", "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Noto Sans Symbols 2", sans-serif';

/** Letters are set in Sakal Marathi; other scripts and symbols fall back to Noto. */
export const LETTER_FONT_STACK = `"Sakal Marathi", ${PDF_FONT_STACK}`;

export const PAPER_DIMENSIONS_MM: Record<
  PdfPaperFormat,
  { widthMm: number; heightMm: number }
> = {
  a4: { widthMm: 210, heightMm: 297 },
  a5: { widthMm: 148, heightMm: 210 },
  b5: { widthMm: 176, heightMm: 250 },
};
