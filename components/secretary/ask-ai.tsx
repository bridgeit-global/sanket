'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import { RequestError, requestJson } from '@/lib/client-request';
import type { Answer } from '@/lib/secretary/ask';
import type { SourceRecord, Statement } from '@/lib/secretary/statements';

export function useSecretaryError() {
  const { t } = useTranslations();
  return (error: unknown) => {
    const key = `secretary.errors.${error instanceof RequestError ? error.message : 'failed'}`;
    const text = t(key);
    return text === key ? t('secretary.errors.failed') : text;
  };
}

/** Statements with a link to every record behind them. */
export function Statements({
  items,
  sources,
}: {
  items: Statement[];
  sources: Array<Omit<SourceRecord, 'text'>>;
}) {
  const { t } = useTranslations();
  const byKey = new Map(sources.map((source) => [source.key, source]));
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.text} className="text-sm">
          <p className="break-words">{item.text}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {item.sources.map((key) => {
              const source = byKey.get(key);
              return source ? (
                <Link key={key} href={source.href} className="break-words underline">
                  {source.label}
                </Link>
              ) : null;
            })}
          </p>
          {item.unsupported.length > 0 ? (
            <p className="mt-1 flex items-start gap-1 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
              {t('secretary.unsupported', { value: item.unsupported.join(', ') })}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function AskBox() {
  const { t } = useTranslations();
  const errorText = useSecretaryError();
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    const text = question.trim();
    if (busy || text.length < 3) return;
    setBusy(true);
    setError('');
    setAnswer(null);
    setAsked(text);
    try {
      setAnswer(await requestJson<Answer>('/api/secretary/ask', { question: text }));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask();
        }}
      >
        <Textarea
          aria-label={t('secretary.question')}
          placeholder={t('secretary.placeholder')}
          rows={2}
          maxLength={1000}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void ask();
            }
          }}
        />
        <Button type="submit" disabled={busy || question.trim().length < 3}>
          {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
          {t(busy ? 'secretary.searching' : 'secretary.ask')}
        </Button>
        <p className="text-xs text-muted-foreground">{t('secretary.askHint')}</p>
      </form>
      <div aria-live="polite">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {answer ? (
          <section className="space-y-3 rounded-md border p-3">
            <p className="text-sm font-medium">{asked}</p>
            {answer.statements.length > 0 ? (
              <Statements items={answer.statements} sources={answer.sources} />
            ) : null}
            {answer.missing ? (
              <p className="text-sm text-muted-foreground">{answer.missing}</p>
            ) : answer.statements.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('secretary.nothing')}</p>
            ) : null}
            {answer.terms.length > 0 ? (
              <p className="break-words text-xs text-muted-foreground">
                {t('secretary.searchedFor', { terms: answer.terms.join(', ') })}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** Ask AI on every screen, for people who have the secretary module. */
export function AskAiButton() {
  const { t } = useTranslations();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // That page already has the question box.
  if (pathname === '/modules/ai-secretary') return null;
  return (
    <>
      <Button
        className="fixed bottom-4 right-4 z-40 h-12 rounded-full shadow-lg print:hidden"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="mr-2 size-4" />
        {t('secretary.askAi')}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader className="mb-4">
            <SheetTitle>{t('secretary.askAi')}</SheetTitle>
            <SheetDescription>{t('secretary.askDescription')}</SheetDescription>
          </SheetHeader>
          <AskBox />
        </SheetContent>
      </Sheet>
    </>
  );
}
