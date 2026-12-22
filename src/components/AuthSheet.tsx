import { AlertCircle, ArrowRight, KeyRound, MessageCircle, ShieldCheck, X } from 'lucide-react';
import React, { useState } from 'react';
import { clientLoginStudent, clientRegisterStudent } from '../lib/clientBackend';
import { buildWhatsAppHref, detectDeviceLabel } from '../lib/format';
import { saveOfflineEntitlement } from '../lib/offline';
import type { AppSettings, AuthStudentResponse, LegalPageKey } from '../types/mayelio';

interface AuthSheetProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  settings: AppSettings;
  noticeMessage?: string | null;
  onClose: () => void;
  onAuthenticated: (data: AuthStudentResponse) => void;
  onOpenLegal: (key: LegalPageKey) => void;
}

export const AuthSheet: React.FC<AuthSheetProps> = ({
  open,
  initialMode = 'login',
  settings,
  noticeMessage,
  onClose,
  onAuthenticated,
  onOpenLegal,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('3e');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [isMinor, setIsMinor] = useState(true);
  const [parentalConsent, setParentalConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const forgotHref = buildWhatsAppHref(
    settings.whatsappPhone,
    `Bonjour Mayélio, j’ai oublié mon code secret à 6 chiffres. Mon numéro de compte est : ${phone || '[mon numéro]'}. Pouvez-vous m’aider à le réinitialiser après vérification ?`
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{6}$/.test(pin)) {
      setError('Le code secret doit contenir exactement 6 chiffres.');
      return;
    }

    if (mode === 'register') {
      if (!privacyConsent) {
        setError('Veuillez accepter la politique de protection des données (Loi n° 29-2019).');
        return;
      }
      if (isMinor && !parentalConsent) {
        setError('L’accord du parent ou tuteur légal est obligatoire pour les mineurs.');
        return;
      }
    }

    setLoading(true);
    try {
      const data =
        mode === 'register'
          ? await clientRegisterStudent({
              fullName,
              className,
              phone,
              pin,
              isMinor,
              parentalConsent,
              privacyConsent,
              deviceLabel: detectDeviceLabel(),
            })
          : await clientLoginStudent({
              phone,
              pin,
              deviceLabel: detectDeviceLabel(),
            });

      await saveOfflineEntitlement({
        phone: data.student.phone,
        premiumStatus: data.student.premiumStatus,
        premiumExpiresAt: data.student.premiumExpiresAt,
        updatedAt: new Date().toISOString(),
      });
      setPin('');
      onAuthenticated(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6">
      <div className="animate-sheet-enter w-full max-w-md rounded-2xl border border-[#F5C451]/25 bg-[#121733] p-6 text-[#F7F3E8] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              {mode === 'register' ? 'Créer un compte élève' : 'Connexion élève'}
            </h2>
            <p className="mt-1 text-sm text-[#BEB9AC]">
              {mode === 'register'
                ? 'Sans e-mail. Votre numéro et code à 6 chiffres suffisent.'
                : 'Retrouvez vos progrès et votre accès Premium sur cet appareil.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#BEB9AC] hover:bg-white/5 hover:text-[#F7F3E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#0B1026] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[42px] rounded-lg text-sm font-medium transition ${
              mode === 'login' ? 'bg-[#1D244B] text-[#F5C451]' : 'text-[#BEB9AC] hover:text-[#F7F3E8]'
            }`}
          >
            Se connecter
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[42px] rounded-lg text-sm font-medium transition ${
              mode === 'register' ? 'bg-[#1D244B] text-[#F5C451]' : 'text-[#BEB9AC] hover:text-[#F7F3E8]'
            }`}
          >
            Nouveau compte
          </button>
        </div>

        {noticeMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F5C451]/35 bg-[#F5C451]/10 px-3.5 py-3 text-sm text-[#F9DC8E]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F06464]/45 bg-[#F06464]/12 px-3.5 py-3 text-sm text-[#FFD1D1]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F06464]" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-xs font-medium text-[#D6D1C5]">Nom complet</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Exaucé Ngoma"
                  className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-sm text-[#F7F3E8] placeholder-[#7B7690] focus:border-[#F5C451] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#D6D1C5]">Classe</span>
                <select
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-sm text-[#F7F3E8] focus:border-[#F5C451] focus:outline-none"
                >
                  <option value="3e">3e</option>
                  <option value="3e A">3e A</option>
                  <option value="3e B">3e B</option>
                  <option value="Candidat libre">Candidat libre</option>
                </select>
              </label>
            </div>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#D6D1C5]">Numéro de téléphone</span>
            <input
              type="tel"
              inputMode="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ex. 06 980 61 21"
              className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 font-mono text-sm tabular-nums text-[#F7F3E8] placeholder-[#7B7690] focus:border-[#F5C451] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#D6D1C5]">
              <KeyRound className="h-3.5 w-3.5 text-[#F5C451]" />
              Code secret à 6 chiffres
            </span>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 font-mono text-base tracking-[0.35em] text-[#F7F3E8] placeholder-[#7B7690] focus:border-[#F5C451] focus:outline-none"
            />
          </label>

          {mode === 'register' && (
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0B1026]/65 p-3.5 text-xs leading-relaxed text-[#D6D1C5]">
              <label className="flex min-h-[36px] cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={isMinor}
                  onChange={(e) => {
                    setIsMinor(e.target.checked);
                    if (!e.target.checked) setParentalConsent(false);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[#F5C451]"
                />
                <span>Je suis élève mineur(e) (moins de 18 ans).</span>
              </label>

              {isMinor && (
                <label className="flex min-h-[36px] cursor-pointer items-start gap-2.5 text-[#F9DC8E]">
                  <input
                    type="checkbox"
                    checked={parentalConsent}
                    onChange={(e) => setParentalConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#F5C451]"
                  />
                  <span>Mon parent ou tuteur légal accepte la création de ce compte de révision.</span>
                </label>
              )}

              <label className="flex min-h-[36px] cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={privacyConsent}
                  onChange={(e) => setPrivacyConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#2ECC8F]"
                />
                <span>
                  J’accepte la collecte minimale de mes données (nom, classe, téléphone) conformément à la{' '}
                  <strong className="text-[#F7F3E8]">Loi n° 29-2019</strong> et aux{' '}
                  <button
                    type="button"
                    onClick={() => onOpenLegal('confidentialite')}
                    className="underline decoration-[#F5C451]/60 underline-offset-2 text-[#F5C451]"
                  >
                    règles de confidentialité
                  </button>
                  .
                </span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5C451] px-5 py-3 text-sm font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] active:scale-[0.98] disabled:opacity-60"
          >
            <span>
              {loading
                ? 'Vérification…'
                : mode === 'register'
                ? 'Créer mon espace BEPC'
                : 'Ouvrir mon compte'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="flex items-center justify-between gap-3 pt-1 text-xs text-[#BEB9AC]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2ECC8F]" />
              1 seul appareil actif
            </span>
            {mode === 'login' && (
              <a
                href={forgotHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#F5C451] hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Code oublié ?
              </a>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
