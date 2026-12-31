import { WifiOff } from 'lucide-react';
import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[calc(4rem+env(safe-area-inset-top))] inset-x-3 sm:left-4 sm:right-auto lg:top-auto lg:bottom-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg border border-amber-400/50"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="leading-snug">Offline Mode — Showing cached station data</span>
    </div>
  );
};
