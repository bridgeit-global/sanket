import { describe, expect, it } from 'vitest';
import { letterListItems, letterListRows } from '@/lib/letters/general-letter-list';
import { buildRenderFields } from '@/lib/letters/render-template';

function render(fields: Record<string, string>, locale: 'en' | 'mr' = 'mr') {
  return buildRenderFields(
    'general',
    { referencePrefix: 'VIP', referenceNo: '1', to: '', subject: '', paragraphs: '', signatureParagraphs: '', ...fields } as never,
    locale,
  );
}

describe('letter lists', () => {
  it('splits numbering typed on one line without touching dates', () => {
    expect(
      letterListItems(
        '१. माझे पत्र क्र. VIP/368, दि. २०.०५.२०२६. २. आपले पत्र दि. २७.०५.२०२६. ३. पत्र (जावक दि. २३.१२.२०२६).',
      ),
    ).toEqual([
      'माझे पत्र क्र. VIP/368, दि. २०.०५.२०२६.',
      'आपले पत्र दि. २७.०५.२०२६.',
      'पत्र (जावक दि. २३.१२.२०२६).',
    ]);
  });

  it('drops typed numbers and blank rows, and leaves a single item as typed', () => {
    expect(letterListItems('1) One\n\n2) Two')).toEqual(['One', 'Two']);
    expect(letterListItems('1. Only one')).toEqual(['1. Only one']);
    expect(letterListItems('')).toEqual([]);
  });

  it('keeps blank rows for the form', () => {
    expect(letterListRows('a\n')).toEqual(['a', '']);
    expect(letterListRows(undefined)).toEqual(['']);
  });

  it('prints one numbered line per reference and enclosure', () => {
    const fields = render({ sandarbh: 'अ\nब', belowSignature: 'क\nड\nइ' });
    expect(fields.sandarbhBlock.match(/letter-list-item/g)).toHaveLength(2);
    expect(fields.sandarbhBlock).toContain('२.');
    expect(fields.belowSignatureBlock.match(/letter-list-item/g)).toHaveLength(3);
    expect(fields.belowSignatureBlock).toContain('सोबत :');
  });

  it('prints a single item without a number and omits empty blocks', () => {
    const fields = render({ sandarbh: 'Letter <1>', belowSignature: ' \n' }, 'en');
    expect(fields.sandarbhBlock).toContain('Letter &lt;1&gt;');
    expect(fields.sandarbhBlock).not.toContain('letter-list-item');
    expect(fields.belowSignatureBlock).toBe('');
  });

  it('does not repeat a heading the user typed', () => {
    for (const text of ['सोबत :\nक\nख', 'सोबत\nक\nख']) {
      const { belowSignatureBlock } = render({ belowSignature: text });
      expect(belowSignatureBlock.match(/सोबत/g)).toHaveLength(1);
      expect(belowSignatureBlock.match(/letter-list-item/g)).toHaveLength(2);
    }
  });
});
