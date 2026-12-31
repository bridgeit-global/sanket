'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { AskBox, useSecretaryError } from '@/components/secretary/ask-ai';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslations } from '@/hooks/use-translations';
import { requestJson } from '@/lib/client-request';
import type { Brief } from '@/lib/secretary/brief';

export function SecretaryModule() {
  const { t } = useTranslations();
  const errorText = useSecretaryError();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    requestJson<Brief>('/api/secretary/brief')
      .then(setBrief)
      .catch((failure) => setError(errorText(failure)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('secretary.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('secretary.description')}</p>
      </div>
      <Card>
        <CardHeader className="p-4">
          <CardTitle className="text-base">{t('secretary.askAi')}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <AskBox />
        </CardContent>
      </Card>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {t('secretary.brief.title')}
          {brief ? ` · ${brief.date.split('-').reverse().join('/')}` : ''}
        </h2>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {!brief && !error ? (
          <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
        ) : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {brief?.sections.map((section) => (
            <Card key={section.key}>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base">
                  <Link href={section.href} className="flex items-baseline justify-between gap-3 hover:underline">
                    <span>{t(`secretary.brief.${section.key}`)}</span>
                    <span className="text-xl tabular-nums">{section.count}</span>
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <ul className="space-y-2 text-sm">
                  {section.items.map((item, index) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: read-only list
                    <li key={index}>
                      <Link href={item.href} className="line-clamp-2 break-words hover:underline">
                        {item.title}
                      </Link>
                      {item.detail ? (
                        <p className="break-words text-xs text-muted-foreground">{item.detail}</p>
                      ) : null}
                    </li>
                  ))}
                  {section.count > section.items.length && section.items.length > 0 ? (
                    <li>
                      <Link href={section.href} className="text-xs underline">
                        {t('secretary.brief.more', { count: section.count - section.items.length })}
                      </Link>
                    </li>
                  ) : null}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
