-- QUIZARENA — Migration 004: Baseline Analytics Query & RPC
-- Includes full Section 5 telemetry: user info, completed vs incomplete attempts,
-- average_score, subject/chapter/category/difficulty breakdowns, history, and recent questions.

create or replace function quiz.get_user_quiz_performance_baseline(p_user_id uuid)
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
user_attempts as (
    select a.id, a.quiz_id, a.mode, a.status, a.score, a.total_questions,
           a.correct_count, a.incorrect_count, a.accuracy, a.max_streak,
           a.duration_seconds, a.started_at, a.completed_at
    from quiz.quiz_attempts a
    where a.user_id = p_user_id
),
overall as (
    select
        count(*)::int as total_attempts,
        count(*) filter (where status = 'completed')::int as completed_attempts,
        count(*) filter (where status <> 'completed')::int as incomplete_attempts,
        coalesce((
            select count(*)
            from user_attempts ua
            join quiz.attempt_answers aa on aa.attempt_id = ua.id
        ), 0)::int as total_questions_answered,
        coalesce((
            select count(*) filter (where aa.is_correct)
            from user_attempts ua
            join quiz.attempt_answers aa on aa.attempt_id = ua.id
        ), 0)::int as correct_answers,
        coalesce((
            select count(*) filter (where not aa.is_correct)
            from user_attempts ua
            join quiz.attempt_answers aa on aa.attempt_id = ua.id
        ), 0)::int as incorrect_answers,
        coalesce((
            select round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(*), 0), 2)
            from user_attempts ua
            join quiz.attempt_answers aa on aa.attempt_id = ua.id
        ), 0.00) as overall_accuracy,
        coalesce(round(avg(score) filter (where status = 'completed'), 2), 0.00) as average_score,
        coalesce(sum(score) filter (where status = 'completed'), 0)::bigint as total_score,
        coalesce(round(avg(duration_seconds) filter (where status = 'completed'), 2), 0.00) as average_completion_time_seconds
    from user_attempts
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
    select s.id,
           s.name,
           count(distinct ua.id)::int as attempts,
           count(aa.id)::int as questions_answered,
           count(*) filter (where aa.is_correct)::int as correct,
           count(*) filter (where not aa.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(aa.id), 0), 2), 0.00) as accuracy
    from user_attempts ua
    join quiz.attempt_answers aa on aa.attempt_id = ua.id
    join quiz.questions q on q.id = aa.question_id
    join quiz.chapters ch on ch.id = q.chapter_id
    join quiz.subjects s on s.id = ch.subject_id
    group by s.id, s.name
),
subject_stats as (
    select sa.*,
           dense_rank() over (order by sa.accuracy desc, sa.correct desc, sa.id asc)::int as performance_rank
    from subject_agg sa
),
chapter_stats as (
    select ch.id,
           ch.name,
           s.id as subject_id,
           s.name as subject_name,
           count(aa.id)::int as questions_answered,
           count(*) filter (where aa.is_correct)::int as correct,
           count(*) filter (where not aa.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(aa.id), 0), 2), 0.00) as accuracy
    from user_attempts ua
    join quiz.attempt_answers aa on aa.attempt_id = ua.id
    join quiz.questions q on q.id = aa.question_id
    join quiz.chapters ch on ch.id = q.chapter_id
    join quiz.subjects s on s.id = ch.subject_id
    group by ch.id, ch.name, s.id, s.name
),
category_stats as (
    select c.id,
           c.name,
           count(distinct ua.id)::int as attempts,
           count(aa.id)::int as questions_answered,
           count(*) filter (where aa.is_correct)::int as correct,
           count(*) filter (where not aa.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(aa.id), 0), 2), 0.00) as accuracy
    from user_attempts ua
    join quiz.attempt_answers aa on aa.attempt_id = ua.id
    join quiz.questions q on q.id = aa.question_id
    join quiz.categories c on c.id = q.category_id
    group by c.id, c.name
),
difficulty_stats as (
    select q.difficulty,
           count(aa.id)::int as questions_answered,
           count(*) filter (where aa.is_correct)::int as correct,
           count(*) filter (where not aa.is_correct)::int as incorrect,
           coalesce(round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(aa.id), 0), 2), 0.00) as accuracy,
           coalesce(round(avg(aa.time_spent_ms), 2), 0.00) as avg_time_ms
    from user_attempts ua
    join quiz.attempt_answers aa on aa.attempt_id = ua.id
    join quiz.questions q on q.id = aa.question_id
    group by q.difficulty
),
recent_questions as (
    select aa.id as attempt_answer_id,
           q.id as question_id,
           q.question_text,
           q.difficulty,
           c.name as category,
           ch.name as chapter,
           s.name as subject,
           aa.selected_option,
           aa.is_correct,
           aa.time_spent_ms,
           aa.points_earned,
           aa.answered_at
    from user_attempts ua
    join quiz.attempt_answers aa on aa.attempt_id = ua.id
    join quiz.questions q on q.id = aa.question_id
    join quiz.categories c on c.id = q.category_id
    join quiz.chapters ch on ch.id = q.chapter_id
    join quiz.subjects s on s.id = ch.subject_id
    order by aa.answered_at desc, aa.id desc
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

    return quiz.get_user_quiz_performance_baseline(v_target_user);
end;
$$;

revoke all on function quiz.get_user_quiz_performance_baseline(uuid) from public, anon, authenticated;
revoke all on function public.get_user_quiz_performance(uuid) from public, anon;
grant execute on function quiz.get_user_quiz_performance_baseline(uuid) to service_role;
grant execute on function public.get_user_quiz_performance(uuid) to authenticated, service_role;
