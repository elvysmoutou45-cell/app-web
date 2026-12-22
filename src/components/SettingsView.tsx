import {
  ChevronRight,
  Download,
  FileText,
  LogOut,
  Shield,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import React, { useState } from 'react';
import { clientRequestDeletion } from '../lib/clientBackend';
import { formatBytes, formatDateFr } from '../lib/format';
import type { LegalPageKey, OfflineLessonPack, StudentProfile } from '../types/mayelio';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  student: StudentProfile | null;
  offlinePacks: OfflineLessonPack[];
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenLegal: (key: LegalPageKey) => void;
  onOpenAdmin: () => void;
  onRemoveOffline: (lessonId: string) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  student,
  offlinePacks,
  onOpenAuth,
  onLogout,
  onOpenLegal,
  onOpenAdmin,
  onRemoveOffline,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletionMsg, setDeletionMsg] = useState<string | null>(null);
  const totalOfflineBytes = offlinePacks.reduce((sum, p) => sum + p.sizeBytes, 0);

  const handleRequestDeletion = async () => {
    try {
      const res = clientRequestDeletion('Demande depuis les paramètres');
      setDeletionMsg(res.message);
      setConfirmDelete(false);
    } catch (err) {
      setDeletionMsg(err instanceof Error ? err.message : 'Erreur lors de la demande.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Paramètres</h2>
        <p className="mt-1 text-sm text-[#BEB9AC]">
          Compte, installation sur téléphone, contenus hors ligne, conformité Loi n° 29-2019 et administration.
        </p>
      </div>

      {/* Student Account */}
      <section className="mayelio-card space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <User className="h-5 w-5 text-[#F5C451]" />
          <h3 className="text-base font-bold">Compte élève</h3>
        </div>

        {student ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-base font-semibold">{student.fullName}</div>
              <div className="mt-0.5 text-xs text-[#C9C5BA]">
                Classe : {student.className} · Téléphone : <span className="font-mono">{student.phone}</span> ·
                Code membre : <span className="font-mono text-[#F5C451]">{student.memberCode}</span>
              </div>
              <div className="mt-1 text-xs text-[#BEB9AC]">
                1 seul appareil actif ·{' '}
                {student.premiumStatus === 'active'
                  ? `PRO PREMIUM jusqu’au ${formatDateFr(student.premiumExpiresAt)}`
                  : 'Accès gratuit'}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 px-4 text-sm text-[#F7F3E8] hover:border-[#F06464]/50"
            >
              <LogOut className="h-4 w-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#C9C5BA]">
              Connectez-vous avec votre numéro et votre code à 6 chiffres pour synchroniser vos progrès.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[46px] rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026]"
            >
              Se connecter / S’inscrire
            </button>
          </div>
        )}
      </section>

      {/* PWA Installation */}
      <section className="mayelio-card space-y-3 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-5 w-5 text-[#2ECC8F]" />
          <h3 className="text-base font-bold">Application installable</h3>
        </div>
        <p className="text-sm text-[#C9C5BA]">
          Installez Mayélio sur l’écran d’accueil de votre téléphone pour réviser rapidement même avec une connexion
          instable.
        </p>
        <PWAInstallButton />
      </section>

      {/* Offline Downloads */}
      <section className="mayelio-card space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Download className="h-5 w-5 text-[#F5C451]" />
            <h3 className="text-base font-bold">Leçons hors ligne</h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#BEB9AC]">
            {formatBytes(totalOfflineBytes)} utilisés
          </span>
        </div>

        {offlinePacks.length === 0 ? (
          <p className="text-sm text-[#BEB9AC]">
            Aucune leçon téléchargée pour l’instant. Ouvrez une leçon puis touchez « Télécharger » pour choisir le
            Pack léger ou complet.
          </p>
        ) : (
          <div className="space-y-2">
            {offlinePacks.map((pack) => (
              <div
                key={pack.lesson.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1026] px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{pack.lesson.title}</div>
                  <div className="text-xs text-[#BEB9AC]">
                    {pack.mode === 'full' ? 'Pack complet (avec MP4)' : 'Pack léger (sans vidéo)'} ·{' '}
                    <span className="font-mono tabular-nums">{formatBytes(pack.sizeBytes)}</span>
                    {pack.expiresAt ? ` · Exp. ${formatDateFr(pack.expiresAt)}` : ' · Gratuit'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveOffline(pack.lesson.id)}
                  aria-label="Supprimer du hors ligne"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 text-[#FFD1D1] hover:bg-[#F06464]/15"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Legal & Loi 29-2019 */}
      <section className="mayelio-card space-y-2 rounded-2xl p-5 sm:p-6">
        <div className="mb-2 flex items-center gap-2.5">
          <FileText className="h-5 w-5 text-[#F5C451]" />
          <h3 className="text-base font-bold">Informations légales & Loi n° 29-2019</h3>
        </div>
        {(
          [
            { key: 'conditions', label: 'Conditions d’utilisation' },
            { key: 'confidentialite', label: 'Politique de confidentialité (Loi n° 29-2019)' },
            { key: 'remboursement', label: 'Politique de remboursement' },
            { key: 'contact', label: 'Contact & support WhatsApp' },
          ] as { key: LegalPageKey; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onOpenLegal(item.key)}
            className="flex min-h-[48px] w-full items-center justify-between border-b border-white/8 py-2 text-left text-sm text-[#E3DED2] last:border-b-0 hover:text-[#F5C451]"
          >
            <span>{item.label}</span>
            <ChevronRight className="h-4 w-4 text-[#BEB9AC]" />
          </button>
        ))}

        {student && (
          <div className="border-t border-white/10 pt-4">
            {deletionMsg ? (
              <p className="text-xs text-[#2ECC8F]">{deletionMsg}</p>
            ) : confirmDelete ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F06464]/12 p-3.5 text-xs">
                <span>Confirmer la demande de suppression définitive de vos données ?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleRequestDeletion}
                    className="min-h-[36px] rounded-lg bg-[#F06464] px-3 font-semibold text-white"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[36px] rounded-lg border border-white/20 px-3"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="text-xs font-medium text-[#FFD1D1] underline decoration-[#F06464]/60 underline-offset-4 hover:text-white"
              >
                Demander la suppression de mon compte et de mes données
              </button>
            )}
          </div>
        )}
      </section>

      {/* Owner Admin Access */}
      <section className="mayelio-card rounded-2xl p-5 sm:p-6">
        <button
          type="button"
          onClick={onOpenAdmin}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-[#F5C451]" />
            <div>
              <div className="text-sm font-bold">Administration</div>
              <div className="text-xs text-[#BEB9AC]">
                Espace réservé au propriétaire (contenus, paiements, élèves et réglages).
              </div>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-[#F5C451]" />
        </button>
      </section>
    </div>
  );
};
