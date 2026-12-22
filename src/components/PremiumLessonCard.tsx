import { Lock } from 'lucide-react';
import React, { useState } from 'react';
import { formatDuration } from '../lib/format';
import type { PublicLessonSummary } from '../types/mayelio';

interface PremiumLessonCardProps {
  lesson: PublicLessonSummary;
  onUnlockRequest: (lesson: PublicLessonSummary) => void;
}

export const PremiumLessonCard: React.FC<PremiumLessonCardProps> = ({
  lesson,
  onUnlockRequest,
}) => {
  const [cracking, setCracking] = useState(false);

  const handleTap = () => {
    if (cracking) return;
    setCracking(true);
    // Golden crack plays cleanly under 1s (620ms) then navigates to pricing
    window.setTimeout(() => {
      setCracking(false);
      onUnlockRequest(lesson);
    }, 620);
  };

  return (
    <button
      type="button"
      onClick={handleTap}
      className={`mayelio-glass group relative w-full overflow-hidden rounded-2xl p-5 text-left transition active:scale-[0.985] ${
        cracking ? 'animate-crack-card' : 'hover:border-[#F5C451]/55'
      }`}
    >
      {/* Golden fracture SVG overlay (< 700ms) */}
      {cracking && (
        <div
          aria-hidden="true"
          className="animate-crack-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#F5C451]/12"
        >
          <svg
            viewBox="0 0 360 140"
            className="h-full w-full"
            preserveAspectRatio="none"
          >
            <path
              d="M178 0 L164 38 L192 66 L152 108 L168 140"
              fill="none"
              stroke="#F5C451"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M164 38 L112 52 L72 44"
              fill="none"
              stroke="#F9DC8E"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M192 66 L248 56 L296 76"
              fill="none"
              stroke="#F9DC8E"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M152 108 L106 124"
              fill="none"
              stroke="#F5C451"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M172 90 L226 112 L254 140"
              fill="none"
              stroke="#F5C451"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#F5C451]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>PRO PREMIUM</span>
          </div>
          <h4 className="mt-2 text-base font-semibold leading-snug text-[#F7F3E8]">
            {lesson.title}
          </h4>
          <p className="mt-1.5 line-clamp-2 text-sm text-[#C9C5BA]">{lesson.summary}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#BEB9AC]">
            <span className="font-mono tabular-nums">{lesson.estimatedMinutes} min</span>
            {lesson.hasVideo && (
              <>
                <span aria-hidden="true">·</span>
                <span>Vidéo {lesson.videoDurationSec ? formatDuration(lesson.videoDurationSec) : ''}</span>
              </>
            )}
            {lesson.flashcardsCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{lesson.flashcardsCount} cartes</span>
              </>
            )}
            {lesson.quizCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{lesson.quizCount} questions</span>
              </>
            )}
          </div>
        </div>
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F5C451]/35 bg-[#F5C451]/10 text-[#F5C451] transition group-hover:bg-[#F5C451]/18">
          <Lock className="h-5 w-5" />
        </div>
      </div>
    </button>
  );
};
