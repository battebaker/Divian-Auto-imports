import React, {useState} from 'react';
import {Copy, Download, ExternalLink, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'subtle' | 'admin';
  appName?: string;
  label?: string;
  alwaysShowHelper?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'default',
  appName = 'Divian Auto',
  label = 'Install App',
  alwaysShowHelper = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showBrowserGuide, setShowBrowserGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'admin'
      ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-[#6D28D9]/40 bg-[#6D28D9]/10 px-3 text-xs font-semibold text-[#5B21B6] dark:border-[#8B5CF6]/40 dark:bg-[#6D28D9]/25 dark:text-purple-200 hover:bg-[#6D28D9] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'subtle'
        ? 'inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E4E4E0] bg-white px-3 text-xs font-semibold text-[#141619] hover:border-[#141619] transition-colors whitespace-nowrap cursor-pointer'
        : 'inline-flex h-11 items-center gap-2 rounded-md border border-[#141619] bg-[#141619] px-4 text-xs font-semibold text-white hover:bg-[#272B30] transition-colors whitespace-nowrap cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={buttonClass}>
        <Download
          className={`h-3.5 w-3.5 ${variant === 'admin' ? 'text-current' : 'text-[#C83228]'}`}
          aria-hidden="true"
        />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={buttonClass}>
          <Smartphone
            className={`h-3.5 w-3.5 ${variant === 'admin' ? 'text-current' : 'text-[#C83228]'}`}
            aria-hidden="true"
          />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#E4E4E0] bg-white p-6 shadow-xl text-left">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#C83228]">
                    iOS Home Screen App
                  </p>
                  <h3
                    id="ios-install-title"
                    className="mt-1 font-display text-lg font-bold text-[#141619]"
                  >
                    Install {appName}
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

  if (!alwaysShowHelper) {
    return null;
  }

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/admin';
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <>
      <button type="button" onClick={() => setShowBrowserGuide(true)} className={buttonClass}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
      </button>

      {showBrowserGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="browser-install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowBrowserGuide(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-[#2E2748] bg-white dark:bg-[#141022] p-6 shadow-2xl text-left space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#6D28D9] dark:text-purple-400">
                  Standalone Desktop &amp; Mobile App
                </p>
                <h3
                  id="browser-install-title"
                  className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Download / Install {appName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBrowserGuide(false)}
                aria-label="Close app install guide"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1F1936] dark:text-slate-300 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {inIframe ? (
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Browsers do not show the native app install prompt inside embedded preview frames.
                Open the link below in its own browser tab, then click <strong>{label}</strong> or
                use your browser&apos;s address bar install button.
              </p>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 dark:bg-[#1E1833] font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    1
                  </span>
                  <span>
                    In <strong className="text-slate-900 dark:text-white">Chrome / Edge</strong> on
                    desktop, click the{' '}
                    <strong className="text-slate-900 dark:text-white">Install app</strong> icon in
                    the right side of the address bar (or menu <strong>⋮ → Cast, save, and share → Install page as app</strong>).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 dark:bg-[#1E1833] font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    2
                  </span>
                  <span>
                    On <strong className="text-slate-900 dark:text-white">Android Chrome</strong>, tap{' '}
                    <strong>⋮ → Add to Home screen → Install</strong>. It launches directly to{' '}
                    <code className="font-mono text-xs">/admin</code> with its own icon.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex flex-col gap-2 sm:flex-row pt-1">
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-[#6D28D9] px-4 text-xs font-semibold text-white hover:bg-[#5B21B6] transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open in Browser Tab</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(currentUrl);
                  setCopiedUrl(true);
                  window.setTimeout(() => setCopiedUrl(false), 2500);
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2E2748] bg-slate-50 dark:bg-[#1B1630] px-4 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-slate-400 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copiedUrl ? 'Copied!' : 'Copy App Link'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
