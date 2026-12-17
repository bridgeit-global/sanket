'use client';

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  Italic,
  List,
  ListOrdered,
  Plus,
  Table2,
  Trash2,
  Underline,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { newId, emptyParagraph } from '@/lib/draft-letters/defaults';
import { draftLabel } from '@/lib/draft-letters/labels';
import type { BodyBlock, BodyTableBlock } from '@/lib/draft-letters/types';
import type { DraftLetterLanguage } from '@/lib/draft-letters/types';
import { cn } from '@/lib/utils';

function newTable(): BodyTableBlock {
  return {
    id: newId(),
    kind: 'table',
    columns: ['Column 1', 'Column 2'],
    rows: [['', '']],
    headerRow: true,
    columnWidths: [50, 50],
  };
}

function ParagraphToolbar({
  onCommand,
  disabled,
}: {
  onCommand: (cmd: string, value?: string) => void;
  disabled?: boolean;
}) {
  const btn = (
    icon: React.ReactNode,
    cmd: string,
    value?: string,
    title?: string,
  ) => (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-10 w-10 shrink-0"
      disabled={disabled}
      title={title}
      onMouseDown={(e) => {
        e.preventDefault();
        onCommand(cmd, value);
      }}
    >
      {icon}
    </Button>
  );
  return (
    <div className="flex flex-wrap gap-1">
      {btn(<Bold className="h-4 w-4" />, 'bold', undefined, 'Bold')}
      {btn(<Italic className="h-4 w-4" />, 'italic', undefined, 'Italic')}
      {btn(<Underline className="h-4 w-4" />, 'underline', undefined, 'Underline')}
      {btn(<AlignLeft className="h-4 w-4" />, 'justifyLeft')}
      {btn(<AlignCenter className="h-4 w-4" />, 'justifyCenter')}
      {btn(<AlignRight className="h-4 w-4" />, 'justifyRight')}
      {btn(<AlignJustify className="h-4 w-4" />, 'justifyFull')}
      {btn(<List className="h-4 w-4" />, 'insertUnorderedList')}
      {btn(<ListOrdered className="h-4 w-4" />, 'insertOrderedList')}
      {btn(<span className="text-xs font-medium">A+</span>, 'fontSize', '4')}
      {btn(<span className="text-xs font-medium">A-</span>, 'fontSize', '2')}
    </div>
  );
}

export function DraftLetterBodyEditor({
  language,
  blocks,
  locked,
  onChange,
}: {
  language: DraftLetterLanguage;
  blocks: BodyBlock[];
  locked?: boolean;
  onChange: (next: BodyBlock[]) => void;
}) {
  const move = (index: number, dir: -1 | 1) => {
    const next = [...blocks];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const updateTable = (index: number, table: BodyTableBlock) => {
    onChange(blocks.map((b, i) => (i === index ? table : b)));
  };

  return (
    <div className="space-y-3">
      <Label>{draftLabel(language, 'body')}</Label>
      {blocks.map((block, index) => (
        <Card key={block.id}>
          <CardHeader className="flex flex-col gap-3 space-y-0 p-4 pb-2 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-sm font-medium">
              {block.kind === 'paragraph' ? `Paragraph ${index + 1}` : `Table`}
            </CardTitle>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked || index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked || index === blocks.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked}
                onClick={() => {
                  const clone = {
                    ...block,
                    id: newId(),
                  };
                  const next = [...blocks];
                  next.splice(index + 1, 0, clone);
                  onChange(next);
                }}
              >
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10"
                disabled={locked || blocks.length <= 1}
                onClick={() => onChange(blocks.filter((_, i) => i !== index))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-0">
            {block.kind === 'paragraph' ? (
              <>
                <ParagraphToolbar
                  disabled={locked}
                  onCommand={(cmd, value) => {
                    document.execCommand(cmd, false, value);
                  }}
                />
                <div
                  className={cn(
                    'min-h-[80px] w-full rounded-md border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    locked && 'pointer-events-none opacity-60',
                  )}
                  contentEditable={!locked}
                  suppressContentEditableWarning
                  dangerouslySetInnerHTML={{ __html: block.html }}
                  onInput={(e) => {
                    const html = (e.target as HTMLDivElement).innerHTML;
                    onChange(
                      blocks.map((b, i) =>
                        i === index && b.kind === 'paragraph'
                          ? { ...b, html }
                          : b,
                      ),
                    );
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const text = e.clipboardData.getData('text/plain');
                    document.execCommand('insertText', false, text);
                  }}
                />
              </>
            ) : (
              <TableBlockEditor
                table={block}
                locked={locked}
                onChange={(t) => updateTable(index, t)}
              />
            )}
          </CardContent>
        </Card>
      ))}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full sm:w-auto"
          disabled={locked}
          onClick={() => onChange([...blocks, emptyParagraph()])}
        >
          <Plus className="mr-2 h-4 w-4" />
          {draftLabel(language, 'addParagraph')}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full sm:w-auto"
          disabled={locked}
          onClick={() => onChange([...blocks, newTable()])}
        >
          <Table2 className="mr-2 h-4 w-4" />
          {draftLabel(language, 'addTable')}
        </Button>
      </div>
    </div>
  );
}

function TableBlockEditor({
  table,
  locked,
  onChange,
}: {
  table: BodyTableBlock;
  locked?: boolean;
  onChange: (t: BodyTableBlock) => void;
}) {
  const cols = table.columns.length;

  const setCell = (r: number, c: number, value: string) => {
    const rows = table.rows.map((row, ri) =>
      ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row,
    );
    onChange({ ...table, rows });
  };

  return (
    <div className="space-y-3 overflow-x-auto">
      <div className="space-y-1">
        <Label>Caption (optional)</Label>
        <Input
          className="h-10 w-full min-w-[200px]"
          value={table.caption ?? ''}
          disabled={locked}
          onChange={(e) => onChange({ ...table, caption: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10"
          disabled={locked}
          onClick={() =>
            onChange({
              ...table,
              columns: [...table.columns, `Column ${cols + 1}`],
              rows: table.rows.map((row) => [...row, '']),
              columnWidths: [...(table.columnWidths ?? []), 20],
            })
          }
        >
          Add column
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10"
          disabled={locked || cols <= 1}
          onClick={() => {
            onChange({
              ...table,
              columns: table.columns.slice(0, -1),
              rows: table.rows.map((row) => row.slice(0, -1)),
              columnWidths: table.columnWidths?.slice(0, -1),
            });
          }}
        >
          Remove column
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10"
          disabled={locked}
          onClick={() =>
            onChange({
              ...table,
              rows: [...table.rows, Array.from({ length: cols }, () => '')],
            })
          }
        >
          Add row
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10"
          disabled={locked || table.rows.length <= 1}
          onClick={() => onChange({ ...table, rows: table.rows.slice(0, -1) })}
        >
          Remove row
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10"
          disabled={locked}
          onClick={() => onChange({ ...table, headerRow: !table.headerRow })}
        >
          Header row: {table.headerRow ? 'On' : 'Off'}
        </Button>
      </div>
      <table className="min-w-full border-collapse border text-sm">
        {table.headerRow ? (
          <thead>
            <tr>
              {table.columns.map((col, ci) => (
                <th key={ci} className="border p-1">
                  <Input
                    className="h-10 border-0"
                    value={col}
                    disabled={locked}
                    onChange={(e) => {
                      const columns = [...table.columns];
                      columns[ci] = e.target.value;
                      onChange({ ...table, columns });
                    }}
                  />
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => (
                <td key={ci} className="border p-1">
                  <Input
                    className="h-10 border-0"
                    value={cell}
                    disabled={locked}
                    onChange={(e) => setCell(ri, ci, e.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}