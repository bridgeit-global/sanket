'use client';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDisplayDateTimeIST } from '@/lib/ist-date';
import { draftLabel } from '@/lib/draft-letters/labels';
import { DRAFT_STATUS_LABELS } from '@/lib/draft-letters/status';
import type { DraftLetterRecord } from '@/lib/draft-letters/types';

export function DraftLetterStatusHistory({
  draft,
  appLocale,
}: {
  draft: DraftLetterRecord;
  appLocale: 'en' | 'mr';
}) {
  const rows = [...draft.statusHistory].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );

  return (
    <Card>
      <CardHeader className="p-4">
        <CardTitle className="text-base">
          {draftLabel(draft.language, 'statusHistory')}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead>When (IST)</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    {appLocale === 'mr'
                      ? DRAFT_STATUS_LABELS[row.status].mr
                      : DRAFT_STATUS_LABELS[row.status].en}
                  </TableCell>
                  <TableCell>{formatDisplayDateTimeIST(row.at)}</TableCell>
                  <TableCell>{row.by}</TableCell>
                  <TableCell className="max-w-[200px] truncate">
                    {row.note ?? '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="space-y-3 md:hidden">
          {rows.map((row) => (
            <div key={row.id} className="rounded-md border p-3 text-sm">
              <div className="font-medium">
                {appLocale === 'mr'
                  ? DRAFT_STATUS_LABELS[row.status].mr
                  : DRAFT_STATUS_LABELS[row.status].en}
              </div>
              <div className="text-muted-foreground">
                {formatDisplayDateTimeIST(row.at)} · {row.by}
              </div>
              {row.note ? <div className="mt-1">{row.note}</div> : null}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}