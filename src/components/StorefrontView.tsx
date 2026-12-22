import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronRight,
  Download,
  PlayCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { APP_IMAGES } from '../lib/assets';
import { formatBytes, formatDuration } from '../lib/format';
import type {
  Chapter,
  LessonProgress,
  OfflineLessonPack,
  PublicLessonSummary,
  StudentProfile,
  Subject,
} from '../types/mayelio';
import { PremiumLessonCard } from './PremiumLessonCard';

interface StorefrontViewProps {
  subjects: Subject[];
  chapters: Chapter[];
  lessons: PublicLessonSummary[];
  progress: LessonProgress[];
  student: StudentProfile | null;
  offlinePacks: OfflineLessonPack[];
  onOpenLesson: (lesson: PublicLessonSummary) => void;
  onUnlockPremium: (lesson: PublicLessonSummary) => void;
  onStartChapterExam: (chapter: Chapter) => void;
  onOpenAuth: () => void;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  subjects,
  chapters,
  lessons,
  progress,
  student,
  offlinePacks,
  onOpenLesson,
  onUnlockPremium,
  onStartChapterExam,
  onOpenAuth,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const progressMap = useMemo(() => {
    const map = new Map<string, LessonProgress>();
    for (const p of progress) map.set(p.lessonId, p);
    return map;
  }, [progress]);

  const offlineMap = useMemo(() => {
    const map = new Map<string, OfflineLessonPack>();
    for (const pack of offlinePacks) map.set(pack.lesson.id, pack);
    return map;
  }, [offlinePacks]);

  const resumeLesson = useMemo(() => {
    if (student?.lastLessonId) {
      const found = lessons.find((l) => l.id === student.lastLessonId);
      if (found && !found.isLockedForUser) return found;
    }
    const firstUnlocked = lessons.find((l) => l.isFree);
    return firstUnlocked || null;
  }, [student?.lastLessonId, lessons]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return lessons.filter((l) => {
      const subj = subjects.find((s) => s.id === l.subjectId);
      const ch = chapters.find((c) => c.id === l.chapterId);
      return (
        l.title.toLowerCase().includes(trimmedQuery) ||
        l.summary.toLowerCase().includes(trimmedQuery) ||
        (subj?.name.toLowerCase().includes(trimmedQuery) ?? false) ||
        (ch?.title.toLowerCase().includes(trimmedQuery) ?? false)
      );
    });
  }, [trimmedQuery, lessons, subjects, chapters]);

  const selectedSubject = selectedSubjectId
    ? subjects.find((s) => s.id === selectedSubjectId) || null
    : null;

  const subjectChapters = useMemo(() => {
    if (!selectedSubject) return [];
    return chapters
      .filter((c) => c.subjectId === selectedSubject.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [selectedSubject, chapters]);

  // Subject drill-down view (Matière -> Chapitre -> Leçon)
  if (selectedSubject) {
    const subjectLessons = lessons.filter((l) => l.subjectId === selectedSubject.id);
    const validatedCount = subjectLessons.filter((l) => progressMap.get(l.id)?.validated).length;
    const pct = subjectLessons.length ? Math.round((validatedCount / subjectLessons.length) * 100) : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedSubjectId(null)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/12 bg-[#141A36] px-4 py-2 text-sm font-medium text-[#F7F3E8] transition hover:border-[#F5C451]/45"
          >
            <ArrowLeft className="h-4 w-4 text-[#F5C451]" />
            <span>Toutes les matières</span>
          </button>
          <div className="text-sm text-[#BEB9AC]">
            <span className="font-mono font-semibold tabular-nums text-[#2ECC8F]">{pct} %</span> validé
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">
              {validatedCount}/{subjectLessons.length}
            </span>{' '}
            leçons
          </div>
        </div>

        <section className="relative overflow-hidden rounded-2xl border border-white/12">
          <div className="absolute inset-0">
            <img
              src={selectedSubject.coverImage}
              alt={selectedSubject.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B1026]/95 via-[#0B1026]/80 to-[#1D1440]/70" />
          </div>
          <div className="relative p-6 sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{selectedSubject.name}</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#D8D3C6]">
              {selectedSubject.shortDesc}
            </p>
            <div className="mt-4 h-2 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#2ECC8F] transition-transform duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </section>

        {subjectChapters.map((chapter) => {
          const chLessons = lessons
            .filter((l) => l.chapterId === chapter.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);

          return (
            <section key={chapter.id} className="space-y-3">
              <div className="flex flex-col justify-between gap-3 border-b border-white/10 pb-3 sm:flex-row sm:items-end">
                <div>
                  <h3 className="text-lg font-bold text-[#F7F3E8]">{chapter.title}</h3>
                  {chapter.summary && (
                    <p className="mt-1 text-sm text-[#BEB9AC]">{chapter.summary}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onStartChapterExam(chapter)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#F5C451]/45 bg-[#F5C451]/10 px-4 py-2 text-xs font-semibold text-[#F5C451] transition hover:bg-[#F5C451]/20 whitespace-nowrap shrink-0"
                >
                  <Award className="h-4 w-4" />
                  <span>Évaluation de chapitre (/20)</span>
                </button>
              </div>

              {chLessons.length === 0 ? (
                <p className="py-4 text-sm text-[#BEB9AC]">Aucune leçon publiée dans ce chapitre pour l’instant.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {chLessons.map((lesson) => {
                    if (lesson.isLockedForUser) {
                      return (
                        <PremiumLessonCard
                          key={lesson.id}
                          lesson={lesson}
                          onUnlockRequest={onUnlockPremium}
                        />
                      );
                    }
                    const prog = progressMap.get(lesson.id);
                    const offlinePack = offlineMap.get(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => onOpenLesson(lesson)}
                        className="mayelio-card group flex h-full w-full flex-col justify-between rounded-2xl p-5 text-left transition hover:border-[#2ECC8F]/55 active:scale-[0.985]"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium">
                            {lesson.isFree ? (
                              <span className="text-[#2ECC8F]">Gratuite</span>
                            ) : (
                              <span className="text-[#F5C451]">PRO PREMIUM débloqué</span>
                            )}
                            {prog?.validated && (
                              <>
                                <span aria-hidden="true" className="text-[#BEB9AC]">·</span>
                                <span className="inline-flex items-center gap-1 text-[#2ECC8F]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Validée ({prog.bestQuizPercent ?? 100} %)
                                </span>
                              </>
                            )}
                            {offlinePack && (
                              <>
                                <span aria-hidden="true" className="text-[#BEB9AC]">·</span>
                                <span className="inline-flex items-center gap-1 text-[#D6D1C5]">
                                  <Download className="h-3 w-3" />
                                  Hors ligne ({formatBytes(offlinePack.sizeBytes)})
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="mt-2 text-base font-semibold leading-snug text-[#F7F3E8] group-hover:text-[#F5C451]">
                            {lesson.title}
                          </h4>
                          <p className="mt-1.5 line-clamp-2 text-sm text-[#C9C5BA]">{lesson.summary}</p>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-2 text-xs text-[#BEB9AC]">
                          <span>
                            {lesson.estimatedMinutes} min
                            {lesson.hasVideo && lesson.videoDurationSec > 0
                              ? ` · Vidéo ${formatDuration(lesson.videoDurationSec)}`
                              : ''}
                            {lesson.quizCount > 0 ? ` · ${lesson.quizCount} questions` : ''}
                          </span>
                          <ChevronRight className="h-4 w-4 text-[#F5C451] transition group-hover:translate-x-0.5" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  // Main Storefront Home
  return (
    <div className="space-y-8">
      {/* Editorial Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-white/12">
        <div className="absolute inset-0">
          <img
            src={APP_IMAGES.hero}
            alt="Bureau d’étude nocturne Mayélio"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1026]/95 via-[#0B1026]/82 to-[#1D1440]/55" />
        </div>

        <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-12 lg:items-center lg:p-10">
          <div className="lg:col-span-8">
            <p className="text-xs font-medium tracking-wide text-[#F5C451]">
              BEPC · Classe de 3e · Congo-Brazzaville
            </p>
            <h1 className="mt-2.5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {student
                ? `Bon retour, ${student.fullName.split(' ')[0]}`
                : 'Révisez le BEPC avec clarté, même sans réseau'}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#E3DED2] sm:text-base">
              Deux leçons gratuites par matière, fiches synthétiques, cartes de révision, quiz corrigés à 70 % et
              évaluation de fin de chapitre notée sur 20.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              {resumeLesson && (
                <button
                  type="button"
                  onClick={() => onOpenLesson(resumeLesson)}
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-[#F5C451] px-5 py-3 text-sm font-semibold text-[#0B1026] transition hover:bg-[#F9DC8E] active:scale-[0.98]"
                >
                  <PlayCircle className="h-4.5 w-4.5 shrink-0" />
                  <span>{student?.lastLessonId ? 'Reprendre' : 'Commencer'} : {resumeLesson.title.slice(0, 26)}{resumeLesson.title.length > 26 ? '…' : ''}</span>
                </button>
              )}

              {!student && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#F7F3E8]/30 bg-white/5 px-5 py-3 text-sm font-medium text-[#F7F3E8] transition hover:border-[#F5C451] hover:text-[#F5C451]"
                >
                  <span>Créer mon compte élève</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {student && (
            <div className="rounded-xl border border-white/12 bg-[#0B1026]/75 p-5 backdrop-blur-sm lg:col-span-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-[#BEB9AC]">Série actuelle</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F5C451]">
                    {student.streakDays} j
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#BEB9AC]">Leçons validées</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2ECC8F]">
                    {progress.filter((p) => p.validated).length}
                  </div>
                </div>
              </div>
              <div className="mt-4 border-t border-white/10 pt-3 text-xs text-[#D6D1C5]">
                Statut :{' '}
                {student.premiumStatus === 'active' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#F5C451]">
                    <Sparkles className="h-3.5 w-3.5" />
                    PRO PREMIUM actif
                  </span>
                ) : (
                  <span className="text-[#2ECC8F]">Accès gratuit (2 leçons / matière)</span>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Search bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#BEB9AC]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher une matière, un chapitre ou une leçon (ex. Thalès, loi d’Ohm)…"
          className="min-h-[52px] w-full rounded-2xl border border-white/12 bg-[#141A36] pl-12 pr-4 text-sm text-[#F7F3E8] placeholder-[#8C87A1] focus:border-[#F5C451] focus:outline-none"
        />
      </div>

      {/* Search Results */}
      {trimmedQuery && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">
              Résultats pour « {searchQuery} » ({searchResults.length})
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-medium text-[#F5C451] hover:underline"
            >
              Effacer
            </button>
          </div>

          {searchResults.length === 0 ? (
            <div className="mayelio-card rounded-2xl p-6 text-sm text-[#BEB9AC]">
              Aucune leçon ne correspond à votre recherche. Essayez un mot-clé plus simple.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {searchResults.map((lesson) => {
                if (lesson.isLockedForUser) {
                  return (
                    <PremiumLessonCard
                      key={lesson.id}
                      lesson={lesson}
                      onUnlockRequest={onUnlockPremium}
                    />
                  );
                }
                const subj = subjects.find((s) => s.id === lesson.subjectId);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => onOpenLesson(lesson)}
                    className="mayelio-card rounded-2xl p-5 text-left transition hover:border-[#2ECC8F]/55"
                  >
                    <div className="text-xs text-[#2ECC8F]">
                      {subj?.name || 'Matière'}
                      <span aria-hidden="true"> · </span>
                      {lesson.isFree ? 'Gratuite' : 'PRO PREMIUM'}
                    </div>
                    <h4 className="mt-1.5 text-base font-semibold text-[#F7F3E8]">{lesson.title}</h4>
                    <p className="mt-1 text-sm text-[#BEB9AC]">{lesson.summary}</p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Vitrines des matières */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Vitrines des matières</h2>
            <p className="mt-1 text-sm text-[#BEB9AC]">
              Choisissez une matière pour parcourir ses chapitres, leçons gratuites et contenus PRO PREMIUM.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject) => {
            const subjLessons = lessons.filter((l) => l.subjectId === subject.id);
            const freeCount = subjLessons.filter((l) => l.isFree).length;
            const premiumCount = subjLessons.length - freeCount;
            const doneCount = subjLessons.filter((l) => progressMap.get(l.id)?.validated).length;
            const pct = subjLessons.length ? Math.round((doneCount / subjLessons.length) * 100) : 0;

            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => setSelectedSubjectId(subject.id)}
                className="mayelio-card group flex h-full flex-col overflow-hidden rounded-2xl text-left transition hover:border-[#F5C451]/45 active:scale-[0.985]"
              >
                <div className="relative h-36 w-full overflow-hidden bg-[#1D1440]">
                  <img
                    src={subject.coverImage}
                    alt={subject.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141A36] via-[#141A36]/25 to-transparent" />
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="text-lg font-bold text-[#F7F3E8] group-hover:text-[#F5C451]">
                      {subject.name}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm text-[#C9C5BA]">{subject.shortDesc}</p>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-[#BEB9AC]">
                      <span>
                        {freeCount} gratuite{freeCount > 1 ? 's' : ''}
                        {premiumCount > 0 ? ` · ${premiumCount} premium` : ''}
                      </span>
                      <span className="font-mono tabular-nums text-[#2ECC8F]">{pct} %</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#2ECC8F]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
