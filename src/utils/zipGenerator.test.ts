import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { generateBulkZipBundle } from './zipGenerator';
import { ConversionResult } from '../types';

function makeResult(name: string, imageNames: string[] = []): ConversionResult {
  const images = imageNames.map(imgName => ({
    name: imgName,
    data: new Blob([`fake-image-${imgName}`], { type: 'image/png' }),
  }));

  let markdown = `# ${name}\n\nSome content.`;
  for (const imgName of imageNames) {
    markdown += `\n\n![Alt text](./images/${imgName})`;
  }

  return { markdown, images, filename: name };
}

async function extractZip(blob: Blob): Promise<Record<string, string>> {
  const buffer = await blob.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const entries: Record<string, string> = {};
  for (const [path, file] of Object.entries(zip.files)) {
    if (!file.dir) {
      entries[path] = await file.async('text');
    }
  }
  return entries;
}

describe('generateBulkZipBundle', () => {
  describe('single file', () => {
    it('puts md and images at the root level', async () => {
      const result = makeResult('report', ['diagram.png']);
      const blob = await generateBulkZipBundle([result], 'flat');
      const entries = await extractZip(blob);

      expect(entries).toHaveProperty('report.md');
      expect(entries).toHaveProperty('images/diagram.png');
      expect(Object.keys(entries)).toHaveLength(2);
    });

    it('ignores bundle mode for single files', async () => {
      const result = makeResult('report', ['img.png']);
      const flatEntries = await extractZip(await generateBulkZipBundle([result], 'flat'));
      const groupedEntries = await extractZip(await generateBulkZipBundle([result], 'grouped'));

      // Both should produce identical structure for a single file
      expect(Object.keys(flatEntries).sort()).toEqual(Object.keys(groupedEntries).sort());
    });
  });

  describe('flat mode', () => {
    it('puts all md files at root and images in shared folder', async () => {
      const results = [
        makeResult('doc1', ['img0.png']),
        makeResult('doc2', ['img0.png']),
      ];
      const entries = await extractZip(await generateBulkZipBundle(results, 'flat'));

      expect(entries).toHaveProperty('doc1.md');
      expect(entries).toHaveProperty('doc2.md');
      // Images prefixed with doc name to avoid collisions
      expect(entries).toHaveProperty('images/doc1_img0.png');
      expect(entries).toHaveProperty('images/doc2_img0.png');
    });

    it('rewrites image paths in markdown to use prefixed names', async () => {
      const results = [makeResult('report', ['chart.png'])];
      // Force multi-file path (add a second result)
      results.push(makeResult('other', []));

      const entries = await extractZip(await generateBulkZipBundle(results, 'flat'));

      const markdown = entries['report.md'];
      expect(markdown).toContain('![Alt text](./images/report_chart.png)');
      expect(markdown).not.toContain('![Alt text](./images/chart.png)');
    });

    it('does not rewrite plain text that mentions image paths', async () => {
      const result: ConversionResult = {
        markdown: 'The file is at ./images/img0.png in the repo.\n\n![Photo](./images/img0.png)',
        images: [{ name: 'img0.png', data: new Blob(['x']) }],
        filename: 'doc',
      };
      const results = [result, makeResult('other', [])];

      const entries = await extractZip(await generateBulkZipBundle(results, 'flat'));
      const md = entries['doc.md'];

      // Plain text reference should be untouched
      expect(md).toContain('The file is at ./images/img0.png in the repo.');
      // Markdown image syntax should be rewritten
      expect(md).toContain('![Photo](./images/doc_img0.png)');
    });
  });

  describe('grouped mode', () => {
    it('puts each file in its own subfolder', async () => {
      const results = [
        makeResult('doc1', ['img.png']),
        makeResult('doc2', []),
      ];
      const entries = await extractZip(await generateBulkZipBundle(results, 'grouped'));

      expect(entries).toHaveProperty('doc1/doc1.md');
      expect(entries).toHaveProperty('doc1/images/img.png');
      expect(entries).toHaveProperty('doc2/doc2.md');
    });

    it('keeps original image paths (no prefixing)', async () => {
      const results = [makeResult('report', ['chart.png']), makeResult('other', [])];
      const entries = await extractZip(await generateBulkZipBundle(results, 'grouped'));
      const markdown = entries['report/report.md'];

      expect(markdown).toContain('![Alt text](./images/chart.png)');
    });
  });

  describe('edge cases', () => {
    it('handles files with no images', async () => {
      const results = [makeResult('plain', []), makeResult('plain2', [])];
      const entries = await extractZip(await generateBulkZipBundle(results, 'flat'));

      expect(entries).toHaveProperty('plain.md');
      expect(entries).toHaveProperty('plain2.md');
      expect(Object.keys(entries)).toHaveLength(2);
    });

    it('handles special characters in filenames for regex safety', async () => {
      const result: ConversionResult = {
        markdown: '![Photo](./images/file(1).png)',
        images: [{ name: 'file(1).png', data: new Blob(['x']) }],
        filename: 'doc',
      };
      const results = [result, makeResult('other', [])];

      const entries = await extractZip(await generateBulkZipBundle(results, 'flat'));
      const md = entries['doc.md'];

      expect(md).toContain('![Photo](./images/doc_file(1).png)');
      expect(entries).toHaveProperty('images/doc_file(1).png');
    });
  });
});
