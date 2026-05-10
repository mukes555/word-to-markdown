import { describe, it, expect, vi } from 'vitest';
import { processQueue } from './queue';
import { QueueItem } from '../types';

// Mock the converters so tests don't need real .docx/.pdf files
vi.mock('./converter', () => ({
  convertWordToMarkdown: vi.fn(async (file: File) => ({
    markdown: `# ${file.name} content`,
    images: [],
    filename: file.name.replace(/\.[^/.]+$/, ''),
  })),
}));

vi.mock('./pdfConverter', () => ({
  convertPdfToMarkdown: vi.fn(async (file: File) => ({
    markdown: `# ${file.name} content`,
    images: [],
    filename: file.name.replace(/\.[^/.]+$/, ''),
  })),
}));

function makeItem(name: string): QueueItem {
  return {
    id: name,
    file: new File(['dummy'], name),
    status: 'pending',
    result: null,
    error: null,
  };
}

describe('processQueue', () => {
  it('processes all items and reports done for each', async () => {
    const items = [makeItem('a.docx'), makeItem('b.docx'), makeItem('c.docx')];
    const updates: { id: string; status: string }[] = [];

    await processQueue(items, { imageMode: 'text-only' }, (id, update) => {
      if (update.status) updates.push({ id, status: update.status });
    });

    // Each item should get converting → done
    for (const item of items) {
      const itemUpdates = updates.filter(u => u.id === item.id);
      expect(itemUpdates.map(u => u.status)).toEqual(['converting', 'done']);
    }
  });

  it('routes .pdf files to the PDF converter', async () => {
    const { convertPdfToMarkdown } = await import('./pdfConverter');
    const items = [makeItem('report.pdf')];

    await processQueue(items, { imageMode: 'text-only' }, () => {});

    expect(convertPdfToMarkdown).toHaveBeenCalled();
  });

  it('limits concurrency — never more than 3 converting at once', async () => {
    let activeConcurrent = 0;
    let maxConcurrent = 0;

    // Slow converter that tracks concurrency
    const { convertWordToMarkdown } = await import('./converter');
    vi.mocked(convertWordToMarkdown).mockImplementation(async (file: File) => {
      activeConcurrent++;
      maxConcurrent = Math.max(maxConcurrent, activeConcurrent);
      await new Promise(r => setTimeout(r, 10));
      activeConcurrent--;
      return { markdown: '', images: [], filename: file.name };
    });

    const items = Array.from({ length: 10 }, (_, i) => makeItem(`file${i}.docx`));

    await processQueue(items, { imageMode: 'text-only' }, () => {});

    expect(maxConcurrent).toBeLessThanOrEqual(3);
    expect(maxConcurrent).toBeGreaterThan(1); // Actually used concurrency
  });

  it('reports errors without stopping the queue', async () => {
    const { convertWordToMarkdown } = await import('./converter');
    vi.mocked(convertWordToMarkdown)
      .mockRejectedValueOnce(new Error('corrupt file'))
      .mockResolvedValue({ markdown: 'ok', images: [], filename: 'good' });

    const items = [makeItem('bad.docx'), makeItem('good.docx')];
    const statuses: Record<string, string[]> = { 'bad.docx': [], 'good.docx': [] };

    await processQueue(items, { imageMode: 'text-only' }, (id, update) => {
      if (update.status) statuses[id].push(update.status);
    });

    expect(statuses['bad.docx']).toEqual(['converting', 'error']);
    expect(statuses['good.docx']).toEqual(['converting', 'done']);
  });

  it('stops processing when abort signal fires', async () => {
    const controller = new AbortController();
    const { convertWordToMarkdown } = await import('./converter');

    let callCount = 0;
    vi.mocked(convertWordToMarkdown).mockImplementation(async (file: File) => {
      callCount++;
      if (callCount === 1) controller.abort();
      await new Promise(r => setTimeout(r, 5));
      return { markdown: '', images: [], filename: file.name };
    });

    const items = Array.from({ length: 10 }, (_, i) => makeItem(`f${i}.docx`));

    await processQueue(items, { imageMode: 'text-only' }, () => {}, controller.signal);

    // Should have stopped well before processing all 10
    expect(callCount).toBeLessThan(10);
  });

  it('handles an empty queue without errors', async () => {
    await processQueue([], { imageMode: 'text-only' }, () => {});
    // No error = pass
  });
});
