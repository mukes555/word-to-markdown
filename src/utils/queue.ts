import { convertWordToMarkdown } from './converter';
import { convertPdfToMarkdown } from './pdfConverter';
import { ConversionOptions, ConversionResult, QueueItem } from '../types';

const MAX_CONCURRENT = 3;

type StatusCallback = (id: string, update: Partial<QueueItem>) => void;

function convertFile(file: File, options: ConversionOptions): Promise<ConversionResult> {
  const isPdf = file.name.toLowerCase().endsWith('.pdf');
  return isPdf
    ? convertPdfToMarkdown(file, options)
    : convertWordToMarkdown(file, options);
}

export async function processQueue(
  items: QueueItem[],
  options: ConversionOptions,
  onUpdate: StatusCallback,
  signal?: AbortSignal
): Promise<void> {
  // Each worker pops from this array — safe because JS is single-threaded
  // and shift() runs synchronously between awaits
  const pending = [...items];

  async function runWorker(): Promise<void> {
    while (pending.length > 0) {
      if (signal?.aborted) return;

      const item = pending.shift()!;
      onUpdate(item.id, { status: 'converting' });

      try {
        const result = await convertFile(item.file, options);
        onUpdate(item.id, { status: 'done', result });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Conversion failed';
        onUpdate(item.id, { status: 'error', error: message });
      }
    }
  }

  const workerCount = Math.min(MAX_CONCURRENT, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}
