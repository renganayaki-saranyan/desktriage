import React, { useState } from 'react';
import { Check, Copy, Download, Laptop, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Install DeskTriage on your phone or laptop"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {isIOS ? 'Install on iPhone or iPad' : 'Download App for Android & Laptop'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  DeskTriage works as a standalone desktop and mobile app with offline access to saved tickets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-700 space-y-2 bg-slate-50 border border-slate-200 rounded-md p-4">
                <li>
                  1. Open this app link directly in <strong>Safari</strong>.
                </li>
                <li>
                  2. Tap the <strong>Share</strong> icon in the bottom toolbar.
                </li>
                <li>
                  3. Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-slate-700">
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 text-xs">
                    <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Android Phone (Chrome)</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Open this app link directly in Chrome, tap the menu button (three dots), and choose{' '}
                    <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 text-xs">
                    <Laptop className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Laptop — Windows, Mac, or Linux (Chrome / Edge)</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Open this app in its own browser tab (outside any embedded preview), then click the{' '}
                    <strong>Install DeskTriage</strong> icon on the right side of the address bar.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy App Link</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
