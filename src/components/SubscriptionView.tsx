import { CheckCircle2, Clock, MessageCircle, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import React, { useState } from 'react';
import { clientCreatePayment } from '../lib/clientBackend';
import { buildWhatsAppHref, formatDateFr, formatFcfa } from '../lib/format';
import type {
  AppSettings,
  PaymentMethod,
  PaymentPlan,
  PaymentRequest,
  StudentProfile,
} from '../types/mayelio';

interface SubscriptionViewProps {
  student: StudentProfile | null;
  settings: AppSettings;
  payments: PaymentRequest[];
  preselectedReason?: string | null;
  onOpenAuth: () => void;
  onPaymentCreated: (payments: PaymentRequest[]) => void;
}

export const SubscriptionView: React.FC<SubscriptionViewProps> = ({
  student,
  settings,
  payments,
  preselectedReason,
  onOpenAuth,
  onPaymentCreated,
}) => {
  const [plan, setPlan] = useState<PaymentPlan>('pass_bepc');
  const [method, setMethod] = useState<PaymentMethod>('mtn_momo');
  const [referenceNote, setReferenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdPayment, setCreatedPayment] = useState<PaymentRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedAmount = plan === 'monthly' ? settings.monthlyPriceFcfa : settings.passBepcPriceFcfa;
  const planLabel = plan === 'monthly' ? 'Mensuel (30 jours)' : 'Pass BEPC (jusqu’à l’examen)';
  const operatorLabel = method === 'mtn_momo' ? 'MTN MoMo' : 'Airtel Money';
  const targetNumber = method === 'mtn_momo' ? settings.mtnMomoNumber : settings.airtelMoneyNumber;

  const handleConfirmPaid = async () => {
    if (!student) {
      onOpenAuth();
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const data = clientCreatePayment(plan, method, referenceNote.trim());
      setCreatedPayment(data.payment);
      setReferenceNote('');
      onPaymentCreated(data.payments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’envoi de votre demande.');
    } finally {
      setSubmitting(false);
    }
  };

  const proofHref = buildWhatsAppHref(
    settings.whatsappPhone,
    `Bonjour Mayélio, je viens d’effectuer un paiement ${operatorLabel} de ${formatFcfa(
      createdPayment?.amountFcfa ?? selectedAmount
    )} pour la formule ${
      (createdPayment?.plan ?? plan) === 'monthly' ? 'Mensuel' : 'Pass BEPC'
    }.\nNom : ${student?.fullName || '—'}\nTéléphone compte : ${student?.phone || '—'}\nRéférence : ${
      createdPayment?.referenceNote || referenceNote || 'capture jointe'
    }`
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Abonnement & Carte membre</h2>
        <p className="mt-1 text-sm text-[#BEB9AC]">
          Paiement simple via MTN MoMo ou Airtel Money. Rien ne s’ouvre avant notre validation manuelle.
        </p>
      </div>

      {preselectedReason && (
        <div className="rounded-xl border border-[#F5C451]/40 bg-[#F5C451]/10 px-4 py-3 text-sm text-[#F9DC8E]">
          Pour débloquer <strong>{preselectedReason}</strong> et l’ensemble des leçons PRO PREMIUM, choisissez votre
          formule ci-dessous.
        </div>
      )}

      {/* Golden Member Card (shown prominently when active) */}
      {student && student.premiumStatus === 'active' && (
        <section className="mayelio-gold-card relative overflow-hidden rounded-2xl p-6 text-[#F7F3E8] shadow-xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-[#F9DC8E]">
                <Sparkles className="h-4 w-4" />
                <span>CARTE MEMBRE DORÉE · PRO PREMIUM</span>
              </div>
              <h3 className="mt-3 text-2xl font-bold">{student.fullName}</h3>
              <p className="mt-0.5 text-sm text-[#F7F3E8]/85">
                Classe : {student.className} · Téléphone : {student.phone}
              </p>
            </div>
            <div className="font-mono text-sm font-semibold tracking-wider text-[#F9DC8E]">
              {student.memberCode}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-[#F5C451]/35 pt-4 text-xs">
            <div>
              <span className="block text-[#F7F3E8]/70">Formule</span>
              <span className="mt-0.5 block text-sm font-semibold">
                {student.premiumPlan === 'pass_bepc' ? 'Pass BEPC' : 'Abonnement mensuel'}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-[#F7F3E8]/70">Date d’expiration</span>
              <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-[#F9DC8E]">
                {formatDateFr(student.premiumExpiresAt)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Plan selection */}
      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => setPlan('monthly')}
          className={`rounded-2xl border p-6 text-left transition ${
            plan === 'monthly'
              ? 'border-[#F5C451] bg-[#1D2044]'
              : 'border-white/12 bg-[#141A36] hover:border-white/30'
          }`}
        >
          <div className="text-xs font-semibold text-[#BEB9AC]">Mensuel · 30 jours</div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#F7F3E8]">
            {formatFcfa(settings.monthlyPriceFcfa)}
          </div>
          <p className="mt-2 text-sm text-[#C9C5BA]">
            Accès complet à toutes les matières, vidéos, fiches et évaluations /20 pendant 1 mois.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setPlan('pass_bepc')}
          className={`rounded-2xl border p-6 text-left transition ${
            plan === 'pass_bepc'
              ? 'border-[#F5C451] bg-[#241E3E]'
              : 'border-white/12 bg-[#141A36] hover:border-white/30'
          }`}
        >
          <div className="text-xs font-semibold text-[#F5C451]">Pass BEPC · Recommandé</div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#F5C451]">
            {formatFcfa(settings.passBepcPriceFcfa)}
          </div>
          <p className="mt-2 text-sm text-[#C9C5BA]">
            Accès illimité jusqu’à la date officielle du BEPC ({formatDateFr(settings.examDateIso)}), sans
            renouvellement mensuel.
          </p>
        </button>
      </div>

      {/* Payment instructions & "J'ai payé" */}
      <section className="mayelio-card space-y-5 rounded-2xl p-6">
        <h3 className="text-lg font-bold">1. Choisissez votre moyen Mobile Money</h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setMethod('mtn_momo')}
            className={`min-h-[52px] rounded-xl border px-4 text-sm font-semibold transition ${
              method === 'mtn_momo'
                ? 'border-[#F5C451] bg-[#F5C451]/15 text-[#F5C451]'
                : 'border-white/12 bg-[#0B1026] text-[#F7F3E8]'
            }`}
          >
            MTN MoMo
          </button>
          <button
            type="button"
            onClick={() => setMethod('airtel_money')}
            className={`min-h-[52px] rounded-xl border px-4 text-sm font-semibold transition ${
              method === 'airtel_money'
                ? 'border-[#F5C451] bg-[#F5C451]/15 text-[#F5C451]'
                : 'border-white/12 bg-[#0B1026] text-[#F7F3E8]'
            }`}
          >
            Airtel Money
          </button>
        </div>

        <div className="rounded-xl border border-white/12 bg-[#0B1026] p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#BEB9AC]">Numéro {operatorLabel}</span>
            <span className="font-mono text-lg font-bold tabular-nums text-[#F5C451]">{targetNumber}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#C9C5BA]">
            <span>Bénéficiaire : {settings.paymentAccountName}</span>
            <span className="font-mono font-semibold text-[#F7F3E8]">
              {formatFcfa(selectedAmount)} · {planLabel}
            </span>
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#D6D1C5]">
            Référence de transaction (optionnel)
          </span>
          <input
            type="text"
            value={referenceNote}
            onChange={(e) => setReferenceNote(e.target.value)}
            placeholder="Ex. ID reçu par SMS"
            className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-sm text-[#F7F3E8] placeholder-[#7B7690] focus:border-[#F5C451] focus:outline-none"
          />
        </label>

        {error && (
          <p className="rounded-xl border border-[#F06464]/45 bg-[#F06464]/12 px-4 py-3 text-sm text-[#FFD1D1]">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirmPaid}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] disabled:opacity-60"
          >
            <ShieldCheck className="h-4.5 w-4.5" />
            <span>{submitting ? 'Enregistrement…' : 'J’ai payé'}</span>
          </button>

          <a
            href={proofHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#2ECC8F]/45 bg-[#2ECC8F]/12 px-5 text-sm font-semibold text-[#2ECC8F] transition hover:bg-[#2ECC8F]/20"
          >
            <MessageCircle className="h-4.5 w-4.5" />
            <span>Preuve WhatsApp ({settings.whatsappPhone})</span>
          </a>
        </div>

        {createdPayment && (
          <div className="rounded-xl border border-[#2ECC8F]/40 bg-[#2ECC8F]/10 p-4 text-sm text-[#E3DED2]">
            Votre demande ({formatFcfa(createdPayment.amountFcfa)}) est bien enregistrée en attente de validation.
            Envoyez la capture de paiement sur WhatsApp au <strong>{settings.whatsappPhone}</strong> pour activer votre
            carte membre dorée.
          </div>
        )}
      </section>

      {/* Payments history */}
      {student && payments.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-lg font-bold">Historique de vos paiements</h3>
          <div className="space-y-2.5">
            {payments.map((p) => (
              <div
                key={p.id}
                className="mayelio-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4"
              >
                <div>
                  <div className="text-sm font-semibold">
                    {p.plan === 'pass_bepc' ? 'Pass BEPC' : 'Mensuel'} ·{' '}
                    <span className="font-mono tabular-nums">{formatFcfa(p.amountFcfa)}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#BEB9AC]">
                    {p.method === 'mtn_momo' ? 'MTN MoMo' : 'Airtel Money'} · {formatDateFr(p.createdAt)}
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  {p.status === 'pending' && (
                    <>
                      <Clock className="h-4 w-4 text-[#F5C451]" />
                      <span className="text-[#F5C451]">En attente de validation</span>
                    </>
                  )}
                  {p.status === 'approved' && (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[#2ECC8F]" />
                      <span className="text-[#2ECC8F]">Validé</span>
                    </>
                  )}
                  {p.status === 'rejected' && (
                    <>
                      <XCircle className="h-4 w-4 text-[#F06464]" />
                      <span className="text-[#FFD1D1]">Refusé</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
