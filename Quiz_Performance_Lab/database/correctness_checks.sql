-- QUIZARENA — Comprehensive Correctness Verification Suite
-- Verifies exact JSONB equivalence across standard, zero-attempt, incomplete-attempt, and heavy users.

-- 1. Primary benchmark user check
select md5('quiz-user-1')::uuid as user_id,
       quiz.get_user_quiz_performance_baseline(md5('quiz-user-1')::uuid)
       = quiz.get_user_quiz_performance_optimized(md5('quiz-user-1')::uuid)
       as primary_user_matches;

-- 2. Zero-attempt user edge case
with zero_u as (
    select u.id
    from quiz.app_users u
    left join quiz.quiz_attempts a on a.user_id = u.id
    where a.id is null
    limit 1
)
select id as zero_attempt_user,
       quiz.get_user_quiz_performance_baseline(id)
       = quiz.get_user_quiz_performance_optimized(id)
       as zero_attempt_matches
from zero_u;

-- 3. Users with incomplete (in_progress / abandoned) attempts edge case
with incomplete_u as (
    select distinct user_id as id
    from quiz.quiz_attempts
    where status <> 'completed'
    limit 10
)
select count(*) as incomplete_users_checked,
       count(*) filter (
           where quiz.get_user_quiz_performance_baseline(id)
               = quiz.get_user_quiz_performance_optimized(id)
       ) as exact_matches
from incomplete_u;

-- 4. Diverse 50-user cohort (earliest, latest, heaviest activity)
with test_users as (
    (select id from quiz.app_users order by created_at asc, id asc limit 20)
    union
    (select id from quiz.app_users order by created_at desc, id desc limit 15)
    union
    (select user_id as id
     from quiz.quiz_attempts
     group by user_id
     order by count(*) desc, user_id asc
     limit 15)
)
select count(*) as total_checked,
       count(*) filter (
           where quiz.get_user_quiz_performance_baseline(id)
               = quiz.get_user_quiz_performance_optimized(id)
       ) as exact_matches,
       count(*) filter (
           where quiz.get_user_quiz_performance_baseline(id)
              is distinct from quiz.get_user_quiz_performance_optimized(id)
       ) as mismatches
from test_users;

-- 5. Referential & score consistency checks
select count(*) as orphaned_attempts
from quiz.quiz_attempts a
left join quiz.app_users u on u.id = a.user_id
where u.id is null;

select count(*) as score_mismatched_attempts
from (
    select a.id, a.correct_count, count(*) filter (where aa.is_correct) as actual_correct
    from quiz.quiz_attempts a
    join quiz.attempt_answers aa on aa.attempt_id = a.id
    group by a.id, a.correct_count
    having a.correct_count <> count(*) filter (where aa.is_correct)
) m;
