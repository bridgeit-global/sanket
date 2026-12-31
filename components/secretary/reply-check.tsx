'use client';

import { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useSecretaryError } from '@/components/secretary/ask-ai';
import { useModules } from '@/components/modules-context';
import { toast } from '@/components/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/hooks/use-translations';
import { requestJson } from '@/lib/client-request';
import { fileUrlsToImages, type PageImage } from '@/lib/pdf/page-images';
import type { ReplyResult } from '@/lib/secretary/reply-check';

type Check = { result: ReplyResult; createdAt: string };
/** Both letters go in one request, so each gets half of the pages. */
const PAGES_EACH = 3;

async function pagesOf(entryId: string): Promise<PageImage[]> {
  const files = await requestJson<Array<{ fileName: string; fileUrl: string | null }>>(
    `/api/register/${entryId}/attachments`,
  );
  const urls = files.flatMap((file) =>
    file.fileUrl && /\.(pdf|jpe?g|png|webp)$/i.test(file.fileName) ? [file.fileUrl] : [],
  );
  return (await fileUrlsToImages(urls)).slice(0, PAGES_EACH);
}

/** Compares a reply with the letter it answers. It never closes anything. */
export function ReplyCheck({ replyId, originalId }: { replyId: string; originalId: string }) {
  const { t } = useTranslations();
  const errorText = useSecretaryError();
  const { accessibleModules } = useModules();
  const allowed = accessibleModules.some((item) => item.key === 'ai-secretary');
  const [check, setCheck] = useState<Check | null>(null);
  const [needsText, setNeedsText] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    requestJson<{ check: Check | null }>(
      `/api/secretary/replies?reply=${replyId}&original=${originalId}`,
    )
      .then((data) => setCheck(data.check))
      .catch(() => undefined);
  }, [allowed, replyId, originalId]);

  if (!allowed) return null;

  const run = async () => {
    setBusy(true);
    try {
      const [reply, original] = await Promise.all([pagesOf(replyId), pagesOf(originalId)]);
      if (reply.length === 0 && !text.trim()) {
        setNeedsText(true);
        return;
      }
      const data = await requestJson<{ check: Check }>('/api/secretary/replies', {
        replyId,
        originalId,
        reply: { images: reply, text },
        original: { images: original, text: '' },
      });
      setCheck(data.check);
      setNeedsText(false);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const result = check?.result;
  return (
    <div className="mt-2 space-y-2 text-sm">
      {result ? (
        <div className="space-y-2 rounded-md bg-muted p-3">
          <Badge variant="secondary">{t(`secretary.reply.kind.${result.reply_kind}`)}</Badge>
          <p className="break-words">{result.summary}</p>
          <ul className="space-y-2">
            {result.requests.map((item) => (
              <li key={item.request} className="break-words">
                <span className="font-medium">{t(`secretary.reply.status.${item.status}`)}:</span>{' '}
                {item.request}
                {item.evidence ? (
                  <span className="block text-xs text-muted-foreground">“{item.evidence}”</span>
                ) : null}
              </li>
            ))}
          </ul>
          {result.still_needed.length > 0 ? (
            <div>
              <p className="font-medium">{t('secretary.reply.stillNeeded')}</p>
              <ul className="list-disc pl-5">
                {result.still_needed.map((item) => (
                  <li key={item} className="break-words">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.unreadable ? (
            <p className="text-xs">{t('secretary.reply.unreadable', { text: result.unreadable })}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">{t('secretary.reply.hint')}</p>
        </div>
      ) : null}
      {needsText ? (
        <Textarea
          aria-label={t('secretary.reply.paste')}
          placeholder={t('secretary.reply.paste')}
          rows={4}
          maxLength={20000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      ) : null}
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void run()}>
        {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Sparkles className="mr-2 size-4" />}
        {t(result ? 'secretary.reply.again' : 'secretary.reply.check')}
      </Button>
    </div>
  );
}
