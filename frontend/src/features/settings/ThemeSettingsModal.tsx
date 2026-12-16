import React from 'react';
import { Check, Monitor, Moon, Snowflake, Sun } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { useTheme, ThemePreference } from './ThemeContext';

interface ThemeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const options: Array<{ value: ThemePreference; label: string; description: string; icon: React.ElementType }> = [
  { value: 'light', label: 'Light Mode', description: 'Bright background', icon: Sun },
  { value: 'dark', label: 'Dark Mode', description: 'Comfortable low-light colors', icon: Moon },
  { value: 'system', label: 'System Default', description: 'Match device setting', icon: Monitor },
];

export const ThemeSettingsModal: React.FC<ThemeSettingsModalProps> = ({ isOpen, onClose }) => {
  const { theme, setTheme, seasonalEffects, setSeasonalEffects } = useTheme();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Settings" maxWidth="sm">
      <div className="space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Appearance / Theme</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Choose how Imanya Fancy Goods looks.</p>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {options.map((option) => {
            const Icon = option.icon;
            const selected = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setTheme(option.value)}
                aria-pressed={selected}
                className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                  selected
                    ? 'border-[#2C6291] bg-[#EBF2F7] text-[#2C6291] dark:border-[#5F9DC9] dark:bg-slate-800 dark:text-blue-200'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white shadow-sm dark:bg-slate-900">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{option.label}</span>
                  <span className="block text-[11px] opacity-70">{option.description}</span>
                </span>
                {selected && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-3 dark:border-slate-700">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#2C6291] shadow-sm dark:bg-slate-900 dark:text-blue-200">
            <Snowflake className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 text-slate-700 dark:text-slate-200">
            <span id="seasonal-effects-label" className="block text-sm font-bold">Seasonal Effects</span>
            <span className="block text-[11px] opacity-70">Snow at Christmas, confetti at New Year</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={seasonalEffects}
            aria-labelledby="seasonal-effects-label"
            onClick={() => setSeasonalEffects(!seasonalEffects)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              seasonalEffects ? 'bg-[#2C6291]' : 'bg-slate-300 dark:bg-[#3a3a3a]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                seasonalEffects ? 'translate-x-[22px]' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>
    </Modal>
  );
};
