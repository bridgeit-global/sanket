'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import type { ProjectSecretary } from '@/app/api/secretary/projects/[id]/route';
import { Statements, useSecretaryError } from '@/components/secretary/ask-ai';
import { useModules } from '@/components/modules-context';
import { toast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import { requestJson } from '@/lib/client-request';

const SECTIONS = ['background', 'position', 'pending', 'next'] as const;

/** File note and closure of one project, for people who have the secretary. */
export function ProjectNote({ projectId }: { projectId: string }) {
  const { t } = useTranslations();
  const errorText = useSecretaryError();
  const { accessibleModules } = useModules();
  const allowed = accessibleModules.some((item) => item.key === 'ai-secretary');
  const [data, setData] = useState<ProjectSecretary | null>(null);
  const [busy, setBusy] = useState('');
  const [text, setText] = useState('');
  const url = `/api/secretary/projects/${projectId}`;

  useEffect(() => {
    if (!allowed) return;
    requestJson<ProjectSecretary>(url)
      .then(setData)
      .catch((error) => toast.error(errorText(error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, allowed]);

  const act = useCallback(
    async (body: Record<string, string>) => {
      setBusy(body.decision ?? body.action);
      try {
        setData(await requestJson<ProjectSecretary>(url, body));
        setText('');
      } catch (error) {
        toast.error(errorText(error));
      } finally {
        setBusy('');
      }
    },
    [url, errorText],
  );

  if (!allowed || !data) return null;
  const { note, closure } = data;
  const current = closure.current;
  const decisions =
    current?.status === 'proposed'
      ? (['close', 'return'] as const)
      : current?.status === 'closed'
        ? (['reopen', ...(current.newRecords > 0 ? (['keep_closed'] as const) : [])] as const)
        : [];
  const canPropose = !current || current.status === 'returned' || current.status === 'reopened';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t('secretary.note.title')}
          {current ? (
            <Badge variant="secondary">{t(`secretary.closure.status.${current.status}`)}</Badge>
          ) : null}
        </CardTitle>
        <CardDescription>{t('secretary.note.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {current?.status === 'closed' && current.newRecords > 0 ? (
          <p className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {t('secretary.closure.newRecords', { count: current.newRecords })}
          </p>
        ) : null}
        {note?.outOfDate ? (
          <p className="flex items-start gap-2 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            {t('secretary.note.outOfDate')}
          </p>
        ) : null}
        {note
          ? SECTIONS.filter((section) => note.sections[section].length > 0).map((section) => (
              <section key={section} className="space-y-2">
                <h3 className="text-sm font-semibold">{t(`secretary.note.${section}`)}</h3>
                <Statements items={note.sections[section]} sources={note.sources} />
              </section>
            ))
          : null}
        <div className="space-y-1">
          <Button
            variant={note && !note.outOfDate ? 'outline' : 'default'}
            disabled={Boolean(busy)}
            onClick={() => void act({ action: 'write_note' })}
          >
            {busy === 'write_note' ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 size-4" />
            )}
            {t(note ? 'secretary.note.rewrite' : 'secretary.note.write')}
          </Button>
          {note ? (
            <p className="text-xs text-muted-foreground">
              {t('secretary.note.written', {
                date: new Date(note.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
                author: note.author ?? '–',
              })}
            </p>
          ) : null}
        </div>

        <section className="space-y-3 border-t pt-4">
          <h3 className="text-sm font-semibold">{t('secretary.closure.title')}</h3>
          <p className="text-sm text-muted-foreground">
            {t('secretary.closure.check', {
              followUps: closure.openFollowUps,
              unanswered: closure.unanswered,
            })}
          </p>
          {current ? (
            <div className="rounded-md border p-3 text-sm">
              <p className="whitespace-pre-line break-words">{current.note}</p>
              <p className="mt-1 text-xs text-muted-foreground">{current.proposer}</p>
              {current.reviewNote ? (
                <p className="mt-2 whitespace-pre-line break-words">{current.reviewNote}</p>
              ) : null}
            </div>
          ) : null}
          {canPropose || (decisions.length > 0 && data.isAdmin) ? (
            <div className="space-y-2">
              <Label htmlFor="closure-text">
                {t(canPropose ? 'secretary.closure.note' : 'secretary.closure.reviewNote')}
              </Label>
              <Textarea
                id="closure-text"
                rows={3}
                maxLength={canPropose ? 5000 : 2000}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {canPropose ? (
                  <Button
                    variant="outline"
                    disabled={Boolean(busy) || text.trim().length < 10}
                    onClick={() => void act({ action: 'propose_closure', note: text })}
                  >
                    {t('secretary.closure.propose')}
                  </Button>
                ) : (
                  decisions.map((decision) => (
                    <Button
                      key={decision}
                      variant={decision === 'close' ? 'default' : 'outline'}
                      disabled={Boolean(busy) || (decision === 'close' && data.ownProposal)}
                      onClick={() => void act({ action: 'decide_closure', decision, note: text })}
                    >
                      {t(`secretary.closure.${decision}`)}
                    </Button>
                  ))
                )}
              </div>
              {current?.status === 'proposed' && data.ownProposal ? (
                <p className="text-xs text-muted-foreground">{t('secretary.errors.own_approval')}</p>
              ) : null}
            </div>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}
