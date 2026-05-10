import { BundleMode } from '../types';

interface BundleModeToggleProps {
  selected: BundleMode;
  onChange: (mode: BundleMode) => void;
}

const OPTIONS: { id: BundleMode; title: string; description: string }[] = [
  { id: 'flat', title: 'Flat', description: 'All .md files at root, shared images/ folder' },
  { id: 'grouped', title: 'Grouped', description: 'Each file in its own subfolder' },
];

export const BundleModeToggle = ({ selected, onChange }: BundleModeToggleProps) => (
  <div className="w-full">
    <h3 className="text-sm font-semibold text-gray-300 mb-3">ZIP Structure</h3>
    <div className="flex gap-3">
      {OPTIONS.map(opt => (
        <button
          key={opt.id}
          onClick={() => onChange(opt.id)}
          className={`flex-1 text-left p-3 rounded-xl transition-all duration-300 ${
            selected === opt.id
              ? 'glass border-cyan-400 bg-cyan-400/10'
              : 'glass glass-hover'
          }`}
        >
          <p className="text-sm font-semibold text-white mb-1">{opt.title}</p>
          <p className="text-xs text-gray-400">{opt.description}</p>
        </button>
      ))}
    </div>
  </div>
);
