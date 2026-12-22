/**
 * Minimal PDF content-stream tokenizer: enough to follow text operators and
 * marked-content spans in the streams Chromium (Skia) writes.
 */

export type ContentToken = {
  type: 'number' | 'name' | 'hex' | 'string' | 'keyword' | 'open' | 'close';
  raw: string;
  start: number;
  end: number;
};

export type ContentOperation = {
  operator: string;
  operands: ContentToken[];
  /** Offset of the first operand (or of the operator when it has none). */
  start: number;
  end: number;
};

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set(['(', ')', '<', '>', '[', ']', '{', '}', '/', '%']);
const LITERAL_KEYWORDS = new Set(['true', 'false', 'null']);

function isRegular(char: string): boolean {
  return !WHITESPACE.has(char.charCodeAt(0)) && !DELIMITERS.has(char);
}

/** Thrown for constructs we refuse to rewrite (inline images, broken syntax). */
export class UnsupportedContentStreamError extends Error {}

export function tokenizeContentStream(source: string): ContentToken[] {
  const tokens: ContentToken[] = [];
  const length = source.length;
  let i = 0;

  while (i < length) {
    const char = source[i];
    if (WHITESPACE.has(source.charCodeAt(i))) {
      i += 1;
      continue;
    }
    if (char === '%') {
      while (i < length && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }
    const start = i;
    if (char === '(') {
      let depth = 1;
      i += 1;
      while (i < length && depth > 0) {
        if (source[i] === '\\') i += 1;
        else if (source[i] === '(') depth += 1;
        else if (source[i] === ')') depth -= 1;
        i += 1;
      }
      if (depth !== 0) {
        throw new UnsupportedContentStreamError('Unterminated string');
      }
      tokens.push({ type: 'string', raw: source.slice(start, i), start, end: i });
      continue;
    }
    if (char === '<' && source[i + 1] === '<') {
      i += 2;
      tokens.push({ type: 'open', raw: '<<', start, end: i });
      continue;
    }
    if (char === '>' && source[i + 1] === '>') {
      i += 2;
      tokens.push({ type: 'close', raw: '>>', start, end: i });
      continue;
    }
    if (char === '<') {
      const close = source.indexOf('>', i);
      if (close < 0) {
        throw new UnsupportedContentStreamError('Unterminated hex string');
      }
      i = close + 1;
      tokens.push({ type: 'hex', raw: source.slice(start, i), start, end: i });
      continue;
    }
    if (char === '[' || char === '{') {
      i += 1;
      tokens.push({ type: 'open', raw: char, start, end: i });
      continue;
    }
    if (char === ']' || char === '}') {
      i += 1;
      tokens.push({ type: 'close', raw: char, start, end: i });
      continue;
    }
    if (char === '/') {
      i += 1;
      while (i < length && isRegular(source[i])) i += 1;
      tokens.push({ type: 'name', raw: source.slice(start, i), start, end: i });
      continue;
    }
    if (!isRegular(char)) {
      throw new UnsupportedContentStreamError(`Unexpected "${char}"`);
    }
    while (i < length && isRegular(source[i])) i += 1;
    const raw = source.slice(start, i);
    tokens.push({
      type: /^[+-]?(\d+\.?\d*|\.\d+)$/.test(raw) ? 'number' : 'keyword',
      raw,
      start,
      end: i,
    });
  }

  return tokens;
}

export function parseContentOperations(source: string): ContentOperation[] {
  const operations: ContentOperation[] = [];
  let operands: ContentToken[] = [];
  let depth = 0;

  for (const token of tokenizeContentStream(source)) {
    if (token.type === 'open') depth += 1;
    if (token.type === 'close') depth -= 1;
    const isOperator =
      token.type === 'keyword' && depth === 0 && !LITERAL_KEYWORDS.has(token.raw);
    if (!isOperator) {
      operands.push(token);
      continue;
    }
    if (token.raw === 'BI') {
      // Inline image data is binary and cannot be tokenized safely.
      throw new UnsupportedContentStreamError('Inline image');
    }
    operations.push({
      operator: token.raw,
      operands,
      start: operands[0]?.start ?? token.start,
      end: token.end,
    });
    operands = [];
  }

  return operations;
}

/** Bytes of a PDF string token (hex or literal). */
export function stringTokenBytes(token: ContentToken): number[] {
  if (token.type === 'hex') {
    let hex = token.raw.slice(1, -1).replace(/\s+/g, '');
    if (hex.length % 2 === 1) hex += '0';
    const bytes: number[] = [];
    for (let i = 0; i < hex.length; i += 2) {
      bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
    }
    return bytes;
  }

  const body = token.raw.slice(1, -1);
  const bytes: number[] = [];
  const escapes: Record<string, number> = {
    n: 0x0a,
    r: 0x0d,
    t: 0x09,
    b: 0x08,
    f: 0x0c,
  };
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if (char !== '\\') {
      bytes.push(body.charCodeAt(i) & 0xff);
      continue;
    }
    i += 1;
    const next = body[i];
    if (next === undefined) break;
    if (next in escapes) {
      bytes.push(escapes[next]);
    } else if (/[0-7]/.test(next)) {
      let octal = next;
      while (octal.length < 3 && /[0-7]/.test(body[i + 1] ?? '')) {
        i += 1;
        octal += body[i];
      }
      bytes.push(Number.parseInt(octal, 8) & 0xff);
    } else if (next === '\n' || next === '\r') {
      if (next === '\r' && body[i + 1] === '\n') i += 1;
    } else {
      bytes.push(next.charCodeAt(0) & 0xff);
    }
  }
  return bytes;
}

/** Decode a PDF text string (UTF-16BE with BOM, else PDFDocEncoding ≈ Latin-1). */
export function decodePdfTextString(bytes: number[]): string {
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      text += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return text;
  }
  return String.fromCharCode(...bytes);
}

/** `<FEFF…>` hex string for a PDF text string. */
export function encodePdfTextString(text: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i += 1) {
    hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return `<${hex}>`;
}

/** `/ActualText` of a BDC operation's inline property list, if any. */
export function actualTextOfOperation(
  operation: ContentOperation,
): string | null {
  const { operands } = operation;
  for (let i = 0; i < operands.length - 1; i += 1) {
    if (operands[i].type === 'name' && operands[i].raw === '/ActualText') {
      const value = operands[i + 1];
      if (value.type === 'hex' || value.type === 'string') {
        return decodePdfTextString(stringTokenBytes(value));
      }
    }
  }
  return null;
}

/** Parse a ToUnicode CMap into code → text. */
export function parseToUnicodeCMap(cmap: string): Map<number, string> {
  const map = new Map<number, string>();
  const hexToText = (hex: string): string => {
    let text = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      text += String.fromCharCode(Number.parseInt(hex.slice(i, i + 4), 16));
    }
    return text;
  };

  for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const pair of block[1].matchAll(
      /<([0-9a-fA-F\s]+)>\s*<([0-9a-fA-F\s]*)>/g,
    )) {
      map.set(
        Number.parseInt(pair[1].replace(/\s+/g, ''), 16),
        hexToText(pair[2].replace(/\s+/g, '')),
      );
    }
  }

  for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const range of block[1].matchAll(
      /<([0-9a-fA-F\s]+)>\s*<([0-9a-fA-F\s]+)>\s*(?:<([0-9a-fA-F\s]*)>|\[([^\]]*)\])/g,
    )) {
      const first = Number.parseInt(range[1].replace(/\s+/g, ''), 16);
      const last = Number.parseInt(range[2].replace(/\s+/g, ''), 16);
      if (range[4] !== undefined) {
        const targets = [...range[4].matchAll(/<([0-9a-fA-F\s]*)>/g)];
        targets.forEach((target, offset) => {
          map.set(first + offset, hexToText(target[1].replace(/\s+/g, '')));
        });
        continue;
      }
      const base = hexToText(range[3].replace(/\s+/g, ''));
      for (let code = first; code <= last; code += 1) {
        const offset = code - first;
        const lastUnit = base.charCodeAt(base.length - 1) + offset;
        map.set(code, base.slice(0, -1) + String.fromCharCode(lastUnit));
      }
    }
  }

  return map;
}
