import React, { useState } from 'react';
import { Check, Download, X } from 'lucide-react';

export interface LogoOption {
  id: string;
  name: string;
  tagline: string;
  src: string;
  cropClass?: string;
}

export const LOGO_OPTIONS: LogoOption[] = [
  {
    id: 'inbox-check',
    name: 'Inbox Checkmark',
    tagline: 'Clean dark app badge showing sorted messages',
    src: '/src/assets/images/logo_inbox_check_1797060199588.jpg',
    cropClass: 'scale-[1.36]',
  },
  {
    id: 'priority-mail',
    name: 'Priority Mail',
    tagline: 'Envelope with urgent bolt & priority bars',
    src: '/src/assets/images/logo_priority_mail_1797060199678.jpg',
    cropClass: 'scale-[1.15]',
  },
  {
    id: 'reply-wing',
    name: 'Reply Wing',
    tagline: 'Sleek paper plane for fast, calm replies',
    src: '/src/assets/images/logo_reply_wing_1797060200658.jpg',
    cropClass: 'scale-[1.18]',
  },
];

const LOGO_STORAGE_KEY = 'desktriage_logo_id_v1';

export function useSelectedLogo() {
  const [logoId, setLogoId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LOGO_STORAGE_KEY);
      if (saved && LOGO_OPTIONS.some((l) => l.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return LOGO_OPTIONS[0].id;
  });

  const selectLogo = (id: string) => {
    setLogoId(id);
    try {
      localStorage.setItem(LOGO_STORAGE_KEY, id);
    } catch {
      // Ignore storage errors
    }
  };

  const activeLogo = LOGO_OPTIONS.find((l) => l.id === logoId) ?? LOGO_OPTIONS[0];
  return { activeLogo, selectLogo };
}

interface BrandLogoBarProps {
  activeLogo: LogoOption;
  onOpenPicker: () => void;
}

export const BrandLogoBar: React.FC<BrandLogoBarProps> = ({ activeLogo, onOpenPicker }) => {
  return (
    <button
      type="button"
      onClick={onOpenPicker}
      className="group flex items-center gap-3 text-left cursor-pointer focus:outline-none"
      title="Click to switch or download logo"
    >
      <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 bg-white shadow-2xs shrink-0">
        <img
          src={activeLogo.src}
          alt="DeskTriage logo"
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${activeLogo.cropClass ?? ''}`}
        />
      </div>
      <div className="min-w-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap block leading-tight group-hover:text-blue-700 transition-colors">
          DeskTriage
        </span>
      </div>
    </button>
  );
};

interface LogoPickerModalProps {
  isOpen: boolean;
  activeLogoId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export const LogoPickerModal: React.FC<LogoPickerModalProps> = ({
  isOpen,
  activeLogoId,
  onSelect,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-2xl rounded-lg bg-white border border-slate-200 shadow-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Choose a Logo for DeskTriage</h2>
            <p className="text-xs text-slate-500 mt-1">
              Pick your favorite design to display in the app, or download any image file to use elsewhere.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Close logo picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {LOGO_OPTIONS.map((option) => {
            const isSelected = option.id === activeLogoId;
            return (
              <div
                key={option.id}
                className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="aspect-square w-full rounded-md overflow-hidden border border-slate-200 bg-slate-50">
                    <img
                      src={option.src}
                      alt={option.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 flex items-center justify-between gap-2">
                      <span>{option.name}</span>
                      {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{option.tagline}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelect(option.id)}
                    className={`flex-1 py-1.5 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isSelected ? 'Selected' : 'Use Logo'}
                  </button>
                  <a
                    href={option.src}
                    download={`desktriage-${option.id}.jpg`}
                    className="p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                    title={`Download ${option.name}`}
                    aria-label={`Download ${option.name}`}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
