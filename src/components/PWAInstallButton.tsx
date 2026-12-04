import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'subtle';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'default'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'subtle'
            ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-semibold text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer'
            : 'inline-flex h-11 items-center gap-2 rounded-md border border-[#141619] bg-[#141619] px-4 text-xs font-semibold text-white hover:bg-[#272B30] transition-colors whitespace-nowrap cursor-pointer'
        }
      >
        <Download className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'subtle'
              ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-semibold text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer'
              : 'inline-flex h-11 items-center gap-2 rounded-md border border-[#E4E4E0] bg-white px-4 text-xs font-semibold text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer'
          }
        >
          <Smartphone className="h-3.5 w-3.5 text-[#C83228]" aria-hidden="true" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#E4E4E0] bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#C83228]">
                    iOS Home Screen App
                  </p>
                  <h3
                    id="ios-install-title"
                    className="mt-1 font-display text-lg font-bold text-[#141619]"
                  >
                    Install Divian Auto
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation instructions"
                  className="rounded-md p-1.5 text-[#5A606A] hover:bg-[#F7F7F5] hover:text-[#141619] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ol className="mt-4 space-y-3 text-sm text-[#5A606A]">
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#F7F7F5] font-mono text-xs font-semibold text-[#141619]">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-[#141619]">Share</strong> button{' '}
                    <Share className="inline h-3.5 w-3.5 text-[#141619]" aria-hidden="true" /> in the
                    Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#F7F7F5] font-mono text-xs font-semibold text-[#141619]">
                    2
                  </span>
                  <span>
                    Scroll down and select{' '}
                    <strong className="text-[#141619]">Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-10 w-full rounded-md bg-[#141619] text-xs font-semibold text-white hover:bg-[#C83228] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
