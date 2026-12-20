import { initSupabaseClient } from './supabaseClient';
import type {
  AdminDiagnosticsPayload,
  AdminQuestion,
  AppUser,
  Category,
  Chapter,
  CompleteAttemptResponse,
  DatabaseTelemetry,
  Difficulty,
  LeaderboardEntry,
  LiveRoomState,
  PerformanceLabData,
  Quiz,
  QuizMode,
  StartAttemptResponse,
  Subject,
  SubmitAnswerResponse,
  UserPerformancePayload,
} from '../types/quiz';

async function requireSupabase() {
  const client = await initSupabaseClient();
  if (!client) {
    throw new Error('Service is temporarily unavailable. Please try again in a moment.');
  }
  return client;
}

async function getAccessToken(): Promise<string> {
  const sb = await requireSupabase();
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Please sign in to continue.');
  }
  return token;
}

export function sanitizeUserMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message || '';
  if (
    raw.includes('PGRST') ||
    raw.includes('schema cache') ||
    raw.includes('DATABASE_URL') ||
    raw.includes('SUPABASE_') ||
    raw.includes('relation ') ||
    raw.includes('permission denied')
  ) {
    return fallback;
  }
  return raw || fallback;
}

export async function fetchSubjects(): Promise<Subject[]> {
  const sb = await requireSupabase();
  const { data, error } = await sb.from('v_subjects').select('*').order('name', { ascending: true });
  if (error) throw new Error('Unable to load subjects right now.');
  return (data || []) as Subject[];
}

export async function fetchChapters(subjectId?: number): Promise<Chapter[]> {
  const sb = await requireSupabase();
  let query = sb.from('v_chapters').select('*').order('chapter_number', { ascending: true });
  if (subjectId) query = query.eq('subject_id', subjectId);
  const { data, error } = await query;
  if (error) throw new Error('Unable to load chapters right now.');
  return (data || []) as Chapter[];
}

export async function fetchCategories(): Promise<Category[]> {
  const sb = await requireSupabase();
  const { data, error } = await sb.from('v_categories').select('*').order('name', { ascending: true });
  if (error) throw new Error('Unable to load categories right now.');
  return (data || []) as Category[];
}

export async function fetchQuizzes(): Promise<Quiz[]> {
  const sb = await requireSupabase();
  const { data, error } = await sb
    .from('v_quizzes')
    .select('*')
    .order('is_featured', { ascending: false })
    .order('id', { ascending: true });
  if (error) throw new Error('Unable to load quizzes right now.');
  return (data || []) as Quiz[];
}

export async function startQuizAttempt(params: {
  quizId?: number | null;
  mode?: QuizMode;
  subjectId?: number | null;
  chapterId?: number | null;
  difficulty?: Difficulty | 'mixed' | null;
  questionCount?: number;
}): Promise<StartAttemptResponse> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('start_quiz_attempt', {
    p_quiz_id: params.quizId ?? null,
    p_mode: params.mode ?? 'practice',
    p_subject_id: params.subjectId ?? null,
    p_chapter_id: params.chapterId ?? null,
    p_difficulty: params.difficulty ?? null,
    p_question_count: params.questionCount ?? 10,
  });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to start this quiz session.'));
  return data as StartAttemptResponse;
}

export async function submitQuizAnswer(params: {
  attemptId: number;
  questionId: number;
  selectedOption: 1 | 2 | 3 | 4 | null;
  timeSpentMs: number;
}): Promise<SubmitAnswerResponse> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('submit_quiz_answer', {
    p_attempt_id: params.attemptId,
    p_question_id: params.questionId,
    p_selected_option: params.selectedOption,
    p_time_spent_ms: params.timeSpentMs,
  });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to submit answer.'));
  return data as SubmitAnswerResponse;
}

export async function completeQuizAttempt(attemptId: number, durationSeconds?: number): Promise<CompleteAttemptResponse> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('complete_quiz_attempt', {
    p_attempt_id: attemptId,
    p_duration_seconds: durationSeconds ?? null,
  });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to finalize quiz results.'));
  return data as CompleteAttemptResponse;
}

export async function fetchUserPerformance(userId?: string): Promise<UserPerformancePayload> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('get_user_quiz_performance', {
    p_user_id: userId ?? null,
  });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to load your performance statistics right now.'));
  return data as UserPerformancePayload;
}

export async function fetchLeaderboard(mode?: string, limit = 50): Promise<LeaderboardEntry[]> {
  const sb = await requireSupabase();
  let query = sb
    .from('v_leaderboard')
    .select('*')
    .order('score', { ascending: false })
    .order('completion_time_seconds', { ascending: true })
    .limit(limit);
  if (mode && mode !== 'all') {
    query = query.eq('mode', mode);
  }
  const { data, error } = await query;
  if (error) throw new Error('Unable to load leaderboard standings right now.');
  return (data || []) as LeaderboardEntry[];
}

// --- MULTIPLAYER LIVE ROOMS (public RPCs + Supabase Realtime) ---

export async function createLiveRoom(quizId: number): Promise<{ id: string; room_code: string; quiz_title: string }> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('create_live_room', { p_quiz_id: quizId });
  if (error) throw new Error(sanitizeUserMessage(error, 'Could not create live room.'));
  return data as { id: string; room_code: string; quiz_title: string };
}

export async function joinLiveRoom(roomCode: string): Promise<{ id: string; room_code: string; quiz_title: string }> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('join_live_room', { p_room_code: roomCode });
  if (error) throw new Error(sanitizeUserMessage(error, 'Room PIN not found or already closed.'));
  return data as { id: string; room_code: string; quiz_title: string };
}

export async function fetchLiveRoomState(roomCode: string): Promise<LiveRoomState> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('get_live_room_state', { p_room_code: roomCode });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to fetch room state.'));
  return data as LiveRoomState;
}

export async function updateLiveRoomState(roomId: string, status: 'lobby' | 'active' | 'finished', questionIndex = 0) {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('update_live_room_state', {
    p_room_id: roomId,
    p_status: status,
    p_question_index: questionIndex,
  });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to update match state.'));
  return data;
}

export async function submitLiveRoomAnswer(
  roomId: string,
  questionId: number,
  selectedOption: 1 | 2 | 3 | 4 | null,
  timeSpentMs: number
) {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('submit_live_room_answer', {
    p_room_id: roomId,
    p_question_id: questionId,
    p_selected_option: selectedOption,
    p_time_spent_ms: timeSpentMs,
  });
  if (error) throw new Error(sanitizeUserMessage(error, 'Unable to record live answer.'));
  return data as {
    is_correct: boolean;
    correct_option: number;
    explanation: string;
    points_earned: number;
    total_score: number;
    current_streak: number;
  };
}

// --- ADMIN-ONLY PERFORMANCE LAB & DIAGNOSTICS (Bearer JWT validated server-side!) ---

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const ct = res.headers.get('content-type') || '';
  if (!res.ok) throw new Error(fallbackMsg);
  if (!ct.includes('application/json')) {
    throw new Error('Backend server API is not available on static hosting.');
  }
  return res.json() as Promise<T>;
}

export async function fetchAdminDiagnostics(): Promise<AdminDiagnosticsPayload> {
  const token = await getAccessToken();
  const res = await fetch('/api/supabase-status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<AdminDiagnosticsPayload>(res, 'Administrator authorization required for system diagnostics.');
}

export async function fetchPerformanceLabData(): Promise<PerformanceLabData> {
  const token = await getAccessToken();
  const res = await fetch('/api/performance/lab-data', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<PerformanceLabData>(res, 'Administrator authorization required for Performance Lab.');
}

export async function fetchPerformanceReportMarkdown(): Promise<{ filename: string; markdown: string }> {
  const token = await getAccessToken();
  const res = await fetch('/api/performance/report', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonOrThrow<{ filename: string; markdown: string }>(res, 'Unable to load assessment report.');
}

export async function downloadAdminExport(filename: string): Promise<void> {
  const token = await getAccessToken();
  const res = await fetch(`/api/performance/export/${encodeURIComponent(filename)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`${filename} has not been generated yet.`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchLiveDatabaseTelemetry(): Promise<DatabaseTelemetry | null> {
  const client = await initSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.rpc('get_database_telemetry');
  if (error) return null;
  return data as DatabaseTelemetry;
}

// --- ADMIN CRUD RPCs ---

export async function fetchAdminDashboardSummary() {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('get_admin_dashboard_summary');
  if (error) throw error;
  return data as {
    counts: Record<string, number>;
    subject_analytics: Array<{ id: number; name: string; attempts: number; answers: number; correct: number; accuracy: number }>;
    category_analytics: Array<{ id: number; name: string; attempts: number; answers: number; correct: number; accuracy: number }>;
    recent_attempts: Array<{
      id: number;
      user_id: string;
      display_name: string;
      email: string;
      mode: string;
      status: string;
      score: number;
      accuracy: number;
      total_questions: number;
      duration_seconds: number;
      started_at: string;
    }>;
  };
}

export async function fetchAdminUsers(): Promise<AppUser[]> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('admin_list_users');
  if (error) throw error;
  return (data || []) as AppUser[];
}

export async function updateAdminUserRole(userId: string, role: 'student' | 'admin') {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_set_user_role', { p_user_id: userId, p_role: role });
  if (error) throw error;
}

export async function fetchAdminQuestions(): Promise<AdminQuestion[]> {
  const sb = await requireSupabase();
  const { data, error } = await sb.rpc('admin_list_questions');
  if (error) throw error;
  return (data || []) as AdminQuestion[];
}

export async function createAdminSubject(payload: { name: string; slug: string; description: string; accent_color: string }) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_create_subject', {
    p_name: payload.name,
    p_slug: payload.slug,
    p_description: payload.description,
    p_accent_color: payload.accent_color,
  });
  if (error) throw error;
}

export async function deleteAdminSubject(id: number) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_delete_subject', { p_id: id });
  if (error) throw error;
}

export async function createAdminChapter(payload: { subject_id: number; name: string; chapter_number: number; description: string }) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_create_chapter', {
    p_subject_id: payload.subject_id,
    p_name: payload.name,
    p_chapter_number: payload.chapter_number,
    p_description: payload.description,
  });
  if (error) throw error;
}

export async function createAdminCategory(payload: { name: string; slug: string; description: string }) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_create_category', {
    p_name: payload.name,
    p_slug: payload.slug,
    p_description: payload.description,
  });
  if (error) throw error;
}

export async function createAdminQuestion(payload: {
  chapter_id: number;
  category_id: number;
  difficulty: Difficulty;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 1 | 2 | 3 | 4;
  explanation: string;
  points: number;
  time_limit_seconds: number;
}) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_create_question', {
    p_chapter_id: payload.chapter_id,
    p_category_id: payload.category_id,
    p_difficulty: payload.difficulty,
    p_question_text: payload.question_text,
    p_option_a: payload.option_a,
    p_option_b: payload.option_b,
    p_option_c: payload.option_c,
    p_option_d: payload.option_d,
    p_correct_option: payload.correct_option,
    p_explanation: payload.explanation,
    p_points: payload.points,
    p_time_limit_seconds: payload.time_limit_seconds,
  });
  if (error) throw error;
}

export async function deleteAdminQuestion(id: number) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_delete_question', { p_id: id });
  if (error) throw error;
}

export async function createAdminQuiz(payload: {
  title: string;
  slug: string;
  description: string;
  mode: QuizMode;
  difficulty: Difficulty | 'mixed';
  subject_id: number | null;
  chapter_id: number | null;
  category_id: number | null;
  time_per_question_seconds: number;
  question_count: number;
  is_featured: boolean;
  is_published: boolean;
}) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_create_quiz', {
    p_title: payload.title,
    p_slug: payload.slug,
    p_description: payload.description,
    p_mode: payload.mode,
    p_difficulty: payload.difficulty,
    p_subject_id: payload.subject_id,
    p_chapter_id: payload.chapter_id,
    p_category_id: payload.category_id,
    p_time_per_question_seconds: payload.time_per_question_seconds,
    p_question_count: payload.question_count,
    p_is_featured: payload.is_featured,
    p_is_published: payload.is_published,
  });
  if (error) throw error;
}

export async function deleteAdminQuiz(id: number) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_delete_quiz', { p_id: id });
  if (error) throw error;
}

export async function toggleAdminQuizPublished(id: number, is_published: boolean) {
  const sb = await requireSupabase();
  const { error } = await sb.rpc('admin_toggle_quiz_published', { p_id: id, p_is_published: is_published });
  if (error) throw error;
}
