'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { toast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslations } from '@/hooks/use-translations';
import { requestJson } from '@/lib/client-request';
import type { listLettersForApproval } from '@/lib/invitations/service';

type Letter = Awaited<ReturnType<typeof listLettersForApproval>>[number];

/** Every letter is shown in full, because approving one approves that text. */
export function LetterApprovals({
  showError,
  onDone,
}: {
  showError: (error: unknown) => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useTranslations();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await requestJson<{ letters: Letter[] }>('/api/invitations/letters');
      setLetters(result.letters);
      setChosen([]);
    } catch (error) {
      showError(error);
    }
  }, [showError]);
  useEffect(() => void load(), [load]);

  const approve = async (ids: string[]) => {
    setBusy(true);
    try {
      const items = letters
        .filter((letter) => ids.includes(letter.draftId))
        .map(({ draftId, version }) => ({ draftId, version }));
      const result = await requestJson<{ approved: string[]; failed: unknown[] }>(
        '/api/invitations/letters',
        { items },
      );
      if (result.approved.length > 0) {
        toast.success(t('invitations.approvals.done', { count: result.approved.length }));
      }
      if (result.failed.length > 0) {
        toast.error(t('invitations.approvals.failed', { count: result.failed.length }));
      }
      await load();
      await onDone();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };

  if (letters.length === 0) return null;
  const bulk = letters.filter((letter) => !letter.condolence && !letter.own);

  return (
    <Card className="border-primary/40">
      <CardHeader className="p-4">
        <CardTitle className="text-base">
          {t('invitations.approvals.title', { count: letters.length })}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t('invitations.approvals.hint')}</p>
      </CardHeader>
      <CardContent className="space-y-3 p-4 pt-0">
        {letters.map((letter) => (
          <article key={letter.draftId} className="space-y-2 rounded-md border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {!letter.condolence && !letter.own ? (
                <input
                  type="checkbox"
                  aria-label={letter.subject}
                  checked={chosen.includes(letter.draftId)}
                  onChange={(event) =>
                    setChosen((ids) =>
                      event.target.checked
                        ? [...ids, letter.draftId]
                        : ids.filter((id) => id !== letter.draftId),
                    )
                  }
                />
              ) : null}
              <span className="font-medium">{letter.title}</span>
              {letter.condolence ? (
                <Badge variant="secondary">{t('invitations.occasion.condolence')}</Badge>
              ) : null}
            </div>
            <p className="whitespace-pre-line text-muted-foreground">{letter.to}</p>
            <p className="font-medium">{letter.subject}</p>
            <p>{letter.salutation}</p>
            {letter.paragraphs.map((paragraph) => (
              <p key={paragraph} className="whitespace-pre-line break-words">
                {paragraph}
              </p>
            ))}
            <p className="whitespace-pre-line">{letter.signature}</p>
            {letter.verification.length > 0 ? (
              <ul className="list-disc rounded-md bg-amber-500/10 p-2 pl-6">
                {letter.verification.map((item) => (
                  <li key={`${item.kind}-${item.text}`}>{item.text}</li>
                ))}
              </ul>
            ) : null}
            {letter.own ? (
              <p className="text-muted-foreground">{t('invitations.approvals.own')}</p>
            ) : letter.condolence ? (
              <Button size="sm" disabled={busy} onClick={() => void approve([letter.draftId])}>
                <Check className="mr-2 size-4" />
                {t('invitations.approvals.one')}
              </Button>
            ) : null}
          </article>
        ))}
        {bulk.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                setChosen(chosen.length === bulk.length ? [] : bulk.map((letter) => letter.draftId))
              }
            >
              {t('invitations.approvals.selectAll')}
            </Button>
            <Button disabled={busy || chosen.length === 0} onClick={() => void approve(chosen)}>
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              {t('invitations.approvals.selected', { count: chosen.length })}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
