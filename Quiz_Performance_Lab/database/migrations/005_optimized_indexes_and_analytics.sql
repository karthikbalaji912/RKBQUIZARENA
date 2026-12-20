-- QUIZARENA — Migration 005: Justified Indexes & Optimized Analytics Query/RPC
-- Replaces repeated scans/joins in baseline with targeted covering indexes + single-pass CTE materialization.

create index if not exists idx_quiz_attempts_user_completed
    on quiz.quiz_attempts (user_id, completed_at desc nulls last, id desc)
    include (quiz_id, mode, status, score, total_questions, correct_count, incorrect_count, accuracy, max_streak, duration_seconds, started_at);

create index if not exists idx_attempt_answers_attempt_answered
    on quiz.attempt_answers (attempt_id, answered_at desc, id desc)
    include (question_id, selected_option, is_correct, time_spent_ms, points_earned);

create index if not exists idx_chapters_subject_cover
    on quiz.chapters (subject_id)
    include (name, chapter_number);

create index if not exists idx_questions_chapter_category
    on quiz.questions (chapter_id, category_id, difficulty)
    where is_active = true;

create index if not exists idx_quiz_questions_quiz_order
    on quiz.quiz_questions (quiz_id, question_order)
    include (question_id);

create index if not exists idx_leaderboard_mode_score
    on quiz.leaderboard_entries (mode, score desc, completion_time_seconds asc, id asc)
    include (user_id, accuracy, max_streak, achieved_at);

analyze quiz.app_users;
analyze quiz.subjects;
analyze quiz.chapters;
analyze quiz.categories;
analyze quiz.questions;
analyze quiz.quizzes;
analyze quiz.quiz_questions;
analyze quiz.quiz_attempts;
analyze quiz.attempt_answers;
analyze quiz.user_performance;
analyze quiz.leaderboard_entries;

create or replace function quiz.get_user_quiz_performance_optimized(p_user_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = quiz, public
as $$
with user_info as (
    select u.id, u.display_name, u.role, u.xp, u.best_streak, u.created_at
    from quiz.app_users u
    where u.id = p_user_id
),
user_attempts as materialized (
    select a.id, a.quiz_id, a.mode, a.status, a.score, a.total_questions,
           a.correct_count, a.incorrect_count, a.accuracy, a.max_streak,
           a.duration_seconds, a.started_at, a.completed_at
    from quiz.quiz_attempts a
    where a.user_id = p_user_id
),
user_answers as materialized (
    select aa.id as attempt_answer_id,
           ua.id as attempt_id,
           aa.question_id,
           aa.selected_option,
           aa.is_correct,
           aa.time_spent_ms,
           aa.points_earned,
           aa.answered_at,
           q.question_text,
           q.difficulty,
           c.id as category_id,
           c.name as category_name,
           ch.id as chapter_id,
           ch.name as chapter_name,
           s.id as subject_id,
           s.name as subject_name
    from user_attempts ua
    join quiz.attempt_answers aa on aa.attempt_id = ua.id
    join quiz.questions q on q.id = aa.question_id
    join quiz.categories c on c.id = q.category_id
    join quiz.chapters ch on ch.id = q.chapter_id
    join quiz.subjects s on s.id = ch.subject_id
),
attempt_summary as (
    select count(*)::int as total_attempts,
           count(*) filter (where status = 'completed')::int as completed_attempts,
           count(*) filter (where status <> 'completed')::int as incomplete_attempts,
           coalesce(round(avg(score) filter (where status = 'completed'), 2), 0.00) as average_score,
           coalesce(sum(score) filter (where status = 'completed'), 0)::bigint as total_score,
           coalesce(round(avg(duration_seconds) filter (where status = 'completed'), 2), 0.00) as average_completion_time_seconds
    from user_attempts
),
answer_summary as (
    select count(*)::int as total_questions_answered,
           count(*) filter (where is_correct)::int as correct_answers,
           count(*) filter (where not is_correct)::int as incorrect_answers,
           coalesce(round(100.0 * count(*) filter (where is_correct) / nullif(count(*), 0), 2), 0.00) as overall_accuracy
    from user_answers
),
overall as (
    select ats.total_attempts,
           ats.completed_attempts,
           ats.incomplete_attempts,
           ans.total_questions_answered,
           ans.correct_answers,
           ans.incorrect_answers,
           ans.overall_accuracy,
           ats.average_score,
           ats.total_score,
           ats.average_completion_time_seconds
    from attempt_summary ats
    cross join answer_summary ans
),
performance_history as (
    select ua.id as attempt_id,
           coalesce(qz.title, initcap(replace(ua.mode, '_', ' ')) || ' Session') as quiz_title,
           ua.mode,
           ua.status,
           ua.score,
           ua.total_questions,
           ua.correct_count,
           ua.accuracy,
           ua.max_streak,
           ua.duration_seconds,
           ua.started_at,
           ua.completed_at
    from user_attempts ua
    left join quiz.quizzes qz on qz.id = ua.quiz_id
    order by coalesce(ua.completed_at, ua.started_at) desc, ua.id desc
    limit 30
),
subject_agg as (
    select ua.subject_id as id,
           ua.subject_name as name,
           count(distinct ua.attempt_id)::int as attempts,
           count(*)::int as questions_answered,
           count(*) filter (where ua.is_correct)::int as correct,
           count(*) filter (where not ua.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where ua.is_correct) / nullif(count(*), 0), 2), 0.00) as accuracy
    from user_answers ua
    group by ua.subject_id, ua.subject_name
),
subject_stats as (
    select sa.*,
           dense_rank() over (order by sa.accuracy desc, sa.correct desc, sa.id asc)::int as performance_rank
    from subject_agg sa
),
chapter_stats as (
    select ua.chapter_id as id,
           ua.chapter_name as name,
           ua.subject_id,
           ua.subject_name,
           count(*)::int as questions_answered,
           count(*) filter (where ua.is_correct)::int as correct,
           count(*) filter (where not ua.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where ua.is_correct) / nullif(count(*), 0), 2), 0.00) as accuracy
    from user_answers ua
    group by ua.chapter_id, ua.chapter_name, ua.subject_id, ua.subject_name
),
category_stats as (
    select ua.category_id as id,
           ua.category_name as name,
           count(distinct ua.attempt_id)::int as attempts,
           count(*)::int as questions_answered,
           count(*) filter (where ua.is_correct)::int as correct,
           count(*) filter (where not ua.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where ua.is_correct) / nullif(count(*), 0), 2), 0.00) as accuracy
    from user_answers ua
    group by ua.category_id, ua.category_name
),
difficulty_stats as (
    select ua.difficulty,
           count(*)::int as questions_answered,
           count(*) filter (where ua.is_correct)::int as correct,
           count(*) filter (where not ua.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where ua.is_correct) / nullif(count(*), 0), 2), 0.00) as accuracy,
           coalesce(round(avg(ua.time_spent_ms), 2), 0.00) as avg_time_ms
    from user_answers ua
    group by ua.difficulty
),
recent_questions as (
    select ua.attempt_answer_id,
           ua.question_id,
           ua.question_text,
           ua.difficulty,
           ua.category_name as category,
           ua.chapter_name as chapter,
           ua.subject_name as subject,
           ua.selected_option,
           ua.is_correct,
           ua.time_spent_ms,
           ua.points_earned,
           ua.answered_at
    from user_answers ua
    order by ua.answered_at desc, ua.attempt_answer_id desc
    limit 25
)
select jsonb_build_object(
    'user_id', p_user_id,
    'user', (select to_jsonb(ui) from user_info ui),
    'overall', (select to_jsonb(o) from overall o),
    'performance_history', coalesce((select jsonb_agg(to_jsonb(ph) order by coalesce(ph.completed_at, ph.started_at) desc, ph.attempt_id desc) from performance_history ph), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(to_jsonb(x) order by x.accuracy desc, x.id asc) from subject_stats x), '[]'::jsonb),
    'chapters', coalesce((select jsonb_agg(to_jsonb(x) order by x.accuracy desc, x.id asc) from chapter_stats x), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(to_jsonb(x) order by x.accuracy desc, x.id asc) from category_stats x), '[]'::jsonb),
    'difficulties', coalesce((select jsonb_agg(to_jsonb(x) order by x.difficulty asc) from difficulty_stats x), '[]'::jsonb),
    'recent_questions', coalesce((select jsonb_agg(to_jsonb(x) order by x.answered_at desc, x.attempt_answer_id desc) from recent_questions x), '[]'::jsonb)
);
$$;

create or replace function public.get_user_quiz_performance(p_user_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
declare
    v_target_user uuid;
begin
    if auth.role() = 'service_role' or quiz.is_admin() then
        v_target_user := coalesce(p_user_id, auth.uid());
    elsif auth.uid() is not null then
        if p_user_id is not null and p_user_id <> auth.uid() then
            raise exception 'Access denied: cannot query another user''s private performance';
        end if;
        v_target_user := auth.uid();
    else
        raise exception 'Authentication required';
    end if;

    return quiz.get_user_quiz_performance_optimized(v_target_user);
end;
$$;

revoke all on function quiz.get_user_quiz_performance_optimized(uuid) from public, anon, authenticated;
revoke all on function public.get_user_quiz_performance(uuid) from public, anon;
grant execute on function quiz.get_user_quiz_performance_optimized(uuid) to service_role;
grant execute on function public.get_user_quiz_performance(uuid) to authenticated, service_role;
