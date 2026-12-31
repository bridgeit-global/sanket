'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslations } from '@/hooks/use-translations';
import type { TimelineItem } from '@/lib/correspondence/queries';

/** Letters and follow-ups of a project in one list. `refreshKey` reloads it. */
export function ProjectTimeline({
  projectId,
  refreshKey,
}: {
  projectId: string;
  refreshKey: unknown;
}) {
  const { t } = useTranslations();
  const [items, setItems] = useState<TimelineItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey asks for a reload
  useEffect(() => {
    let current = true;
    setFailed(false);
    fetch(`/api/projects/${projectId}/timeline`)
      .then(async (response) => {
        if (!response.ok) throw new Error('load');
        const json = (await response.json()) as { items: TimelineItem[] };
        if (current) setItems(json.items);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [projectId, refreshKey]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('correspondence.timeline.title')}</CardTitle>
        <CardDescription>{t('correspondence.timeline.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {failed ? <p className="text-sm text-destructive">{t('correspondence.loadError')}</p> : null}
        {items?.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('correspondence.timeline.empty')}</p>
        ) : null}
        <ol className="space-y-4 border-l pl-4">
          {items?.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <time dateTime={item.date}>{item.date.split('-').reverse().join('/')}</time>
                <Badge variant="outline">{t(`correspondence.${item.kind}`)}</Badge>
                {item.secondary ? (
                  <Badge variant="secondary">{t('correspondence.timeline.secondary')}</Badge>
                ) : null}
                {item.refNo ? <span>{item.refNo}</span> : null}
                {item.linkCount > 0 ? (
                  <span>{t('correspondence.timeline.links', { count: item.linkCount })}</span>
                ) : null}
              </div>
              <p className="break-words text-sm font-medium">
                {item.hidden ? t('correspondence.timeline.hidden') : item.title}
              </p>
              {item.detail ? (
                <p className="whitespace-pre-line break-words text-sm text-muted-foreground">
                  {item.detail}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
