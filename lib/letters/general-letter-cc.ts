/** Additional CC recipients on a general letter, after the first copy recipient. */
export type GeneralLetterCcRecipient = {
  id: string;
  name: string;
  address: string;
};

export function createGeneralLetterCcId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `cc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function parseGeneralLetterCcRecipients(
  raw: unknown,
): GeneralLetterCcRecipient[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item, index) => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Record<string, unknown>;
      return [
        {
          id:
            typeof record.id === 'string' && record.id
              ? record.id
              : `cc-${index + 1}`,
          name: typeof record.name === 'string' ? record.name : '',
          address: typeof record.address === 'string' ? record.address : '',
        },
      ];
    });
  } catch {
    return [];
  }
}

export function serializeGeneralLetterCcRecipients(
  recipients: GeneralLetterCcRecipient[],
): string {
  return recipients.length > 0 ? JSON.stringify(recipients) : '';
}

export function filterGeneralLetterCcRecipients(
  raw: string | undefined,
  filterText: (value: string) => string,
): string {
  const recipients = parseGeneralLetterCcRecipients(raw);
  if (recipients.length === 0) return raw ?? '';
  return serializeGeneralLetterCcRecipients(
    recipients.map((recipient) => ({
      ...recipient,
      name: filterText(recipient.name),
      address: filterText(recipient.address),
    })),
  );
}

/** One CC recipient on a single line: name and address joined with commas. */
export function formatCcRecipientLine(name: string, address: string): string {
  const addressLine = (address ?? '')
    .replace(/<br\s*\/?>/gi, ', ')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/<[^>]+>/g, '')
        .trim()
        .replace(/,\s*$/, ''),
    )
    .filter(Boolean)
    .join(', ');
  const holder = (name ?? '').replace(/<[^>]+>/g, '').trim();
  return [holder, addressLine].filter(Boolean).join(', ');
}

/**
 * Every CC recipient on the letter, in order.
 * The first copy recipient stays in the legacy copy fields.
 */
export function collectGeneralLetterCcLines(fields: {
  copyToName?: string;
  copyToAddress?: string;
  copyTo?: string;
  ccRecipients?: string;
}): string[] {
  const lines: string[] = [];
  const first = formatCcRecipientLine(
    fields.copyToName ?? '',
    fields.copyToAddress ?? '',
  );
  if (first) {
    lines.push(first);
  } else {
    const legacy = (fields.copyTo ?? '')
      .replace(/<br\s*\/?>/gi, ', ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (legacy) lines.push(legacy);
  }

  for (const recipient of parseGeneralLetterCcRecipients(fields.ccRecipients)) {
    const line = formatCcRecipientLine(recipient.name, recipient.address);
    if (line) lines.push(line);
  }
  return lines;
}

/** CC details stored on an outward register entry, one recipient per line. */
export function formatCcForRegister(lines: string[]): string {
  return lines.map((line) => line.trim()).filter(Boolean).join('\n');
}

export function splitRegisterCc(cc: string | null | undefined): string[] {
  return (cc ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
