import {
  CheckCircle2,
  Database,
  Eye,
  KeyRound,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  clientBootstrapLocalAdmin,
  clientCreateChapter,
  clientCreateSubject,
  clientDeleteLesson,
  clientDeleteLessonAsset,
  clientDeleteStudent,
  clientGetAdminAuthState,
  clientGetAdminOverview,
  clientLoginGoogleAdmin,
  clientLoginLocalAdmin,
  clientLogoutAdmin,
  clientResetStudentPin,
  clientReviewPayment,
  clientSaveLesson,
  clientSetLessonAssetUrl,
  clientUpdateSettings,
  clientUploadLessonAsset,
  isClientAdminAuthed,
} from '../lib/clientBackend';
import { auth, signInAdminWithGoogle, signOutFirebase, syncCatalogToFirestore } from '../lib/firebase';
import {
  buildWhatsAppHref,
  formatBytes,
  formatDateFr,
  formatFcfa,
  parseFlashcardsCsv,
  parseQuizCsv,
} from '../lib/format';
import type {
  AdminAuthState,
  AdminStudentSummary,
  AppSettings,
  Chapter,
  DeletionRequest,
  Flashcard,
  Lesson,
  PaymentRequest,
  QuizQuestion,
  Subject,
} from '../types/mayelio';

interface AdminOverviewData {
  subjects: Subject[];
  chapters: Chapter[];
  lessons: Lesson[];
  students: AdminStudentSummary[];
  payments: PaymentRequest[];
  deletionRequests: DeletionRequest[];
  settings: AppSettings;
}

interface AdminPanelProps {
  onPreviewLesson: (lesson: Lesson) => void;
  onDataChanged: () => void;
  onClose: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onPreviewLesson,
  onDataChanged,
  onClose,
}) => {
  const [authState, setAuthState] = useState<AdminAuthState | null>(null);
  const [email, setEmail] = useState('elvysmoutou6@gmail.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [isAuthed, setIsAuthed] = useState(isClientAdminAuthed());
  const [tab, setTab] = useState<'contenus' | 'paiements' | 'eleves' | 'reglages'>('contenus');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Content editor state
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [formSubjectId, setFormSubjectId] = useState('');
  const [formChapterId, setFormChapterId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formMinutes, setFormMinutes] = useState(10);
  const [formIsFree, setFormIsFree] = useState(true);
  const [formIsPublished, setFormIsPublished] = useState(true);
  const [formFlashcards, setFormFlashcards] = useState<Flashcard[]>([]);
  const [formQuiz, setFormQuiz] = useState<QuizQuestion[]>([]);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [videoDurationSec, setVideoDurationSec] = useState(180);
  const [assetUrls, setAssetUrls] = useState<{ video: string; mindmap: string; infographic: string }>({
    video: '',
    mindmap: '',
    infographic: '',
  });

  // Student PIN reset display (shown once)
  const [resetResult, setResetResult] = useState<{
    temporaryPin: string;
    studentPhone: string;
    studentName: string;
  } | null>(null);

  // Delete confirmation
  const [confirmDeleteLessonId, setConfirmDeleteLessonId] = useState<string | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);

  // Settings form
  const [settingsForm, setSettingsForm] = useState<AppSettings | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [firestoreSyncing, setFirestoreSyncing] = useState(false);

  const loadStatus = () => {
    const s = clientGetAdminAuthState();
    setAuthState(s);
    setEmail(s.adminEmail);
  };

  const loadOverview = () => {
    try {
      const data = clientGetAdminOverview();
      setOverview(data);
      setSettingsForm(data.settings);
      if (!formSubjectId && data.subjects.length > 0) {
        setFormSubjectId(data.subjects[0].id);
        const firstCh = data.chapters.find((c) => c.subjectId === data.subjects[0].id);
        if (firstCh) setFormChapterId(firstCh.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement admin.');
      setIsAuthed(false);
    }
  };

  useEffect(() => {
    loadStatus();
    if (isClientAdminAuthed()) {
      setIsAuthed(true);
      loadOverview();
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      if (isClientAdminAuthed()) {
        setIsAuthed(true);
        loadOverview();
      }
    });
    return unsub;
  }, []);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setError(null);
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await clientLoginGoogleAdmin();
      setIsAuthed(true);
      loadOverview();
      showToast('Connecté avec Google propriétaire.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion Google refusée.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!authState) return;

    const isBootstrap = !authState.configured && !authState.usesEnvOverride;
    if (isBootstrap && password !== confirmPassword) {
      setAuthError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setAuthLoading(true);
    try {
      if (isBootstrap) {
        await clientBootstrapLocalAdmin(email, password);
      } else {
        await clientLoginLocalAdmin(email, password);
      }
      setIsAuthed(true);
      setPassword('');
      setConfirmPassword('');
      loadStatus();
      loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion refusée.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    await clientLogoutAdmin();
    setIsAuthed(false);
    setOverview(null);
  };

  const resetLessonForm = () => {
    setEditingLessonId(null);
    setFormTitle('');
    setFormSummary('');
    setFormMinutes(10);
    setFormIsFree(true);
    setFormIsPublished(true);
    setFormFlashcards([]);
    setFormQuiz([]);
  };

  const startEditLesson = (lesson: Lesson) => {
    setEditingLessonId(lesson.id);
    setFormSubjectId(lesson.subjectId);
    setFormChapterId(lesson.chapterId);
    setFormTitle(lesson.title);
    setFormSummary(lesson.summary);
    setFormMinutes(lesson.estimatedMinutes);
    setFormIsFree(lesson.isFree);
    setFormIsPublished(lesson.isPublished);
    setFormFlashcards(lesson.flashcards || []);
    setFormQuiz(lesson.quizQuestions || []);
    setVideoDurationSec(lesson.videoDurationSec || 180);
    setTab('contenus');
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubjectId || !formChapterId || !formTitle.trim()) {
      setError('Sélectionnez une matière, un chapitre et un titre.');
      return;
    }
    try {
      const payload = {
        subjectId: formSubjectId,
        chapterId: formChapterId,
        title: formTitle.trim(),
        summary: formSummary.trim(),
        estimatedMinutes: Number(formMinutes) || 10,
        isFree: formIsFree,
        isPublished: formIsPublished,
        flashcards: formFlashcards,
        quizQuestions: formQuiz,
      };
      const saved = clientSaveLesson(editingLessonId, payload);
      if (!editingLessonId) {
        setEditingLessonId(saved.id);
        showToast('Leçon créée. Vous pouvez ajouter des fichiers (<= 25 Mo) ou un lien HTTPS.');
      } else {
        showToast('Leçon mise à jour.');
      }
      loadOverview();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    }
  };

  const handleUploadAsset = async (
    lessonId: string,
    assetKind: 'video' | 'mindmap' | 'infographic',
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingAsset(true);
    setError(null);
    try {
      await clientUploadLessonAsset(
        lessonId,
        assetKind,
        file,
        assetKind === 'video' ? Math.min(360, videoDurationSec) : undefined
      );
      loadOverview();
      onDataChanged();
      showToast(`Fichier « ${file.name} » enregistré dans le navigateur.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Envoi impossible.');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSaveAssetUrl = (lessonId: string, assetKind: 'video' | 'mindmap' | 'infographic') => {
    const url = assetUrls[assetKind].trim();
    if (!url) return;
    try {
      clientSetLessonAssetUrl(
        lessonId,
        assetKind,
        url,
        assetKind === 'video' ? Math.min(360, videoDurationSec) : undefined
      );
      setAssetUrls((prev) => ({ ...prev, [assetKind]: '' }));
      loadOverview();
      onDataChanged();
      showToast('Lien HTTPS ajouté à la leçon.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lien invalide.');
    }
  };

  const handleDeleteAsset = async (lessonId: string, kind: 'video' | 'mindmap' | 'infographic') => {
    try {
      await clientDeleteLessonAsset(lessonId, kind);
      loadOverview();
      onDataChanged();
      showToast('Étape vidée : elle sera masquée pour les élèves.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de suppression.');
    }
  };

  const handleCsvImport = async (type: 'flashcards' | 'quiz', file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    if (type === 'flashcards') {
      const parsed = parseFlashcardsCsv(text);
      if (parsed.error) setError(parsed.error);
      else {
        setFormFlashcards(parsed.items);
        showToast(`${parsed.items.length} carte(s) importée(s) depuis CSV. Cliquez « Enregistrer ».`);
      }
    } else {
      const parsed = parseQuizCsv(text);
      if (parsed.error) setError(parsed.error);
      else {
        setFormQuiz(parsed.items);
        showToast(`${parsed.items.length} question(s) importée(s) depuis CSV. Cliquez « Enregistrer ».`);
      }
    }
  };

  const handleCreateSubject = () => {
    if (!newSubjectName.trim()) return;
    try {
      clientCreateSubject(newSubjectName.trim());
      setNewSubjectName('');
      loadOverview();
      onDataChanged();
      showToast('Matière ajoutée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter la matière.');
    }
  };

  const handleCreateChapter = () => {
    if (!formSubjectId || !newChapterTitle.trim()) return;
    try {
      const ch = clientCreateChapter(formSubjectId, newChapterTitle.trim());
      setNewChapterTitle('');
      setFormChapterId(ch.id);
      loadOverview();
      onDataChanged();
      showToast('Chapitre ajouté.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter le chapitre.');
    }
  };

  const handleDeleteLesson = async (id: string) => {
    try {
      await clientDeleteLesson(id);
      setConfirmDeleteLessonId(null);
      if (editingLessonId === id) resetLessonForm();
      loadOverview();
      onDataChanged();
      showToast('Leçon supprimée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const handleReviewPayment = (id: string, decision: 'approved' | 'rejected') => {
    try {
      clientReviewPayment(id, decision);
      loadOverview();
      onDataChanged();
      showToast(decision === 'approved' ? 'Paiement validé : carte membre dorée activée.' : 'Paiement refusé.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    }
  };

  const handleResetPin = async (studentId: string) => {
    try {
      const res = await clientResetStudentPin(studentId);
      setResetResult(res);
      showToast(`Nouveau code temporaire généré pour ${res.studentName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Réinitialisation impossible.');
    }
  };

  const handleDeleteStudent = (studentId: string) => {
    try {
      clientDeleteStudent(studentId);
      setConfirmDeleteStudentId(null);
      loadOverview();
      showToast('Compte élève et données supprimés (Loi n° 29-2019).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    try {
      clientUpdateSettings({
        monthlyPriceFcfa: Number(settingsForm.monthlyPriceFcfa),
        passBepcPriceFcfa: Number(settingsForm.passBepcPriceFcfa),
        examDateIso: settingsForm.examDateIso,
        whatsappPhone: settingsForm.whatsappPhone,
        mtnMomoNumber: settingsForm.mtnMomoNumber,
        airtelMoneyNumber: settingsForm.airtelMoneyNumber,
        paymentAccountName: settingsForm.paymentAccountName,
        contactEmail: settingsForm.contactEmail,
      });
      loadOverview();
      onDataChanged();
      showToast('Prix et numéros enregistrés.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    }
  };

  const handleExportSupabase = async () => {
    try {
      const res = await fetch('./mayelio-supabase-schema.sql');
      if (!res.ok) throw new Error('Export indisponible');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mayelio-supabase-schema.sql';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Schéma SQL Supabase téléchargé.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export impossible.');
    }
  };

  // Auth Gate (Owner only, zero hardcoded password)
  if (!isAuthed) {
    const isBootstrap = authState && !authState.configured && !authState.usesEnvOverride;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
        <div className="animate-sheet-enter w-full max-w-md rounded-2xl border border-[#F5C451]/35 bg-[#121733] p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-[#F5C451]" />
              <h2 className="text-lg font-bold">
                {isBootstrap ? 'Premier paramétrage Admin' : 'Connexion Administrateur'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#BEB9AC] hover:bg-white/5"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#C9C5BA]">
            {isBootstrap
              ? 'Aucun mot de passe n’est inscrit dans le code. Connectez-vous avec Google propriétaire (recommandé) ou créez votre mot de passe local (PBKDF2) pour tester hors ligne.'
              : 'Accès strictement réservé au propriétaire (Firebase Google Auth ou mot de passe local).'}
          </p>

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleLogin}
            className="mt-4 min-h-[48px] w-full rounded-xl bg-[#F5C451] px-4 text-sm font-semibold text-[#0B1026] disabled:opacity-60"
          >
            Continuer avec Google (Firebase Auth)
          </button>

          <div className="my-4 flex items-center gap-3 text-[11px] text-[#BEB9AC]">
            <span className="h-px flex-1 bg-white/12" />
            <span>ou mot de passe local</span>
            <span className="h-px flex-1 bg-white/12" />
          </div>

          {authError && (
            <div className="mb-4 rounded-xl border border-[#F06464]/45 bg-[#F06464]/12 px-3.5 py-2.5 text-xs text-[#FFD1D1]">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            <label className="block">
              <span className="mb-1 block text-xs text-[#D6D1C5]">E-mail propriétaire</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-sm text-[#F7F3E8]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-[#D6D1C5]">Mot de passe</span>
              <input
                type="password"
                required
                minLength={isBootstrap ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-sm text-[#F7F3E8]"
              />
            </label>
            {isBootstrap && (
              <label className="block">
                <span className="mb-1 block text-xs text-[#D6D1C5]">Confirmer le mot de passe</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-sm text-[#F7F3E8]"
                />
              </label>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[48px] w-full rounded-xl bg-[#F5C451] text-sm font-semibold text-[#0B1026] disabled:opacity-60"
            >
              {authLoading
                ? 'Vérification…'
                : isBootstrap
                ? 'Enregistrer et ouvrir l’Admin'
                : 'Ouvrir l’espace Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeEditedLesson = editingLessonId
    ? overview?.lessons.find((l) => l.id === editingLessonId) || null
    : null;
  const availableChapters = overview?.chapters.filter((c) => c.subjectId === formSubjectId) || [];
  const pendingPaymentsCount = overview?.payments.filter((p) => p.status === 'pending').length || 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B1026] text-[#F7F3E8]">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0E1330] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield className="h-5 w-5 shrink-0 text-[#F5C451]" />
          <div className="truncate text-sm font-bold sm:text-base">Administration Mayélio</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAdminLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs text-[#D6D1C5] hover:border-[#F06464]/50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Déconnexion</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#BEB9AC] hover:bg-white/5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="flex gap-1 overflow-x-auto border-b border-white/10 bg-[#111735] px-4 py-2 sm:px-6">
        {(
          [
            { key: 'contenus', label: 'Contenus & médias' },
            { key: 'paiements', label: `Paiements (${pendingPaymentsCount})` },
            { key: 'eleves', label: `Élèves (${overview?.students.length || 0})` },
            { key: 'reglages', label: 'Prix & Export' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap ${
              tab === t.key ? 'bg-[#F5C451] text-[#0B1026]' : 'text-[#D6D1C5] hover:bg-white/5'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {feedback && (
            <div className="rounded-xl border border-[#2ECC8F]/45 bg-[#2ECC8F]/12 px-4 py-3 text-sm text-[#2ECC8F]">
              {feedback}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-[#F06464]/45 bg-[#F06464]/12 px-4 py-3 text-sm text-[#FFD1D1]">
              {error}
            </div>
          )}

          {/* TAB: CONTENUS */}
          {tab === 'contenus' && overview && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <div className="mayelio-card space-y-3 rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold">Leçons ({overview.lessons.length})</h3>
                    <button
                      type="button"
                      onClick={resetLessonForm}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#F5C451] px-3 text-xs font-semibold text-[#0B1026]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Nouvelle</span>
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      placeholder="Ajouter une matière…"
                      className="min-h-[40px] flex-1 rounded-lg border border-white/15 bg-[#0B1026] px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleCreateSubject}
                      className="min-h-[40px] rounded-lg border border-[#F5C451]/45 px-3 text-xs font-medium text-[#F5C451]"
                    >
                      + Matière
                    </button>
                  </div>

                  <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
                    {overview.lessons.map((l) => {
                      const subj = overview.subjects.find((s) => s.id === l.subjectId);
                      return (
                        <div
                          key={l.id}
                          className={`rounded-xl border p-3.5 ${
                            editingLessonId === l.id
                              ? 'border-[#F5C451] bg-[#1C224A]'
                              : 'border-white/10 bg-[#0B1026]/80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs text-[#BEB9AC]">
                                {subj?.name} ·{' '}
                                <span className={l.isFree ? 'text-[#2ECC8F]' : 'text-[#F5C451]'}>
                                  {l.isFree ? 'Gratuit' : 'Premium'}
                                </span>{' '}
                                · {l.isPublished ? 'Publié' : 'Brouillon'}
                              </div>
                              <div className="mt-0.5 truncate text-sm font-semibold">{l.title}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onPreviewLesson(l)}
                                title="Aperçu élève"
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-[#2ECC8F] hover:bg-[#2ECC8F]/15"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditLesson(l)}
                                title="Modifier"
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-[#F5C451] hover:bg-[#F5C451]/15"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteLessonId(l.id)}
                                title="Supprimer"
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-[#F06464] hover:bg-[#F06464]/15"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          {confirmDeleteLessonId === l.id && (
                            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-[#F06464]/15 px-3 py-2 text-xs">
                              <span>Supprimer cette leçon ?</span>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLesson(l.id)}
                                  className="rounded bg-[#F06464] px-2.5 py-1 font-semibold text-white"
                                >
                                  Oui
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLessonId(null)}
                                  className="rounded border border-white/20 px-2.5 py-1"
                                >
                                  Non
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-7">
                <form onSubmit={handleSaveLesson} className="mayelio-card space-y-4 rounded-2xl p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-bold">
                      {editingLessonId ? 'Modifier la leçon' : 'Ajouter une leçon'}
                    </h3>
                    {activeEditedLesson && (
                      <button
                        type="button"
                        onClick={() => onPreviewLesson(activeEditedLesson)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2ECC8F]/45 px-3 text-xs font-medium text-[#2ECC8F]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Aperçu élève</span>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-xs text-[#D6D1C5]">Matière</span>
                      <select
                        value={formSubjectId}
                        onChange={(e) => {
                          setFormSubjectId(e.target.value);
                          const ch = overview.chapters.find((c) => c.subjectId === e.target.value);
                          setFormChapterId(ch?.id || '');
                        }}
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-sm"
                      >
                        {overview.subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs text-[#D6D1C5]">Chapitre</span>
                      <select
                        value={formChapterId}
                        onChange={(e) => setFormChapterId(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-sm"
                      >
                        {availableChapters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newChapterTitle}
                      onChange={(e) => setNewChapterTitle(e.target.value)}
                      placeholder="Nouveau chapitre dans cette matière…"
                      className="min-h-[40px] flex-1 rounded-lg border border-white/12 bg-[#0B1026] px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleCreateChapter}
                      className="min-h-[40px] rounded-lg border border-white/20 px-3 text-xs"
                    >
                      + Chapitre
                    </button>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Titre de la leçon</span>
                    <input
                      type="text"
                      required
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="Ex. Théorème de Pythagore et applications"
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Résumé court</span>
                    <textarea
                      rows={2}
                      value={formSummary}
                      onChange={(e) => setFormSummary(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#0B1026] p-3 text-sm"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-2">
                      <span className="text-[#D6D1C5]">Durée (min)</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={formMinutes}
                        onChange={(e) => setFormMinutes(Number(e.target.value))}
                        className="w-16 rounded-lg border border-white/15 bg-[#0B1026] px-2 py-1.5 font-mono"
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={formIsFree}
                        onChange={(e) => setFormIsFree(e.target.checked)}
                        className="h-4 w-4 accent-[#2ECC8F]"
                      />
                      <span>{formIsFree ? 'Gratuit' : 'PRO PREMIUM'}</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={formIsPublished}
                        onChange={(e) => setFormIsPublished(e.target.checked)}
                        className="h-4 w-4 accent-[#F5C451]"
                      />
                      <span>{formIsPublished ? 'Publiée' : 'Brouillon masqué'}</span>
                    </label>
                  </div>

                  {/* CSV Imports */}
                  <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-[#0B1026]/80 p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Cartes (CSV)</span>
                        <span className="font-mono text-[#2ECC8F]">{formFlashcards.length}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#BEB9AC]">Format : recto;verso;theme</p>
                      <label className="mt-2 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 px-3 text-xs hover:border-[#F5C451]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Importer CSV cartes</span>
                        <input
                          type="file"
                          accept=".csv,text/csv"
                          className="hidden"
                          onChange={(e) => handleCsvImport('flashcards', e.target.files?.[0])}
                        />
                      </label>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#0B1026]/80 p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Quiz (CSV)</span>
                        <span className="font-mono text-[#F5C451]">{formQuiz.length}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#BEB9AC]">
                        question;c1;c2;c3;c4;index;explication;theme
                      </p>
                      <label className="mt-2 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 px-3 text-xs hover:border-[#F5C451]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Importer CSV quiz</span>
                        <input
                          type="file"
                          accept=".csv,text/csv"
                          className="hidden"
                          onChange={(e) => handleCsvImport('quiz', e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="min-h-[48px] w-full rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026]"
                  >
                    {editingLessonId ? 'Enregistrer les modifications' : 'Créer la leçon'}
                  </button>
                </form>

                {/* File uploads (MP4, PDF, PNG, JPG) once lesson exists */}
                {activeEditedLesson && (
                  <div className="mayelio-card space-y-4 rounded-2xl p-5">
                    <h4 className="text-sm font-bold">
                      Fichiers de la leçon (les étapes sans fichier sont masquées côté élève)
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {(
                        [
                          {
                            kind: 'video' as const,
                            label: 'Vidéo MP4 (6 min max)',
                            accept: 'video/mp4',
                            asset: activeEditedLesson.videoAsset,
                          },
                          {
                            kind: 'mindmap' as const,
                            label: 'Carte mentale (PDF/PNG/JPG)',
                            accept: 'application/pdf,image/png,image/jpeg',
                            asset: activeEditedLesson.mindMapAsset,
                          },
                          {
                            kind: 'infographic' as const,
                            label: 'Infographie (PDF/PNG/JPG)',
                            accept: 'application/pdf,image/png,image/jpeg',
                            asset: activeEditedLesson.infographicAsset,
                          },
                        ]
                      ).map((slot) => (
                        <div key={slot.kind} className="rounded-xl border border-white/10 bg-[#0B1026] p-3.5">
                          <div className="text-xs font-semibold">{slot.label}</div>
                          <div className="mt-1 truncate text-[11px] text-[#BEB9AC]">
                            {slot.asset
                              ? `${slot.asset.fileName} (${formatBytes(slot.asset.sizeBytes)})`
                              : 'Aucun fichier'}
                          </div>
                          {slot.kind === 'video' && (
                            <label className="mt-2 block text-[11px] text-[#BEB9AC]">
                              Durée (sec, max 360)
                              <input
                                type="number"
                                min={1}
                                max={360}
                                value={videoDurationSec}
                                onChange={(e) => setVideoDurationSec(Number(e.target.value))}
                                className="mt-1 w-full rounded border border-white/15 bg-[#141A36] px-2 py-1 font-mono"
                              />
                            </label>
                          )}
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-[#F5C451] px-2.5 text-[11px] font-semibold text-[#0B1026]">
                              <Upload className="h-3 w-3" />
                              <span>{uploadingAsset ? 'Envoi…' : 'Ajouter'}</span>
                              <input
                                type="file"
                                accept={slot.accept}
                                disabled={uploadingAsset}
                                className="hidden"
                                onChange={(e) =>
                                  handleUploadAsset(activeEditedLesson.id, slot.kind, e.target.files?.[0])
                                }
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleDeleteAsset(activeEditedLesson.id, slot.kind)}
                              className="min-h-[34px] rounded-lg border border-white/15 px-2.5 text-[11px] text-[#FFD1D1]"
                            >
                              Masquer
                            </button>
                          </div>
                          <div className="mt-2 flex gap-1.5">
                            <input
                              type="url"
                              value={assetUrls[slot.kind]}
                              onChange={(e) =>
                                setAssetUrls((prev) => ({ ...prev, [slot.kind]: e.target.value }))
                              }
                              placeholder="ou lien https://…"
                              className="min-h-[32px] min-w-0 flex-1 rounded border border-white/12 bg-[#141A36] px-2 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveAssetUrl(activeEditedLesson.id, slot.kind)}
                              className="min-h-[32px] rounded border border-[#2ECC8F]/40 px-2 text-[11px] text-[#2ECC8F]"
                            >
                              OK
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: PAIEMENTS */}
          {tab === 'paiements' && overview && (
            <div className="space-y-3">
              <h3 className="text-lg font-bold">Validation des paiements Mobile Money</h3>
              {overview.payments.length === 0 ? (
                <div className="mayelio-card rounded-2xl p-6 text-sm text-[#BEB9AC]">
                  Aucune demande de paiement enregistrée pour le moment.
                </div>
              ) : (
                overview.payments.map((p) => (
                  <div
                    key={p.id}
                    className="mayelio-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5"
                  >
                    <div>
                      <div className="text-sm font-semibold">
                        {p.studentName} · <span className="font-mono">{p.studentPhone}</span>
                      </div>
                      <div className="mt-1 text-xs text-[#C9C5BA]">
                        {p.plan === 'pass_bepc' ? 'Pass BEPC' : 'Mensuel'} ·{' '}
                        <span className="font-mono text-[#F5C451]">{formatFcfa(p.amountFcfa)}</span> ·{' '}
                        {p.method === 'mtn_momo' ? 'MTN MoMo' : 'Airtel Money'} · {formatDateFr(p.createdAt)}
                        {p.referenceNote ? ` · Réf : ${p.referenceNote}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewPayment(p.id, 'approved')}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2ECC8F] px-4 text-xs font-semibold text-[#0B1026]"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Valider</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewPayment(p.id, 'rejected')}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F06464]/50 px-4 text-xs font-semibold text-[#FFD1D1]"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Refuser</span>
                          </button>
                        </>
                      ) : (
                        <span
                          className={`text-xs font-semibold ${
                            p.status === 'approved' ? 'text-[#2ECC8F]' : 'text-[#FFD1D1]'
                          }`}
                        >
                          {p.status === 'approved'
                            ? `Validé (exp. ${formatDateFr(p.grantedExpiresAt)})`
                            : 'Refusé'}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: ELEVES */}
          {tab === 'eleves' && overview && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold">Élèves inscrits et progrès</h3>

              {resetResult && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5C451]/50 bg-[#F5C451]/12 p-4 text-sm">
                  <div>
                    Nouveau code secret pour <strong>{resetResult.studentName}</strong> ({resetResult.studentPhone}) :{' '}
                    <span className="font-mono text-lg font-bold tracking-widest text-[#F5C451]">
                      {resetResult.temporaryPin}
                    </span>
                  </div>
                  <a
                    href={buildWhatsAppHref(
                      resetResult.studentPhone,
                      `Bonjour ${resetResult.studentName}, suite à votre demande, votre nouveau code secret Mayélio à 6 chiffres est : ${resetResult.temporaryPin}. Ne le partagez avec personne.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2ECC8F] px-3.5 text-xs font-semibold text-[#0B1026]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Envoyer par WhatsApp</span>
                  </a>
                </div>
              )}

              {overview.students.length === 0 ? (
                <div className="mayelio-card rounded-2xl p-6 text-sm text-[#BEB9AC]">
                  Aucun élève inscrit pour l’instant.
                </div>
              ) : (
                <div className="space-y-3">
                  {overview.students.map((s) => (
                    <div
                      key={s.id}
                      className="mayelio-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5"
                    >
                      <div>
                        <div className="text-sm font-semibold">
                          {s.fullName} · {s.className} · <span className="font-mono">{s.phone}</span>
                          {s.deletionRequested && (
                            <span className="ml-2 text-xs text-[#F06464]">(Suppression demandée)</span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-[#C9C5BA]">
                          <span className={s.premiumStatus === 'active' ? 'text-[#F5C451]' : 'text-[#2ECC8F]'}>
                            {s.premiumStatus === 'active'
                              ? `Premium jusqu’au ${formatDateFr(s.premiumExpiresAt)}`
                              : 'Gratuit'}
                          </span>{' '}
                          · {s.completedLessonsCount} leçon(s) validée(s) · Moyenne quiz :{' '}
                          <span className="font-mono">
                            {s.averageQuizPercent !== null ? `${s.averageQuizPercent} %` : '—'}
                          </span>{' '}
                          · Série {s.streakDays} j
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleResetPin(s.id)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5C451]/45 px-3 text-xs font-medium text-[#F5C451]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Réinitialiser code</span>
                        </button>
                        {confirmDeleteStudentId === s.id ? (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(s.id)}
                              className="min-h-[40px] rounded-xl bg-[#F06464] px-3 text-xs font-semibold text-white"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStudentId(null)}
                              className="min-h-[40px] rounded-xl border border-white/20 px-3 text-xs"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStudentId(s.id)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F06464]/45 px-3 text-xs text-[#FFD1D1]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Supprimer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: REGLAGES & EXPORT SUPABASE */}
          {tab === 'reglages' && settingsForm && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleSaveSettings} className="mayelio-card space-y-4 rounded-2xl p-6 lg:col-span-7">
                <h3 className="text-lg font-bold">Prix et numéros de paiement</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Prix mensuel (FCFA)</span>
                    <input
                      type="number"
                      required
                      value={settingsForm.monthlyPriceFcfa}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, monthlyPriceFcfa: Number(e.target.value) })
                      }
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 font-mono text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Pass BEPC (FCFA)</span>
                    <input
                      type="number"
                      required
                      value={settingsForm.passBepcPriceFcfa}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, passBepcPriceFcfa: Number(e.target.value) })
                      }
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 font-mono text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Date d’expiration Pass BEPC</span>
                    <input
                      type="date"
                      required
                      value={settingsForm.examDateIso}
                      onChange={(e) => setSettingsForm({ ...settingsForm, examDateIso: e.target.value })}
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 font-mono text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Numéro WhatsApp</span>
                    <input
                      type="text"
                      required
                      value={settingsForm.whatsappPhone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, whatsappPhone: e.target.value })}
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 font-mono text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Numéro MTN MoMo</span>
                    <input
                      type="text"
                      required
                      value={settingsForm.mtnMomoNumber}
                      onChange={(e) => setSettingsForm({ ...settingsForm, mtnMomoNumber: e.target.value })}
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 font-mono text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-[#D6D1C5]">Numéro Airtel Money</span>
                    <input
                      type="text"
                      required
                      value={settingsForm.airtelMoneyNumber}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, airtelMoneyNumber: e.target.value })
                      }
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 font-mono text-sm"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-xs text-[#D6D1C5]">Nom du compte Mobile Money</span>
                  <input
                    type="text"
                    required
                    value={settingsForm.paymentAccountName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, paymentAccountName: e.target.value })
                    }
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs text-[#D6D1C5]">E-mail de contact</span>
                  <input
                    type="email"
                    required
                    value={settingsForm.contactEmail}
                    onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0B1026] px-3 text-sm"
                  />
                </label>

                <button
                  type="submit"
                  className="min-h-[48px] w-full rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026]"
                >
                  Enregistrer les réglages
                </button>
              </form>

              <div className="space-y-4 lg:col-span-5">
                <div className="mayelio-card space-y-4 rounded-2xl p-6">
                  <div className="flex items-center gap-2 text-[#F5C451]">
                    <Shield className="h-5 w-5" />
                    <h3 className="text-lg font-bold text-[#F7F3E8]">Cloud Firestore & Auth Google</h3>
                  </div>
                  <p className="text-sm leading-relaxed text-[#C9C5BA]">
                    Connectez votre compte Google propriétaire pour sauvegarder et synchroniser vos matières, leçons
                    et tarifs directement dans Cloud Firestore.
                  </p>
                  {firebaseUser ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-white/10 bg-[#0B1026] px-3.5 py-2.5 text-xs text-[#E3DED2]">
                        Connecté : <strong>{firebaseUser.email}</strong>
                      </div>
                      <button
                        type="button"
                        disabled={firestoreSyncing || !overview || !settingsForm}
                        onClick={async () => {
                          if (!overview || !settingsForm) return;
                          setFirestoreSyncing(true);
                          setError(null);
                          try {
                            const res = await syncCatalogToFirestore(
                              overview.subjects,
                              overview.chapters,
                              overview.lessons,
                              settingsForm
                            );
                            showToast(
                              `Cloud Firestore synchronisé : ${res.syncedSubjects} matières, ${res.syncedChapters} chapitres, ${res.syncedLessons} leçons.`
                            );
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Erreur de synchronisation Firestore.');
                          } finally {
                            setFirestoreSyncing(false);
                          }
                        }}
                        className="min-h-[46px] w-full rounded-xl bg-[#F5C451] px-4 text-sm font-semibold text-[#0B1026] disabled:opacity-60"
                      >
                        {firestoreSyncing ? 'Synchronisation…' : 'Synchroniser vers Cloud Firestore'}
                      </button>
                      <button
                        type="button"
                        onClick={() => signOutFirebase()}
                        className="min-h-[40px] w-full rounded-xl border border-white/15 px-4 text-xs text-[#D6D1C5]"
                      >
                        Déconnecter Google
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        try {
                          await signInAdminWithGoogle();
                          showToast('Compte Google Firebase connecté.');
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Connexion Google annulée.');
                        }
                      }}
                      className="min-h-[46px] w-full rounded-xl border border-[#F5C451]/45 bg-[#F5C451]/12 px-4 text-sm font-semibold text-[#F5C451]"
                    >
                      Connecter Google (Firebase Auth)
                    </button>
                  )}
                </div>

                <div className="mayelio-card space-y-4 rounded-2xl p-6">
                  <div className="flex items-center gap-2 text-[#2ECC8F]">
                    <Database className="h-5 w-5" />
                    <h3 className="text-lg font-bold text-[#F7F3E8]">Export Supabase (SQL + RLS)</h3>
                  </div>
                  <p className="text-sm leading-relaxed text-[#C9C5BA]">
                    Téléchargez le schéma PostgreSQL complet incluant toutes les tables, les politiques RLS et la
                    structure prête pour la Terminale (A, C, D).
                  </p>
                  <button
                    type="button"
                    onClick={handleExportSupabase}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#2ECC8F]/45 bg-[#2ECC8F]/12 px-5 text-sm font-semibold text-[#2ECC8F]"
                  >
                    <Database className="h-4 w-4" />
                    <span>Télécharger schema.sql</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
