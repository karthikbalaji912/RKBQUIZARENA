import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, Compass, Filter, Flame, Play, Search, Sliders, Sparkles } from 'lucide-react';
import { fetchCategories, fetchChapters, fetchQuizzes, fetchSubjects } from '../services/api';
import type { Category, Chapter, Quiz, QuizDifficulty, QuizMode, Subject } from '../types/quiz';
import { DifficultyBadge, ModeBadge } from '../components/DifficultyBadge';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

export const DiscoverPage: React.FC = () => {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [diffFilter, setDiffFilter] = useState<QuizDifficulty | 'all'>('all');

  // Custom Arena Launcher state
  const [customMode, setCustomMode] = useState<QuizMode>('timed');
  const [customDiff, setCustomDiff] = useState<QuizDifficulty>('mixed');
  const [customSubject, setCustomSubject] = useState<string>('');
  const [customCount, setCustomCount] = useState<number>(10);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [qz, sub, ch, cat] = await Promise.all([
          fetchQuizzes(),
          fetchSubjects(),
          fetchChapters(),
          fetchCategories(),
        ]);
        if (!active) return;
        setQuizzes(qz);
        setSubjects(sub);
        setChapters(ch);
        setCategories(cat);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load quizzes right now.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredChapters = useMemo(
    () => (subjectFilter === 'all' ? chapters : chapters.filter((c) => String(c.subject_id) === subjectFilter)),
    [chapters, subjectFilter]
  );

  const filtered = useMemo(() => {
    return quizzes.filter((q) => {
      if (diffFilter !== 'all' && q.difficulty !== diffFilter) return false;
      if (subjectFilter !== 'all' && String(q.subject_id || '') !== subjectFilter) return false;
      if (chapterFilter !== 'all' && String(q.chapter_id || '') !== chapterFilter) return false;
      if (categoryFilter !== 'all' && String(q.category_id || '') !== categoryFilter) return false;
      if (search.trim()) {
        const needle = search.toLowerCase();
        return (
          q.title.toLowerCase().includes(needle) ||
          q.description.toLowerCase().includes(needle) ||
          (q.subject_name || '').toLowerCase().includes(needle) ||
          (q.category_name || '').toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }, [quizzes, diffFilter, subjectFilter, chapterFilter, categoryFilter, search]);

  const launchCustom = () => {
    const params = new URLSearchParams({
      mode: customMode,
      difficulty: customDiff,
      count: String(customCount),
    });
    if (customSubject) params.set('subjectId', customSubject);
    navigate(`/play?${params.toString()}`);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Discover Arena Quizzes</h1>
          <p className="mt-1 text-sm text-slate-400">
            Jump into featured playlists or craft your own custom timed challenge.
          </p>
        </div>
        <Link
          to="/play?mode=impossible&difficulty=impossible&count=15"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-purple-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-purple hover:brightness-110"
        >
          <Flame className="h-4 w-4" /> Enter IMPOSSIBLE Gauntlet
        </Link>
      </div>

      {/* Custom Arena Builder */}
      <div className="glass-card rounded-2xl border border-purple-500/25 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-cyan-300">
          <Sliders className="h-4 w-4" /> Quick Custom Match Builder
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={customMode}
            onChange={(e) => setCustomMode(e.target.value as QuizMode)}
            className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
            aria-label="Custom quiz mode"
          >
            <option value="practice">Practice Mode</option>
            <option value="timed">Timed Challenge</option>
            <option value="survival">Survival Mode</option>
            <option value="impossible">IMPOSSIBLE Mode</option>
            <option value="subject_challenge">Subject Challenge</option>
          </select>

          <select
            value={customDiff}
            onChange={(e) => setCustomDiff(e.target.value as QuizDifficulty)}
            className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
            aria-label="Custom difficulty"
          >
            <option value="mixed">Mixed Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
            <option value="expert">Expert</option>
            <option value="impossible">IMPOSSIBLE</option>
          </select>

          <select
            value={customSubject}
            onChange={(e) => setCustomSubject(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
            aria-label="Custom subject"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={customCount}
            onChange={(e) => setCustomCount(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
            aria-label="Question count"
          >
            <option value={5}>5 Questions (~2 min)</option>
            <option value={10}>10 Questions (~5 min)</option>
            <option value={15}>15 Questions (~8 min)</option>
            <option value={20}>20 Questions (~10 min)</option>
          </select>

          <button
            type="button"
            onClick={launchCustom}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5" /> Start Custom Run
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quizzes by title, topic, or subject..."
            className="w-full rounded-xl border border-white/10 bg-[#0A0D1D] py-2 pl-10 pr-4 text-sm text-white outline-none focus:border-cyan-400"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => {
            setSubjectFilter(e.target.value);
            setChapterFilter('all');
          }}
          className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
          aria-label="Filter by subject"
        >
          <option value="all">All Subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={String(s.id)}>{s.name}</option>
          ))}
        </select>

        <select
          value={chapterFilter}
          onChange={(e) => setChapterFilter(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
          aria-label="Filter by chapter"
        >
          <option value="all">All Chapters</option>
          {filteredChapters.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white"
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>
      </div>

      {/* Difficulty Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
          <Filter className="h-3.5 w-3.5" /> Difficulty:
        </span>
        {(['all', 'easy', 'medium', 'hard', 'expert', 'impossible', 'mixed'] as Array<QuizDifficulty | 'all'>).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDiffFilter(d)}
            className={`rounded-full border px-3 py-1 text-xs font-bold capitalize transition ${
              diffFilter === d
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {d === 'impossible' ? '⚡ IMPOSSIBLE' : d}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <EmptyState icon={<Compass className="h-6 w-6" />} title="Unable to Load Quizzes" description={error} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" />}
          title="No Matching Quizzes"
          description="Try clearing a filter or launch a Custom Match above."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((q) => {
            const estMinutes = Math.max(1, Math.round((q.question_count * q.time_per_question_seconds) / 60));
            return (
              <div key={q.id} className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <DifficultyBadge difficulty={q.difficulty} />
                    <ModeBadge mode={q.mode} />
                    {q.is_featured && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Sparkles className="h-3 w-3" /> Trending
                      </span>
                    )}
                  </div>
                  <h2 className="mt-3 font-display text-lg font-bold text-white">{q.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{q.description}</p>
                  {q.subject_name && (
                    <p className="mt-3 text-[11px] font-semibold text-cyan-300">{q.subject_name}</p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" /> {q.question_count} Qs &bull; ~{estMinutes} min
                  </span>
                  <Link
                    to={`/play/${q.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110"
                  >
                    <Play className="h-3.5 w-3.5" /> Start Quiz
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
