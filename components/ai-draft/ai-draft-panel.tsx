'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Search,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { toast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import { draftParagraphs, pickDraftFields, type DraftFields } from '@/lib/ai-draft/content';
import type { VerificationItem } from '@/lib/ai-draft/fact-check';
import {
  DRAFT_LENGTHS,
  DRAFT_TONES,
  DRAFT_TYPES,
  REVISE_ACTIONS,
  SOURCE_ROLES,
  type ReviseAction,
  type SourceRole,
} from '@/lib/ai-draft/options';
import type { MatchReason, MatchStrength } from '@/lib/correspondence/match';
import { formatReferenceForDisplay } from '@/lib/letters/reference-sequence';

type Locale = 'mr' | 'en';
type Status = 'draft' | 'in_review' | 'changes_requested' | 'approved';

type Entry = {
  id: string;
  type: 'inward' | 'outward';
  date: string;
  refNo: string | null;
  fromTo: string;
  subject: string;
  strength?: MatchStrength;
  reasons?: MatchReason[];
};

type DraftListItem = {
  id: string;
  status: Status;
  subject: string;
  author: string | null;
  mine: boolean;
  reviewNote: string | null;
};

type Version = {
  version: number;
  origin: 'ai' | 'staff';
  action: string;
  fields: DraftFields;
  verification: VerificationItem[];
};

type DraftDetail = {
  id: string;
  status: Status;
  locale: Locale;
  instructions: string;
  projectId: string | null;
  version: number;
  mine: boolean;
  reviewNote: string | null;
  sources: Array<{ entry: Entry; role: SourceRole }>;
  versions: Version[];
};

const QUICK_ACTIONS: ReviseAction[] = [
  'improve',
  'concise',
  'elaborate',
  'stronger',
  'polite',
  'grammar',
  'simplify',
  'repetition',
  'public_interest',
  'subject',
  'conclusion',
];

const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

class RequestError extends Error {}

async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(json?.error ?? 'failed');
  return json as T;
}

export function AiDraftPanel({
  fields,
  locale,
  draftId,
  initialDraftId,
  onDraftIdChange,
  onApply,
}: {
  fields: DraftFields;
  locale: Locale;
  draftId: string | null;
  /** Draft to open once, from a link. */
  initialDraftId?: string;
  onDraftIdChange: (id: string | null) => void;
  onApply: (fields: DraftFields, locale: Locale) => void;
}) {
  const { t } = useTranslations();
  const [instructions, setInstructions] = useState('');
  const [draftType, setDraftType] = useState('do');
  const [tone, setTone] = useState('standard');
  const [length, setLength] = useState('standard');
  const [expectedAction, setExpectedAction] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [sources, setSources] = useState<Array<{ entry: Entry; role: SourceRole }>>([]);
  const [found, setFound] = useState<Entry[] | null>(null);
  const [searchText, setSearchText] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [version, setVersion] = useState(0);
  const [reviewNote, setReviewNote] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationItem[]>([]);
  const [undo, setUndo] = useState<DraftFields | null>(null);
  const [custom, setCustom] = useState('');
  const [target, setTarget] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftListItem[]>([]);
  const [review, setReview] = useState<DraftDetail | null>(null);
  const [note, setNote] = useState('');

  const showError = useCallback(
    (error: unknown) => {
      const code = error instanceof RequestError ? error.message : 'failed';
      const key = `aiDraft.errors.${code}`;
      const text = t(key);
      toast.error(text === key ? t('aiDraft.errors.failed') : text);
    },
    [t],
  );

  const run = async (name: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    try {
      await work();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(null);
    }
  };

  const loadDrafts = useCallback(async () => {
    try {
      setDrafts((await request<{ drafts: DraftListItem[] }>('/api/ai-draft')).drafts);
    } catch {
      setDrafts([]);
    }
  }, []);

  useEffect(() => {
    void loadDrafts();
    request<Array<{ id: string; name: string }>>('/api/projects')
      .then((rows) => setProjects(rows.map(({ id, name }) => ({ id, name }))))
      // Users without the Projects module simply do not get this choice.
      .catch(() => setProjects([]));
  }, [loadDrafts]);

  // The composer was cleared or its letter registered.
  useEffect(() => {
    if (draftId) return;
    setStatus(null);
    setVersion(0);
    setVerification([]);
    setUndo(null);
    setReviewNote(null);
    void loadDrafts();
  }, [draftId, loadDrafts]);

  type Result = {
    id: string;
    version: number;
    status: Status;
    fields: DraftFields;
    verification: VerificationItem[];
  };
  const accept = (result: Result) => {
    setUndo(pickDraftFields(fields));
    onApply(result.fields, locale);
    onDraftIdChange(result.id);
    setStatus(result.status);
    setVersion(result.version);
    setVerification(result.verification);
    setTarget('all');
    void loadDrafts();
  };

  const generate = () =>
    run('generate', async () => {
      accept(
        await request<Result>('/api/ai-draft', {
          locale,
          instructions,
          options: { draftType, tone, length, expectedAction },
          projectId: projectId || null,
          sources: sources.map(({ entry, role }) => ({ entryId: entry.id, role })),
          fields,
        }),
      );
      toast.success(t('aiDraft.generated'));
    });

  const revise = (action: ReviseAction, instruction = '') =>
    run(action, async () => {
      const paragraph = target === 'all' ? null : Number(target);
      const isParagraph = action === 'custom' && paragraph !== null;
      accept(
        await request<Result>(`/api/ai-draft/${draftId}`, {
          action: 'revise',
          revise: isParagraph ? 'paragraph' : action,
          instruction,
          paragraphIndex: isParagraph ? paragraph : null,
          fields,
        }),
      );
      setCustom('');
    });

  const findRelated = (query?: string) =>
    run('related', async () => {
      const { entries } = await request<{ entries: Entry[] }>('/api/correspondence/suggest', {
        query,
        subject: fields.subject || instructions.slice(0, 500),
        text: `${fields.subject}\n${instructions}`.slice(0, 20_000),
        office: fields.toName,
        projectId: projectId || null,
        excludeIds: sources.map(({ entry }) => entry.id),
        forAi: true,
      });
      setFound(entries);
    });

  const openDraft = (id: string) =>
    run('open', async () => {
      const detail = await request<DraftDetail>(`/api/ai-draft/${id}`);
      const latest = detail.versions[0];
      if (!latest) return;
      onApply(latest.fields, detail.locale);
      onDraftIdChange(detail.id);
      setInstructions(detail.instructions);
      setProjectId(detail.projectId ?? '');
      setSources(detail.sources);
      setStatus(detail.status);
      setVersion(detail.version);
      setReviewNote(detail.reviewNote);
      setVerification(latest.verification);
      setUndo(null);
    });

  const openedLink = useRef(false);
  useEffect(() => {
    if (!initialDraftId || openedLink.current) return;
    openedLink.current = true;
    void openDraft(initialDraftId);
  });

  const submit = () =>
    run('submit', async () => {
      await request(`/api/ai-draft/${draftId}`, { action: 'submit', fields });
      setStatus('in_review');
      setVersion((current) => current + 1);
      setReviewNote(null);
      toast.success(t('aiDraft.submitted'));
      await loadDrafts();
    });

  const discard = (id: string) =>
    run('discard', async () => {
      if (!window.confirm(t('aiDraft.discardConfirm'))) return;
      await request(`/api/ai-draft/${id}`, { action: 'discard' });
      if (id === draftId) onDraftIdChange(null);
      await loadDrafts();
    });

  const decide = (action: 'approve' | 'return') =>
    run(action, async () => {
      if (!review) return;
      await request(`/api/ai-draft/${review.id}`, {
        action,
        version: review.version,
        note,
      });
      toast.success(t(action === 'approve' ? 'aiDraft.approved' : 'aiDraft.returned'));
      setReview(null);
      setNote('');
      await loadDrafts();
    });

  const waiting = drafts.filter((draft) => !draft.mine && draft.status === 'in_review');
  const mine = drafts.filter((draft) => draft.mine);
  const paragraphs = draftParagraphs(fields);
  const canRevise = Boolean(draftId) && paragraphs.length > 0;

  const entryText = (entry: Entry) => (
    <>
      <p className="break-words text-sm font-medium">{entry.subject}</p>
      <p className="break-words text-xs text-muted-foreground">
        {[
          t(`correspondence.${entry.type}`),
          entry.refNo ? formatReferenceForDisplay(entry.refNo, 'en') : null,
          entry.date.split('-').reverse().join('/'),
          entry.fromTo,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {entry.reasons?.length ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {t(`correspondence.strength.${entry.strength}`)}:
          </span>{' '}
          {entry.reasons.map((reason) => t(`correspondence.reasons.${reason}`)).join(', ')}
        </p>
      ) : null}
    </>
  );

  const verificationList = (items: VerificationItem[]) =>
    items.length > 0 ? (
      <div className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3" role="status">
        <p className="flex items-center gap-2 text-sm font-medium">
          <AlertTriangle className="size-4 shrink-0" />
          {t('aiDraft.verification.title')}
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {items.map((item) => (
            <li key={`${item.kind}-${item.text}`} className="break-words">
              {item.kind === 'note'
                ? item.text
                : t(`aiDraft.verification.${item.kind}`, { value: item.text })}
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <Card className="mb-6 border-primary/30">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Sparkles className="size-4 shrink-0" />
          {t('aiDraft.title')}
          {status ? <Badge variant="secondary">{t(`aiDraft.status.${status}`)}</Badge> : null}
        </CardTitle>
        <CardDescription>{t('aiDraft.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 p-4 pt-0 sm:p-6 sm:pt-0">
        {waiting.length > 0 ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t('aiDraft.waitingForYou')}</h3>
            {waiting.map((draft) => (
              <div
                key={draft.id}
                className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{draft.subject}</p>
                  <p className="text-xs text-muted-foreground">{draft.author}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void run('open', async () =>
                      setReview(await request<DraftDetail>(`/api/ai-draft/${draft.id}`)),
                    )
                  }
                >
                  {t('aiDraft.review')}
                </Button>
              </div>
            ))}
          </section>
        ) : null}

        {review?.versions[0] ? (
          <section className="space-y-3 rounded-md border border-primary/40 p-3 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold">{t('aiDraft.reviewTitle')}</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('aiDraft.close')}
                onClick={() => setReview(null)}
              >
                <X className="size-4" />
              </Button>
            </div>
            <ReviewLetter fields={review.versions[0].fields} />
            {verificationList(review.versions[0].verification)}
            <Label htmlFor="ai-draft-note">{t('aiDraft.note')}</Label>
            <Textarea
              id="ai-draft-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={Boolean(busy)} onClick={() => void decide('approve')}>
                <Check className="mr-2 size-4" />
                {t('aiDraft.approve')}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy)}
                onClick={() => void decide('return')}
              >
                {t('aiDraft.return')}
              </Button>
            </div>
          </section>
        ) : null}

        {mine.length > 0 && !draftId ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t('aiDraft.myDrafts')}</h3>
            {mine.map((draft) => (
              <div key={draft.id} className="flex items-center gap-2 rounded-md border p-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  disabled={Boolean(busy)}
                  onClick={() => void openDraft(draft.id)}
                >
                  <span className="block break-words text-sm font-medium">{draft.subject}</span>
                  <span className="text-xs text-muted-foreground">
                    {t(`aiDraft.status.${draft.status}`)}
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('aiDraft.discard')}
                  disabled={Boolean(busy)}
                  onClick={() => void discard(draft.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </section>
        ) : null}

        {reviewNote ? (
          <p className="rounded-md border p-3 text-sm" role="status">
            <span className="font-medium">{t('aiDraft.reviewerNote')}: </span>
            {reviewNote}
          </p>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="ai-draft-instructions">{t('aiDraft.instructions')}</Label>
          <Textarea
            id="ai-draft-instructions"
            rows={4}
            maxLength={8000}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            placeholder={t('aiDraft.instructionsPlaceholder')}
          />
          <p className="text-xs text-muted-foreground">{t('aiDraft.instructionsHint')}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ['type', draftType, setDraftType, DRAFT_TYPES],
              ['tone', tone, setTone, DRAFT_TONES],
              ['length', length, setLength, DRAFT_LENGTHS],
            ] as const
          ).map(([name, value, setValue, choices]) => (
            <div key={name} className="space-y-1.5">
              <Label htmlFor={`ai-draft-${name}`}>{t(`aiDraft.${name}.label`)}</Label>
              <select
                id={`ai-draft-${name}`}
                className={selectClass}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              >
                {Object.keys(choices).map((key) => (
                  <option key={key} value={key}>
                    {t(`aiDraft.${name}.${key}`)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-draft-action">{t('aiDraft.expectedAction')}</Label>
            <Input
              id="ai-draft-action"
              value={expectedAction}
              maxLength={500}
              onChange={(event) => setExpectedAction(event.target.value)}
              placeholder={t('aiDraft.expectedActionPlaceholder')}
            />
          </div>
          {projects.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="ai-draft-project">{t('aiDraft.project')}</Label>
              <Combobox
                id="ai-draft-project"
                options={[
                  { value: '', label: t('aiDraft.noProject') },
                  ...projects.map((project) => ({ value: project.id, label: project.name })),
                ]}
                value={projectId}
                onValueChange={setProjectId}
                disabled={Boolean(draftId)}
              />
            </div>
          ) : null}
        </div>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('aiDraft.sources')}</h3>
          <p className="text-xs text-muted-foreground">{t('aiDraft.sourcesHint')}</p>
          {sources.map(({ entry, role }) => (
            <div key={entry.id} className="flex flex-col gap-2 rounded-md border p-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">{entryText(entry)}</div>
              <select
                className={`${selectClass} sm:w-52`}
                aria-label={t('aiDraft.role.label')}
                value={role}
                disabled={Boolean(draftId)}
                onChange={(event) =>
                  setSources((rows) =>
                    rows.map((row) =>
                      row.entry.id === entry.id
                        ? { ...row, role: event.target.value as SourceRole }
                        : row,
                    ),
                  )
                }
              >
                {SOURCE_ROLES.map((key) => (
                  <option key={key} value={key}>
                    {t(`aiDraft.role.${key}`)}
                  </option>
                ))}
              </select>
              {!draftId ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('aiDraft.removeSource')}
                  onClick={() =>
                    setSources((rows) => rows.filter((row) => row.entry.id !== entry.id))
                  }
                >
                  <X className="size-4" />
                </Button>
              ) : null}
            </div>
          ))}
          {!draftId ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(busy) || !(instructions.trim() || fields.subject.trim())}
                  onClick={() => void findRelated()}
                >
                  {busy === 'related' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  {t('aiDraft.suggestSources')}
                </Button>
                <form
                  className="flex min-w-0 flex-1 gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (searchText.trim()) void findRelated(searchText.trim());
                  }}
                >
                  <Input
                    value={searchText}
                    onChange={(event) => setSearchText(event.target.value)}
                    placeholder={t('correspondence.search')}
                    aria-label={t('correspondence.search')}
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="icon"
                    className="shrink-0"
                    aria-label={t('correspondence.search')}
                    disabled={Boolean(busy)}
                  >
                    <Search className="size-4" />
                  </Button>
                </form>
              </div>
              {found?.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('correspondence.none')}</p>
              ) : null}
              {found
                ?.filter((entry) => !sources.some((row) => row.entry.id === entry.id))
                .map((entry) => (
                  <div key={entry.id} className="flex items-center gap-2 rounded-md border border-dashed p-2">
                    <div className="min-w-0 flex-1">{entryText(entry)}</div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={sources.length >= 15}
                      onClick={() =>
                        setSources((rows) => [...rows, { entry, role: 'reference' }])
                      }
                    >
                      {t('aiDraft.addSource')}
                    </Button>
                  </div>
                ))}
            </>
          ) : null}
        </section>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={Boolean(busy) || instructions.trim().length < 5 || Boolean(draftId)}
            onClick={() => void generate()}
          >
            {busy === 'generate' ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 size-4" />
            )}
            {t(busy === 'generate' ? 'aiDraft.generating' : 'aiDraft.generate')}
          </Button>
          {undo ? (
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(busy)}
              onClick={() => {
                onApply(undo, locale);
                setUndo(null);
              }}
            >
              <Undo2 className="mr-2 size-4" />
              {t('aiDraft.undo')}
            </Button>
          ) : null}
          {draftId ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy)}
                onClick={() => {
                  onDraftIdChange(null);
                  setSources([]);
                  setInstructions('');
                  setFound(null);
                }}
              >
                {t('aiDraft.startNew')}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busy)}
                onClick={() => void discard(draftId)}
              >
                <Trash2 className="mr-2 size-4" />
                {t('aiDraft.discard')}
              </Button>
            </>
          ) : null}
        </div>

        {canRevise ? (
          <section className="space-y-3 border-t pt-4">
            <h3 className="text-sm font-semibold">{t('aiDraft.edit')}</h3>
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTIONS.filter((key) => key in REVISE_ACTIONS).map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(busy)}
                  onClick={() => void revise(key)}
                >
                  {busy === key ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
                  {t(`aiDraft.revise.${key}`)}
                </Button>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                className={`${selectClass} sm:w-48`}
                aria-label={t('aiDraft.target.label')}
                value={target}
                onChange={(event) => setTarget(event.target.value)}
              >
                <option value="all">{t('aiDraft.target.all')}</option>
                {paragraphs.map((text, index) => (
                  <option key={`${index}-${text.slice(0, 12)}`} value={index}>
                    {t('aiDraft.target.paragraph', { number: index + 1 })}
                  </option>
                ))}
              </select>
              <Input
                value={custom}
                maxLength={4000}
                onChange={(event) => setCustom(event.target.value)}
                placeholder={t('aiDraft.customPlaceholder')}
                aria-label={t('aiDraft.customPlaceholder')}
              />
              <Button
                type="button"
                disabled={Boolean(busy) || !custom.trim()}
                onClick={() => void revise('custom', custom.trim())}
              >
                {busy === 'custom' ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {t('aiDraft.apply')}
              </Button>
            </div>
          </section>
        ) : null}

        {verificationList(verification)}

        {draftId ? (
          <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center">
            {status === 'draft' || status === 'changes_requested' ? (
              <Button type="button" disabled={Boolean(busy)} onClick={() => void submit()}>
                <Send className="mr-2 size-4" />
                {t('aiDraft.submit')}
              </Button>
            ) : null}
            <p className="text-sm text-muted-foreground">
              {t(`aiDraft.next.${status ?? 'draft'}`)}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The letter as the approver must read it: every part that will be printed. */
function ReviewLetter({ fields }: { fields: DraftFields }) {
  const { t } = useTranslations();
  const plain = (text: string) => text.replace(/<br\s*\/?>/gi, '\n');
  const rows: Array<[string, string]> = [
    ['to', [fields.toName, plain(fields.toAddress)].filter(Boolean).join('\n')],
    ['secondTo', [fields.toNameSecondary, plain(fields.toAddressSecondary)].filter(Boolean).join('\n')],
    ['subject', fields.subject],
    ['references', fields.sandarbh],
    ['salutation', fields.salutation],
    ['body', draftParagraphs(fields).join('\n\n')],
    ['signature', fields.signatureParagraphs],
    ['enclosures', fields.belowSignature],
    ['copyTo', plain(fields.copyTo)],
  ];
  return (
    <dl className="space-y-3 text-sm">
      {rows
        .filter(([, value]) => value.trim())
        .map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs font-medium text-muted-foreground">
              {t(`aiDraft.letter.${key}`)}
            </dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      {fields.letterTable ? (
        <p className="font-medium">{t('aiDraft.letter.hasTable')}</p>
      ) : null}
    </dl>
  );
}
