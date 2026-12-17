'use client';

/**
 * @deprecated UI mock superseded by {@link LetterGeneration} with `standalone`
 * on `/modules/draft-letters`. Kept for reference only; not mounted by the app.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DraftLetterActions } from '@/components/draft-letters/draft-letter-actions';
import {
  DraftLetterDispatchPanel,
  DraftLetterOutwardCard,
} from '@/components/draft-letters/draft-letter-dispatch';
import { DraftLetterForm } from '@/components/draft-letters/draft-letter-form';
import { DraftLetterList } from '@/components/draft-letters/draft-letter-list';
import { DraftLetterPreview } from '@/components/draft-letters/draft-letter-preview';
import { DraftLetterStatusHistory } from '@/components/draft-letters/draft-letter-status-history';
import { useTranslations } from '@/hooks/use-translations';
import {
  createEmptyDraft,
  createStatusHistoryEntry,
  newId,
} from '@/lib/draft-letters/defaults';
import { draftLabel } from '@/lib/draft-letters/labels';
import { formatProvisionalOutwardNumber } from '@/lib/draft-letters/numerals';
import { DRAFT_DOCUMENT_TYPES } from '@/lib/draft-letters/sample-catalog';
import {
  addCustomAddressBlock,
  deleteDraft,
  getAllAddressBlocks,
  loadDraftLettersState,
  saveDraftLettersState,
  upsertDraft,
} from '@/lib/draft-letters/storage';
import type {
  AddressBlockRecord,
  DraftLetterRecord,
  DraftLetterStatus,
  DraftLettersPersistedState,
} from '@/lib/draft-letters/types';
import { toast } from 'sonner';

export function DraftLettersWorkspace({
  userDisplayName,
}: {
  userDisplayName: string;
}) {
  const { locale: appLocale } = useTranslations();
  const uiLocale = appLocale === 'mr' ? 'mr' : 'en';

  const [persisted, setPersisted] = useState<DraftLettersPersistedState>(() =>
    loadDraftLettersState(),
  );
  const [view, setView] = useState<'list' | 'composer'>('list');
  const [draft, setDraft] = useState<DraftLetterRecord | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const addresses = useMemo(
    () => getAllAddressBlocks(persisted.customAddressBlocks),
    [persisted.customAddressBlocks],
  );

  useEffect(() => {
    saveDraftLettersState(persisted);
  }, [persisted]);

  useEffect(() => {
    if (!draft || view !== 'composer') return;
    const timer = window.setTimeout(() => {
      setPersisted((prev) => upsertDraft(prev, draft));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [draft, view]);

  const openComposer = (record: DraftLetterRecord) => {
    setDraft(record);
    setView('composer');
  };

  const transitionStatus = useCallback(
    (nextStatus: DraftLetterStatus, note?: string) => {
      setDraft((current) => {
        if (!current) return current;
        const updated: DraftLetterRecord = {
          ...current,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
          statusHistory: [
            ...current.statusHistory,
            createStatusHistoryEntry(nextStatus, userDisplayName, note),
          ],
        };
        setPersisted((prev) => upsertDraft(prev, updated));
        return updated;
      });
    },
    [userDisplayName],
  );

  const saveNow = () => {
    if (!draft) return;
    const updated = { ...draft, updatedAt: new Date().toISOString() };
    setDraft(updated);
    setPersisted((prev) => upsertDraft(prev, updated));
    toast.success('Draft saved locally');
  };

  const registerOutward = () => {
    if (!draft) return;
    const doc =
      DRAFT_DOCUMENT_TYPES.find((d) => d.code === draft.documentTypeCode) ??
      DRAFT_DOCUMENT_TYPES[0];
    const currentSeq =
      persisted.sequenceByDocumentType[doc.code] ?? 858;
    const nextSeq = currentSeq + 1;
    const finalOutwardNo = formatProvisionalOutwardNumber(
      doc.prefix,
      nextSeq,
      draft.language,
    );
    const now = new Date().toISOString();
    const updated: DraftLetterRecord = {
      ...draft,
      status: 'outward_registered',
      finalOutwardNo,
      updatedAt: now,
      outward: {
        outwardNumber: finalOutwardNo,
        registeredAt: now,
        registeredBy: userDisplayName,
      },
      statusHistory: [
        ...draft.statusHistory,
        createStatusHistoryEntry(
          'outward_registered',
          userDisplayName,
          `Outward ${finalOutwardNo}`,
        ),
      ],
    };
    setPersisted((prev) => ({
      ...upsertDraft(prev, updated),
      sequenceByDocumentType: {
        ...prev.sequenceByDocumentType,
        [doc.code]: nextSeq,
      },
    }));
    setDraft(updated);
    toast.success(`Registered outward ${finalOutwardNo} (mock)`);
  };

  const savePrimaryToCatalog = (index: number) => {
    if (!draft) return;
    const r = draft.primaryRecipients[index];
    if (!r?.addressBlock.trim()) {
      toast.error('Enter an address first');
      return;
    }
    const block: AddressBlockRecord = {
      id: newId(),
      authorityCategory: 'Private Organisation',
      organisation: 'Custom',
      department: '—',
      office: '—',
      designation: r.holderName || 'Officer',
      officerName: r.holderName || 'Officer',
      addressMr: r.addressBlock,
      addressEn: r.addressBlock,
      addressHi: r.addressBlock,
      active: true,
    };
    setPersisted((prev) => addCustomAddressBlock(prev, block));
    toast.success('Saved to browser address catalog');
  };

  const saveCcToCatalog = (index: number) => {
    savePrimaryToCatalog(index);
  };

  const duplicateDraft = () => {
    if (!draft) return;
    const copy: DraftLetterRecord = {
      ...structuredClone(draft),
      id: newId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'draft',
      finalOutwardNo: undefined,
      outward: undefined,
      dispatches: [],
      cancellationReason: undefined,
      statusHistory: [
        createStatusHistoryEntry('draft', userDisplayName, 'Duplicated'),
      ],
    };
    setPersisted((prev) => upsertDraft(prev, copy));
    openComposer(copy);
    toast.success('Duplicate created');
  };

  const resetDraft = () => {
    if (!draft) return;
    const fresh = createEmptyDraft(userDisplayName, {
      language: draft.language,
      documentTypeCode: draft.documentTypeCode,
    });
    setDraft({ ...fresh, id: draft.id, createdAt: draft.createdAt });
    setResetOpen(false);
  };

  const printPreview = () => {
    window.print();
  };

  const mockExport = () => {
    toast.info(draftLabel(draft?.language ?? 'en', 'mockDownload'));
  };

  if (view === 'list') {
    return (
      <DraftLetterList
        drafts={persisted.drafts}
        language="mr"
        appLocale={uiLocale}
        onNew={() => {
          const created = createEmptyDraft(userDisplayName);
          setPersisted((prev) => upsertDraft(prev, created));
          openComposer(created);
        }}
        onOpen={(id) => {
          const found = persisted.drafts.find((d) => d.id === id);
          if (found) openComposer(found);
        }}
        onDelete={(id) => {
          setPersisted((prev) => deleteDraft(prev, id));
          toast.success('Draft deleted');
        }}
      />
    );
  }

  if (!draft) {
    return null;
  }

  const language = draft.language;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full justify-start sm:w-auto"
          onClick={() => {
            saveNow();
            setView('list');
          }}
        >
          <ArrowLeft className="mr-2 size-4" />
          {draftLabel(language, 'backToList')}
        </Button>
      </div>

      <DraftLetterActions
        draft={draft}
        appLocale={uiLocale}
        onSave={saveNow}
        onPreview={() => setPreviewOpen(true)}
        onReset={() => setResetOpen(true)}
        onDuplicate={duplicateDraft}
        onSubmitForApproval={() =>
          transitionStatus('pending_approval', 'Submitted for approval')
        }
        onApprove={() => transitionStatus('approved', 'Approved')}
        onRegisterOutward={registerOutward}
        onDownloadPdf={mockExport}
        onDownloadWord={mockExport}
        onPrint={printPreview}
        onCancelOutward={() => setCancelOpen(true)}
      />

      <div className="grid min-h-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <DraftLetterForm
          draft={draft}
          addresses={addresses}
          onChange={setDraft}
          onSavePrimaryToCatalog={savePrimaryToCatalog}
          onSaveCcToCatalog={saveCcToCatalog}
        />
        <Card className="flex min-h-[480px] min-w-0 flex-col lg:min-h-0 lg:max-h-[calc(100vh-8rem)]">
          <CardHeader className="shrink-0 p-4">
            <CardTitle>{draftLabel(language, 'preview')}</CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col p-4 pt-0">
            <DraftLetterPreview draft={draft} className="min-h-0 flex-1" />
          </CardContent>
        </Card>
      </div>

      <DraftLetterOutwardCard draft={draft} />
      <DraftLetterDispatchPanel
        draft={draft}
        userDisplayName={userDisplayName}
        onUpdateDispatches={(dispatches) =>
          setDraft({ ...draft, dispatches, updatedAt: new Date().toISOString() })
        }
      />
      <DraftLetterStatusHistory draft={draft} appLocale={uiLocale} />

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-3 overflow-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{draftLabel(language, 'preview')}</DialogTitle>
          </DialogHeader>
          <DraftLetterPreview
            draft={draft}
            className="min-h-0 flex-1"
            showToolbar
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Clear this draft?</AlertDialogTitle>
            <AlertDialogDescription>
              All fields will reset. This cannot be undone for the current
              session.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
            <AlertDialogCancel className="h-10 w-full sm:w-auto">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-10 w-full sm:w-auto"
              onClick={resetDraft}
            >
              Reset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel outward registration?</AlertDialogTitle>
            <AlertDialogDescription>
              Mock cancellation — outward number will not be reused in this
              browser store.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
            <AlertDialogCancel className="h-10 w-full sm:w-auto">
              Back
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-10 w-full sm:w-auto"
              onClick={() => {
                transitionStatus('cancelled', 'Outward cancelled (mock)');
                setCancelOpen(false);
              }}
            >
              Cancel outward
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}