'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { DraftLetterAddressCascade } from '@/components/draft-letters/draft-letter-address-cascade';
import { CC_REMARK_OPTIONS } from '@/lib/draft-letters/sample-catalog';
import { newId } from '@/lib/draft-letters/defaults';
import { draftLabel } from '@/lib/draft-letters/labels';
import type {
  AddressBlockRecord,
  CcRecipientEntry,
  DraftLetterLanguage,
  RecipientEntry,
} from '@/lib/draft-letters/types';
import { toast } from 'sonner';

function recipientKey(r: RecipientEntry): string {
  const id = r.addressBlockId ?? '';
  const body = r.addressBlock.trim().toLowerCase();
  return `${id}|${body}`;
}

export function PrimaryRecipientList({
  language,
  addresses,
  recipients,
  locked,
  onChange,
  onSaveRecipientToCatalog,
}: {
  language: DraftLetterLanguage;
  addresses: AddressBlockRecord[];
  recipients: RecipientEntry[];
  locked?: boolean;
  onChange: (next: RecipientEntry[]) => void;
  onSaveRecipientToCatalog: (index: number) => void;
}) {
  const updateAt = (index: number, entry: RecipientEntry) => {
    const keys = recipients.map(recipientKey);
    const key = recipientKey(entry);
    if (key && keys.some((k, i) => i !== index && k === key)) {
      toast.error(draftLabel(language, 'duplicateRecipient'));
      return;
    }
    onChange(recipients.map((r, i) => (i === index ? entry : r)));
  };

  const move = (index: number, dir: -1 | 1) => {
    const next = [...recipients];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {recipients.map((recipient, index) => (
        <Card key={recipient.id}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-4 pb-2">
            <CardTitle className="text-base">
              {draftLabel(language, 'primaryRecipient')} {index + 1}
            </CardTitle>
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked || index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked || index === recipients.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked || recipients.length <= 1}
                onClick={() =>
                  onChange(recipients.filter((_, i) => i !== index))
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <DraftLetterAddressCascade
              language={language}
              addresses={addresses}
              recipient={recipient}
              locked={locked}
              onChange={(r) => updateAt(index, r)}
              onSaveToCatalog={() => onSaveRecipientToCatalog(index)}
            />
          </CardContent>
        </Card>
      ))}
      <Button
        type="button"
        variant="outline"
        className="h-10 w-full sm:w-auto"
        disabled={locked}
        onClick={() =>
          onChange([
            ...recipients,
            {
              id: newId(),
              holderName: '',
              addressBlock: '',
              manual: true,
            },
          ])
        }
      >
        <Plus className="mr-2 h-4 w-4" />
        {draftLabel(language, 'addRecipient')}
      </Button>
    </div>
  );
}

export function CcRecipientList({
  language,
  addresses,
  recipients,
  locked,
  onChange,
  onSaveRecipientToCatalog,
}: {
  language: DraftLetterLanguage;
  addresses: AddressBlockRecord[];
  recipients: CcRecipientEntry[];
  locked?: boolean;
  onChange: (next: CcRecipientEntry[]) => void;
  onSaveRecipientToCatalog: (index: number) => void;
}) {
  const updateAt = (index: number, entry: CcRecipientEntry) => {
    onChange(recipients.map((r, i) => (i === index ? entry : r)));
  };

  const remarkLabel = (language: DraftLetterLanguage, id: string) => {
    const row = CC_REMARK_OPTIONS.find((o) => o.id === id);
    if (!row) return '';
    if (language === 'en') return row.textEn;
    if (language === 'hi') return row.textHi;
    return row.textMr;
  };

  return (
    <div className="space-y-3">
      {recipients.map((recipient, index) => (
        <Card key={recipient.id}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-4 pb-2">
            <CardTitle className="text-base">
              {draftLabel(language, 'cc')} {index + 1}
            </CardTitle>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-10 w-10"
              disabled={locked}
              onClick={() =>
                onChange(recipients.filter((_, i) => i !== index))
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-0">
            <DraftLetterAddressCascade
              language={language}
              addresses={addresses}
              recipient={recipient}
              locked={locked}
              onChange={(r) => updateAt(index, { ...recipient, ...r })}
              onSaveToCatalog={() => onSaveRecipientToCatalog(index)}
            />
            <div className="space-y-1">
              <Label>Remark</Label>
              <Select
                value={recipient.remark || '__custom__'}
                onValueChange={(v) => {
                  if (v === '__custom__') return;
                  updateAt(index, {
                    ...recipient,
                    remark: remarkLabel(language, v),
                  });
                }}
                disabled={locked}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CC_REMARK_OPTIONS.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {remarkLabel(language, o.id)}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom__">Custom</SelectItem>
                </SelectContent>
              </Select>
              <Input
                className="h-10 w-full"
                value={recipient.remark}
                disabled={locked}
                onChange={(e) =>
                  updateAt(index, { ...recipient, remark: e.target.value })
                }
              />
            </div>
          </CardContent>
        </Card>
      ))}
      <Button
        type="button"
        variant="outline"
        className="h-10 w-full sm:w-auto"
        disabled={locked}
        onClick={() =>
          onChange([
            ...recipients,
            {
              id: newId(),
              holderName: '',
              addressBlock: '',
              manual: true,
              remark: CC_REMARK_OPTIONS[0].textMr,
            },
          ])
        }
      >
        <Plus className="mr-2 h-4 w-4" />
        {draftLabel(language, 'addCc')}
      </Button>
    </div>
  );
}