-- QUIZARENA — Baseline Relational Query & EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS)
-- Run BEFORE creating secondary indexes in database/indexes.sql.
-- Mirrors quiz.get_user_quiz_performance_baseline(uuid) directly.

EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS)
with user_info as (
    select u.id, u.display_name, u.role, u.xp, u.best_streak, u.created_at
    from quiz.app_users u
    where u.id = md5('quiz-user-1')::uuid
),
user_attempts as (
    select a.id, a.quiz_id, a.mode, a.status, a.score, a.total_questions,
           a.correct_count, a.incorrect_count, a.accuracy, a.max_streak,
           a.duration_seconds, a.started_at, a.completed_at
    from quiz.quiz_attempts a
    where a.user_id = md5('quiz-user-1')::uuid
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
    'user_id', md5('quiz-user-1')::uuid,
    'user', (select to_jsonb(ui) from user_info ui),
    'overall', (select to_jsonb(o) from overall o),
    'performance_history', coalesce((select jsonb_agg(to_jsonb(ph) order by coalesce(ph.completed_at, ph.started_at) desc, ph.attempt_id desc) from performance_history ph), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(to_jsonb(x) order by x.accuracy desc, x.id asc) from subject_stats x), '[]'::jsonb),
    'chapters', coalesce((select jsonb_agg(to_jsonb(x) order by x.accuracy desc, x.id asc) from chapter_stats x), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(to_jsonb(x) order by x.accuracy desc, x.id asc) from category_stats x), '[]'::jsonb),
    'difficulties', coalesce((select jsonb_agg(to_jsonb(x) order by x.difficulty asc) from difficulty_stats x), '[]'::jsonb),
    'recent_questions', coalesce((select jsonb_agg(to_jsonb(x) order by x.answered_at desc, x.attempt_answer_id desc) from recent_questions x), '[]'::jsonb)
);

select relname as table_name,
       n_live_tup as estimated_rows,
       n_dead_tup as dead_tuples,
       pg_size_pretty(pg_total_relation_size(relid)) as total_size,
       pg_size_pretty(pg_indexes_size(relid)) as index_size
from pg_stat_user_tables
where schemaname = 'quiz'
order by pg_total_relation_size(relid) desc;
