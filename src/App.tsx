/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CreditCard, Home, Settings, TrendingUp } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthSheet } from './components/AuthSheet';
import { ChapterExamModal, type ChapterExamQuestion } from './components/ChapterExamModal';
import { LegalPagesModal } from './components/LegalPagesModal';
import { LessonPlayerModal } from './components/LessonPlayerModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProgressView } from './components/ProgressView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { StorefrontView } from './components/StorefrontView';
import { SubscriptionView } from './components/SubscriptionView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  clientGetChapterExam,
  clientGetCurrentStudent,
  clientLoadCatalog,
  clientLogoutStudent,
  clientOpenLesson,
  clientSaveProgress,
  clientSubmitChapterExam,
  clientSyncProgressBatch,
  hasActiveStudentSession,
  resolveLessonAssetsForDisplay,
  type ClientError,
} from './lib/clientBackend';
import { testConnection } from './lib/firebase';
import {
  clearPendingSyncItems,
  getOfflineLesson,
  getPendingSyncItems,
  listOfflineLessons,
  pruneExpiredOfflinePacks,
  queueSyncItem,
  removeOfflineLesson,
  saveLessonOffline,
  saveOfflineEntitlement,
} from './lib/offline';
import type {
  AppSettings,
  AppTab,
  AuthStudentResponse,
  Chapter,
  ChapterExamResult,
  LegalPageKey,
  Lesson,
  LessonProgress,
  OfflineLessonPack,
  PaymentRequest,
  PublicLessonSummary,
  StudentProfile,
  Subject,
} from './types/mayelio';

const FALLBACK_SETTINGS: AppSettings = {
  monthlyPriceFcfa: 1000,
  passBepcPriceFcfa: 5000,
  examDateIso: '2027-07-02',
  whatsappPhone: '069806121',
  mtnMomoNumber: '069806121',
  airtelMoneyNumber: '055000000',
  paymentAccountName: 'Mayélio Éditions Congo',
  contactEmail: 'elvysmoutou6@gmail.com',
  legalEntityName: 'Mayélio — Brazzaville, République du Congo',
  updatedAt: '',
};

export default function App() {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<AppTab>('boutique');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'warn' } | null>(null);

  // Catalog state
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [lessons, setLessons] = useState<PublicLessonSummary[]>([]);
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);

  // Student session state (active session strictly in JS memory)
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [chapterExams, setChapterExams] = useState<ChapterExamResult[]>([]);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);

  // Offline state
  const [offlinePacks, setOfflinePacks] = useState<OfflineLessonPack[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // Modals & Overlays
  const [authOpen, setAuthOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [legalPage, setLegalPage] = useState<LegalPageKey | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [premiumReason, setPremiumReason] = useState<string | null>(null);

  // Active lesson player
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [activeLessonMediaUrls, setActiveLessonMediaUrls] = useState<Record<string, string>>({});
  const [activeLessonOfflinePack, setActiveLessonOfflinePack] = useState<OfflineLessonPack | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  // Chapter exam
  const [examChapter, setExamChapter] = useState<Chapter | null>(null);
  const [examQuestions, setExamQuestions] = useState<ChapterExamQuestion[]>([]);
  const [examLockedCount, setExamLockedCount] = useState(0);
  const [examSubmitting, setExamSubmitting] = useState(false);
  const [examResult, setExamResult] = useState<ChapterExamResult | null>(null);

  const showToast = useCallback((message: string, tone: 'ok' | 'warn' = 'ok') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshOfflineState = useCallback(async () => {
    const expiredRemoved = await pruneExpiredOfflinePacks();
    const packs = await listOfflineLessons();
    setOfflinePacks(packs);
    const pending = await getPendingSyncItems();
    setPendingSyncCount(pending.length);
    if (expiredRemoved > 0) {
      showToast(`${expiredRemoved} leçon(s) Premium expirée(s) retirée(s) du hors ligne.`, 'warn');
    }
  }, [showToast]);

  const loadCatalog = useCallback(async () => {
    try {
      const data = await clientLoadCatalog();
      setSubjects(data.subjects);
      setChapters(data.chapters);
      setLessons(data.lessons);
      setSettings(data.settings);
    } catch {
      // Offline mode keeps last loaded catalog in memory
    } finally {
      setLoading(false);
    }
  }, []);

  const syncPendingProgress = useCallback(async () => {
    if (!isOnline || !hasActiveStudentSession()) return;
    const pending = await getPendingSyncItems();
    if (pending.length === 0) return;
    setIsSyncing(true);
    try {
      const res = clientSyncProgressBatch(
        pending.map((p) => ({
          lessonId: p.lessonId,
          completedSteps: p.completedSteps,
          quizPercent: p.quizPercent,
          weakTopics: p.weakTopics,
        }))
      );
      await clearPendingSyncItems();
      setProgress(res.progress);
      setStudent(res.student);
      setPendingSyncCount(0);
      showToast(`${res.syncedCount} progression(s) synchronisée(s).`);
    } catch (err) {
      const clientErr = err as ClientError;
      if (clientErr.code === 'SESSION_REPLACED') {
        clientLogoutStudent();
        setStudent(null);
        setAuthNotice(clientErr.message);
        setAuthOpen(true);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isOnline, showToast]);

  useEffect(() => {
    testConnection();
    loadCatalog();
    refreshOfflineState();
  }, [loadCatalog, refreshOfflineState]);

  useEffect(() => {
    if (isOnline && hasActiveStudentSession() && pendingSyncCount > 0) {
      syncPendingProgress();
    }
  }, [isOnline, pendingSyncCount, syncPendingProgress]);

  const handleAuthenticated = async (data: AuthStudentResponse) => {
    setStudent(data.student);
    setProgress(data.progress);
    setChapterExams(data.chapterExams);
    setPayments(data.payments);
    setAuthOpen(false);
    setAuthNotice(null);
    await loadCatalog();
    await syncPendingProgress();
    showToast(`Bienvenue ${data.student.fullName.split(' ')[0]} !`);
  };

  const handleLogout = async () => {
    clientLogoutStudent();
    setStudent(null);
    setProgress([]);
    setChapterExams([]);
    setPayments([]);
    await loadCatalog();
    showToast('Vous êtes déconnecté(e).');
  };

  const openLessonById = async (lessonId: string) => {
    // Check offline cache first if offline
    if (!isOnline) {
      const { pack, expired } = await getOfflineLesson(lessonId);
      if (expired) {
        showToast('Votre accès PRO PREMIUM hors ligne a expiré. Renouvelez votre abonnement.', 'warn');
        setActiveTab('abonnement');
        await refreshOfflineState();
        return;
      }
      if (pack) {
        setIsPreviewMode(false);
        setActiveLessonOfflinePack(pack);
        setActiveLessonMediaUrls(pack.mediaDataUrls || {});
        setActiveLesson(pack.lesson);
        return;
      }
      showToast('Vous êtes hors ligne et cette leçon n’est pas encore téléchargée.', 'warn');
      return;
    }

    try {
      const { lesson: fullLesson, mediaDataUrls } = await clientOpenLesson(lessonId);
      const existingOffline = offlinePacks.find((p) => p.lesson.id === lessonId) || null;
      setIsPreviewMode(false);
      setActiveLessonOfflinePack(existingOffline);
      setActiveLessonMediaUrls(mediaDataUrls);
      setActiveLesson(fullLesson);
    } catch (err) {
      const clientErr = err as ClientError;
      if (clientErr.code === 'PREMIUM_REQUIRED') {
        const summary = lessons.find((l) => l.id === lessonId);
        setPremiumReason(summary?.title || 'cette leçon');
        setActiveTab('abonnement');
      } else {
        const { pack } = await getOfflineLesson(lessonId);
        if (pack) {
          setIsPreviewMode(false);
          setActiveLessonOfflinePack(pack);
          setActiveLessonMediaUrls(pack.mediaDataUrls || {});
          setActiveLesson(pack.lesson);
        } else {
          showToast(err instanceof Error ? err.message : 'Impossible d’ouvrir la leçon.', 'warn');
        }
      }
    }
  };

  const handleCompleteStep = async (lessonId: string, step: string) => {
    if (!student) return;
    if (!isOnline) {
      await queueSyncItem({ lessonId, completedSteps: [step], quizPercent: null, weakTopics: [] });
      setPendingSyncCount((c) => c + 1);
      return;
    }
    try {
      const res = clientSaveProgress({ lessonId, completedSteps: [step], weakTopics: [] });
      setProgress(res.progress);
      setStudent(res.student);
    } catch {
      await queueSyncItem({ lessonId, completedSteps: [step], quizPercent: null, weakTopics: [] });
      setPendingSyncCount((c) => c + 1);
    }
  };

  const handleSubmitQuiz = async (lessonId: string, percent: number, weakTopics: string[]) => {
    if (!student) {
      showToast('Connectez-vous pour enregistrer votre score sur votre compte.', 'warn');
      return;
    }
    if (!isOnline) {
      await queueSyncItem({ lessonId, completedSteps: ['quiz'], quizPercent: percent, weakTopics });
      setPendingSyncCount((c) => c + 1);
      showToast('Score enregistré hors ligne — synchronisation automatique au retour du réseau.');
      return;
    }
    try {
      const res = clientSaveProgress({
        lessonId,
        completedSteps: ['quiz'],
        quizPercent: percent,
        weakTopics,
      });
      setProgress(res.progress);
      setStudent(res.student);
    } catch (err) {
      const clientErr = err as ClientError;
      if (clientErr.code === 'SESSION_REPLACED') {
        clientLogoutStudent();
        setStudent(null);
        setAuthNotice(clientErr.message);
        setAuthOpen(true);
      } else {
        await queueSyncItem({ lessonId, completedSteps: ['quiz'], quizPercent: percent, weakTopics });
        setPendingSyncCount((c) => c + 1);
      }
    }
  };

  const handleDownloadOffline = async (lesson: Lesson, mode: 'light' | 'full') => {
    const pack = await saveLessonOffline(
      lesson,
      mode,
      student?.phone || 'guest',
      lesson.isFree ? null : student?.premiumExpiresAt || null
    );
    setActiveLessonOfflinePack(pack);
    await refreshOfflineState();
    showToast(`Leçon enregistrée hors ligne (${mode === 'full' ? 'avec vidéo' : 'pack léger'}).`);
  };

  const handleRemoveOffline = async (lessonId: string) => {
    await removeOfflineLesson(lessonId);
    if (activeLesson?.id === lessonId) setActiveLessonOfflinePack(null);
    await refreshOfflineState();
    showToast('Leçon retirée du stockage hors ligne.');
  };

  const handleStartChapterExam = async (chapter: Chapter) => {
    if (!student) {
      setAuthNotice('Connectez-vous pour passer l’évaluation de chapitre notée sur 20.');
      setAuthOpen(true);
      return;
    }
    try {
      const res = clientGetChapterExam(chapter.id);
      setExamChapter(res.chapter);
      setExamQuestions(res.questions);
      setExamLockedCount(res.lockedLessonsCount);
      setExamResult(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Évaluation indisponible.', 'warn');
    }
  };

  const handleSubmitChapterExam = async (chapterId: string, answers: Record<string, number>) => {
    setExamSubmitting(true);
    try {
      const res = clientSubmitChapterExam(chapterId, answers);
      setExamResult(res.result);
      setChapterExams(res.chapterExams);
      setStudent(res.student);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de la correction.', 'warn');
    } finally {
      setExamSubmitting(false);
    }
  };

  const handleAdminRefreshData = async () => {
    await loadCatalog();
    if (student && hasActiveStudentSession()) {
      const me = clientGetCurrentStudent();
      if (me) {
        setStudent(me.student);
        setProgress(me.progress);
        setChapterExams(me.chapterExams);
        setPayments(me.payments);
        await saveOfflineEntitlement({
          phone: me.student.phone,
          premiumStatus: me.student.premiumStatus,
          premiumExpiresAt: me.student.premiumExpiresAt,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  };

  const handleAdminPreviewLesson = async (lesson: Lesson) => {
    const { mediaDataUrls } = await resolveLessonAssetsForDisplay(lesson);
    setIsPreviewMode(true);
    setActiveLessonOfflinePack(null);
    setActiveLessonMediaUrls(mediaDataUrls);
    setActiveLesson(lesson);
  };

  const navItems: { key: AppTab; label: string; icon: React.ReactNode }[] = [
    { key: 'boutique', label: 'Boutique', icon: <Home className="h-5 w-5" /> },
    { key: 'progres', label: 'Progrès', icon: <TrendingUp className="h-5 w-5" /> },
    { key: 'abonnement', label: 'Abonnement', icon: <CreditCard className="h-5 w-5" /> },
    { key: 'parametres', label: 'Paramètres', icon: <Settings className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean 3-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1026]/88 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('boutique')}
            className="font-display text-xl font-bold tracking-tight text-[#F7F3E8] whitespace-nowrap shrink-0"
          >
            Mayélio
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.key
                    ? 'text-[#F5C451] underline decoration-[#F5C451] decoration-2 underline-offset-8'
                    : 'text-[#C9C5BA] hover:text-[#F7F3E8]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {student ? (
              <button
                type="button"
                onClick={() => setActiveTab('parametres')}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-medium text-[#F7F3E8] hover:border-[#F5C451]/50 whitespace-nowrap shrink-0"
              >
                {student.fullName.split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthNotice(null);
                  setAuthOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#F5C451] px-4 text-xs font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] whitespace-nowrap shrink-0"
              >
                Connexion
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-12">
        <OfflineIndicator
          isOnline={isOnline}
          pendingSyncCount={pendingSyncCount}
          isSyncing={isSyncing}
          onSyncNow={syncPendingProgress}
        />

        {loading ? (
          <div className="flex min-h-[50vh] items-center justify-center text-sm text-[#BEB9AC]">
            Chargement de la boutique Mayélio…
          </div>
        ) : (
          <>
            {activeTab === 'boutique' && (
              <StorefrontView
                subjects={subjects}
                chapters={chapters}
                lessons={lessons}
                progress={progress}
                student={student}
                offlinePacks={offlinePacks}
                onOpenLesson={(l) => openLessonById(l.id)}
                onUnlockPremium={(l) => {
                  setPremiumReason(l.title);
                  setActiveTab('abonnement');
                }}
                onStartChapterExam={handleStartChapterExam}
                onOpenAuth={() => {
                  setAuthNotice(null);
                  setAuthOpen(true);
                }}
              />
            )}

            {activeTab === 'progres' && (
              <ProgressView
                student={student}
                subjects={subjects}
                chapters={chapters}
                lessons={lessons}
                progress={progress}
                chapterExams={chapterExams}
                onOpenAuth={() => {
                  setAuthNotice(null);
                  setAuthOpen(true);
                }}
                onStartChapterExam={handleStartChapterExam}
                onOpenLessonById={(id) => openLessonById(id)}
              />
            )}

            {activeTab === 'abonnement' && (
              <SubscriptionView
                student={student}
                settings={settings}
                payments={payments}
                preselectedReason={premiumReason}
                onOpenAuth={() => {
                  setAuthNotice('Connectez-vous ou créez un compte avant de soumettre votre paiement.');
                  setAuthOpen(true);
                }}
                onPaymentCreated={(nextPayments) => {
                  setPayments(nextPayments);
                  showToast('Demande de paiement envoyée en attente de validation.');
                }}
              />
            )}

            {activeTab === 'parametres' && (
              <SettingsView
                student={student}
                offlinePacks={offlinePacks}
                onOpenAuth={() => {
                  setAuthNotice(null);
                  setAuthOpen(true);
                }}
                onLogout={handleLogout}
                onOpenLegal={(k) => setLegalPage(k)}
                onOpenAdmin={() => setAdminOpen(true)}
                onRemoveOffline={handleRemoveOffline}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Desktop Footer */}
      <footer className="hidden border-t border-white/10 py-6 text-xs text-[#BEB9AC] md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6">
          <span>© {new Date().getFullYear()} Mayélio · Congo-Brazzaville · Loi n° 29-2019</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setLegalPage('conditions')} className="hover:text-[#F5C451]">
              Conditions
            </button>
            <button type="button" onClick={() => setLegalPage('confidentialite')} className="hover:text-[#F5C451]">
              Confidentialité
            </button>
            <button type="button" onClick={() => setLegalPage('remboursement')} className="hover:text-[#F5C451]">
              Remboursement
            </button>
            <button type="button" onClick={() => setLegalPage('contact')} className="hover:text-[#F5C451]">
              Contact
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb-zone ergonomic, compact height) */}
      <nav
        aria-label="Navigation principale"
        className="pb-safe fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-[#0B1026]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid h-16 grid-cols-4 items-center">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition ${
                  active ? 'text-[#F5C451]' : 'text-[#BEB9AC]'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Full-Screen Flows */}
      <AuthSheet
        open={authOpen}
        settings={settings}
        noticeMessage={authNotice}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
        onOpenLegal={(k) => setLegalPage(k)}
      />

      <LegalPagesModal
        pageKey={legalPage}
        settings={settings}
        onSelectPage={(k) => setLegalPage(k)}
        onClose={() => setLegalPage(null)}
      />

      <LessonPlayerModal
        lesson={activeLesson}
        offlinePack={activeLessonOfflinePack}
        mediaUrls={activeLessonMediaUrls}
        isPreviewMode={isPreviewMode}
        onClose={() => {
          setActiveLesson(null);
          setActiveLessonMediaUrls({});
          setActiveLessonOfflinePack(null);
          setIsPreviewMode(false);
        }}
        onCompleteStep={handleCompleteStep}
        onSubmitQuiz={handleSubmitQuiz}
        onDownloadOffline={handleDownloadOffline}
        onRemoveOffline={handleRemoveOffline}
      />

      <ChapterExamModal
        open={Boolean(examChapter)}
        chapter={examChapter}
        questions={examQuestions}
        lockedLessonsCount={examLockedCount}
        submitting={examSubmitting}
        result={examResult}
        onSubmit={handleSubmitChapterExam}
        onOpenLessonById={(id) => {
          setExamChapter(null);
          setExamResult(null);
          openLessonById(id);
        }}
        onClose={() => {
          setExamChapter(null);
          setExamResult(null);
        }}
      />

      {adminOpen && (
        <AdminPanel
          onPreviewLesson={handleAdminPreviewLesson}
          onDataChanged={handleAdminRefreshData}
          onClose={() => setAdminOpen(false)}
        />
      )}

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 top-16 z-[60] -translate-x-1/2 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-xl ${
            toast.tone === 'ok'
              ? 'border-[#2ECC8F]/50 bg-[#0F2A27] text-[#2ECC8F]'
              : 'border-[#F5C451]/50 bg-[#2A220F] text-[#F9DC8E]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
