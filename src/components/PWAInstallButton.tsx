import { Download, Share, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F5C451] px-3.5 py-2 text-xs font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] whitespace-nowrap shrink-0'
            : 'inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#F5C451] px-5 py-3 text-sm font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] active:scale-[0.98]'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{compact ? 'Installer' : 'Installer Mayélio sur mon téléphone'}</span>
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
            compact
              ? 'inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#F5C451]/45 px-3.5 py-2 text-xs font-medium text-[#F5C451] transition hover:bg-[#F5C451]/10 whitespace-nowrap shrink-0'
              : 'inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#F5C451]/45 px-5 py-3 text-sm font-medium text-[#F5C451] transition hover:bg-[#F5C451]/10'
          }
        >
          <Share className="h-4 w-4 shrink-0" />
          <span>{compact ? 'Installer iOS' : 'Installer sur iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center">
            <div className="animate-sheet-enter w-full max-w-sm rounded-2xl border border-[#F5C451]/30 bg-[#141A36] p-6 text-[#F7F3E8] shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-lg font-semibold">Installer Mayélio sur iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer le guide"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[#BEB9AC] hover:bg-white/5 hover:text-[#F7F3E8]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#E3DED2]">
                <li>1. Touchez le bouton <strong>Partager</strong> en bas de Safari.</li>
                <li>2. Faites défiler puis choisissez <strong>Sur l’écran d’accueil</strong>.</li>
                <li>3. Validez avec <strong>Ajouter</strong> pour ouvrir Mayélio comme une application.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-[46px] w-full rounded-xl bg-[#F5C451] px-4 py-2.5 text-sm font-semibold text-[#0B1026]"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
