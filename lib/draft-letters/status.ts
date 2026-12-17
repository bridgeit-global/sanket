import type { DraftLetterStatus } from '@/lib/draft-letters/types';

export const DRAFT_STATUS_LABELS: Record<
  DraftLetterStatus,
  { en: string; mr: string }
> = {
  draft: { en: 'Draft', mr: 'मसुदा' },
  pending_approval: { en: 'Pending Approval', mr: 'मंजुरी प्रलंबित' },
  approved: { en: 'Approved', mr: 'मंजूर' },
  outward_registered: { en: 'Outward Registered', mr: 'बाह्य नोंद झाली' },
  signed: { en: 'Signed', mr: 'स्वाक्षरी झाली' },
  partially_dispatched: { en: 'Partially Dispatched', mr: 'अंशतः प्रेषित' },
  dispatched: { en: 'Dispatched', mr: 'प्रेषित' },
  reply_awaited: { en: 'Reply Awaited', mr: 'प्रत्युत्तर प्रतीक्षेत' },
  reply_received: { en: 'Reply Received', mr: 'प्रत्युत्तर प्राप्त' },
  closed: { en: 'Closed', mr: 'बंद' },
  cancelled: { en: 'Cancelled', mr: 'रद्द' },
};

export function canSubmitForApproval(status: DraftLetterStatus): boolean {
  return status === 'draft';
}

export function canApprove(status: DraftLetterStatus): boolean {
  return status === 'pending_approval';
}

export function canRegisterOutward(status: DraftLetterStatus): boolean {
  return status === 'approved';
}

export function canCancelOutward(status: DraftLetterStatus): boolean {
  return (
    status === 'outward_registered' ||
    status === 'signed' ||
    status === 'partially_dispatched' ||
    status === 'dispatched' ||
    status === 'reply_awaited'
  );
}

export function isComposerLocked(status: DraftLetterStatus): boolean {
  return (
    status === 'outward_registered' ||
    status === 'signed' ||
    status === 'partially_dispatched' ||
    status === 'dispatched' ||
    status === 'reply_awaited' ||
    status === 'reply_received' ||
    status === 'closed' ||
    status === 'cancelled'
  );
}