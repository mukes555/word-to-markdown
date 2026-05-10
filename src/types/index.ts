export type ImageHandlingMode = 'separate' | 'base64' | 'text-only';

export interface ConversionOptions {
  imageMode: ImageHandlingMode;
}

export interface ConversionResult {
  markdown: string;
  images: ImageFile[];
  filename: string;
}

export interface ImageFile {
  name: string;
  data: Blob;
}

export type BundleMode = 'flat' | 'grouped';

export type QueueItemStatus = 'pending' | 'converting' | 'done' | 'error';

export interface QueueItem {
  id: string;
  file: File;
  status: QueueItemStatus;
  result: ConversionResult | null;
  error: string | null;
}
