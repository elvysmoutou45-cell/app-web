import { AlertTriangle, Award, CheckCircle2, X } from 'lucide-react';
import React, { useState } from 'react';
import type { Chapter, ChapterExamResult } from '../types/mayelio';

export interface ChapterExamQuestion {
  id: string;
  lessonId: string;
  lessonTitle: string;
  question: string;
  options: string[];
  topicTag: string;
}

interface ChapterExamModalProps {
  open: boolean;
  chapter: Chapter | null;
  questions: ChapterExamQuestion[];
  lockedLessonsCount: number;
  submitting: boolean;
  result: ChapterExamResult | null;
  onSubmit: (chapterId: string, answers: Record<string, number>) => void;
  onOpenLessonById: (lessonId: string) => void;
  onClose: () => void;
}

export const ChapterExamModal: React.FC<ChapterExamModalProps> = ({
  open,
  chapter,
  questions,
  lockedLessonsCount,
  submitting,
  result,
  onSubmit,
  onOpenLessonById,
  onClose,
}) => {
  const [answers, setAnswers] = useState<Record<string, number>>({});

  if (!open || !chapter) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B1026] text-[#F7F3E8]">
      <header className="flex items-center justify-between gap-4 border-b border-white/10 bg-[#0E1330] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <Award className="h-5 w-5 shrink-0 text-[#F5C451]" />
          <div className="truncate text-sm font-semibold sm:text-base">
            Évaluation — {chapter.title}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setAnswers({});
            onClose();
          }}
          aria-label="Fermer"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#BEB9AC] hover:bg-white/5 hover:text-[#F7F3E8]"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {lockedLessonsCount > 0 && !result && (
            <div className="rounded-xl border border-[#F5C451]/30 bg-[#F5C451]/10 px-4 py-3 text-xs text-[#F9DC8E]">
              Cette évaluation porte sur vos leçons accessibles. {lockedLessonsCount} leçon
              {lockedLessonsCount > 1 ? 's' : ''} PRO PREMIUM sera ajoutée une fois votre abonnement validé.
            </div>
          )}

          {result ? (
            <section className="mayelio-card space-y-6 rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[#BEB9AC]">Note de fin de chapitre</div>
                  <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-[#F5C451]">
                    {result.scoreOn20.toFixed(1).replace('.', ',')} / 20
                  </div>
                  <p className="mt-1 text-sm text-[#D6D1C5]">
                    {result.correctCount} bonne{result.correctCount > 1 ? 's' : ''} réponse
                    {result.correctCount > 1 ? 's' : ''} sur {result.totalQuestions}
                  </p>
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2ECC8F]/15 text-[#2ECC8F]">
                  {result.scoreOn20 >= 14 ? (
                    <CheckCircle2 className="h-8 w-8" />
                  ) : (
                    <AlertTriangle className="h-8 w-8 text-[#F5C451]" />
                  )}
                </div>
              </div>

              {result.weakTopics.length > 0 ? (
                <div className="space-y-2 border-t border-white/10 pt-4">
                  <h4 className="text-sm font-semibold text-[#F5C451]">Points faibles détectés</h4>
                  <p className="text-sm text-[#E3DED2]">{result.weakTopics.join(' · ')}</p>
                </div>
              ) : (
                <div className="border-t border-white/10 pt-4 text-sm text-[#2ECC8F]">
                  Aucun point faible détecté sur ce chapitre. Excellent travail de révision.
                </div>
              )}

              {result.lessonsToReview.length > 0 && (
                <div className="space-y-2.5 border-t border-white/10 pt-4">
                  <h4 className="text-sm font-semibold">Leçons à revoir</h4>
                  <div className="space-y-2">
                    {result.lessonsToReview.map((item) => (
                      <button
                        key={item.lessonId}
                        type="button"
                        onClick={() => {
                          setAnswers({});
                          onOpenLessonById(item.lessonId);
                        }}
                        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0B1026] px-4 py-3 text-left transition hover:border-[#F5C451]/45"
                      >
                        <div>
                          <div className="text-sm font-semibold">{item.title}</div>
                          <div className="text-xs text-[#BEB9AC]">{item.reason}</div>
                        </div>
                        <span className="text-xs font-medium text-[#F5C451] whitespace-nowrap">Revoir</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  onClose();
                }}
                className="min-h-[48px] w-full rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026]"
              >
                Fermer le bilan
              </button>
            </section>
          ) : questions.length === 0 ? (
            <div className="mayelio-card rounded-2xl p-6 text-sm text-[#BEB9AC]">
              Aucune question de quiz n’est disponible dans ce chapitre pour le moment.
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {questions.map((q, idx) => (
                  <div key={q.id} className="mayelio-card rounded-2xl p-5">
                    <div className="text-xs text-[#BEB9AC]">
                      Question {idx + 1} / {questions.length} · {q.lessonTitle}
                    </div>
                    <p className="mt-1.5 text-base font-semibold">{q.question}</p>
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const selected = answers[q.id] === optIdx;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`min-h-[48px] rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                              selected
                                ? 'border-[#F5C451] bg-[#F5C451]/16 text-[#F5C451]'
                                : 'border-white/12 bg-[#0B1026] text-[#F7F3E8] hover:border-[#F5C451]/45'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={submitting || Object.keys(answers).length < questions.length}
                onClick={() => onSubmit(chapter.id, answers)}
                className="min-h-[52px] w-full rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026] disabled:opacity-45"
              >
                {submitting
                  ? 'Calcul de votre note…'
                  : `Valider l’évaluation (${Object.keys(answers).length}/${questions.length})`}
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
