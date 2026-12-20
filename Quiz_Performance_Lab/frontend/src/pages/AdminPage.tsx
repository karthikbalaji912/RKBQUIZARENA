import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  createAdminCategory,
  createAdminChapter,
  createAdminQuestion,
  createAdminQuiz,
  createAdminSubject,
  deleteAdminQuestion,
  deleteAdminQuiz,
  deleteAdminSubject,
  fetchAdminDashboardSummary,
  fetchAdminQuestions,
  fetchAdminUsers,
  fetchCategories,
  fetchChapters,
  fetchQuizzes,
  fetchSubjects,
  toggleAdminQuizPublished,
  updateAdminUserRole,
} from '../services/api';
import { useToast } from '../contexts/ToastContext';
import type {
  AdminQuestion,
  AppUser,
  Category,
  Chapter,
  Difficulty,
  Quiz,
  QuizDifficulty,
  QuizMode,
  Subject,
} from '../types/quiz';
import { DifficultyBadge, ModeBadge } from '../components/DifficultyBadge';
import { SkeletonCard } from '../components/SkeletonCard';

type AdminTab = 'overview' | 'quizzes' | 'questions' | 'taxonomy' | 'users';

export const AdminPage: React.FC = () => {
  const { notify } = useToast();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState<Awaited<ReturnType<typeof fetchAdminDashboardSummary>> | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);

  // Forms
  const [qzTitle, setQzTitle] = useState('');
  const [qzMode, setQzMode] = useState<QuizMode>('practice');
  const [qzDiff, setQzDiff] = useState<QuizDifficulty>('mixed');
  const [qzTimer, setQzTimer] = useState(25);
  const [qzCount, setQzCount] = useState(10);

  const [qText, setQText] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qAns, setQAns] = useState<1 | 2 | 3 | 4>(1);
  const [qDiff, setQDiff] = useState<Difficulty>('medium');
  const [qChapter, setQChapter] = useState<string>('');
  const [qCategory, setQCategory] = useState<string>('');
  const [qExpl, setQExpl] = useState('');
  const [qTime, setQTime] = useState(30);

  const [newSubName, setNewSubName] = useState('');
  const [newChName, setNewChName] = useState('');
  const [newChSub, setNewChSub] = useState('');
  const [newChNum, setNewChNum] = useState(1);
  const [newCatName, setNewCatName] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sum, qz, qs, subs, chs, cats, usrs] = await Promise.all([
        fetchAdminDashboardSummary(),
        fetchQuizzes(),
        fetchAdminQuestions(),
        fetchSubjects(),
        fetchChapters(),
        fetchCategories(),
        fetchAdminUsers(),
      ]);
      setSummary(sum);
      setQuizzes(qz);
      setQuestions(qs);
      setSubjects(subs);
      setChapters(chs);
      setCategories(cats);
      setUsers(usrs);
      if (!qChapter && chs[0]) setQChapter(String(chs[0].id));
      if (!qCategory && cats[0]) setQCategory(String(cats[0].id));
      if (!newChSub && subs[0]) setNewChSub(String(subs[0].id));
    } catch (err) {
      notify('Admin Load Error', err instanceof Error ? err.message : 'RLS or DB error', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, qCategory, qChapter, newChSub]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
    '-' +
    Math.floor(Math.random() * 1000);

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminQuiz({
        title: qzTitle.trim(),
        slug: slug(qzTitle),
        description: `${qzMode} challenge (${qzDiff})`,
        mode: qzMode,
        difficulty: qzDiff,
        subject_id: null,
        chapter_id: null,
        category_id: null,
        time_per_question_seconds: qzTimer,
        question_count: qzCount,
        is_featured: false,
        is_published: true,
      });
      setQzTitle('');
      notify('Quiz Created', 'Saved to Supabase quiz.quizzes.', 'success');
      await loadAll();
    } catch (err) {
      notify('Error', err instanceof Error ? err.message : 'Create failed', 'error');
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminQuestion({
        chapter_id: Number(qChapter),
        category_id: Number(qCategory),
        difficulty: qDiff,
        question_text: qText.trim(),
        option_a: qOptA.trim(),
        option_b: qOptB.trim(),
        option_c: qOptC.trim(),
        option_d: qOptD.trim(),
        correct_option: qAns,
        explanation: qExpl.trim(),
        points: qDiff === 'impossible' ? 500 : qDiff === 'expert' ? 300 : qDiff === 'hard' ? 200 : 100,
        time_limit_seconds: qTime,
      });
      setQText('');
      setQOptA('');
      setQOptB('');
      setQOptC('');
      setQOptD('');
      setQExpl('');
      notify('Question Added', 'Persisted to quiz.questions.', 'success');
      await loadAll();
    } catch (err) {
      notify('Error', err instanceof Error ? err.message : 'Question creation failed', 'error');
    }
  };

  if (loading && !summary) {
    return <SkeletonCard className="h-96" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-purple-500/20 p-2.5 text-purple-300">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Admin Command Center</h1>
            <p className="text-xs text-slate-400">Manage quizzes, verified question banks, subjects, chapters, and roles</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/db-performance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-400/35 bg-orange-500/15 px-3.5 py-2 text-xs font-bold text-orange-200 transition hover:bg-orange-500/25"
          >
            <Activity className="h-3.5 w-3.5" /> Performance Lab
          </Link>
          {(['overview', 'quizzes', 'questions', 'taxonomy', 'users'] as AdminTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold capitalize transition ${
                tab === t
                  ? 'bg-gradient-to-r from-cyan-400 to-purple-500 text-slate-950'
                  : 'border border-white/10 bg-white/5 text-slate-300 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && summary && (
        <div className="space-y-6">
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {Object.entries(summary.counts).map(([k, val]) => (
              <div key={k} className="glass-card rounded-2xl p-4">
                <div className="text-xs uppercase text-slate-400">{k}</div>
                <div className="mt-1 font-display text-2xl font-bold text-white">{val.toLocaleString()}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <h2 className="mb-3 font-display text-base font-bold text-white">Subject Accuracy Overview</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.subject_analytics.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)' }} />
                    <Bar dataKey="accuracy" fill="#00F5FF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-card overflow-x-auto rounded-2xl p-5">
              <h2 className="mb-3 font-display text-base font-bold text-white">Recent Quiz Attempts</h2>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="py-2">User</th>
                    <th className="py-2">Mode</th>
                    <th className="py-2 text-right">Score</th>
                    <th className="py-2 text-right">Acc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {summary.recent_attempts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 font-semibold text-white">{a.display_name}</td>
                      <td className="py-2 text-slate-300">{a.mode}</td>
                      <td className="py-2 text-right font-mono text-cyan-300">{a.score}</td>
                      <td className="py-2 text-right text-emerald-300">{a.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'quizzes' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateQuiz} className="glass-card grid gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="text"
              required
              value={qzTitle}
              onChange={(e) => setQzTitle(e.target.value)}
              placeholder="New Quiz Title"
              className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white lg:col-span-2"
            />
            <select value={qzMode} onChange={(e) => setQzMode(e.target.value as QuizMode)} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white">
              <option value="practice">Practice</option>
              <option value="timed">Timed</option>
              <option value="survival">Survival</option>
              <option value="impossible">Impossible</option>
              <option value="subject_challenge">Subject Challenge</option>
              <option value="chapter_challenge">Chapter Challenge</option>
            </select>
            <select value={qzDiff} onChange={(e) => setQzDiff(e.target.value as QuizDifficulty)} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white">
              <option value="mixed">Mixed</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
              <option value="expert">Expert</option>
              <option value="impossible">IMPOSSIBLE</option>
            </select>
            <input type="number" min={5} max={180} value={qzTimer} onChange={(e) => setQzTimer(Number(e.target.value))} placeholder="Timer (s)" className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" title="Seconds per question" />
            <input type="number" min={1} max={50} value={qzCount} onChange={(e) => setQzCount(Number(e.target.value))} placeholder="Questions" className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" title="Question count" />
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 lg:col-span-6">
              <Plus className="h-4 w-4" /> Create Quiz ({qzCount} Qs &bull; {qzTimer}s)
            </button>
          </form>

          <div className="glass-card overflow-x-auto rounded-2xl p-5">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">Title</th>
                  <th className="py-2">Mode</th>
                  <th className="py-2">Difficulty</th>
                  <th className="py-2">Published</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {quizzes.map((qz) => (
                  <tr key={qz.id}>
                    <td className="py-2.5 font-semibold text-white">{qz.title}</td>
                    <td className="py-2.5"><ModeBadge mode={qz.mode} /></td>
                    <td className="py-2.5"><DifficultyBadge difficulty={qz.difficulty} /></td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => void toggleAdminQuizPublished(qz.id, !qz.is_published).then(loadAll)}
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${qz.is_published ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}
                      >
                        {qz.is_published ? 'Live' : 'Draft'}
                      </button>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteAdminQuiz(qz.id).then(loadAll)}
                        className="text-rose-400 hover:text-rose-300"
                        aria-label="Delete quiz"
                      >
                        <Trash2 className="h-4 w-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'questions' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateQuestion} className="glass-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-white">Add Verified Question</h2>
            <textarea
              required
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder="Question prompt..."
              rows={2}
              className="w-full rounded-xl border border-white/10 bg-[#0A0D1D] p-3 text-xs text-white"
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input required value={qOptA} onChange={(e) => setQOptA(e.target.value)} placeholder="Option A" className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" />
              <input required value={qOptB} onChange={(e) => setQOptB(e.target.value)} placeholder="Option B" className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" />
              <input required value={qOptC} onChange={(e) => setQOptC(e.target.value)} placeholder="Option C" className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" />
              <input required value={qOptD} onChange={(e) => setQOptD(e.target.value)} placeholder="Option D" className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" />
            </div>
            <div className="grid gap-3 sm:grid-cols-5">
              <select value={qChapter} onChange={(e) => setQChapter(e.target.value)} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white">
                {chapters.map((c) => <option key={c.id} value={String(c.id)}>{c.subject_name} — {c.name}</option>)}
              </select>
              <select value={qCategory} onChange={(e) => setQCategory(e.target.value)} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white">
                {categories.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
              </select>
              <select value={qDiff} onChange={(e) => setQDiff(e.target.value as Difficulty)} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white">
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="expert">Expert</option>
                <option value="impossible">IMPOSSIBLE</option>
              </select>
              <select value={qAns} onChange={(e) => setQAns(Number(e.target.value) as 1 | 2 | 3 | 4)} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white">
                <option value={1}>Correct: Option A (1)</option>
                <option value={2}>Correct: Option B (2)</option>
                <option value={3}>Correct: Option C (3)</option>
                <option value={4}>Correct: Option D (4)</option>
              </select>
              <input type="number" min={10} max={180} value={qTime} onChange={(e) => setQTime(Number(e.target.value))} className="rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" />
            </div>
            <div className="flex gap-3">
              <input value={qExpl} onChange={(e) => setQExpl(e.target.value)} placeholder="Explanation (shown after answer submission)" className="flex-1 rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2 text-xs text-white" />
              <button type="submit" className="rounded-xl bg-cyan-400 px-5 py-2 text-xs font-bold text-slate-950">Add Question</button>
            </div>
          </form>

          <div className="glass-card overflow-x-auto rounded-2xl p-5">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2">ID</th>
                  <th className="py-2">Question</th>
                  <th className="py-2">Difficulty</th>
                  <th className="py-2">Ans</th>
                  <th className="py-2 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {questions.map((q) => (
                  <tr key={q.id}>
                    <td className="py-2 font-mono text-slate-400">#{q.id}</td>
                    <td className="max-w-md py-2 text-white">{q.question_text}</td>
                    <td className="py-2"><DifficultyBadge difficulty={q.difficulty} /></td>
                    <td className="py-2 font-mono text-emerald-300">Opt {q.correct_option}</td>
                    <td className="py-2 text-right">
                      <button type="button" onClick={() => void deleteAdminQuestion(q.id).then(loadAll)} className="text-rose-400">
                        <Trash2 className="h-4 w-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'taxonomy' && (
        <div className="grid gap-6 md:grid-cols-3">
          <div className="glass-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-white">Subjects ({subjects.length})</h2>
            <div className="flex gap-2">
              <input value={newSubName} onChange={(e) => setNewSubName(e.target.value)} placeholder="Subject name" className="flex-1 rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-1.5 text-xs text-white" />
              <button
                type="button"
                onClick={() =>
                  void createAdminSubject({ name: newSubName, slug: slug(newSubName), description: '', accent_color: '#00F5FF' }).then(() => {
                    setNewSubName('');
                    return loadAll();
                  })
                }
                className="rounded-xl bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950"
              >
                Add
              </button>
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto text-xs">
              {subjects.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded bg-white/5 px-2.5 py-1.5">
                  <span>{s.name}</span>
                  <button type="button" onClick={() => void deleteAdminSubject(s.id).then(loadAll)} className="text-rose-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-white">Chapters ({chapters.length})</h2>
            <select value={newChSub} onChange={(e) => setNewChSub(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-1.5 text-xs text-white">
              {subjects.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
            </select>
            <div className="flex gap-2">
              <input type="number" min={1} value={newChNum} onChange={(e) => setNewChNum(Number(e.target.value))} className="w-16 rounded-xl border border-white/10 bg-[#0A0D1D] px-2 py-1.5 text-xs text-white" />
              <input value={newChName} onChange={(e) => setNewChName(e.target.value)} placeholder="Chapter name" className="flex-1 rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-1.5 text-xs text-white" />
              <button
                type="button"
                onClick={() =>
                  void createAdminChapter({ subject_id: Number(newChSub), name: newChName, chapter_number: newChNum, description: '' }).then(() => {
                    setNewChName('');
                    return loadAll();
                  })
                }
                className="rounded-xl bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950"
              >
                Add
              </button>
            </div>
            <div className="max-h-56 space-y-1.5 overflow-y-auto text-xs">
              {chapters.map((ch) => (
                <div key={ch.id} className="rounded bg-white/5 px-2.5 py-1.5 text-slate-200">
                  <span className="text-cyan-300">{ch.subject_name}</span> &bull; {ch.name}
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card space-y-3 rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-white">Categories ({categories.length})</h2>
            <div className="flex gap-2">
              <input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="Category name" className="flex-1 rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-1.5 text-xs text-white" />
              <button
                type="button"
                onClick={() =>
                  void createAdminCategory({ name: newCatName, slug: slug(newCatName), description: '' }).then(() => {
                    setNewCatName('');
                    return loadAll();
                  })
                }
                className="rounded-xl bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950"
              >
                Add
              </button>
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto text-xs">
              {categories.map((c) => (
                <div key={c.id} className="rounded bg-white/5 px-2.5 py-1.5">{c.name}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-card overflow-x-auto rounded-2xl p-5">
          <h2 className="mb-3 font-display text-base font-bold text-white">Registered Users</h2>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="py-2">Display Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">XP</th>
                <th className="py-2">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 font-semibold text-white">{u.display_name}</td>
                  <td className="py-2 text-slate-400">{u.email}</td>
                  <td className="py-2 font-mono text-cyan-300">{u.xp}</td>
                  <td className="py-2">
                    <select
                      value={u.role}
                      onChange={(e) => void updateAdminUserRole(u.id, e.target.value as 'student' | 'admin').then(loadAll)}
                      className="rounded border border-white/10 bg-[#0A0D1D] px-2 py-1 text-xs text-white"
                    >
                      <option value="student">student</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
