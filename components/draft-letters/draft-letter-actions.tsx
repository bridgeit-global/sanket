'use client';

import {
  Ban,
  Check,
  Copy,
  Download,
  FileType,
  Maximize2,
  Printer,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  canApprove,
  canCancelOutward,
  canRegisterOutward,
  canSubmitForApproval,
  DRAFT_STATUS_LABELS,
} from '@/lib/draft-letters/status';
import { draftLabel } from '@/lib/draft-letters/labels';
import type { DraftLetterRecord } from '@/lib/draft-letters/types';
export function DraftLetterActions({
  draft,
  appLocale,
  onSave,
  onPreview,
  onReset,
  onDuplicate,
  onSubmitForApproval,
  onApprove,
  onRegisterOutward,
  onDownloadPdf,
  onDownloadWord,
  onPrint,
  onCancelOutward,
}: {
  draft: DraftLetterRecord;
  appLocale: 'en' | 'mr';
  onSave: () => void;
  onPreview: () => void;
  onReset: () => void;
  onDuplicate: () => void;
  onSubmitForApproval: () => void;
  onApprove: () => void;
  onRegisterOutward: () => void;
  onDownloadPdf: () => void;
  onDownloadWord: () => void;
  onPrint: () => void;
  onCancelOutward: () => void;
}) {
  const statusLabel =
    appLocale === 'mr'
      ? DRAFT_STATUS_LABELS[draft.status].mr
      : DRAFT_STATUS_LABELS[draft.status].en;

  const btn = (
    label: string,
    onClick: () => void,
    opts?: { disabled?: boolean; variant?: 'default' | 'outline' | 'destructive' },
    icon?: React.ReactNode,
  ) => (
    <Button
      type="button"
      variant={opts?.variant ?? 'outline'}
      className="h-10 w-full sm:w-auto"
      disabled={opts?.disabled}
      onClick={onClick}
    >
      {icon ? <span className="mr-2">{icon}</span> : null}
      {label}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Status</span>
        <Badge variant="secondary">{statusLabel}</Badge>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {btn('Save Draft', onSave, {}, <Save className="h-4 w-4" />)}
        {btn('Preview', onPreview, {}, <Maximize2 className="h-4 w-4" />)}
        {btn('Reset', onReset, { variant: 'outline' }, <RotateCcw className="h-4 w-4" />)}
        {btn('Duplicate', onDuplicate, {}, <Copy className="h-4 w-4" />)}
        {btn(
          'Submit for Approval',
          onSubmitForApproval,
          { disabled: !canSubmitForApproval(draft.status) },
          <Send className="h-4 w-4" />,
        )}
        {btn(
          'Approve',
          onApprove,
          { disabled: !canApprove(draft.status), variant: 'default' },
          <Check className="h-4 w-4" />,
        )}
        {btn(
          'Register Outward',
          onRegisterOutward,
          { disabled: !canRegisterOutward(draft.status), variant: 'default' },
          <Send className="h-4 w-4" />,
        )}
        {btn('Download PDF', onDownloadPdf, {}, <Download className="h-4 w-4" />)}
        {btn('Download Word', onDownloadWord, {}, <FileType className="h-4 w-4" />)}
        {btn('Print', onPrint, {}, <Printer className="h-4 w-4" />)}
        {btn(
          'Cancel Outward',
          onCancelOutward,
          {
            disabled: !canCancelOutward(draft.status),
            variant: 'destructive',
          },
          <Ban className="h-4 w-4" />,
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {draftLabel(draft.language, 'mockDownload')}
      </p>
    </div>
  );
}