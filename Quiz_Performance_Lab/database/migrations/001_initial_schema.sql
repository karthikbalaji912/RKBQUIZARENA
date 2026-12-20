-- QUIZARENA — Migration 001: Normalized Core Quiz Schema (11 Required Tables + Live Rooms)
-- Safe & non-destructive by default. Run on a dedicated Supabase / PostgreSQL database.

create extension if not exists pgcrypto;

create schema if not exists quiz;

-- 1. app_users
create table if not exists quiz.app_users (
    id uuid primary key default gen_random_uuid(),
    display_name text not null check (length(trim(display_name)) >= 2),
    email text not null unique,
    role text not null default 'student' check (role in ('student', 'admin')),
    avatar_url text,
    bio text not null default '',
    xp bigint not null default 0 check (xp >= 0),
    current_streak int not null default 0 check (current_streak >= 0),
    best_streak int not null default 0 check (best_streak >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    is_active boolean not null default true
);

-- 2. subjects
create table if not exists quiz.subjects (
    id bigint generated always as identity primary key,
    name text not null unique,
    slug text not null unique,
    description text not null default '',
    icon text not null default 'BookOpen',
    accent_color text not null default '#00F5FF',
    is_active boolean not null default true,
    created_at timestamptz not null default now()
);

-- 3. chapters
create table if not exists quiz.chapters (
    id bigint generated always as identity primary key,
    subject_id bigint not null references quiz.subjects(id) on delete cascade,
    name text not null,
    chapter_number int not null check (chapter_number > 0),
    description text not null default '',
    created_at timestamptz not null default now(),
    unique (subject_id, chapter_number),
    unique (subject_id, name)
);

-- 4. categories
create table if not exists quiz.categories (
    id bigint generated always as identity primary key,
    name text not null unique,
    slug text not null unique,
    description text not null default '',
    created_at timestamptz not null default now()
);

-- 5. questions
create table if not exists quiz.questions (
    id bigint generated always as identity primary key,
    chapter_id bigint not null references quiz.chapters(id) on delete restrict,
    category_id bigint not null references quiz.categories(id) on delete restrict,
    difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'expert', 'impossible')),
    question_text text not null check (length(trim(question_text)) > 0),
    option_a text not null,
    option_b text not null,
    option_c text not null,
    option_d text not null,
    correct_option smallint not null check (correct_option between 1 and 4),
    explanation text not null default '',
    points int not null default 100 check (points > 0),
    time_limit_seconds int not null default 30 check (time_limit_seconds between 5 and 300),
    created_by uuid references quiz.app_users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    is_active boolean not null default true
);

-- 6. quizzes
create table if not exists quiz.quizzes (
    id bigint generated always as identity primary key,
    title text not null check (length(trim(title)) >= 2),
    slug text not null unique,
    description text not null default '',
    mode text not null check (mode in ('practice', 'timed', 'survival', 'impossible', 'subject_challenge', 'chapter_challenge')),
    difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'expert', 'impossible', 'mixed')),
    subject_id bigint references quiz.subjects(id) on delete set null,
    chapter_id bigint references quiz.chapters(id) on delete set null,
    category_id bigint references quiz.categories(id) on delete set null,
    time_per_question_seconds int not null default 25 check (time_per_question_seconds between 5 and 300),
    question_count int not null default 10 check (question_count > 0),
    is_featured boolean not null default false,
    is_published boolean not null default true,
    created_by uuid references quiz.app_users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 7. quiz_questions
create table if not exists quiz.quiz_questions (
    id bigint generated always as identity primary key,
    quiz_id bigint not null references quiz.quizzes(id) on delete cascade,
    question_id bigint not null references quiz.questions(id) on delete cascade,
    question_order int not null check (question_order > 0),
    unique (quiz_id, question_id),
    unique (quiz_id, question_order)
);

-- 8. quiz_attempts
create table if not exists quiz.quiz_attempts (
    id bigint generated always as identity primary key,
    user_id uuid not null references quiz.app_users(id) on delete cascade,
    quiz_id bigint references quiz.quizzes(id) on delete set null,
    mode text not null default 'practice' check (mode in ('practice', 'timed', 'survival', 'impossible', 'subject_challenge', 'chapter_challenge')),
    status text not null default 'completed' check (status in ('in_progress', 'completed', 'abandoned')),
    started_at timestamptz not null default now(),
    completed_at timestamptz,
    total_questions int not null check (total_questions > 0),
    correct_count int not null default 0 check (correct_count >= 0),
    incorrect_count int not null default 0 check (incorrect_count >= 0),
    score int not null default 0 check (score >= 0),
    max_streak int not null default 0 check (max_streak >= 0),
    accuracy numeric(5,2) not null default 0 check (accuracy >= 0 and accuracy <= 100),
    duration_seconds int not null default 0 check (duration_seconds >= 0),
    check (completed_at is null or completed_at >= started_at)
);

-- 9. attempt_answers
create table if not exists quiz.attempt_answers (
    id bigint generated always as identity primary key,
    attempt_id bigint not null references quiz.quiz_attempts(id) on delete cascade,
    question_id bigint not null references quiz.questions(id) on delete restrict,
    selected_option smallint check (selected_option is null or selected_option between 1 and 4),
    is_correct boolean not null default false,
    time_spent_ms int not null default 0 check (time_spent_ms >= 0),
    points_earned int not null default 0 check (points_earned >= 0),
    streak_at_answer int not null default 0 check (streak_at_answer >= 0),
    answered_at timestamptz not null default now(),
    unique (attempt_id, question_id)
);

-- 10. user_performance
create table if not exists quiz.user_performance (
    user_id uuid primary key references quiz.app_users(id) on delete cascade,
    total_attempts int not null default 0 check (total_attempts >= 0),
    total_questions_answered int not null default 0 check (total_questions_answered >= 0),
    correct_answers int not null default 0 check (correct_answers >= 0),
    incorrect_answers int not null default 0 check (incorrect_answers >= 0),
    overall_accuracy numeric(5,2) not null default 0 check (overall_accuracy >= 0 and overall_accuracy <= 100),
    total_score bigint not null default 0 check (total_score >= 0),
    avg_duration_seconds numeric(10,2) not null default 0 check (avg_duration_seconds >= 0),
    best_streak int not null default 0 check (best_streak >= 0),
    last_attempt_at timestamptz,
    updated_at timestamptz not null default now()
);

-- 11. leaderboard_entries
create table if not exists quiz.leaderboard_entries (
    id bigint generated always as identity primary key,
    user_id uuid not null references quiz.app_users(id) on delete cascade,
    quiz_id bigint references quiz.quizzes(id) on delete cascade,
    attempt_id bigint unique references quiz.quiz_attempts(id) on delete cascade,
    mode text not null check (mode in ('practice', 'timed', 'survival', 'impossible', 'subject_challenge', 'chapter_challenge', 'global')),
    score int not null check (score >= 0),
    accuracy numeric(5,2) not null check (accuracy >= 0 and accuracy <= 100),
    completion_time_seconds int not null check (completion_time_seconds >= 0),
    max_streak int not null default 0 check (max_streak >= 0),
    achieved_at timestamptz not null default now()
);

-- Optional Multiplayer Synchronized Rooms (Supabase Realtime)
create table if not exists quiz.live_rooms (
    id uuid primary key default gen_random_uuid(),
    room_code text not null unique check (length(room_code) = 6),
    quiz_id bigint not null references quiz.quizzes(id) on delete cascade,
    host_user_id uuid not null references quiz.app_users(id) on delete cascade,
    status text not null default 'lobby' check (status in ('lobby', 'active', 'finished')),
    current_question_index int not null default 0 check (current_question_index >= 0),
    created_at timestamptz not null default now(),
    started_at timestamptz,
    ended_at timestamptz
);

create table if not exists quiz.live_room_participants (
    id bigint generated always as identity primary key,
    room_id uuid not null references quiz.live_rooms(id) on delete cascade,
    user_id uuid not null references quiz.app_users(id) on delete cascade,
    score int not null default 0 check (score >= 0),
    correct_count int not null default 0 check (correct_count >= 0),
    current_streak int not null default 0 check (current_streak >= 0),
    joined_at timestamptz not null default now(),
    unique (room_id, user_id)
);

-- Timestamp trigger helper
create or replace function quiz.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists trg_app_users_updated_at on quiz.app_users;
create trigger trg_app_users_updated_at
before update on quiz.app_users
for each row execute function quiz.set_updated_at();

drop trigger if exists trg_questions_updated_at on quiz.questions;
create trigger trg_questions_updated_at
before update on quiz.questions
for each row execute function quiz.set_updated_at();

drop trigger if exists trg_quizzes_updated_at on quiz.quizzes;
create trigger trg_quizzes_updated_at
before update on quiz.quizzes
for each row execute function quiz.set_updated_at();

drop trigger if exists trg_user_performance_updated_at on quiz.user_performance;
create trigger trg_user_performance_updated_at
before update on quiz.user_performance
for each row execute function quiz.set_updated_at();
