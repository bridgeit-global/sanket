/**
 * Preview pages are slices of one tall letter. Marks above and below Devanagari
 * letters reach into the neighbouring line, so a straight cut clips them. Each
 * page instead shows its own lines whole and hides the lines of other pages,
 * using the CSS Custom Highlight API so the letter's HTML is left as it is.
 */
const HIGHLIGHT_NAME = 'letter-other-page';

export const OTHER_PAGE_LINES_CSS = `::highlight(${HIGHLIGHT_NAME}) { color: transparent; }`;

export function canHideOtherPageLines(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    'highlights' in CSS &&
    typeof Highlight !== 'undefined'
  );
}

/** Index of the first character whose line is centred at or below `y`. */
function firstCharacterBelow(node: Text, y: number): number {
  const range = document.createRange();
  let low = 0;
  let high = node.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    // Collapsed white space has no box; use the next character that has one.
    let index = middle;
    let rect: DOMRect | undefined;
    while (index < high && !rect) {
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      rect = Array.from(range.getClientRects()).find((item) => item.height > 0);
      index += 1;
    }
    if (!rect || (rect.top + rect.bottom) / 2 >= y) high = middle;
    else low = index;
  }
  return low;
}

/**
 * Hide text outside `[startPx, endPx)` of a page's copy of the letter.
 * Returns a function that shows it again.
 */
export function hideOtherPageLines(
  root: HTMLElement,
  startPx: number,
  endPx: number | undefined,
): () => void {
  const highlight = CSS.highlights.get(HIGHLIGHT_NAME) ?? new Highlight();
  CSS.highlights.set(HIGHLIGHT_NAME, highlight);

  const box = root.getBoundingClientRect();
  // The preview is scaled to fit, while page offsets are unscaled.
  const scale = root.offsetWidth > 0 ? box.width / root.offsetWidth : 1;
  const startY = box.top + startPx * scale;
  const endY = endPx === undefined ? undefined : box.top + endPx * scale;
  const ranges: Range[] = [];
  const hide = (node: Text, from: number, to: number) => {
    if (from >= to) return;
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    highlight.add(range);
    ranges.push(range);
  };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.data.trim() || node.parentElement?.tagName === 'STYLE') continue;
    if (startPx > 0) hide(node, 0, firstCharacterBelow(node, startY));
    if (endY !== undefined) {
      hide(node, firstCharacterBelow(node, endY), node.length);
    }
  }

  return () => {
    for (const range of ranges) highlight.delete(range);
  };
}
