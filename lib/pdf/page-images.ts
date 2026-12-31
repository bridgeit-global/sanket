import { RequestError } from '@/lib/client-request';

/** Browser only: turn a card into images small enough to send for reading. */
export type PageImage = { contentType: 'image/jpeg'; base64: string };

export const MAX_READ_PAGES = 6;
const LONG_SIDE = 1500;
/** Vercel refuses request bodies over 4.5 MB. */
const MAX_TOTAL_CHARS = 4_000_000;

function toJpeg(source: CanvasImageSource, width: number, height: number, longSide = LONG_SIDE) {
  const scale = Math.min(1, longSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toImage = (canvas: HTMLCanvasElement): PageImage => ({
  contentType: 'image/jpeg',
  base64: canvas.toDataURL('image/jpeg', 0.72).split(',')[1],
});

async function pdfPages(data: ArrayBuffer, limit: number): Promise<PageImage[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  try {
    const pdf = await task.promise;
    const images: PageImage[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, limit); number += 1) {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      await page.render({ canvasContext: context, canvas: null, viewport }).promise;
      images.push(toImage(canvas));
    }
    return images;
  } finally {
    await task.destroy();
  }
}

/** Pages of the given files, in order, up to the reading limit. */
export async function fileUrlsToImages(urls: string[]): Promise<PageImage[]> {
  const images: PageImage[] = [];
  for (const url of urls) {
    if (images.length >= MAX_READ_PAGES) break;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch file');
    const blob = await response.blob();
    if (blob.type === 'application/pdf') {
      images.push(...(await pdfPages(await blob.arrayBuffer(), MAX_READ_PAGES - images.length)));
    } else if (blob.type.startsWith('image/')) {
      const bitmap = await createImageBitmap(blob);
      images.push(toImage(toJpeg(bitmap, bitmap.width, bitmap.height)));
      bitmap.close();
    }
  }
  // Say so rather than quietly leaving pages out.
  if (images.reduce((total, image) => total + image.base64.length, 0) > MAX_TOTAL_CHARS) {
    throw new RequestError('file_size');
  }
  return images;
}

/** Phone photos are often larger than one upload may be. */
export async function shrinkPhoto(file: File, maxBytes: number): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= maxBytes) return file;
  const bitmap = await createImageBitmap(file);
  const canvas = toJpeg(bitmap, bitmap.width, bitmap.height, 2600);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85),
  );
  return blob
    ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' })
    : file;
}
