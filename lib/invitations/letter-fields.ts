import { pickDraftFields, type DraftFields } from '@/lib/ai-draft/content';
import { DEFAULT_SIGNATORY } from '@/lib/letters/templates';
import { OCCASIONS, type Occasion, type Recipient } from './options';

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Empty letter in the composer's own layout, addressed to one recipient. */
export function greetingLetterFields(recipient: Recipient, locale: 'mr' | 'en'): DraftFields {
  const name = recipient.name.trim();
  const address = [recipient.designation, recipient.address]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n');
  return pickDraftFields({
    toName: name,
    toAddress: address,
    to: [`<span class="var">${escapeHtml(name)}</span>`, escapeHtml(address).replace(/\n/g, '<br>')]
      .filter(Boolean)
      .join(',<br>'),
    salutation: locale === 'mr' ? 'सस्नेह नमस्कार,' : 'Dear Sir/Madam,',
    signatureParagraphs:
      locale === 'mr'
        ? `आपली विश्वासू,\n(${DEFAULT_SIGNATORY.mr})`
        : `Yours sincerely,\n(${DEFAULT_SIGNATORY.en})`,
  });
}

/**
 * Facts for the letter. The attendance decision is left out on purpose, so the
 * letter cannot mention it.
 */
export function greetingInstructions(input: {
  occasion: Occasion;
  title: string;
  date: string | null;
  venue: string;
  organiser: string;
  recipient: Recipient;
}): string {
  const line = (label: string, value: string) => (value.trim() ? `${label}: ${value.trim()}` : '');
  return [
    'Write a personal letter for the occasion below.',
    `Letter: ${OCCASIONS[input.occasion]}`,
    line('Recipient', [input.recipient.name, input.recipient.designation].filter(Boolean).join(', ')),
    '<invitation>',
    line('Programme', input.title),
    line(
      'Date',
      input.date
        ? new Date(`${input.date}T00:00:00Z`).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          })
        : '',
    ),
    line('Place', input.venue),
    line('Host', input.organiser),
    '</invitation>',
  ]
    .filter(Boolean)
    .join('\n');
}
