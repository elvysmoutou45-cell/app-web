import { RefreshCw, WifiOff } from 'lucide-react';
import React from 'react';

interface OfflineIndicatorProps {
  isOnline: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  isOnline,
  pendingSyncCount,
  isSyncing,
  onSyncNow,
}) => {
  if (isOnline && pendingSyncCount === 0) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F5C451]/35 bg-[#1B1838]/95 px-4 py-3 text-sm text-[#F7F3E8]">
      <div className="flex items-center gap-2.5">
        {!isOnline ? (
          <WifiOff className="h-4 w-4 shrink-0 text-[#F5C451]" />
        ) : (
          <RefreshCw className={`h-4 w-4 shrink-0 text-[#2ECC8F] ${isSyncing ? 'animate-spin' : ''}`} />
        )}
        <span>
          {!isOnline
            ? 'Mode hors ligne actif — vos leçons téléchargées restent disponibles.'
            : `${pendingSyncCount} action${pendingSyncCount > 1 ? 's' : ''} en attente de synchronisation.`}
        </span>
      </div>
      {isOnline && pendingSyncCount > 0 && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          className="min-h-[38px] rounded-lg bg-[#2ECC8F] px-3.5 py-1.5 text-xs font-semibold text-[#0B1026] transition hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
        >
          {isSyncing ? 'Synchronisation…' : 'Synchroniser'}
        </button>
      )}
    </div>
  );
};
