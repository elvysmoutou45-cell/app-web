import { Mail, MessageCircle, X } from 'lucide-react';
import React from 'react';
import { buildWhatsAppHref } from '../lib/format';
import type { AppSettings, LegalPageKey } from '../types/mayelio';

interface LegalPagesModalProps {
  pageKey: LegalPageKey | null;
  settings: AppSettings;
  onSelectPage: (key: LegalPageKey) => void;
  onClose: () => void;
}

const TABS: { key: LegalPageKey; label: string }[] = [
  { key: 'conditions', label: 'Conditions' },
  { key: 'confidentialite', label: 'Confidentialité' },
  { key: 'remboursement', label: 'Remboursement' },
  { key: 'contact', label: 'Contact' },
];

export const LegalPagesModal: React.FC<LegalPagesModalProps> = ({
  pageKey,
  settings,
  onSelectPage,
  onClose,
}) => {
  if (!pageKey) return null;

  const waHref = buildWhatsAppHref(
    settings.whatsappPhone,
    'Bonjour Mayélio, j’ai une question concernant mon compte ou mes données personnelles.'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-6">
      <div className="animate-sheet-enter flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-white/15 bg-[#121733] text-[#F7F3E8] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <h2 className="text-lg font-bold">Informations légales Mayélio</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#BEB9AC] hover:bg-white/5 hover:text-[#F7F3E8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-6 py-2.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => onSelectPage(t.key)}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium whitespace-nowrap transition ${
                pageKey === t.key
                  ? 'bg-[#F5C451] text-[#0B1026]'
                  : 'text-[#BEB9AC] hover:bg-white/5 hover:text-[#F7F3E8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto px-6 py-5 text-sm leading-relaxed text-[#E3DED2] space-y-4">
          {pageKey === 'conditions' && (
            <>
              <h3 className="text-base font-semibold text-[#F7F3E8]">Conditions d’utilisation</h3>
              <p>
                Mayélio est un outil pédagogique d’accompagnement à la révision du BEPC (classe de 3e) en République
                du Congo. Les ressources proposées (vidéos, cartes mentales, infographies, cartes de révision et quiz)
                soutiennent le travail personnel de l’élève sans constituer une garantie ou promesse de réussite à
                l’examen officiel.
              </p>
              <p>
                Chaque compte élève est strictement personnel et limité à <strong>un seul appareil actif à la fois</strong>.
                Toute tentative de partage massif, copie non autorisée ou redistribution commerciale de contenus
                PRO PREMIUM est interdite. Seuls des contenus originaux ou utilisés avec autorisation sont publiés sur
                la plateforme.
              </p>
              <p>
                Éditeur : {settings.legalEntityName}. Les leçons gratuites restent accessibles sans engagement ;
                l’accès PRO PREMIUM s’ouvre uniquement après validation manuelle du paiement.
              </p>
            </>
          )}

          {pageKey === 'confidentialite' && (
            <>
              <h3 className="text-base font-semibold text-[#F7F3E8]">
                Politique de confidentialité (Loi n° 29-2019)
              </h3>
              <p>
                Conformément à la <strong>Loi n° 29-2019 du 10 octobre 2019</strong> portant protection des données à
                caractère personnel en République du Congo, Mayélio applique le principe de minimisation : nous
                collectons uniquement le <strong>nom complet</strong>, la <strong>classe</strong> et le{' '}
                <strong>numéro de téléphone</strong> de l’élève. Aucune adresse e-mail élève n’est demandée.
              </p>
              <p>
                <strong>Mineurs :</strong> L’inscription d’un élève mineur exige le consentement explicite de son
                parent ou tuteur légal.
              </p>
              <p>
                <strong>Sécurité des codes :</strong> Le code secret à 6 chiffres n’est jamais conservé en clair ; il
                est protégé par hachage salé côté serveur. Les tentatives répétées sont temporairement bloquées.
              </p>
              <p>
                <strong>Vos droits :</strong> Vous disposez à tout moment d’un droit d’accès, de rectification et de
                suppression définitive de vos données depuis l’onglet Paramètres ou par demande directe à notre contact
                officiel.
              </p>
            </>
          )}

          {pageKey === 'remboursement' && (
            <>
              <h3 className="text-base font-semibold text-[#F7F3E8]">Politique de remboursement</h3>
              <p>
                Aucun abonnement ne s’active ni ne se renouvelle automatiquement : vous réglez volontairement via MTN
                MoMo ou Airtel Money, puis vous transmettez votre preuve sur WhatsApp.
              </p>
              <p>
                En cas de double paiement vérifié ou d’impossibilité technique majeure empêchant l’accès aux leçons
                malgré l’assistance du support dans un délai de 72 heures, un remboursement intégral ou une
                prolongation de durée équivalente est proposé.
              </p>
              <p>
                Une fois l’accès PRO PREMIUM validé et utilisé, les périodes entamées ne sont généralement pas
                remboursables, sauf situation exceptionnelle examinée avec bienveillance par l’équipe Mayélio.
              </p>
            </>
          )}

          {pageKey === 'contact' && (
            <>
              <h3 className="text-base font-semibold text-[#F7F3E8]">Contacter Mayélio</h3>
              <p>
                Pour toute question, réinitialisation de code secret après vérification, validation de paiement ou
                demande de suppression de compte (Loi n° 29-2019), utilisez l’un de nos canaux directs :
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border border-[#2ECC8F]/40 bg-[#2ECC8F]/10 px-4 py-3 text-[#2ECC8F] transition hover:bg-[#2ECC8F]/18"
                >
                  <MessageCircle className="h-5 w-5 shrink-0" />
                  <div>
                    <div className="text-xs opacity-80">WhatsApp support</div>
                    <div className="font-mono font-semibold tabular-nums">{settings.whatsappPhone}</div>
                  </div>
                </a>
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="flex min-h-[52px] items-center gap-3 rounded-xl border border-[#F5C451]/35 bg-[#F5C451]/10 px-4 py-3 text-[#F5C451] transition hover:bg-[#F5C451]/18"
                >
                  <Mail className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs opacity-80">E-mail</div>
                    <div className="truncate font-medium">{settings.contactEmail}</div>
                  </div>
                </a>
              </div>
              <p className="text-xs text-[#BEB9AC]">{settings.legalEntityName}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
