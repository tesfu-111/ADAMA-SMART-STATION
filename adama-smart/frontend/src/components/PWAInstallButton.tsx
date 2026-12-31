import { Download, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'card';
  overHero?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  overHero = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  if (isInstalled) {
    return null;
  }

  const canPrompt = isInstallable || isIOS;
  if (!canPrompt) {
    return null;
  }

  const iosModal = showIOSGuide ? (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
      onClick={() => setShowIOSGuide(false)}
    >
      <div
        className="w-full max-w-sm rounded-t-2xl sm:rounded-2xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl text-slate-900 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/apple-touch-icon.png"
              alt="Adama Smart Station"
              className="w-11 h-11 rounded-xl shadow-sm border border-slate-200"
            />
            <div>
              <h3 id="ios-install-title" className="text-base font-bold text-transit-navy">
                Install Adama Smart Station
              </h3>
              <p className="text-xs text-slate-500">Add to your iPhone or iPad Home Screen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="Close instructions"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-slate-700">
          <li className="flex items-start gap-2.5">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-light-primary text-xs font-bold shrink-0">
              1
            </span>
            <span>
              Tap the <strong className="inline-flex items-center gap-1 font-semibold text-transit-navy"><Share className="w-3.5 h-3.5" /> Share</strong> button in Safari&apos;s toolbar.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-light-primary text-xs font-bold shrink-0">
              2
            </span>
            <span>
              Scroll down and tap <strong className="font-semibold text-transit-navy">Add to Home Screen</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-light-primary text-xs font-bold shrink-0">
              3
            </span>
            <span>
              Tap <strong className="font-semibold text-transit-navy">Add</strong> to launch full-screen like a native app.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full min-h-[44px] rounded-xl bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-sm font-semibold transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  ) : null;

  const triggerInstall = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (variant === 'banner') {
    if (dismissedBanner) return null;
    return (
      <>
        <div className="lg:hidden fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-3 right-[5.25rem] z-30">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-transit-navy/95 backdrop-blur-md border border-[#22D3EE]/35 px-2.5 py-2 text-white shadow-xl">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt=""
                loading="lazy"
                decoding="async"
                className="w-8 h-8 rounded-lg shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold leading-tight truncate">Adama App</p>
                <p className="text-[10px] text-white/75 leading-tight truncate">
                  Offline ready
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={triggerInstall}
                className="min-h-[40px] px-2.5 rounded-full bg-smart-green text-transit-navy text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Install</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedBanner(true)}
                aria-label="Dismiss install banner"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        {iosModal}
      </>
    );
  }

  if (variant === 'card') {
    return (
      <>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-light-primary text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-transit-navy">Install Mobile App</p>
              <p className="text-xs text-slate-600">
                Add to your phone&apos;s home screen for instant departure checks.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={triggerInstall}
            className="min-h-[40px] px-4 rounded-full bg-[#4FB3DA] hover:bg-[#3A9BC2] text-[#0F2342] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isIOS ? 'How to Install' : 'Install App'}
          </button>
        </div>
        {iosModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={triggerInstall}
        aria-label="Install Adama Smart Station app"
        className={`hidden xl:inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          overHero
            ? 'border-smart-green/60 bg-smart-green/20 text-white hover:bg-smart-green/30'
            : 'border-emerald-300 bg-emerald-50 text-light-primary hover:bg-emerald-100'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isIOS ? 'Get App' : 'Install'}</span>
      </button>
      {iosModal}
    </>
  );
};
