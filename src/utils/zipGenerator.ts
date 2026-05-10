import JSZip from 'jszip';
import { BundleMode, ConversionResult, ImageFile } from '../types';

// JSZip handles ArrayBuffer in all environments but Blob only in browsers
async function addImageToZip(folder: JSZip, image: ImageFile): Promise<void> {
  const buffer = await image.data.arrayBuffer();
  folder.file(image.name, buffer);
}

export async function generateBulkZipBundle(
  results: ConversionResult[],
  mode: BundleMode
): Promise<Blob> {
  const zip = new JSZip();

  if (results.length === 1) {
    const r = results[0];
    zip.file(`${r.filename}.md`, r.markdown);
    if (r.images.length > 0) {
      const imagesFolder = zip.folder('images');
      if (imagesFolder) {
        for (const image of r.images) {
          await addImageToZip(imagesFolder, image);
        }
      }
    }
    return await zip.generateAsync({ type: 'blob' });
  }

  if (mode === 'flat') {
    return generateFlatBundle(zip, results);
  }
  return generateGroupedBundle(zip, results);
}

function escapeForRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function generateFlatBundle(zip: JSZip, results: ConversionResult[]): Promise<Blob> {
  const imagesFolder = zip.folder('images');

  for (const r of results) {
    let markdown = r.markdown;

    if (r.images.length > 0 && imagesFolder) {
      for (const image of r.images) {
        const prefixedName = `${r.filename}_${image.name}`;
        await addImageToZip(imagesFolder, { name: prefixedName, data: image.data });

        // Only rewrite paths inside markdown image syntax: ![...](./images/name)
        const pattern = new RegExp(
          `(!\\[[^\\]]*\\]\\()\\./images/${escapeForRegex(image.name)}(\\))`,
          'g'
        );
        markdown = markdown.replace(pattern, `$1./images/${prefixedName}$2`);
      }
    }

    zip.file(`${r.filename}.md`, markdown);
  }

  return zip.generateAsync({ type: 'blob' });
}

async function generateGroupedBundle(zip: JSZip, results: ConversionResult[]): Promise<Blob> {
  for (const r of results) {
    const folder = zip.folder(r.filename);
    if (!folder) continue;

    folder.file(`${r.filename}.md`, r.markdown);

    if (r.images.length > 0) {
      const imagesFolder = folder.folder('images');
      if (imagesFolder) {
        for (const image of r.images) {
          await addImageToZip(imagesFolder, image);
        }
      }
    }
  }

  return zip.generateAsync({ type: 'blob' });
}

function isChromiumBasedBrowser(): boolean {
  const ua = navigator.userAgent || '';
  const isFirefox = /Firefox\//i.test(ua);
  const isSafari =
    /Safari\//i.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua);
  const isChromiumUa = /Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua);
  return isChromiumUa && !isFirefox && !isSafari;
}

// File System Access API — not in lib.dom.d.ts yet
type SaveFilePicker = (opts: unknown) => Promise<FileSystemFileHandle>;

function getShowSaveFilePicker(): SaveFilePicker | null {
  const key = 'showSaveFilePicker';
  if (typeof window === 'undefined' || !(key in window)) return null;
  const fn = window[key as keyof typeof window];
  return typeof fn === 'function' ? (fn as SaveFilePicker) : null;
}

async function saveZipViaPicker(blob: Blob, filename: string): Promise<void> {
  const showPicker = getShowSaveFilePicker()!;
  const handle = await showPicker({
    suggestedName: `${filename}.zip`,
    types: [
      {
        description: 'ZIP archive',
        accept: { 'application/zip': ['.zip'] },
      },
    ],
  });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

/**
 * Attempts to save using the File System Access API on Chromium.
 * Returns:
 *  - true  => handled (saved or user canceled)
 *  - false => caller should fall back to download
 */
export async function saveZipFile(
  blob: Blob,
  filename: string
): Promise<boolean> {
  const canUsePicker =
    typeof window !== 'undefined' &&
    isChromiumBasedBrowser() &&
    getShowSaveFilePicker() !== null &&
    window.isSecureContext;

  if (!canUsePicker) return false;

  try {
    await saveZipViaPicker(blob, filename);
    return true;
  } catch (err: unknown) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    // User canceled the dialog: do not fall back to automatic download
    if (isAbort) return true;
    // Any other failure: allow fallback to automatic download
    return false;
  }
}

export function downloadZipFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Convenience wrapper: prefer picker on Chromium, else download
 */
export async function saveOrDownloadZipFile(
  blob: Blob,
  filename: string
): Promise<void> {
  const handled = await saveZipFile(blob, filename);
  if (!handled) downloadZipFile(blob, filename);
}
