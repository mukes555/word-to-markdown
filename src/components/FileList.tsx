import { useMemo, useState } from 'react';
import { QueueItem } from '../types';

interface FileListProps {
  items: QueueItem[];
  onRemove?: (id: string) => void;
  removable: boolean;
}

const STATUS_BADGE: Record<QueueItem['status'], { label: string; color: string }> = {
  pending:    { label: 'Queued',      color: 'text-gray-400' },
  converting: { label: 'Converting…', color: 'text-cyan-400' },
  done:       { label: 'Done',        color: 'text-green-400' },
  error:      { label: 'Failed',      color: 'text-red-400' },
};

const VISIBLE_LIMIT = 50;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export const FileList = ({ items, onRemove, removable }: FileListProps) => {
  const [showAll, setShowAll] = useState(false);

  const counts = useMemo(() => {
    let converting = 0, done = 0, errors = 0;
    for (const item of items) {
      if (item.status === 'converting') converting++;
      else if (item.status === 'done') done++;
      else if (item.status === 'error') errors++;
    }
    return { converting, done, errors };
  }, [items]);

  const visibleItems = showAll ? items : items.slice(0, VISIBLE_LIMIT);
  const hiddenCount = items.length - visibleItems.length;
  const completedRatio = (counts.done + counts.errors) / items.length;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-300">
          {items.length} file{items.length !== 1 ? 's' : ''} queued
        </h3>
        <div className="flex gap-3 text-xs">
          {counts.converting > 0 && (
            <span className="text-cyan-400">{counts.converting} converting</span>
          )}
          {counts.done > 0 && (
            <span className="text-green-400">{counts.done} done</span>
          )}
          {counts.errors > 0 && (
            <span className="text-red-400">{counts.errors} failed</span>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <div className="w-full h-1.5 bg-white/5 rounded-full mb-3 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-green-500 rounded-full transition-all duration-300"
            style={{ width: `${completedRatio * 100}%` }}
          />
        </div>
      )}

      <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
        {visibleItems.map(item => (
          <FileRow
            key={item.id}
            item={item}
            removable={removable}
            onRemove={onRemove}
          />
        ))}

        {hiddenCount > 0 && (
          <button
            onClick={() => setShowAll(true)}
            className="w-full py-2 text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
          >
            Show {hiddenCount} more file{hiddenCount !== 1 ? 's' : ''}…
          </button>
        )}
      </div>
    </div>
  );
};

interface FileRowProps {
  item: QueueItem;
  removable: boolean;
  onRemove?: (id: string) => void;
}

function FileRow({ item, removable, onRemove }: FileRowProps) {
  const badge = STATUS_BADGE[item.status];

  return (
    <div className="glass px-3 py-2 flex items-center gap-3 text-sm">
      {item.status === 'converting' ? (
        <svg className="animate-spin h-4 w-4 text-cyan-400 flex-shrink-0" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      ) : (
        <span className={`flex-shrink-0 text-xs ${badge.color}`}>●</span>
      )}

      <span className="flex-1 truncate text-gray-300" title={item.file.name}>
        {item.file.name}
      </span>

      <span className="text-xs text-gray-500 flex-shrink-0">
        {formatSize(item.file.size)}
      </span>

      <span className={`text-xs font-medium flex-shrink-0 w-20 text-right ${badge.color}`}>
        {badge.label}
      </span>

      {item.status === 'error' && item.error && (
        <span className="group relative">
          <svg className="w-4 h-4 text-red-400 cursor-help" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          <span className="absolute bottom-full right-0 mb-1 w-56 p-2 glass text-xs text-red-300 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
            {item.error}
          </span>
        </span>
      )}

      {removable && (
        <button
          onClick={() => onRemove?.(item.id)}
          className="text-gray-500 hover:text-white transition-colors flex-shrink-0"
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </button>
      )}
    </div>
  );
}
