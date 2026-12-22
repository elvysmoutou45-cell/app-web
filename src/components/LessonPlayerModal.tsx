import {
  ArrowLeft,
  ArrowRight,
  Brain,
  CheckCircle2,
  Download,
  ExternalLink,
  FastForward,
  FileText,
  Layers,
  ListChecks,
  RotateCcw,
  Trash2,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { formatBytes, formatDuration } from '../lib/format';
import type { Lesson, OfflineLessonPack } from '../types/mayelio';

type StepKey = 'video' | 'mindmap' | 'infographic' | 'flashcards' | 'quiz';

interface LessonPlayerModalProps {
  lesson: Lesson | null;
  offlinePack: OfflineLessonPack | null;
  mediaUrls?: Record<string, string>;
  isPreviewMode?: boolean;
  onClose: () => void;
  onCompleteStep: (lessonId: string, step: StepKey) => void;
  onSubmitQuiz: (lessonId: string, percent: number, weakTopics: string[]) => void;
  onDownloadOffline: (lesson: Lesson, mode: 'light' | 'full') => Promise<void>;
  onRemoveOffline: (lessonId: string) => Promise<void>;
}

export const LessonPlayerModal: React.FC<LessonPlayerModalProps> = ({
  lesson,
  offlinePack,
  mediaUrls,
  isPreviewMode = false,
  onClose,
  onCompleteStep,
  onSubmitQuiz,
  onDownloadOffline,
  onRemoveOffline,
}) => {
  const steps = useMemo(() => {
    if (!lesson) return [] as { key: StepKey; label: string; icon: React.ReactNode }[];
    const arr: { key: StepKey; label: string; icon: React.ReactNode }[] = [];
    if (lesson.videoAsset) {
      arr.push({ key: 'video', label: 'Vidéo', icon: <Video className="h-4 w-4" /> });
    }
    if (lesson.mindMapAsset || (lesson.mindMapBranches && lesson.mindMapBranches.length > 0)) {
      arr.push({ key: 'mindmap', label: 'Carte mentale', icon: <Brain className="h-4 w-4" /> });
    }
    if (lesson.infographicAsset || (lesson.infographicBlocks && lesson.infographicBlocks.length > 0)) {
      arr.push({ key: 'infographic', label: 'Infographie', icon: <FileText className="h-4 w-4" /> });
    }
    if (lesson.flashcards && lesson.flashcards.length > 0) {
      arr.push({ key: 'flashcards', label: 'Cartes', icon: <Layers className="h-4 w-4" /> });
    }
    if (lesson.quizQuestions && lesson.quizQuestions.length > 0) {
      arr.push({ key: 'quiz', label: 'Quiz', icon: <ListChecks className="h-4 w-4" /> });
    }
    return arr;
  }, [lesson]);

  const [stepIndex, setStepIndex] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [showDownloadChoices, setShowDownloadChoices] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const quizScore = useMemo(() => {
    if (!lesson || !quizSubmitted || !lesson.quizQuestions.length) return null;
    let correct = 0;
    const weakSet = new Set<string>();
    for (const q of lesson.quizQuestions) {
      if (quizAnswers[q.id] === q.correctIndex) {
        correct += 1;
      } else {
        weakSet.add(q.topicTag);
      }
    }
    const percent = Math.round((correct / lesson.quizQuestions.length) * 100);
    return { correct, total: lesson.quizQuestions.length, percent, weakTopics: Array.from(weakSet) };
  }, [lesson, quizSubmitted, quizAnswers]);

  if (!lesson) return null;

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];

  const resolveMediaUrl = (assetId?: string, fallbackUrl?: string) => {
    if (assetId && offlinePack?.mediaDataUrls?.[assetId]) {
      return offlinePack.mediaDataUrls[assetId];
    }
    if (assetId && mediaUrls?.[assetId]) {
      return mediaUrls[assetId];
    }
    if (fallbackUrl?.startsWith('local-idb:')) return '';
    return fallbackUrl || '';
  };

  const handleJumpToQuiz = () => {
    const qIdx = steps.findIndex((s) => s.key === 'quiz');
    if (qIdx >= 0) setStepIndex(qIdx);
  };

  const handleNextStep = () => {
    if (currentStep && !isPreviewMode) {
      onCompleteStep(lesson.id, currentStep.key);
    }
    if (safeIndex < steps.length - 1) {
      setStepIndex(safeIndex + 1);
    }
  };

  const handleDownload = async (mode: 'light' | 'full') => {
    setDownloading(true);
    try {
      await onDownloadOffline(lesson, mode);
      setShowDownloadChoices(false);
    } finally {
      setDownloading(false);
    }
  };

  const submitQuiz = () => {
    if (!lesson.quizQuestions.length) return;
    let correct = 0;
    const weakSet = new Set<string>();
    for (const q of lesson.quizQuestions) {
      if (quizAnswers[q.id] === q.correctIndex) {
        correct += 1;
      } else {
        weakSet.add(q.topicTag);
      }
    }
    const percent = Math.round((correct / lesson.quizQuestions.length) * 100);
    setQuizSubmitted(true);
    if (!isPreviewMode) {
      onCompleteStep(lesson.id, 'quiz');
      onSubmitQuiz(lesson.id, percent, Array.from(weakSet));
    }
  };

  const hasQuizStep = steps.some((s) => s.key === 'quiz');
  const lightBytes = lesson.lightSizeBytes || 25_000;
  const fullBytes = lesson.fullSizeBytes || lightBytes;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B1026] text-[#F7F3E8]">
      {/* Compact player header */}
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0E1330]/95 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/12 px-3.5 text-sm font-medium text-[#F7F3E8] hover:border-[#F5C451]/45 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4 text-[#F5C451]" />
          <span>{isPreviewMode ? 'Fermer l’aperçu' : 'Retour'}</span>
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-sm font-semibold sm:text-base">{lesson.title}</div>
          {isPreviewMode && (
            <div className="text-xs text-[#F5C451]">Mode aperçu administrateur</div>
          )}
        </div>

        {!isPreviewMode ? (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowDownloadChoices((v) => !v)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap ${
                offlinePack
                  ? 'border-[#2ECC8F]/45 bg-[#2ECC8F]/12 text-[#2ECC8F]'
                  : 'border-white/15 bg-white/5 text-[#F7F3E8] hover:border-[#F5C451]/50'
              }`}
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">{offlinePack ? 'Hors ligne prêt' : 'Télécharger'}</span>
            </button>

            {showDownloadChoices && (
              <div className="absolute right-0 top-12 z-30 w-72 rounded-2xl border border-[#F5C451]/30 bg-[#141A36] p-4 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">Enregistrer hors ligne</h4>
                  <button
                    type="button"
                    onClick={() => setShowDownloadChoices(false)}
                    className="p-1 text-[#BEB9AC] hover:text-[#F7F3E8]"
                    aria-label="Fermer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 space-y-2.5">
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => handleDownload('light')}
                    className="w-full rounded-xl border border-[#2ECC8F]/40 bg-[#2ECC8F]/10 p-3 text-left transition hover:bg-[#2ECC8F]/20 disabled:opacity-60"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-[#2ECC8F]">
                      <span>Pack léger (sans vidéo)</span>
                      <span className="font-mono tabular-nums">{formatBytes(lightBytes)}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#D6D1C5]">Carte mentale, infographie, cartes et quiz.</p>
                  </button>

                  {lesson.videoAsset && (
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={() => handleDownload('full')}
                      className="w-full rounded-xl border border-[#F5C451]/40 bg-[#F5C451]/10 p-3 text-left transition hover:bg-[#F5C451]/20 disabled:opacity-60"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#F5C451]">
                        <span>Pack complet (avec MP4)</span>
                        <span className="font-mono tabular-nums">{formatBytes(fullBytes)}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#D6D1C5]">Inclut la vidéo pour réviser sans data.</p>
                    </button>
                  )}

                  {offlinePack && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onRemoveOffline(lesson.id);
                        setShowDownloadChoices(false);
                      }}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F06464]/40 text-xs font-medium text-[#FFD1D1] hover:bg-[#F06464]/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Supprimer du téléphone ({formatBytes(offlinePack.sizeBytes)})</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="w-20" />
        )}
      </header>

      {/* Stepper bar */}
      <div className="border-b border-white/10 bg-[#111735] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition ${
                  idx === safeIndex
                    ? 'bg-[#F5C451] text-[#0B1026]'
                    : 'bg-white/5 text-[#D6D1C5] hover:bg-white/10'
                }`}
              >
                {s.icon}
                <span>{s.label}</span>
              </button>
            ))}
          </div>

          {hasQuizStep && currentStep?.key !== 'quiz' && (
            <button
              type="button"
              onClick={handleJumpToQuiz}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2ECC8F]/45 px-3 text-xs font-semibold text-[#2ECC8F] whitespace-nowrap shrink-0 hover:bg-[#2ECC8F]/10"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Je maîtrise déjà</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Lesson Content */}
      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {steps.length === 0 && (
            <div className="mayelio-card rounded-2xl p-8 text-center text-sm text-[#BEB9AC]">
              Cette leçon ne contient encore aucun support publié. Ajoutez un fichier ou des questions depuis l’espace administrateur.
            </div>
          )}

          {/* STEP: VIDEO */}
          {currentStep?.key === 'video' && lesson.videoAsset && (
            <section className="mayelio-card space-y-4 rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold">Vidéo de cours (6 min max)</h3>
                {lesson.videoDurationSec ? (
                  <span className="font-mono text-xs text-[#F5C451]">
                    {formatDuration(lesson.videoDurationSec)}
                  </span>
                ) : null}
              </div>
              <video
                controls
                playsInline
                preload="metadata"
                src={resolveMediaUrl(lesson.videoAsset.id, lesson.videoAsset.url)}
                className="aspect-video w-full rounded-xl bg-black"
              />
              <p className="text-xs text-[#BEB9AC]">
                Fichier : {lesson.videoAsset.fileName} · {formatBytes(lesson.videoAsset.sizeBytes)}
              </p>
            </section>
          )}

          {/* STEP: MIND MAP */}
          {currentStep?.key === 'mindmap' && (
            <section className="mayelio-card space-y-5 rounded-2xl p-5 sm:p-6">
              <h3 className="text-lg font-bold">Carte mentale</h3>

              {lesson.mindMapAsset && lesson.mindMapAsset.mimeType.startsWith('image/') && (
                <img
                  src={resolveMediaUrl(lesson.mindMapAsset.id, lesson.mindMapAsset.url)}
                  alt={`Carte mentale — ${lesson.title}`}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-xl border border-white/10"
                />
              )}

              {lesson.mindMapAsset && lesson.mindMapAsset.mimeType === 'application/pdf' && (
                <div className="space-y-3 rounded-xl border border-white/12 bg-[#0B1026] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium">{lesson.mindMapAsset.fileName}</span>
                    <a
                      href={resolveMediaUrl(lesson.mindMapAsset.id, lesson.mindMapAsset.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F5C451] px-3.5 text-xs font-semibold text-[#0B1026]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Ouvrir le PDF</span>
                    </a>
                  </div>
                </div>
              )}

              {lesson.mindMapBranches && lesson.mindMapBranches.length > 0 && (
                <div className="space-y-4">
                  <div className="mx-auto max-w-xs rounded-xl border border-[#F5C451]/55 bg-[#F5C451]/12 px-4 py-3 text-center font-display text-base font-bold text-[#F5C451]">
                    {lesson.mindMapCenter || lesson.title}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {lesson.mindMapBranches.map((branch, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/10 bg-[#0B1026]/75 p-4"
                      >
                        <h4 className="text-sm font-semibold text-[#2ECC8F]">
                          {idx + 1}. {branch.title}
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#E3DED2]">
                          {branch.points.map((pt, pIdx) => (
                            <li key={pIdx}>• {pt}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* STEP: INFOGRAPHIC */}
          {currentStep?.key === 'infographic' && (
            <section className="mayelio-card space-y-5 rounded-2xl p-5 sm:p-6">
              <h3 className="text-lg font-bold">
                {lesson.infographicTitle || 'Infographie de synthèse'}
              </h3>

              {lesson.infographicAsset && lesson.infographicAsset.mimeType.startsWith('image/') && (
                <img
                  src={resolveMediaUrl(lesson.infographicAsset.id, lesson.infographicAsset.url)}
                  alt={`Infographie — ${lesson.title}`}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-xl border border-white/10"
                />
              )}

              {lesson.infographicAsset && lesson.infographicAsset.mimeType === 'application/pdf' && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0B1026] p-4">
                  <span className="text-sm font-medium">{lesson.infographicAsset.fileName}</span>
                  <a
                    href={resolveMediaUrl(lesson.infographicAsset.id, lesson.infographicAsset.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#F5C451] px-3.5 text-xs font-semibold text-[#0B1026]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ouvrir le PDF</span>
                  </a>
                </div>
              )}

              {lesson.infographicBlocks && lesson.infographicBlocks.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {lesson.infographicBlocks.map((b, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#F5C451]/25 bg-[#0B1026]/80 p-4"
                    >
                      <div className="text-xs font-medium text-[#BEB9AC]">{b.label}</div>
                      <div className="mt-1 font-mono text-lg font-bold text-[#F5C451]">{b.value}</div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#E3DED2]">{b.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* STEP: FLASHCARDS */}
          {currentStep?.key === 'flashcards' && lesson.flashcards.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">Cartes de révision</h3>
                <span className="font-mono text-xs tabular-nums text-[#BEB9AC]">
                  {cardIndex + 1} / {lesson.flashcards.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setCardFlipped((f) => !f)}
                className="flashcard-stage block w-full text-left"
              >
                <div className={`flashcard-inner relative h-56 w-full sm:h-64 ${cardFlipped ? 'is-flipped' : ''}`}>
                  <div className="flashcard-face mayelio-card absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-[#F5C451]/35 p-6 text-center">
                    <span className="text-xs font-medium text-[#F5C451]">Question · Touchez pour retourner</span>
                    <p className="mt-4 text-lg font-semibold leading-snug sm:text-xl">
                      {lesson.flashcards[cardIndex]?.front}
                    </p>
                  </div>
                  <div className="flashcard-face flashcard-back absolute inset-0 flex flex-col items-center justify-center rounded-2xl border border-[#2ECC8F]/50 bg-[#112A2B] p-6 text-center">
                    <span className="text-xs font-medium text-[#2ECC8F]">Réponse</span>
                    <p className="mt-4 text-base font-medium leading-relaxed text-[#F7F3E8] sm:text-lg">
                      {lesson.flashcards[cardIndex]?.back}
                    </p>
                  </div>
                </div>
              </button>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={cardIndex === 0}
                  onClick={() => {
                    setCardFlipped(false);
                    setCardIndex((i) => Math.max(0, i - 1));
                  }}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-medium disabled:opacity-40"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Précédente</span>
                </button>
                <button
                  type="button"
                  disabled={cardIndex >= lesson.flashcards.length - 1}
                  onClick={() => {
                    setCardFlipped(false);
                    setCardIndex((i) => Math.min(lesson.flashcards.length - 1, i + 1));
                  }}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#F5C451]/45 bg-[#F5C451]/10 px-4 text-sm font-medium text-[#F5C451] disabled:opacity-40"
                >
                  <span>Suivante</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>
          )}

          {/* STEP: QUIZ */}
          {currentStep?.key === 'quiz' && lesson.quizQuestions.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold">Quiz corrigé</h3>
                <span className="text-xs text-[#BEB9AC]">70 % requis pour valider la leçon</span>
              </div>

              {quizScore && (
                <div
                  className={`rounded-2xl border p-5 ${
                    quizScore.percent >= 70
                      ? 'border-[#2ECC8F]/50 bg-[#2ECC8F]/12'
                      : 'border-[#F5C451]/50 bg-[#F5C451]/12'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-base font-bold">
                        {quizScore.percent >= 70 ? (
                          <>
                            <CheckCircle2 className="h-5 w-5 text-[#2ECC8F]" />
                            <span className="text-[#2ECC8F]">Leçon validée !</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-5 w-5 text-[#F5C451]" />
                            <span className="text-[#F5C451]">À consolider avant de valider</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-[#E3DED2]">
                        Score : <strong className="font-mono">{quizScore.percent} %</strong> ({quizScore.correct}/
                        {quizScore.total} bonnes réponses)
                        {quizScore.weakTopics.length > 0
                          ? ` · À revoir : ${quizScore.weakTopics.join(', ')}`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setQuizSubmitted(false);
                        setQuizAnswers({});
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 px-3.5 text-xs font-medium text-[#F7F3E8]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Refaire</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {lesson.quizQuestions.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  return (
                    <div key={q.id} className="mayelio-card rounded-2xl p-5">
                      <div className="text-xs text-[#BEB9AC]">
                        Question {qIdx + 1} · {q.topicTag}
                      </div>
                      <p className="mt-1.5 text-base font-semibold leading-snug">{q.question}</p>
                      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isCorrectOpt = optIdx === q.correctIndex;
                          let cls = 'border-white/12 bg-[#0B1026] text-[#F7F3E8] hover:border-[#F5C451]/45';
                          if (quizSubmitted) {
                            if (isCorrectOpt) cls = 'border-[#2ECC8F] bg-[#2ECC8F]/16 text-[#2ECC8F]';
                            else if (isSelected && !isCorrectOpt) cls = 'border-[#F06464] bg-[#F06464]/16 text-[#FFD1D1]';
                          } else if (isSelected) {
                            cls = 'border-[#F5C451] bg-[#F5C451]/16 text-[#F5C451]';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={quizSubmitted}
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                              className={`min-h-[48px] rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && q.explanation && (
                        <p className="mt-3 text-xs leading-relaxed text-[#D6D1C5]">
                          <strong>Explication :</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {!quizSubmitted && (
                <button
                  type="button"
                  disabled={Object.keys(quizAnswers).length < lesson.quizQuestions.length}
                  onClick={submitQuiz}
                  className="min-h-[52px] w-full rounded-xl bg-[#F5C451] px-5 py-3 text-sm font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] disabled:opacity-45"
                >
                  Corriger mon quiz ({Object.keys(quizAnswers).length}/{lesson.quizQuestions.length})
                </button>
              )}
            </section>
          )}
        </div>
      </main>

      {/* Bottom Step Navigation */}
      {steps.length > 0 && (
        <footer className="pb-safe border-t border-white/10 bg-[#0E1330]/95 px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-medium disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Étape précédente</span>
            </button>

            {safeIndex < steps.length - 1 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E]"
              >
                <span>Continuer</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#2ECC8F] px-5 text-sm font-semibold text-[#0B1026]"
              >
                <span>Terminer</span>
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  );
};
