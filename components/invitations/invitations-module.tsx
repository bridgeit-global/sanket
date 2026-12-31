'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Loader2, Plus } from 'lucide-react';
import { InvitationView } from '@/components/invitations/invitation-view';
import { LetterApprovals } from '@/components/invitations/letter-approvals';
import { toast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import { RequestError, requestJson } from '@/lib/client-request';
import type {
  InvitationList,
  InvitationView as ViewKey,
} from '@/lib/invitations/service';
import { shrinkPhoto } from '@/lib/pdf/page-images';

const VIEWS: ViewKey[] = ['to_verify', 'decision', 'rsvp', 'letters', 'dispatch', 'upcoming', 'all'];
const MAX_UPLOAD = 3.8 * 1024 * 1024;

export const showDate = (date: string | null) => (date ? date.split('-').reverse().join('/') : '');

export function InvitationsModule() {
  const { t } = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get('id');
  const fromRegister = params.get('registerEntryId');
  const wantedView = params.get('view') as ViewKey | null;
  const view = wantedView && VIEWS.includes(wantedView) ? wantedView : 'all';

  const [data, setData] = useState<(InvitationList & { isAdmin: boolean }) | null>(null);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [oneCard, setOneCard] = useState(false);
  const [busy, setBusy] = useState(false);
  const opening = useRef(false);

  const showError = useCallback(
    (error: unknown) => {
      const key = `invitations.errors.${error instanceof RequestError ? error.message : 'failed'}`;
      const message = t(key);
      toast.error(message === key ? t('invitations.errors.failed') : message);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const load = useCallback(async () => {
    try {
      setData(await requestJson('/api/invitations'));
    } catch (error) {
      showError(error);
    }
  }, [showError]);

  useEffect(() => {
    if (!selected) void load();
  }, [selected, load]);

  const go = useCallback(
    (next: { id?: string; view?: ViewKey }) => {
      const query = new URLSearchParams();
      if (next.view && next.view !== 'all') query.set('view', next.view);
      if (next.id) query.set('id', next.id);
      const qs = query.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname],
  );

  // Opened from an Inward entry: use its invitation, or start one from it.
  useEffect(() => {
    if (!fromRegister || opening.current) return;
    opening.current = true;
    const form = new FormData();
    form.set('registerEntryId', fromRegister);
    requestJson<{ id: string }>('/api/invitations', form)
      .then(({ id }) => router.replace(`${pathname}?id=${id}`, { scroll: false }))
      .catch((error) => {
        showError(error);
        router.replace(pathname, { scroll: false });
      })
      .finally(() => {
        opening.current = false;
      });
  }, [fromRegister, pathname, router, showError]);

  const add = async (phone: boolean) => {
    setBusy(true);
    try {
      const send = async (batch: File[]) => {
        const form = new FormData();
        if (!phone && batch.length === 0) form.set('text', text);
        for (const file of batch) {
          form.append('files', await shrinkPhoto(file, MAX_UPLOAD / batch.length));
        }
        return requestJson<{ id: string; existing: boolean }>('/api/invitations', form);
      };
      const batches = phone || files.length === 0 ? [[]] : oneCard ? [files] : files.map((f) => [f]);
      const results: Array<{ id: string; existing: boolean }> = [];
      for (const batch of batches) results.push(await send(batch));
      const existing = results.filter((result) => result.existing).length;
      if (existing > 0) toast.info(t('invitations.alreadyReceived', { count: existing }));
      setAdding(false);
      setText('');
      setFiles([]);
      if (results.length === 1) go({ id: results[0].id });
      else {
        toast.success(t('invitations.added', { count: results.length - existing }));
        go({ view: 'to_verify' });
        await load();
      }
    } catch (error) {
      showError(error);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (selected) {
    return (
      <InvitationView key={selected} id={selected} onBack={() => go({ view })} showError={showError} />
    );
  }

  const items = data?.items.filter((item) => item.views.includes(view)) ?? [];

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/modules/daily-programme">
          <ArrowLeft className="mr-2 size-4" />
          {t('invitations.programme')}
        </Link>
      </Button>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('invitations.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('invitations.description')}</p>
        </div>
        <Button onClick={() => setAdding((open) => !open)} className="min-h-11">
          <Plus className="mr-2 size-4" />
          {t('invitations.add')}
        </Button>
      </div>

      {adding ? (
        <Card>
          <CardHeader className="p-4">
            <CardTitle className="text-base">{t('invitations.add')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-4 pt-0">
            <div className="space-y-2">
              <Label htmlFor="invitation-files">{t('invitations.files')}</Label>
              <input
                id="invitation-files"
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="block w-full text-sm"
                onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 20))}
              />
              {files.length > 1 ? (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={oneCard}
                    disabled={files.length > 5}
                    onChange={(event) => setOneCard(event.target.checked)}
                  />
                  {t('invitations.oneCard')}
                </label>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="invitation-text">{t('invitations.pasteText')}</Label>
              <Textarea
                id="invitation-text"
                rows={4}
                maxLength={10000}
                value={text}
                disabled={files.length > 0}
                onChange={(event) => setText(event.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy || (files.length === 0 && !text.trim())}
                onClick={() => void add(false)}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {t('invitations.save')}
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => void add(true)}>
                {t('invitations.byPhone')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {data?.isAdmin ? <LetterApprovals showError={showError} onDone={load} /> : null}

      <div className="flex flex-wrap gap-2">
        {VIEWS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant={key === view ? 'default' : 'outline'}
            aria-pressed={key === view}
            onClick={() => go({ view: key })}
          >
            {t(`invitations.views.${key}`)}
            <span className="ml-2 tabular-nums">{data?.counts[key] ?? '–'}</span>
          </Button>
        ))}
      </div>

      {!data || fromRegister ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : items.length === 0 ? (
        <p className="rounded-md border p-6 text-center text-sm text-muted-foreground">
          {t('invitations.empty')}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => go({ id: item.id, view })}
                className="w-full rounded-md border p-3 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant={item.status === 'to_verify' ? 'default' : 'secondary'}>
                    {t(`invitations.status.${item.status}`)}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {[
                      item.organiser,
                      t('invitations.receivedOn', { date: showDate(item.receivedOn) }),
                      item.rsvpBy
                        ? t('invitations.replyBy', { date: showDate(item.rsvpBy) })
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {item.programmes.length === 0 ? (
                  <span className="mt-1 block text-sm">{t('invitations.notRead')}</span>
                ) : (
                  item.programmes.map((programme, index) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: read-only list
                    <span key={index} className="mt-1 block break-words text-sm">
                      <span className="font-medium">{programme.title}</span>{' '}
                      <span className="text-muted-foreground">
                        {[
                          showDate(programme.date),
                          programme.startTime,
                          programme.venue,
                          item.status === 'verified'
                            ? t(`invitations.attendance.${programme.attendance}`)
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {programme.letterLate ? (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-destructive">
                          <AlertTriangle className="size-3" />
                          {t('invitations.letterLate')}
                        </span>
                      ) : null}
                    </span>
                  ))
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
