import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronDown, ChevronRight, Play } from 'lucide-react';
import { fetchChapters, fetchSubjects } from '../services/api';
import type { Chapter, Subject } from '../types/quiz';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

export const SubjectsPage: React.FC = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [subs, chs] = await Promise.all([fetchSubjects(), fetchChapters()]);
        if (!active) return;
        setSubjects(subs);
        setChapters(chs);
        if (subs[0]) setExpanded(subs[0].id);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load subjects right now.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return <EmptyState icon={<BookOpen className="h-6 w-6" />} title="Subjects Unavailable" description={error} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Subjects &amp; Chapters Explorer</h1>
        <p className="mt-1 text-sm text-slate-400">
          Pick a subject or focus on an individual chapter for targeted mastery practice.
        </p>
      </div>

      {subjects.length === 0 ? (
        <EmptyState icon={<BookOpen className="h-6 w-6" />} title="No Subjects Available" description="New subjects will appear here soon." />
      ) : (
        <div className="space-y-3">
          {subjects.map((sub) => {
            const subChapters = chapters.filter((c) => c.subject_id === sub.id);
            const isOpen = expanded === sub.id;

            return (
              <div key={sub.id} className="glass-card overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : sub.id)}
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-5 w-5 text-cyan-300" />
                    ) : (
                      <ChevronRight className="h-5 w-5 text-slate-400" />
                    )}
                    <div>
                      <h2 className="font-display text-lg font-bold text-white">{sub.name}</h2>
                      <p className="text-xs text-slate-400">
                        {sub.description} &bull; {subChapters.length} chapters
                      </p>
                    </div>
                  </button>

                  <Link
                    to={`/play?mode=subject_challenge&subjectId=${sub.id}&count=10`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-3.5 py-2 text-xs font-bold text-slate-950"
                  >
                    <Play className="h-3.5 w-3.5" /> Subject Challenge
                  </Link>
                </div>

                {isOpen && (
                  <div className="border-t border-white/10 bg-black/20 p-4">
                    {subChapters.length === 0 ? (
                      <p className="text-xs text-slate-400">Chapters coming soon for this subject.</p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {subChapters.map((ch) => (
                          <div
                            key={ch.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] text-cyan-300">Chapter {ch.chapter_number}</div>
                              <div className="truncate text-sm font-semibold text-white">{ch.name}</div>
                            </div>
                            <Link
                              to={`/play?mode=chapter_challenge&chapterId=${ch.id}&count=8`}
                              className="shrink-0 rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                            >
                              Play
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
