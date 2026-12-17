'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { draftLabel } from '@/lib/draft-letters/labels';
import { DISPATCH_MODES } from '@/lib/draft-letters/sample-catalog';
import type { DispatchEntry, DraftLetterRecord } from '@/lib/draft-letters/types';
import { formatDisplayDateTimeIST } from '@/lib/ist-date';

function dispatchLabel(
  modeId: string,
  language: DraftLetterRecord['language'],
) {
  const row = DISPATCH_MODES.find((m) => m.id === modeId);
  if (!row) return modeId;
  return language === 'en' ? row.labelEn : row.labelMr;
}

export function DraftLetterOutwardCard({
  draft,
}: {
  draft: DraftLetterRecord;
}) {
  if (!draft.outward) return null;
  const language = draft.language;
  return (
    <Card>
      <CardHeader className="p-4">
        <CardTitle className="text-base">
          {draftLabel(language, 'outwardCard')}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 p-4 pt-0 md:grid-cols-2">
        <div>
          <div className="text-sm text-muted-foreground">Outward number</div>
          <div className="font-medium">
            {draft.finalOutwardNo ?? draft.outward.outwardNumber}
          </div>
        </div>
        <div>
          <div className="text-sm text-muted-foreground">Registered at (IST)</div>
          <div className="font-medium">
            {formatDisplayDateTimeIST(draft.outward.registeredAt)}
          </div>
        </div>
        <div>
          <div className="text-sm text-muted-foreground">Registered by</div>
          <div className="font-medium">{draft.outward.registeredBy}</div>
        </div>
        <div className="md:col-span-2">
          <div className="text-sm text-muted-foreground">Subject</div>
          <div className="break-words font-medium">{draft.subject || '—'}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export function DraftLetterDispatchPanel({
  draft,
  userDisplayName,
  onUpdateDispatches,
}: {
  draft: DraftLetterRecord;
  userDisplayName: string;
  onUpdateDispatches: (dispatches: DispatchEntry[]) => void;
}) {
  const language = draft.language;
  if (
    draft.status !== 'outward_registered' &&
    draft.status !== 'signed' &&
    draft.status !== 'partially_dispatched' &&
    draft.status !== 'dispatched' &&
    draft.status !== 'reply_awaited' &&
    draft.status !== 'reply_received' &&
    draft.status !== 'closed'
  ) {
    return null;
  }

  const recipients: { key: string; label: string }[] = [
    ...draft.primaryRecipients
      .filter((r) => r.addressBlock.trim() || r.holderName.trim())
      .map((r, i) => ({
        key: `primary-${r.id}`,
        label: `To ${i + 1}: ${r.holderName || r.addressBlock.slice(0, 40)}`,
      })),
    ...draft.ccRecipients
      .filter((c) => c.addressBlock.trim() || c.holderName.trim())
      .map((c, i) => ({
        key: `cc-${c.id}`,
        label: `CC ${i + 1}: ${c.holderName || c.addressBlock.slice(0, 40)}`,
      })),
  ];

  const getDispatch = (key: string): DispatchEntry => {
    const existing = draft.dispatches.find((d) => d.recipientKey === key);
    if (existing) return existing;
    const label = recipients.find((r) => r.key === key)?.label ?? key;
    return {
      recipientKey: key,
      recipientLabel: label,
      mode: DISPATCH_MODES[0].id,
      dispatchedAt: new Date().toISOString(),
      dispatchedBy: userDisplayName,
      trackingNumber: '',
      acknowledgement: '',
      deliveryStatus: 'Pending',
      remarks: '',
    };
  };

  const update = (key: string, partial: Partial<DispatchEntry>) => {
    const current = getDispatch(key);
    const next = { ...current, ...partial };
    const others = draft.dispatches.filter((d) => d.recipientKey !== key);
    onUpdateDispatches([...others, next]);
  };

  if (!recipients.length) return null;

  return (
    <Card>
      <CardHeader className="p-4">
        <CardTitle className="text-base">
          {draftLabel(language, 'dispatchTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 p-4 pt-0">
        {recipients.map((r) => {
          const d = getDispatch(r.key);
          return (
            <div
              key={r.key}
              className="grid grid-cols-1 gap-3 rounded-md border p-3 md:grid-cols-2"
            >
              <div className="font-medium md:col-span-2">{r.label}</div>
              <div className="space-y-1">
                <Label>Mode</Label>
                <Select
                  value={d.mode}
                  onValueChange={(v) => update(r.key, { mode: v })}
                >
                  <SelectTrigger className="h-10 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DISPATCH_MODES.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {dispatchLabel(m.id, language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Tracking no.</Label>
                <Input
                  className="h-10 w-full"
                  value={d.trackingNumber}
                  onChange={(e) =>
                    update(r.key, { trackingNumber: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Delivery status</Label>
                <Input
                  className="h-10 w-full"
                  value={d.deliveryStatus}
                  onChange={(e) =>
                    update(r.key, { deliveryStatus: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Remarks</Label>
                <Input
                  className="h-10 w-full"
                  value={d.remarks}
                  onChange={(e) => update(r.key, { remarks: e.target.value })}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}