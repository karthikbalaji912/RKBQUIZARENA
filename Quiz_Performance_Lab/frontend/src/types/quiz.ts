export type UserRole = 'student' | 'admin';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'impossible';
export type QuizDifficulty = Difficulty | 'mixed';
export type QuizMode =
  | 'practice'
  | 'timed'
  | 'survival'
  | 'impossible'
  | 'subject_challenge'
  | 'chapter_challenge';

export interface AppUser {
  id: string;
  display_name: string;
  email: string;
  role: UserRole;
  avatar_url?: string | null;
  bio?: string;
  xp: number;
  current_streak: number;
  best_streak: number;
  created_at: string;
  is_active: boolean;
}

export interface Subject {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  accent_color: string;
  is_active: boolean;
  created_at: string;
}

export interface Chapter {
  id: number;
  subject_id: number;
  subject_name?: string;
  name: string;
  chapter_number: number;
  description: string;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  created_at: string;
}

export interface Quiz {
  id: number;
  title: string;
  slug: string;
  description: string;
  mode: QuizMode;
  difficulty: QuizDifficulty;
  subject_id: number | null;
  subject_name?: string | null;
  chapter_id: number | null;
  chapter_name?: string | null;
  category_id: number | null;
  category_name?: string | null;
  time_per_question_seconds: number;
  question_count: number;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
}

export interface PlayQuestion {
  q_order: number;
  id: number;
  difficulty: Difficulty;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  points: number;
  time_limit_seconds: number;
  category_name: string;
  chapter_name: string;
  subject_name: string;
}

export interface AdminQuestion extends PlayQuestion {
  chapter_id: number;
  category_id: number;
  correct_option: 1 | 2 | 3 | 4;
  explanation: string;
  is_active: boolean;
  created_at: string;
}

export interface StartAttemptResponse {
  attempt_id: number;
  quiz_id: number | null;
  mode: QuizMode;
  total_questions: number;
  questions: PlayQuestion[];
}

export interface SubmitAnswerResponse {
  already_submitted: boolean;
  is_correct: boolean;
  correct_option: 1 | 2 | 3 | 4;
  explanation: string;
  points_earned: number;
  speed_bonus: number;
  streak_bonus: number;
  current_streak: number;
  max_streak: number;
  total_score: number;
  correct_count: number;
  incorrect_count: number;
  accuracy: number;
}

export interface CompleteAttemptResponse {
  attempt_id: number;
  status: string;
  score: number;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  accuracy: number;
  max_streak: number;
  duration_seconds: number;
  completed_at: string;
}

export interface UserPerformancePayload {
  user_id: string;
  user?: {
    id: string;
    display_name: string;
    role: string;
    xp: number;
    best_streak: number;
    created_at: string;
  } | null;
  overall: {
    total_attempts: number;
    completed_attempts: number;
    incomplete_attempts: number;
    total_questions_answered: number;
    correct_answers: number;
    incorrect_answers: number;
    overall_accuracy: number;
    average_score: number;
    total_score: number;
    average_completion_time_seconds: number;
  };
  performance_history: Array<{
    attempt_id: number;
    quiz_title: string;
    mode: QuizMode;
    status: string;
    score: number;
    total_questions: number;
    correct_count: number;
    accuracy: number;
    max_streak: number;
    duration_seconds: number;
    started_at: string;
    completed_at: string | null;
  }>;
  subjects: Array<{
    id: number;
    name: string;
    attempts: number;
    questions_answered: number;
    correct: number;
    incorrect: number;
    accuracy: number;
    performance_rank: number;
  }>;
  chapters: Array<{
    id: number;
    name: string;
    subject_id: number;
    subject_name: string;
    questions_answered: number;
    correct: number;
    incorrect: number;
    accuracy: number;
  }>;
  categories: Array<{
    id: number;
    name: string;
    attempts: number;
    questions_answered: number;
    correct: number;
    incorrect: number;
    accuracy: number;
  }>;
  difficulties?: Array<{
    difficulty: Difficulty;
    questions_answered: number;
    correct: number;
    incorrect: number;
    accuracy: number;
    avg_time_ms: number;
  }>;
  recent_questions: Array<{
    attempt_answer_id: number;
    question_id: number;
    question_text: string;
    difficulty: Difficulty;
    category: string;
    chapter: string;
    subject: string;
    selected_option: number | null;
    is_correct: boolean;
    time_spent_ms: number;
    points_earned: number;
    answered_at: string;
  }>;
}

export interface LeaderboardEntry {
  id: number;
  user_id: string;
  display_name: string;
  avatar_url?: string | null;
  quiz_id: number | null;
  quiz_title?: string | null;
  attempt_id: number;
  mode: QuizMode | 'global';
  score: number;
  accuracy: number;
  completion_time_seconds: number;
  max_streak: number;
  achieved_at: string;
}

export interface DiagnosticCheck {
  status: 'Applied' | 'Pending' | 'Verification Failed' | 'Connection Unavailable' | string;
  ok: boolean;
  detail: string;
  optimizationApplied?: boolean;
}

export interface AdminDiagnosticsPayload {
  authReady: DiagnosticCheck;
  postgresReady: DiagnosticCheck;
  migrationsState: DiagnosticCheck;
  analyticsReady: DiagnosticCheck;
  benchmarkEnvReady: DiagnosticCheck;
  healthPayload?: {
    ok: boolean;
    database: string;
    server_time: string;
    tables_count: number;
    connections_total: number;
    cache_hit_ratio: number;
  } | null;
}

export interface LiveRoomQuestion {
  q_order: number;
  id: number;
  difficulty: Difficulty;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  points: number;
  time_limit_seconds: number;
}

export interface LiveRoomParticipant {
  user_id: string;
  display_name: string;
  score: number;
  correct_count: number;
  current_streak: number;
}

export interface LiveRoomState {
  id: string;
  room_code: string;
  quiz_id: number;
  quiz_title: string;
  host_user_id: string;
  status: 'lobby' | 'active' | 'finished';
  current_question_index: number;
  participants: LiveRoomParticipant[];
  questions: LiveRoomQuestion[];
}

export interface K6StageRow {
  phase: 'baseline' | 'optimized' | string;
  vus: number;
  total_requests: number;
  successful_requests?: number;
  failed_requests: number;
  error_rate_pct: number;
  rps: number;
  avg_ms: number;
  med_ms: number;
  p90_ms: number;
  p95_ms: number;
  p99_ms: number;
  max_ms?: number;
  http_errors?: number;
  db_errors?: number;
  timeouts?: number;
  connection_failures?: number;
  dropped_iterations?: number;
}

export interface K6ComparisonRow {
  vus: number;
  before_avg_ms: number;
  after_avg_ms: number;
  avg_improvement_pct: number;
  before_p95_ms: number;
  after_p95_ms: number;
  p95_improvement_pct: number;
  before_p99_ms: number;
  after_p99_ms: number;
  before_rps: number;
  after_rps: number;
  rps_change_pct: number;
  before_error_rate_pct: number;
  after_error_rate_pct: number;
}

export interface ExplainSummary {
  execution_time_ms?: number | null;
  planning_time_ms?: number | null;
  shared_hit_blocks?: number | null;
  shared_read_blocks?: number | null;
  temp_read_blocks?: number | null;
  temp_written_blocks?: number | null;
  wal_records?: number | null;
  wal_bytes?: number | null;
  text_plan: string;
}

export interface DatabaseTelemetry {
  database_size_bytes: number;
  database_size_pretty: string;
  quiz_indexes_size_bytes: number;
  quiz_indexes_size_pretty: string;
  tables_count?: number;
  postgres_version: string;
  cache_hit_ratio?: number;
  buffer_stats?: {
    blks_hit: number;
    blks_read: number;
    temp_files: number;
    temp_bytes: number;
    deadlocks: number;
    xact_commit: number;
    xact_rollback: number;
  };
  connections?: {
    active: number;
    idle: number;
    total: number;
    max_connections: number;
  };
  host_metrics?: {
    cpu_utilization: string;
    memory_usage: string;
    disk_reads_iops: string;
    disk_writes_iops: string;
  };
  dataset_counts?: {
    users: number;
    subjects: number;
    chapters: number;
    categories: number;
    questions: number;
    quizzes: number;
    attempts: number;
    answers: number;
  };
  tables: Array<{
    table_name: string;
    estimated_rows: number;
    dead_tuples: number;
    seq_scan: number;
    idx_scan: number;
    total_bytes: number;
    total_size: string;
    index_size: string;
  }>;
  indexes: Array<{
    table_name: string;
    index_name: string;
    idx_scan: number;
    idx_tup_read: number;
    idx_tup_fetch: number;
    idx_bytes: number;
    index_size: string;
  }>;
}

export interface PerformanceLabData {
  hasMeasuredK6: boolean;
  hasMeasuredExplain: boolean;
  beforeLoadResults: K6StageRow[];
  afterLoadResults: K6StageRow[];
  comparisonResults?: K6ComparisonRow[];
  vuStagesStatus?: Array<{
    vus: number;
    baselineStatus: 'Completed' | 'Not executed' | string;
    optimizedStatus: 'Completed' | 'Not executed' | string;
  }>;
  dbBenchmark: {
    baseline?: ExplainSummary;
    optimized?: ExplainSummary;
    correctness?: {
      sample_users_checked: number;
      exact_matches: number;
      mismatches: number;
      zero_attempt_user_id?: string;
      zero_attempt_user_matches: boolean;
      incomplete_attempt_users_checked?: number;
      incomplete_attempt_users_matched?: number;
      all_passed?: boolean;
    };
    telemetry?: DatabaseTelemetry;
  } | null;
  availableArtifacts?: Record<string, boolean>;
}
