'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  ALL_FILTER,
  filterAddressBlocks,
  optionsForLevel,
  addressTextForLanguage,
  type AddressCascadeFilters,
} from '@/lib/draft-letters/address-filters';
import { draftLabel } from '@/lib/draft-letters/labels';
import type {
  AddressBlockRecord,
  DraftLetterLanguage,
  RecipientEntry,
} from '@/lib/draft-letters/types';

export function DraftLetterAddressCascade({
  language,
  addresses,
  recipient,
  locked,
  onChange,
  onSaveToCatalog,
}: {
  language: DraftLetterLanguage;
  addresses: AddressBlockRecord[];
  recipient: RecipientEntry;
  locked?: boolean;
  onChange: (next: RecipientEntry) => void;
  onSaveToCatalog?: () => void;
}) {
  const [filters, setFilters] = useState<AddressCascadeFilters>({
    authorityCategory: ALL_FILTER,
    organisation: ALL_FILTER,
    department: ALL_FILTER,
    office: ALL_FILTER,
    designation: ALL_FILTER,
    search: '',
  });

  const filtered = filterAddressBlocks(addresses, filters);

  const setFilter = (key: keyof AddressCascadeFilters, value: string) => {
    setFilters((prev) => {
      const next = { ...prev, [key]: value };
      const order: (keyof AddressCascadeFilters)[] = [
        'authorityCategory',
        'organisation',
        'department',
        'office',
        'designation',
      ];
      const idx = order.indexOf(key as keyof AddressCascadeFilters);
      if (idx >= 0) {
        for (let i = idx + 1; i < order.length; i++) {
          next[order[i]] = ALL_FILTER;
        }
      }
      return next;
    });
  };

  const selectBlock = (blockId: string) => {
    if (blockId === '__manual__') {
      onChange({ ...recipient, addressBlockId: null, manual: true });
      return;
    }
    const block = addresses.find((a) => a.id === blockId);
    if (!block) return;
    onChange({
      ...recipient,
      addressBlockId: block.id,
      manual: false,
      holderName: block.officerName,
      addressBlock: addressTextForLanguage(block, language),
    });
  };

  const renderSelect = (
    label: string,
    level: keyof Omit<AddressCascadeFilters, 'search'>,
    value: string,
  ) => (
    <div className="min-w-0 space-y-1">
      <Label>{label}</Label>
      <Select
        value={value}
        onValueChange={(v) => setFilter(level, v)}
        disabled={locked}
      >
        <SelectTrigger className="h-10 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_FILTER}>{draftLabel(language, 'all')}</SelectItem>
          {optionsForLevel(addresses, filters, level).map((opt) => (
            <SelectItem key={opt} value={opt}>
              {opt}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {renderSelect(
          draftLabel(language, 'authorityCategory'),
          'authorityCategory',
          filters.authorityCategory,
        )}
        {renderSelect(
          draftLabel(language, 'organisation'),
          'organisation',
          filters.organisation,
        )}
        {renderSelect(
          draftLabel(language, 'department'),
          'department',
          filters.department,
        )}
        {renderSelect(
          draftLabel(language, 'office'),
          'office',
          filters.office,
        )}
        {renderSelect(
          draftLabel(language, 'designation'),
          'designation',
          filters.designation,
        )}
      </div>

      <div className="space-y-1">
        <Label>{draftLabel(language, 'universalSearch')}</Label>
        <Input
          className="h-10 w-full"
          value={filters.search}
          disabled={locked}
          onChange={(e) => setFilter('search', e.target.value)}
        />
      </div>

      <div className="space-y-1">
        <Label>{draftLabel(language, 'addressBlock')}</Label>
        <Select
          value={recipient.addressBlockId ?? '__manual__'}
          onValueChange={selectBlock}
          disabled={locked}
        >
          <SelectTrigger className="h-10 w-full">
            <SelectValue placeholder={draftLabel(language, 'manualAddress')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__manual__">
              {draftLabel(language, 'manualAddress')}
            </SelectItem>
            {filtered.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.officerName} — {b.designation}, {b.office}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1 md:col-span-2">
          <Label>{draftLabel(language, 'holderName')}</Label>
          <Input
            className="h-10 w-full"
            value={recipient.holderName}
            disabled={locked}
            onChange={(e) =>
              onChange({ ...recipient, holderName: e.target.value })
            }
          />
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label>{draftLabel(language, 'address')}</Label>
          <Textarea
            className="min-h-[120px] w-full"
            value={recipient.addressBlock}
            disabled={locked}
            onChange={(e) =>
              onChange({
                ...recipient,
                addressBlock: e.target.value,
                manual: true,
                addressBlockId: null,
              })
            }
          />
        </div>
      </div>

      {recipient.manual && onSaveToCatalog && !locked ? (
        <Button
          type="button"
          variant="secondary"
          className="h-10 w-full sm:w-auto"
          onClick={onSaveToCatalog}
        >
          {draftLabel(language, 'saveToMaster')}
        </Button>
      ) : null}
    </div>
  );
}