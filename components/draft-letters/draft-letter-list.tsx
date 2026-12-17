'use client';

import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  TablePagination,
  usePagination,
} from '@/components/table-pagination';
import { formatDisplayDateIST } from '@/lib/ist-date';
import { draftLabel } from '@/lib/draft-letters/labels';
import { DRAFT_STATUS_LABELS } from '@/lib/draft-letters/status';
import { DRAFT_DOCUMENT_TYPES } from '@/lib/draft-letters/sample-catalog';
import type { DraftLetterRecord } from '@/lib/draft-letters/types';

export function DraftLetterList({
  drafts,
  language,
  appLocale,
  onNew,
  onOpen,
  onDelete,
}: {
  drafts: DraftLetterRecord[];
  language: 'mr' | 'en' | 'hi';
  appLocale: 'en' | 'mr';
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return drafts;
    return drafts.filter((d) => {
      const doc =
        DRAFT_DOCUMENT_TYPES.find((t) => t.code === d.documentTypeCode)
          ?.labelEn ?? d.documentTypeCode;
      const haystack = [
        d.subject,
        d.provisionalOutwardNo,
        d.finalOutwardNo ?? '',
        doc,
        d.primaryRecipients.map((r) => r.holderName).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [drafts, search]);

  const { paginatedItems, totalPages, handlePageChange, handlePageSizeChange } =
    usePagination(filtered, pageSize, {
      page,
      pageSize,
      onPageChange: setPage,
      onPageSizeChange: (size) => {
        setPageSize(size);
        setPage(1);
      },
    });

  const statusLabel = (status: DraftLetterRecord['status']) =>
    appLocale === 'mr'
      ? DRAFT_STATUS_LABELS[status].mr
      : DRAFT_STATUS_LABELS[status].en;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold">{draftLabel(language, 'title')}</h1>
        <Button
          type="button"
          className="h-10 w-full sm:w-auto"
          onClick={onNew}
        >
          <Plus className="mr-2 h-4 w-4" />
          {draftLabel(language, 'newDraft')}
        </Button>
      </div>

      <Input
        className="h-10 w-full md:max-w-md"
        placeholder={draftLabel(language, 'search')}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />

      <div className="space-y-3 md:hidden">
        {paginatedItems.map((d) => (
          <Card key={d.id}>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-base line-clamp-2">
                {d.subject || '(No subject)'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-0 text-sm">
              <Badge variant="secondary">{statusLabel(d.status)}</Badge>
              <div>{formatDisplayDateIST(d.letterDate)}</div>
              <div className="text-muted-foreground">
                {d.finalOutwardNo ?? d.provisionalOutwardNo}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full"
                  onClick={() => onOpen(d.id)}
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  Open
                </Button>
                {d.status === 'draft' ? (
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-10 w-full"
                    onClick={() => onDelete(d.id)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="hidden rounded-md border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Subject</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Ref.</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedItems.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="max-w-[240px] truncate font-medium">
                  {d.subject || '—'}
                </TableCell>
                <TableCell>{formatDisplayDateIST(d.letterDate)}</TableCell>
                <TableCell>
                  {d.finalOutwardNo ?? d.provisionalOutwardNo}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{statusLabel(d.status)}</Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-10"
                      onClick={() => onOpen(d.id)}
                    >
                      Open
                    </Button>
                    {d.status === 'draft' ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="h-10"
                        onClick={() => onDelete(d.id)}
                      >
                        Delete
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {filtered.length > 0 ? (
          <TablePagination
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={filtered.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground">
          No drafts yet. Create one to start.
        </p>
      ) : null}
    </div>
  );
}