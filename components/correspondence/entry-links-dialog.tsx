'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link2, Loader2, Search, X } from 'lucide-react';
import { ReplyCheck } from '@/components/secretary/reply-check';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslations } from '@/hooks/use-translations';
import type { EntryLink, EntrySuggestion, EntrySummary } from '@/lib/correspondence/queries';

type Links = {
  restricted: boolean;
  links: EntryLink[];
  projects: Array<{ id: string; name: string }>;
  suggestions: EntrySuggestion[];
};

const KINDS = ['reply_to', 'reminder_of', 'refers_to', 'encloses'] as const;
const selectClass =
  'h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Related letters, extra projects and the restricted mark for one register entry. */
export function EntryLinksDialog({
  entry,
  projects,
  onClose,
}: {
  entry: { id: string; subject: string; projectId?: string | null } | null;
  projects: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const { t } = useTranslations();
  const [data, setData] = useState<Links | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]>('refers_to');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<EntrySummary[] | null>(null);
  const entryId = entry?.id ?? null;

  const load = useCallback(async (id: string) => {
    const response = await fetch(`/api/register/${id}/links`);
    if (!response.ok) throw new Error('load');
    return (await response.json()) as Links;
  }, []);

  useEffect(() => {
    setData(null);
    setFailed(false);
    setResults(null);
    setQuery('');
    if (!entryId) return;
    let current = true;
    load(entryId)
      .then((next) => current && setData(next))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [entryId, load]);

  const change = async (body: Record<string, unknown>) => {
    if (!entryId || busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/register/${entryId}/links`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error('save');
      setData(await load(entryId));
    } catch {
      toast.error(t('correspondence.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    if (!query.trim() || !entryId) return;
    setBusy(true);
    try {
      const response = await fetch('/api/correspondence/suggest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: query.trim() }),
      });
      if (!response.ok) throw new Error('search');
      const { entries } = (await response.json()) as { entries: EntrySummary[] };
      setResults(entries);
    } catch {
      toast.error(t('correspondence.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const letter = (item: EntrySummary) => (
    <div className="min-w-0 flex-1">
      <p className="break-words text-sm font-medium">{item.subject}</p>
      <p className="break-words text-xs text-muted-foreground">
        {[
          t(`correspondence.${item.type}`),
          item.refNo,
          item.date.split('-').reverse().join('/'),
          item.fromTo,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </div>
  );

  const linkedIds = new Set([entryId, ...(data?.links.map((link) => link.entry.id) ?? [])]);
  const addButton = (item: EntrySummary) => (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={() => void change({ action: 'add_link', entryId: item.id, kind })}
    >
      {t('correspondence.link')}
    </Button>
  );

  return (
    <Dialog open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="size-4 shrink-0" />
            {t('correspondence.title')}
          </DialogTitle>
          <DialogDescription className="break-words">{entry?.subject}</DialogDescription>
        </DialogHeader>
        {failed ? <p className="text-sm text-destructive">{t('correspondence.loadError')}</p> : null}
        {!data && !failed ? <Loader2 className="mx-auto size-5 animate-spin" /> : null}
        {data ? (
          <div className="space-y-6">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('correspondence.linked')}</h3>
              {data.links.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('correspondence.noLinks')}</p>
              ) : null}
              {data.links.map((link) => (
                <div key={link.id} className="flex items-center gap-2 rounded-md border p-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium">
                      {t(`correspondence.${link.direction}.${link.kind}`)}
                    </p>
                    {letter(link.entry)}
                    {link.kind === 'reply_to' && entryId && !data.restricted && !link.entry.restricted ? (
                      <ReplyCheck
                        replyId={link.direction === 'outgoing' ? entryId : link.entry.id}
                        originalId={link.direction === 'outgoing' ? link.entry.id : entryId}
                      />
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={busy}
                    aria-label={t('correspondence.unlink')}
                    onClick={() => void change({ action: 'remove_link', linkId: link.id })}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              ))}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('correspondence.add')}</h3>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Label htmlFor="link-kind">{t('correspondence.thisLetter')}</Label>
                <select
                  id="link-kind"
                  className={selectClass}
                  value={kind}
                  onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}
                >
                  {KINDS.map((key) => (
                    <option key={key} value={key}>
                      {t(`correspondence.outgoing.${key}`)}
                    </option>
                  ))}
                </select>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void search();
                }}
              >
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('correspondence.search')}
                  aria-label={t('correspondence.search')}
                />
                <Button
                  type="submit"
                  size="icon"
                  variant="outline"
                  className="shrink-0"
                  disabled={busy}
                  aria-label={t('correspondence.search')}
                >
                  <Search className="size-4" />
                </Button>
              </form>
              {results
                ?.filter((item) => !linkedIds.has(item.id))
                .map((item) => (
                  <div key={item.id} className="flex items-center gap-2 rounded-md border p-2">
                    {letter(item)}
                    {addButton(item)}
                  </div>
                ))}
              {results?.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('correspondence.none')}</p>
              ) : null}
              <h4 className="pt-2 text-sm font-medium">{t('correspondence.suggested')}</h4>
              {data.suggestions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('correspondence.none')}</p>
              ) : null}
              {data.suggestions.map((item) => (
                <div key={item.id} className="flex items-center gap-2 rounded-md border border-dashed p-2">
                  <div className="min-w-0 flex-1">
                    {letter(item)}
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {t(`correspondence.strength.${item.strength}`)}:
                      </span>{' '}
                      {item.reasons.map((reason) => t(`correspondence.reasons.${reason}`)).join(', ')}
                    </p>
                  </div>
                  {addButton(item)}
                </div>
              ))}
            </section>

            {projects.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t('correspondence.otherProjects')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('correspondence.otherProjectsHint')}
                </p>
                {data.projects.map((project) => (
                  <div key={project.id} className="flex items-center gap-2 rounded-md border p-2">
                    <span className="min-w-0 flex-1 break-words text-sm">{project.name}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={busy}
                      aria-label={t('correspondence.unlink')}
                      onClick={() =>
                        void change({ action: 'remove_project', projectId: project.id })
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
                <Combobox
                  options={projects
                    .filter(
                      (project) =>
                        project.id !== entry?.projectId &&
                        !data.projects.some((linked) => linked.id === project.id),
                    )
                    .map((project) => ({ value: project.id, label: project.name }))}
                  value=""
                  onValueChange={(projectId) =>
                    projectId && void change({ action: 'add_project', projectId })
                  }
                  placeholder={t('correspondence.addProject')}
                  disabled={busy}
                />
              </section>
            ) : null}

            <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-4"
                checked={data.restricted}
                disabled={busy}
                onChange={(event) =>
                  void change({ action: 'set_restricted', restricted: event.target.checked })
                }
              />
              <span>
                <span className="block font-medium">{t('correspondence.restricted')}</span>
                <span className="text-muted-foreground">{t('correspondence.restrictedHint')}</span>
              </span>
            </label>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
