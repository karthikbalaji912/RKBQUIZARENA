import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Crown,
  LogOut,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  createLiveRoom,
  fetchLiveRoomState,
  fetchQuizzes,
  joinLiveRoom,
  submitLiveRoomAnswer,
  updateLiveRoomState,
} from '../services/api';
import { initSupabaseClient } from '../services/supabaseClient';
import type { LiveRoomState, Quiz } from '../types/quiz';
import { DifficultyBadge } from '../components/DifficultyBadge';
import { EmptyState, SkeletonCard } from '../components/SkeletonCard';

const OPTION_STYLES = [
  { label: 'A', shape: '▲', cls: 'from-rose-600/85 to-red-600/85 border-rose-400/50' },
  { label: 'B', shape: '◆', cls: 'from-blue-600/85 to-cyan-600/85 border-cyan-400/50' },
  { label: 'C', shape: '●', cls: 'from-amber-500/85 to-orange-500/85 border-amber-300/50' },
  { label: 'D', shape: '■', cls: 'from-emerald-600/85 to-teal-600/85 border-emerald-400/50' },
] as const;

export const MultiplayerPage: React.FC = () => {
  const { authUser, profile } = useAuth();
  const { notify } = useToast();

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [selectedQuizId, setSelectedQuizId] = useState<string>('');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const [roomState, setRoomState] = useState<LiveRoomState | null>(null);
  const [connStatus, setConnStatus] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'>('idle');
  const [presenceUsers, setPresenceUsers] = useState<Array<{ user_id: string; display_name: string }>>([]);
  const [roomEvents, setRoomEvents] = useState<string[]>([]);

  const [answeredQuestionIds, setAnsweredQuestionIds] = useState<Record<number, { selected: number | null; correct: boolean; correctOption: number; pointsEarned: number }>>({});
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const questionStartRef = useRef<number>(Date.now());
  const channelRef = useRef<ReturnType<NonNullable<Awaited<ReturnType<typeof initSupabaseClient>>>['channel']> | null>(null);

  useEffect(() => {
    setLoadingQuizzes(true);
    fetchQuizzes()
      .then((list) => {
        setQuizzes(list);
        if (list[0]) setSelectedQuizId(String(list[0].id));
      })
      .catch(() => {
        setQuizzes([]);
      })
      .finally(() => setLoadingQuizzes(false));
  }, []);

  const syncRoom = useCallback(async (code: string) => {
    try {
      const fresh = await fetchLiveRoomState(code);
      setRoomState((prev) => {
        if (prev && prev.current_question_index !== fresh.current_question_index) {
          questionStartRef.current = Date.now();
        }
        return fresh;
      });
    } catch {
      // Keep polling smoothly if transient
    }
  }, []);

  const emitRoomSignal = useCallback(async (message: string) => {
    try {
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'room_sync',
          payload: { message },
        });
      }
    } catch {
      // Non-fatal
    }
  }, []);

  // Realtime sync + lightweight polling backup when inside a live room
  useEffect(() => {
    if (!roomState?.room_code) return;
    const code = roomState.room_code;
    let cleanup: (() => void) | undefined;

    setConnStatus('connecting');
    (async () => {
      const sb = await initSupabaseClient();
      if (!sb || !authUser) {
        setConnStatus('connected');
        return;
      }

      const channel = sb.channel(`quizarena:room:${code}`, {
        config: { presence: { key: authUser.id } },
      });
      channelRef.current = channel;

      channel
        .on('presence', { event: 'sync' }, () => {
          const st = channel.presenceState<{ user_id: string; display_name: string }>();
          const list: Array<{ user_id: string; display_name: string }> = [];
          Object.values(st).forEach((arr) => arr.forEach((p) => list.push(p)));
          setPresenceUsers(list);
        })
        .on('broadcast', { event: 'room_sync' }, ({ payload }) => {
          if (payload?.message) {
            setRoomEvents((prev) => [`[${new Date().toLocaleTimeString()}] ${payload.message}`, ...prev].slice(0, 12));
          }
          void syncRoom(code);
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            setConnStatus('connected');
            await channel.track({
              user_id: authUser.id,
              display_name: profile?.display_name || authUser.email || 'Player',
            });
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setConnStatus('reconnecting');
          }
        });

      cleanup = () => {
        channelRef.current = null;
        void sb.removeChannel(channel);
      };
    })();

    const poll = window.setInterval(() => {
      void syncRoom(code);
    }, 2500);

    return () => {
      window.clearInterval(poll);
      cleanup?.();
    };
  }, [roomState?.room_code, authUser, profile?.display_name, syncRoom]);

  const handleCreateRoom = async () => {
    if (!selectedQuizId || creating) return;
    setCreating(true);
    try {
      const created = await createLiveRoom(Number(selectedQuizId));
      const full = await fetchLiveRoomState(created.room_code);
      setAnsweredQuestionIds({});
      setRoomEvents([`[${new Date().toLocaleTimeString()}] Room ${created.room_code} opened for players.`]);
      setRoomState(full);
      questionStartRef.current = Date.now();
      notify('Room Created', `Share PIN ${created.room_code} with friends to join.`, 'success');
    } catch (err) {
      notify('Could Not Create Room', err instanceof Error ? err.message : 'Unable to host room.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = roomCodeInput.trim().toUpperCase();
    if (cleaned.length !== 6) {
      notify('Invalid PIN', 'Enter the 6-character room PIN to join.', 'error');
      return;
    }
    setJoining(true);
    try {
      await joinLiveRoom(cleaned);
      const full = await fetchLiveRoomState(cleaned);
      setAnsweredQuestionIds({});
      setRoomEvents([`[${new Date().toLocaleTimeString()}] Joined room ${cleaned}.`]);
      setRoomState(full);
      questionStartRef.current = Date.now();
      notify('Joined Arena Room', `Connected to "${full.quiz_title}".`, 'success');
    } catch (err) {
      notify('Room Not Found', err instanceof Error ? err.message : 'Check the 6-character PIN and try again.', 'error');
    } finally {
      setJoining(false);
    }
  };

  const handleCopyPin = () => {
    if (!roomState?.room_code) return;
    void navigator.clipboard?.writeText(roomState.room_code);
    notify('PIN Copied', `Room code ${roomState.room_code} copied to clipboard.`, 'info');
  };

  const handleHostStateChange = async (nextStatus: 'lobby' | 'active' | 'finished', nextIndex: number) => {
    if (!roomState) return;
    try {
      await updateLiveRoomState(roomState.id, nextStatus, nextIndex);
      await emitRoomSignal(
        nextStatus === 'active'
          ? nextIndex === 0 && roomState.status === 'lobby'
            ? 'Host started the live match!'
            : `Moved to Question ${nextIndex + 1}`
          : 'Match finished! Final podium ready.'
      );
      questionStartRef.current = Date.now();
      await syncRoom(roomState.room_code);
    } catch (err) {
      notify('Action Failed', err instanceof Error ? err.message : 'Could not update match state.', 'error');
    }
  };

  const handleAnswer = async (choice: 1 | 2 | 3 | 4) => {
    if (!roomState || submittingAnswer) return;
    const currentQ = roomState.questions[roomState.current_question_index];
    if (!currentQ || answeredQuestionIds[currentQ.id]) return;

    setSubmittingAnswer(true);
    try {
      const elapsed = Math.max(200, Date.now() - questionStartRef.current);
      const res = await submitLiveRoomAnswer(roomState.id, currentQ.id, choice, elapsed);
      setAnsweredQuestionIds((prev) => ({
        ...prev,
        [currentQ.id]: {
          selected: choice,
          correct: res.is_correct,
          correctOption: res.correct_option,
          pointsEarned: res.points_earned,
        },
      }));
      await emitRoomSignal(`${profile?.display_name || 'Player'} locked in an answer.`);
      await syncRoom(roomState.room_code);
    } catch (err) {
      notify('Answer Error', err instanceof Error ? err.message : 'Could not record answer.', 'error');
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const leaveRoom = () => {
    setRoomState(null);
    setConnStatus('idle');
    setPresenceUsers([]);
    setRoomEvents([]);
    setAnsweredQuestionIds({});
  };

  const isHost = Boolean(roomState && authUser?.id === roomState.host_user_id);
  const currentQuestion =
    roomState && roomState.status === 'active' ? roomState.questions[roomState.current_question_index] : null;
  const myAnswer = currentQuestion ? answeredQuestionIds[currentQuestion.id] : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Live Multiplayer Arena</h1>
          <p className="mt-1 text-sm text-slate-400">
            Host a synchronized room or join with a 6-character PIN to compete head-to-head in real time.
          </p>
        </div>

        {roomState && (
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                connStatus === 'connected'
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                  : connStatus === 'reconnecting'
                  ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              {connStatus === 'reconnecting' ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
              {connStatus === 'connected'
                ? 'Live Connected'
                : connStatus === 'reconnecting'
                ? 'Reconnecting...'
                : 'Syncing...'}
            </span>
          </div>
        )}
      </div>

      {!roomState ? (
        loadingQuizzes ? (
          <SkeletonCard className="h-60" />
        ) : quizzes.length === 0 ? (
          <EmptyState
            icon={<Radio className="h-6 w-6" />}
            title="No Quizzes Available Yet"
            description="Quizzes will appear here once published to the arena."
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="glass-card space-y-4 rounded-2xl p-6">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Plus className="h-4 w-4 text-cyan-300" /> Host a Live Match
              </h2>
              <p className="text-xs text-slate-400">
                Select a quiz and generate a unique Room PIN for your friends to join.
              </p>
              <select
                value={selectedQuizId}
                onChange={(e) => setSelectedQuizId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0A0D1D] px-3 py-2.5 text-sm text-white"
                aria-label="Choose a quiz to host"
              >
                {quizzes.map((q) => (
                  <option key={q.id} value={String(q.id)}>
                    {q.title} ({q.difficulty})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleCreateRoom()}
                disabled={!selectedQuizId || creating}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-400 via-purple-500 to-orange-500 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
              >
                {creating ? 'Opening Room...' : 'Create Room & Get PIN'}
              </button>
            </div>

            <form onSubmit={(e) => void handleJoinRoom(e)} className="glass-card space-y-4 rounded-2xl p-6">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Users className="h-4 w-4 text-purple-300" /> Join with Room PIN
              </h2>
              <p className="text-xs text-slate-400">
                Enter the 6-character code shared by the match host.
              </p>
              <input
                type="text"
                maxLength={6}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="ENTER PIN (e.g. K7Q2M9)"
                className="w-full rounded-xl border border-white/10 bg-[#0A0D1D] px-3.5 py-2.5 font-mono text-base uppercase tracking-widest text-white"
              />
              <button
                type="submit"
                disabled={joining}
                className="w-full rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2.5 text-sm font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
              >
                {joining ? 'Joining...' : 'Join Match Lobby'}
              </button>
            </form>
          </div>
        )
      ) : (
        <div className="space-y-6">
          {/* Room Header Bar */}
          <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-400">Room PIN</div>
              <div className="mt-0.5 flex items-center gap-2.5">
                <span className="font-mono text-3xl font-extrabold tracking-widest text-cyan-300">
                  {roomState.room_code}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPin}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
                  aria-label="Copy room PIN"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Match: <span className="font-semibold text-white">{roomState.quiz_title}</span> &bull;{' '}
                {roomState.questions.length} questions
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void syncRoom(roomState.room_code)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Sync
              </button>

              {isHost && roomState.status === 'lobby' && (
                <button
                  type="button"
                  onClick={() => void handleHostStateChange('active', 0)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300"
                >
                  <Play className="h-4 w-4" /> Start Match
                </button>
              )}

              {isHost && roomState.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = roomState.current_question_index + 1;
                    if (nextIdx >= roomState.questions.length) {
                      void handleHostStateChange('finished', roomState.current_question_index);
                    } else {
                      void handleHostStateChange('active', nextIdx);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-4 py-2 text-xs font-bold text-slate-950"
                >
                  {roomState.current_question_index + 1 >= roomState.questions.length
                    ? 'Show Final Podium'
                    : 'Next Question'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={leaveRoom}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" /> Leave
              </button>
            </div>
          </div>

          {/* LOBBY STATE */}
          {roomState.status === 'lobby' && (
            <div className="grid gap-6 md:grid-cols-12">
              <div className="glass-card rounded-2xl p-6 md:col-span-7">
                <h3 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
                  <Users className="h-4 w-4 text-cyan-300" /> Players Ready ({roomState.participants.length})
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {roomState.participants.map((p) => {
                    const isOnline = presenceUsers.some((u) => u.user_id === p.user_id);
                    return (
                      <div
                        key={p.user_id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm"
                      >
                        <span className="flex items-center gap-2 font-semibold text-white">
                          {p.user_id === roomState.host_user_id && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                          {p.display_name}
                        </span>
                        <span className={`text-[11px] font-semibold ${isOnline ? 'text-emerald-300' : 'text-cyan-300'}`}>
                          {isOnline ? 'Online' : 'Joined'}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {!isHost && (
                  <p className="mt-4 rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200">
                    Waiting for the host to start the match... Stay ready!
                  </p>
                )}
              </div>

              <div className="glass-card rounded-2xl p-6 md:col-span-5">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Live Activity</h3>
                <div className="min-h-[140px] space-y-1.5 rounded-xl bg-black/30 p-3 font-mono text-xs text-slate-300">
                  {roomEvents.length === 0
                    ? 'Room open. Share the PIN above with players.'
                    : roomEvents.map((ev, i) => <div key={i}>{ev}</div>)}
                </div>
              </div>
            </div>
          )}

          {/* ACTIVE QUESTION STAGE */}
          {roomState.status === 'active' && currentQuestion && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="glass-card rounded-3xl p-6 lg:col-span-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-lg bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
                    Question {roomState.current_question_index + 1} / {roomState.questions.length}
                  </span>
                  <DifficultyBadge difficulty={currentQuestion.difficulty} />
                </div>

                <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                  {currentQuestion.question_text}
                </h2>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {[
                    currentQuestion.option_a,
                    currentQuestion.option_b,
                    currentQuestion.option_c,
                    currentQuestion.option_d,
                  ].map((txt, idx) => {
                    const optNum = (idx + 1) as 1 | 2 | 3 | 4;
                    const st = OPTION_STYLES[idx];
                    const picked = myAnswer?.selected === optNum;
                    const right = myAnswer?.correctOption === optNum;

                    let cardCls = `bg-gradient-to-br ${st.cls} text-white`;
                    if (myAnswer) {
                      if (right) cardCls = 'bg-emerald-500/30 border-emerald-400 text-white ring-2 ring-emerald-400';
                      else if (picked) cardCls = 'bg-rose-500/30 border-rose-400 text-rose-100';
                      else cardCls = 'bg-white/5 border-white/10 text-slate-400 opacity-50';
                    }

                    return (
                      <button
                        key={optNum}
                        type="button"
                        disabled={Boolean(myAnswer) || submittingAnswer}
                        onClick={() => void handleAnswer(optNum)}
                        className={`flex min-h-[72px] items-center gap-3 rounded-2xl border p-4 text-left transition ${cardCls}`}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/25 font-mono text-sm font-bold">
                          {st.shape}
                        </span>
                        <span className="text-sm font-semibold">{txt}</span>
                      </button>
                    );
                  })}
                </div>

                {myAnswer && (
                  <div
                    className={`mt-5 flex items-center gap-2 rounded-xl border p-3.5 text-sm font-semibold ${
                      myAnswer.correct
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    {myAnswer.correct ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                    {myAnswer.correct
                      ? `Locked in! +${myAnswer.pointsEarned} pts added to live scoreboard.`
                      : 'Answer submitted. Waiting for next question...'}
                  </div>
                )}
              </div>

              <div className="glass-card rounded-2xl p-5 lg:col-span-4">
                <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-cyan-300">
                  <Trophy className="h-4 w-4" /> Live Scoreboard
                </h3>
                <div className="space-y-2">
                  {roomState.participants.map((p, idx) => (
                    <div
                      key={p.user_id}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs ${
                        p.user_id === authUser?.id
                          ? 'border border-cyan-400/40 bg-cyan-500/10'
                          : 'bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-white">
                        <span className="font-mono text-amber-300">#{idx + 1}</span>
                        <span>{p.display_name}</span>
                      </div>
                      <span className="font-mono font-bold text-cyan-300">{p.score.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* FINISHED FINAL PODIUM */}
          {roomState.status === 'finished' && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card rounded-3xl border border-amber-400/35 p-8 text-center"
            >
              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950">
                <Trophy className="h-8 w-8" />
              </div>
              <h2 className="font-display text-3xl font-bold text-white">Final Match Podium</h2>
              <p className="mt-1 text-sm text-slate-400">"{roomState.quiz_title}"</p>

              <div className="mx-auto mt-6 grid max-w-3xl gap-4 md:grid-cols-3">
                {roomState.participants.slice(0, 3).map((p, i) => (
                  <div
                    key={p.user_id}
                    className={`rounded-2xl border p-5 ${
                      i === 0 ? 'border-amber-400/60 bg-amber-500/15' : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="font-mono text-sm font-bold text-amber-300">#{i + 1} PLACE</div>
                    <div className="mt-2 font-display text-xl font-bold text-white">{p.display_name}</div>
                    <div className="mt-2 font-mono text-2xl font-extrabold text-cyan-300">
                      {p.score.toLocaleString()} pts
                    </div>
                    <div className="mt-1 text-xs text-slate-400">{p.correct_count} correct</div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={leaveRoom}
                className="mt-7 rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-2.5 text-sm font-bold text-slate-950"
              >
                Play Another Match
              </button>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
};
