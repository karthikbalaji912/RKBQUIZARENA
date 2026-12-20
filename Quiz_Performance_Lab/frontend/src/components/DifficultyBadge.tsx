import React from 'react';
import type { Difficulty, QuizDifficulty, QuizMode } from '../types/quiz';

const DIFFICULTY_STYLES: Record<QuizDifficulty, string> = {
  easy: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
  medium: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-300',
  hard: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
  expert: 'border-purple-400/40 bg-purple-500/20 text-purple-200',
  impossible:
    'border-rose-400/60 bg-gradient-to-r from-rose-600/30 via-fuchsia-600/30 to-purple-600/30 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.35)]',
  mixed: 'border-slate-400/30 bg-slate-500/15 text-slate-200',
};

export const DifficultyBadge: React.FC<{ difficulty: Difficulty | QuizDifficulty }> = ({ difficulty }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
      DIFFICULTY_STYLES[difficulty] || DIFFICULTY_STYLES.medium
    }`}
  >
    {difficulty === 'impossible' ? '⚡ IMPOSSIBLE' : difficulty}
  </span>
);

const MODE_LABELS: Record<QuizMode | 'global', string> = {
  practice: 'Practice',
  timed: 'Timed Challenge',
  survival: 'Survival',
  impossible: 'Impossible Mode',
  subject_challenge: 'Subject Challenge',
  chapter_challenge: 'Chapter Challenge',
  global: 'Global',
};

export const ModeBadge: React.FC<{ mode: QuizMode | 'global' }> = ({ mode }) => (
  <span className="inline-flex items-center rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-medium text-cyan-200">
    {MODE_LABELS[mode] || mode}
  </span>
);
