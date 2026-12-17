'use client';

import { Plus, Trash2 } from 'lucide-react';
import { DraftLetterBodyEditor } from '@/components/draft-letters/draft-letter-body-editor';
import {
  CcRecipientList,
  PrimaryRecipientList,
} from '@/components/draft-letters/draft-letter-recipient-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { newId } from '@/lib/draft-letters/defaults';
import { draftLabel } from '@/lib/draft-letters/labels';
import { formatProvisionalOutwardNumber } from '@/lib/draft-letters/numerals';
import {
  CLOSING_OPTIONS,
  DRAFT_DOCUMENT_TYPES,
  DRAFT_LETTERHEADS,
  ENCLOSURE_HEADINGS,
  SALUTATION_OPTIONS,
  SIGNATURE_BLOCKS,
} from '@/lib/draft-letters/sample-catalog';
import type {
  AddressBlockRecord,
  DraftLetterRecord,
} from '@/lib/draft-letters/types';
import { isComposerLocked } from '@/lib/draft-letters/status';

export function DraftLetterForm({
  draft,
  addresses,
  onChange,
  onSavePrimaryToCatalog,
  onSaveCcToCatalog,
}: {
  draft: DraftLetterRecord;
  addresses: AddressBlockRecord[];
  onChange: (next: DraftLetterRecord) => void;
  onSavePrimaryToCatalog: (index: number) => void;
  onSaveCcToCatalog: (index: number) => void;
}) {
  const language = draft.language;
  const locked = isComposerLocked(draft.status);
  const doc =
    DRAFT_DOCUMENT_TYPES.find((d) => d.code === draft.documentTypeCode) ??
    DRAFT_DOCUMENT_TYPES[0];

  const patch = (partial: Partial<DraftLetterRecord>) =>
    onChange({ ...draft, ...partial, updatedAt: new Date().toISOString() });

  const salutationText = (id: string) => {
    const row = SALUTATION_OPTIONS.find((s) => s.textMr === id || s.id === id);
    if (!row) return id;
    if (language === 'en') return row.textEn;
    if (language === 'hi') return row.textHi;
    return row.textMr;
  };

  return (
    <Card className="min-h-0">
      <CardHeader className="p-4">
        <CardTitle>{draftLabel(language, 'formTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="max-h-[70vh] space-y-6 overflow-y-auto p-4 pt-0 lg:max-h-[calc(100vh-12rem)]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <Label>{draftLabel(language, 'documentType')}</Label>
            <Select
              value={draft.documentTypeCode}
              disabled={locked}
              onValueChange={(code) => {
                const nextDoc =
                  DRAFT_DOCUMENT_TYPES.find((d) => d.code === code) ?? doc;
                patch({
                  documentTypeCode: code,
                  letterheadTemplateId: nextDoc.defaultLetterheadId,
                  signatureBlockId: nextDoc.defaultSignatureBlockId,
                  provisionalOutwardNo: formatProvisionalOutwardNumber(
                    nextDoc.prefix,
                    858,
                    draft.language,
                  ),
                });
              }}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DRAFT_DOCUMENT_TYPES.map((d) => (
                  <SelectItem key={d.code} value={d.code}>
                    {language === 'en' ? d.labelEn : d.labelMr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{draftLabel(language, 'language')}</Label>
            <Select
              value={draft.language}
              disabled={locked}
              onValueChange={(v) =>
                patch({ language: v as DraftLetterRecord['language'] })
              }
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mr">मराठी</SelectItem>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="hi">हिंदी</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{draftLabel(language, 'letterhead')}</Label>
            <Select
              value={draft.letterheadTemplateId}
              disabled={locked}
              onValueChange={(v) => patch({ letterheadTemplateId: v })}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DRAFT_LETTERHEADS.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    {h.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{draftLabel(language, 'outwardNo')}</Label>
            <Input
              className="h-10 w-full"
              value={draft.finalOutwardNo ?? draft.provisionalOutwardNo}
              readOnly
            />
            <p className="text-xs text-muted-foreground">
              {draftLabel(language, 'provisionalNote')}
            </p>
          </div>
          <div className="space-y-1">
            <Label>{draftLabel(language, 'date')}</Label>
            <Input
              type="date"
              className="h-10 w-full"
              value={draft.letterDate}
              disabled={locked}
              onChange={(e) => patch({ letterDate: e.target.value })}
            />
          </div>
        </div>

        <PrimaryRecipientList
          language={language}
          addresses={addresses}
          recipients={draft.primaryRecipients}
          locked={locked}
          onChange={(primaryRecipients) => patch({ primaryRecipients })}
          onSaveRecipientToCatalog={onSavePrimaryToCatalog}
        />

        <div className="space-y-1">
          <Label>{draftLabel(language, 'subject')}</Label>
          <Textarea
            className="min-h-[80px] w-full font-semibold"
            value={draft.subject}
            disabled={locked}
            onChange={(e) => patch({ subject: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label>{draftLabel(language, 'references')}</Label>
          {draft.references.map((ref, index) => (
            <div key={ref.id} className="flex gap-2">
              <Textarea
                className="min-h-[60px] w-full"
                value={ref.text}
                disabled={locked}
                onChange={(e) => {
                  const references = draft.references.map((r, i) =>
                    i === index ? { ...r, text: e.target.value } : r,
                  );
                  patch({ references });
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                disabled={locked}
                onClick={() =>
                  patch({
                    references: draft.references.filter((_, i) => i !== index),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full sm:w-auto"
            disabled={locked}
            onClick={() =>
              patch({
                references: [
                  ...draft.references,
                  { id: newId(), text: '' },
                ],
              })
            }
          >
            <Plus className="mr-2 h-4 w-4" />
            {draftLabel(language, 'addReference')}
          </Button>
        </div>

        <div className="space-y-1">
          <Label>{draftLabel(language, 'salutation')}</Label>
          <Select
            value={draft.salutation}
            disabled={locked}
            onValueChange={(v) => {
              const row = SALUTATION_OPTIONS.find((s) => s.id === v);
              if (row) {
                const text =
                  language === 'en'
                    ? row.textEn
                    : language === 'hi'
                      ? row.textHi
                      : row.textMr;
                patch({ salutation: text });
              } else patch({ salutation: v });
            }}
          >
            <SelectTrigger className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SALUTATION_OPTIONS.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {salutationText(s.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className="mt-2 h-10 w-full"
            value={draft.salutation}
            disabled={locked}
            onChange={(e) => patch({ salutation: e.target.value })}
          />
        </div>

        <DraftLetterBodyEditor
          language={language}
          blocks={draft.bodyBlocks}
          locked={locked}
          onChange={(bodyBlocks) => patch({ bodyBlocks })}
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <Label>{draftLabel(language, 'closing')}</Label>
            <Select
              disabled={locked}
              onValueChange={(id) => {
                const row = CLOSING_OPTIONS.find((c) => c.id === id);
                if (!row) return;
                const text =
                  language === 'en'
                    ? row.textEn
                    : language === 'hi'
                      ? row.textHi
                      : row.textMr;
                patch({ closingText: text });
              }}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select closing" />
              </SelectTrigger>
              <SelectContent>
                {CLOSING_OPTIONS.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {language === 'en' ? c.textEn : c.textMr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              className="mt-2 h-10 w-full"
              value={draft.closingText}
              disabled={locked}
              onChange={(e) => patch({ closingText: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>{draftLabel(language, 'signatureBlock')}</Label>
            <Select
              value={draft.signatureBlockId}
              disabled={locked}
              onValueChange={(v) => patch({ signatureBlockId: v })}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SIGNATURE_BLOCKS.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <Label>{draftLabel(language, 'postSignature')}</Label>
          <PostSignatureEditor
            value={draft.postSignatureHtml}
            disabled={locked}
            onChange={(postSignatureHtml) => patch({ postSignatureHtml })}
          />
        </div>

        <div className="space-y-3">
          <Label>{draftLabel(language, 'enclosures')}</Label>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Heading</Label>
            <Select
              value={draft.enclosureHeading}
              disabled={locked}
              onValueChange={(v) => patch({ enclosureHeading: v })}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ENCLOSURE_HEADINGS.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    {language === 'en' ? h.en : h.mr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {draft.enclosures.map((enc, index) => (
            <Card key={enc.id}>
              <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
                <Input
                  placeholder="Title"
                  className="h-10 md:col-span-2"
                  value={enc.title}
                  disabled={locked}
                  onChange={(e) => {
                    const enclosures = draft.enclosures.map((x, i) =>
                      i === index ? { ...x, title: e.target.value } : x,
                    );
                    patch({ enclosures });
                  }}
                />
                <Input
                  placeholder="Document no."
                  className="h-10"
                  value={enc.documentNumber}
                  disabled={locked}
                  onChange={(e) => {
                    const enclosures = draft.enclosures.map((x, i) =>
                      i === index ? { ...x, documentNumber: e.target.value } : x,
                    );
                    patch({ enclosures });
                  }}
                />
                <Input
                  type="date"
                  className="h-10"
                  value={enc.documentDate}
                  disabled={locked}
                  onChange={(e) => {
                    const enclosures = draft.enclosures.map((x, i) =>
                      i === index ? { ...x, documentDate: e.target.value } : x,
                    );
                    patch({ enclosures });
                  }}
                />
                <Input
                  type="number"
                  placeholder="Pages"
                  className="h-10"
                  value={enc.pageCount || ''}
                  disabled={locked}
                  onChange={(e) => {
                    const enclosures = draft.enclosures.map((x, i) =>
                      i === index
                        ? { ...x, pageCount: Number(e.target.value) || 0 }
                        : x,
                    );
                    patch({ enclosures });
                  }}
                />
                <Input
                  type="file"
                  className="h-10 md:col-span-2"
                  disabled={locked}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const enclosures = draft.enclosures.map((x, i) =>
                      i === index ? { ...x, fileName: file.name } : x,
                    );
                    patch({ enclosures });
                  }}
                />
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={enc.displayInLetter}
                    disabled={locked}
                    onChange={(e) => {
                      const enclosures = draft.enclosures.map((x, i) =>
                        i === index
                          ? { ...x, displayInLetter: e.target.checked }
                          : x,
                      );
                      patch({ enclosures });
                    }}
                  />
                  Display in letter
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={enc.includeInDispatch}
                    disabled={locked}
                    onChange={(e) => {
                      const enclosures = draft.enclosures.map((x, i) =>
                        i === index
                          ? { ...x, includeInDispatch: e.target.checked }
                          : x,
                      );
                      patch({ enclosures });
                    }}
                  />
                  Include in dispatch
                </label>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 md:col-span-2"
                  disabled={locked}
                  onClick={() =>
                    patch({
                      enclosures: draft.enclosures.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove
                </Button>
              </CardContent>
            </Card>
          ))}
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full sm:w-auto"
            disabled={locked}
            onClick={() =>
              patch({
                enclosures: [
                  ...draft.enclosures,
                  {
                    id: newId(),
                    title: '',
                    documentNumber: '',
                    documentDate: '',
                    pageCount: 0,
                    displayInLetter: true,
                    includeInDispatch: true,
                    mergeWithLetterPdf: false,
                  },
                ],
              })
            }
          >
            <Plus className="mr-2 h-4 w-4" />
            {draftLabel(language, 'addEnclosure')}
          </Button>
        </div>

        <CcRecipientList
          language={language}
          addresses={addresses}
          recipients={draft.ccRecipients}
          locked={locked}
          onChange={(ccRecipients) => patch({ ccRecipients })}
          onSaveRecipientToCatalog={onSaveCcToCatalog}
        />

        <div className="space-y-3">
          <Label>{draftLabel(language, 'internalAttachments')}</Label>
          {draft.internalAttachments.map((att, index) => (
            <div key={att.id} className="flex flex-col gap-2 sm:flex-row">
              <Input
                className="h-10 w-full"
                value={att.fileName}
                readOnly
              />
              <Input
                className="h-10 w-full"
                placeholder="Note"
                value={att.note ?? ''}
                disabled={locked}
                onChange={(e) => {
                  const internalAttachments = draft.internalAttachments.map(
                    (x, i) =>
                      i === index ? { ...x, note: e.target.value } : x,
                  );
                  patch({ internalAttachments });
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full sm:w-auto"
                disabled={locked}
                onClick={() =>
                  patch({
                    internalAttachments: draft.internalAttachments.filter(
                      (_, i) => i !== index,
                    ),
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Input
            type="file"
            className="h-10 w-full"
            disabled={locked}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              patch({
                internalAttachments: [
                  ...draft.internalAttachments,
                  { id: newId(), fileName: file.name },
                ],
              });
              e.target.value = '';
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function PostSignatureEditor({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (html: string) => void;
}) {
  return (
    <div
      className="min-h-[80px] w-full rounded-md border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      contentEditable={!disabled}
      suppressContentEditableWarning
      onBlur={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
      dangerouslySetInnerHTML={{ __html: value }}
    />
  );
}