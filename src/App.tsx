import { useState, useCallback, useRef, useMemo } from 'react';
import { Logo } from './components/Logo';
import { DropZone } from './components/DropZone';
import { FileList } from './components/FileList';
import { ImageOptions } from './components/ImageOptions';
import { ConvertButton } from './components/ConvertButton';
import { DownloadSection } from './components/DownloadSection';
import { BundleModeToggle } from './components/BundleModeToggle';
import { processQueue } from './utils/queue';
import { generateBulkZipBundle, saveOrDownloadZipFile } from './utils/zipGenerator';
import { BundleMode, ImageHandlingMode, QueueItem } from './types';

function filesToQueueItems(files: File[]): QueueItem[] {
  return files.map(file => ({
    id: crypto.randomUUID(),
    file,
    status: 'pending',
    result: null,
    error: null,
  }));
}

type Phase = 'picking' | 'converting' | 'done';

function App() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [imageMode, setImageMode] = useState<ImageHandlingMode>('separate');
  const [bundleMode, setBundleMode] = useState<BundleMode>('flat');
  const [phase, setPhase] = useState<Phase>('picking');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const queueRef = useRef(queue);
  queueRef.current = queue;

  const { doneCount, errorCount } = useMemo(() => {
    let done = 0;
    let errors = 0;
    for (const item of queue) {
      if (item.status === 'done') done++;
      else if (item.status === 'error') errors++;
    }
    return { doneCount: done, errorCount: errors };
  }, [queue]);

  const allMarkdown = useMemo(() => {
    return queue
      .filter(i => i.status === 'done' && i.result)
      .map(i => `<!-- ${i.file.name} -->\n\n${i.result!.markdown}`)
      .join('\n\n---\n\n');
  }, [queue]);

  const handleFilesSelect = useCallback((files: File[]) => {
    setQueue(prev => {
      const existingNames = new Set(prev.map(item => item.file.name));
      const deduped = files.filter(f => !existingNames.has(f.name));
      if (deduped.length === 0) return prev;
      return [...prev, ...filesToQueueItems(deduped)];
    });
    setErrorMessage(null);
  }, []);

  const handleRemove = useCallback((id: string) => {
    setQueue(prev => prev.filter(item => item.id !== id));
  }, []);

  const handleConvert = useCallback(async () => {
    const currentQueue = queueRef.current;
    if (currentQueue.length === 0) return;

    setPhase('converting');
    setErrorMessage(null);

    await processQueue(
      [...currentQueue],
      { imageMode },
      (id, update) => {
        setQueue(prev =>
          prev.map(item => (item.id === id ? { ...item, ...update } : item))
        );
      }
    );

    setPhase('done');
  }, [imageMode]);

  const handleDownload = useCallback(async () => {
    const successResults = queueRef.current
      .filter(item => item.status === 'done' && item.result)
      .map(item => item.result!);

    if (successResults.length === 0) return;

    try {
      const zipBlob = await generateBulkZipBundle(successResults, bundleMode);
      const zipName = successResults.length === 1
        ? successResults[0].filename
        : 'converted-documents';
      await saveOrDownloadZipFile(zipBlob, zipName);
    } catch {
      setErrorMessage('Failed to generate download. Please try again.');
    }
  }, [bundleMode]);

  const handleReset = useCallback(() => {
    setQueue([]);
    setImageMode('separate');
    setBundleMode('flat');
    setPhase('picking');
    setErrorMessage(null);
  }, []);

  const isPicking = phase === 'picking';
  const isConverting = phase === 'converting';
  const isDone = phase === 'done';

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-3xl">
        <Logo />

        <div className="glass p-8 mb-6">
          <div className="mb-6">
            <h2 className="text-sm font-semibold text-gray-300 mb-2">How to use:</h2>
            <ol className="text-sm text-gray-400 space-y-1 list-decimal list-inside">
              <li>Drop all your Word (.docx) or PDF files at once</li>
              <li>Choose how to handle images</li>
              <li>Click Convert — files process 3 at a time</li>
              <li>Download all results as a single ZIP</li>
            </ol>
          </div>

          <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent mb-6" />

          <div className="space-y-6">
            {isPicking && (
              <DropZone onFilesSelect={handleFilesSelect} disabled={false} />
            )}

            {queue.length > 0 && (
              <FileList items={queue} onRemove={handleRemove} removable={isPicking} />
            )}

            {isPicking && queue.length > 0 && (
              <>
                <ImageOptions
                  selectedMode={imageMode}
                  onModeChange={setImageMode}
                  disabled={false}
                />
                <ConvertButton
                  onClick={handleConvert}
                  disabled={queue.length === 0}
                  isConverting={false}
                />
              </>
            )}

            {isConverting && (
              <ConvertButton onClick={() => {}} disabled={true} isConverting={true} />
            )}

            {errorMessage && (
              <div className="glass p-4 border-red-400/50 bg-red-400/5">
                <p className="text-sm text-red-400">{errorMessage}</p>
              </div>
            )}

            {isDone && (
              <DoneSection
                doneCount={doneCount}
                errorCount={errorCount}
                showBundleToggle={doneCount > 1 && imageMode === 'separate'}
                bundleMode={bundleMode}
                onBundleModeChange={setBundleMode}
                onDownload={handleDownload}
                onReset={handleReset}
                downloadFilename={doneCount === 1 ? queue.find(i => i.status === 'done')!.result!.filename : 'converted-documents'}
                allMarkdown={allMarkdown}
              />
            )}
          </div>
        </div>

        <div className="text-center space-y-1">
          <p className="text-xs text-gray-500">
            All processing happens locally in your browser. No data is sent to external servers.
          </p>
          <p className="text-xs text-gray-500">
            This project sponsored by{' '}
            <a
              href="https://www.adappt.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Adappt AI
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

interface DoneSectionProps {
  doneCount: number;
  errorCount: number;
  showBundleToggle: boolean;
  bundleMode: BundleMode;
  onBundleModeChange: (mode: BundleMode) => void;
  onDownload: () => void;
  onReset: () => void;
  downloadFilename: string;
  allMarkdown: string;
}

function DoneSection({
  doneCount, errorCount, showBundleToggle, bundleMode,
  onBundleModeChange, onDownload, onReset, downloadFilename, allMarkdown,
}: DoneSectionProps) {
  return (
    <>
      <div className="glass p-4 border-green-400/50 bg-green-400/5">
        <div className="flex items-start gap-3">
          <svg className="w-6 h-6 text-green-400 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
          </svg>
          <div className="flex-1">
            <p className="text-sm font-semibold text-green-400">Batch complete!</p>
            <p className="text-xs text-gray-400 mt-1">
              {doneCount} converted successfully
              {errorCount > 0 && `, ${errorCount} failed`}
            </p>
          </div>
        </div>
      </div>

      {showBundleToggle && (
        <BundleModeToggle selected={bundleMode} onChange={onBundleModeChange} />
      )}

      {doneCount > 0 ? (
        <DownloadSection
          onDownload={onDownload}
          onReset={onReset}
          filename={downloadFilename}
          markdown={allMarkdown}
        />
      ) : (
        <button
          onClick={onReset}
          className="w-full py-3 px-6 rounded-xl font-medium glass glass-hover transition-all duration-300"
        >
          Try Again
        </button>
      )}
    </>
  );
}

export default App;
