import { Award, BookOpen, Flame, TrendingUp } from 'lucide-react';
import React from 'react';
import { formatDateFr } from '../lib/format';
import type {
  Chapter,
  ChapterExamResult,
  LessonProgress,
  PublicLessonSummary,
  StudentProfile,
  Subject,
} from '../types/mayelio';

interface ProgressViewProps {
  student: StudentProfile | null;
  subjects: Subject[];
  chapters: Chapter[];
  lessons: PublicLessonSummary[];
  progress: LessonProgress[];
  chapterExams: ChapterExamResult[];
  onOpenAuth: () => void;
  onStartChapterExam: (chapter: Chapter) => void;
  onOpenLessonById: (lessonId: string) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  student,
  subjects,
  chapters,
  lessons,
  progress,
  chapterExams,
  onOpenAuth,
  onStartChapterExam,
  onOpenLessonById,
}) => {
  if (!student) {
    return (
      <div className="mayelio-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <TrendingUp className="mx-auto h-10 w-10 text-[#F5C451]" />
        <h2 className="mt-4 text-xl font-bold">Suivez votre progression BEPC</h2>
        <p className="mt-2 text-sm text-[#C9C5BA]">
          Créez ou ouvrez votre compte élève pour enregistrer vos leçons validées, votre série de jours et vos notes
          sur 20.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-6 min-h-[48px] w-full rounded-xl bg-[#F5C451] px-5 text-sm font-semibold text-[#0B1026]"
        >
          Se connecter ou créer un compte
        </button>
      </div>
    );
  }

  const validatedLessons = progress.filter((p) => p.validated).length;
  const quizScores = progress.map((p) => p.bestQuizPercent).filter((x): x is number => typeof x === 'number');
  const avgQuiz = quizScores.length ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length) : null;
  const avgExam20 = chapterExams.length
    ? (chapterExams.reduce((a, b) => a + b.scoreOn20, 0) / chapterExams.length).toFixed(1).replace('.', ',')
    : '—';

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Vos progrès</h2>
        <p className="mt-1 text-sm text-[#BEB9AC]">
          Progression par leçon et par matière, série quotidienne et évaluations de fin de chapitre.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="mayelio-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#BEB9AC]">
            <Flame className="h-4 w-4 text-[#F5C451]" />
            <span>Série de jours</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F5C451]">
            {student.streakDays} j
          </div>
        </div>
        <div className="mayelio-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#BEB9AC]">
            <BookOpen className="h-4 w-4 text-[#2ECC8F]" />
            <span>Leçons validées</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2ECC8F]">
            {validatedLessons}/{lessons.length}
          </div>
        </div>
        <div className="mayelio-card rounded-2xl p-5">
          <div className="text-xs text-[#BEB9AC]">Moyenne quiz</div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums">
            {avgQuiz !== null ? `${avgQuiz} %` : '—'}
          </div>
        </div>
        <div className="mayelio-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#BEB9AC]">
            <Award className="h-4 w-4 text-[#F5C451]" />
            <span>Moyenne /20</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#F5C451]">
            {avgExam20}
          </div>
        </div>
      </div>

      {/* Progress by Subject */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold">Progression par matière</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {subjects.map((subj) => {
            const subjLessons = lessons.filter((l) => l.subjectId === subj.id);
            const done = subjLessons.filter((l) => progress.some((p) => p.lessonId === l.id && p.validated)).length;
            const pct = subjLessons.length ? Math.round((done / subjLessons.length) * 100) : 0;
            const firstChapter = chapters.find((c) => c.subjectId === subj.id);

            return (
              <div key={subj.id} className="mayelio-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-base font-semibold">{subj.name}</h4>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#2ECC8F]">
                    {pct} %
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[#2ECC8F]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#BEB9AC]">
                  <span className="font-mono tabular-nums">
                    {done}/{subjLessons.length} leçons validées
                  </span>
                  {firstChapter && (
                    <button
                      type="button"
                      onClick={() => onStartChapterExam(firstChapter)}
                      className="font-medium text-[#F5C451] hover:underline"
                    >
                      Passer l’évaluation /20
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Chapter Exam History */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold">Évaluations de fin de chapitre</h3>
        {chapterExams.length === 0 ? (
          <div className="mayelio-card rounded-2xl p-6 text-sm text-[#BEB9AC]">
            Aucune évaluation terminée pour le moment. Ouvrez une matière puis lancez une évaluation /20.
          </div>
        ) : (
          <div className="space-y-3">
            {chapterExams.map((ex) => {
              const ch = chapters.find((c) => c.id === ex.chapterId);
              const subj = subjects.find((s) => s.id === ex.subjectId);
              return (
                <div key={ex.id} className="mayelio-card rounded-2xl p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#BEB9AC]">
                        {subj?.name || 'Matière'} · {formatDateFr(ex.takenAt)}
                      </div>
                      <h4 className="mt-1 text-base font-semibold">{ch?.title || 'Chapitre'}</h4>
                    </div>
                    <div className="font-mono text-xl font-bold tabular-nums text-[#F5C451]">
                      {ex.scoreOn20.toFixed(1).replace('.', ',')} / 20
                    </div>
                  </div>

                  {ex.weakTopics.length > 0 && (
                    <p className="mt-3 text-xs text-[#D6D1C5]">
                      <strong className="text-[#F5C451]">Points faibles :</strong> {ex.weakTopics.join(', ')}
                    </p>
                  )}

                  {ex.lessonsToReview.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {ex.lessonsToReview.map((l) => (
                        <button
                          key={l.lessonId}
                          type="button"
                          onClick={() => onOpenLessonById(l.lessonId)}
                          className="min-h-[36px] rounded-lg border border-white/15 bg-[#0B1026] px-3 text-xs text-[#F7F3E8] hover:border-[#F5C451]/50"
                        >
                          Revoir : {l.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
