-- QUIZARENA — Migration 003: Gameplay RPCs, Server-Side Grading, User Profile, Multiplayer & Admin RPCs
-- All answer grading happens server-side so correct_option is never leaked before submission.

-- 1. Get current authenticated user profile (auto-creates row if missing)
create or replace function public.get_my_profile()
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_user jsonb;
begin
    if v_uid is null then
        return null;
    end if;

    insert into quiz.app_users (id, display_name, email)
    select v_uid,
           coalesce(nullif(trim((select raw_user_meta_data->>'display_name' from auth.users where id = v_uid)), ''), 'Player'),
           coalesce((select email from auth.users where id = v_uid), v_uid::text || '@quizarena.local')
    on conflict (id) do nothing;

    insert into quiz.user_performance (user_id)
    values (v_uid)
    on conflict (user_id) do nothing;

    select jsonb_build_object(
        'id', u.id,
        'display_name', u.display_name,
        'email', u.email,
        'role', u.role,
        'avatar_url', u.avatar_url,
        'bio', u.bio,
        'xp', u.xp,
        'current_streak', u.current_streak,
        'best_streak', u.best_streak,
        'created_at', u.created_at,
        'is_active', u.is_active
    ) into v_user
    from quiz.app_users u
    where u.id = v_uid;

    return v_user;
end;
$$;

-- 2. Start a quiz attempt (creates quiz_attempts row & returns sanitized questions WITHOUT correct_option)
create or replace function public.start_quiz_attempt(
    p_quiz_id bigint default null,
    p_mode text default 'practice',
    p_subject_id bigint default null,
    p_chapter_id bigint default null,
    p_difficulty text default null,
    p_question_count int default 10
)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_quiz record;
    v_mode text := coalesce(p_mode, 'practice');
    v_diff text := case
        when p_difficulty is not null then p_difficulty
        when coalesce(p_mode, 'practice') = 'impossible' then 'impossible'
        else null
    end;
    v_limit int := greatest(1, least(coalesce(p_question_count, 10), 50));
    v_attempt_id bigint;
    v_questions jsonb;
    v_actual_count int;
begin
    if v_uid is null then
        raise exception 'Authentication required to start a quiz attempt';
    end if;

    insert into quiz.app_users (id, display_name, email)
    select v_uid,
           coalesce(nullif(trim((select raw_user_meta_data->>'display_name' from auth.users where id = v_uid)), ''), 'Player'),
           coalesce((select email from auth.users where id = v_uid), v_uid::text || '@quizarena.local')
    on conflict (id) do nothing;

    if p_quiz_id is not null then
        select * into v_quiz from quiz.quizzes where id = p_quiz_id and (is_published = true or quiz.is_admin());
        if not found then
            raise exception 'Quiz not found or unavailable';
        end if;
        v_mode := v_quiz.mode;
        v_limit := v_quiz.question_count;

        select jsonb_agg(to_jsonb(qrow) order by qrow.q_order), count(*)
        into v_questions, v_actual_count
        from (
            select qq.question_order as q_order,
                   q.id, q.difficulty, q.question_text,
                   q.option_a, q.option_b, q.option_c, q.option_d,
                   q.points, coalesce(v_quiz.time_per_question_seconds, q.time_limit_seconds) as time_limit_seconds,
                   c.name as category_name, ch.name as chapter_name, s.name as subject_name
            from quiz.quiz_questions qq
            join quiz.questions q on q.id = qq.question_id and q.is_active = true
            join quiz.categories c on c.id = q.category_id
            join quiz.chapters ch on ch.id = q.chapter_id
            join quiz.subjects s on s.id = ch.subject_id
            where qq.quiz_id = p_quiz_id
            order by qq.question_order asc
            limit v_limit
        ) qrow;

        if coalesce(v_actual_count, 0) = 0 then
            select jsonb_agg(to_jsonb(qrow) order by qrow.q_order), count(*)
            into v_questions, v_actual_count
            from (
                select row_number() over (order by random()) as q_order,
                       q.id, q.difficulty, q.question_text,
                       q.option_a, q.option_b, q.option_c, q.option_d,
                       q.points, coalesce(v_quiz.time_per_question_seconds, q.time_limit_seconds) as time_limit_seconds,
                       c.name as category_name, ch.name as chapter_name, s.name as subject_name
                from quiz.questions q
                join quiz.categories c on c.id = q.category_id
                join quiz.chapters ch on ch.id = q.chapter_id
                join quiz.subjects s on s.id = ch.subject_id
                where q.is_active = true
                  and (v_quiz.subject_id is null or ch.subject_id = v_quiz.subject_id)
                  and (v_quiz.chapter_id is null or q.chapter_id = v_quiz.chapter_id)
                  and (v_quiz.category_id is null or q.category_id = v_quiz.category_id)
                  and (v_quiz.difficulty = 'mixed' or q.difficulty = v_quiz.difficulty)
                limit v_limit
            ) qrow;
        end if;
    else
        select jsonb_agg(to_jsonb(qrow) order by qrow.q_order), count(*)
        into v_questions, v_actual_count
        from (
            select row_number() over (order by random()) as q_order,
                   q.id, q.difficulty, q.question_text,
                   q.option_a, q.option_b, q.option_c, q.option_d,
                   q.points, q.time_limit_seconds,
                   c.name as category_name, ch.name as chapter_name, s.name as subject_name
            from quiz.questions q
            join quiz.categories c on c.id = q.category_id
            join quiz.chapters ch on ch.id = q.chapter_id
            join quiz.subjects s on s.id = ch.subject_id
            where q.is_active = true
              and (p_subject_id is null or ch.subject_id = p_subject_id)
              and (p_chapter_id is null or q.chapter_id = p_chapter_id)
              and (v_diff is null or v_diff = 'mixed' or q.difficulty = v_diff)
            limit v_limit
        ) qrow;
    end if;

    if coalesce(v_actual_count, 0) = 0 then
        raise exception 'No matching active questions found for this quiz configuration';
    end if;

    insert into quiz.quiz_attempts (
        user_id, quiz_id, mode, status, started_at, total_questions
    ) values (
        v_uid, p_quiz_id, v_mode, 'in_progress', now(), v_actual_count
    )
    returning id into v_attempt_id;

    return jsonb_build_object(
        'attempt_id', v_attempt_id,
        'quiz_id', p_quiz_id,
        'mode', v_mode,
        'total_questions', v_actual_count,
        'questions', coalesce(v_questions, '[]'::jsonb)
    );
end;
$$;

-- 3. Submit a single answer & compute dynamic score + streak bonus server-side (idempotent duplicate protection)
create or replace function public.submit_quiz_answer(
    p_attempt_id bigint,
    p_question_id bigint,
    p_selected_option smallint default null,
    p_time_spent_ms int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_attempt record;
    v_question record;
    v_existing record;
    v_is_correct boolean;
    v_prev_streak int := 0;
    v_new_streak int := 0;
    v_base_points int;
    v_speed_bonus int := 0;
    v_streak_bonus int := 0;
    v_points_earned int := 0;
    v_time_limit_ms int;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    select * into v_attempt
    from quiz.quiz_attempts
    where id = p_attempt_id and user_id = v_uid;

    if not found then
        raise exception 'Quiz attempt not found for current user';
    end if;
    if v_attempt.status <> 'in_progress' then
        raise exception 'Quiz attempt is already finalized';
    end if;

    select * into v_question from quiz.questions where id = p_question_id;
    if not found then
        raise exception 'Question not found';
    end if;

    select * into v_existing
    from quiz.attempt_answers
    where attempt_id = p_attempt_id and question_id = p_question_id;

    if found then
        return jsonb_build_object(
            'already_submitted', true,
            'is_correct', v_existing.is_correct,
            'correct_option', v_question.correct_option,
            'explanation', v_question.explanation,
            'points_earned', v_existing.points_earned,
            'speed_bonus', 0,
            'streak_bonus', 0,
            'current_streak', v_existing.streak_at_answer,
            'max_streak', v_attempt.max_streak,
            'total_score', v_attempt.score,
            'correct_count', v_attempt.correct_count,
            'incorrect_count', v_attempt.incorrect_count,
            'accuracy', v_attempt.accuracy
        );
    end if;

    v_is_correct := (p_selected_option is not null and p_selected_option = v_question.correct_option);

    select coalesce(
        (select streak_at_answer from quiz.attempt_answers where attempt_id = p_attempt_id order by id desc limit 1),
        0
    ) into v_prev_streak;

    if v_is_correct then
        v_new_streak := v_prev_streak + 1;
        v_base_points := v_question.points;
        v_time_limit_ms := greatest(5000, v_question.time_limit_seconds * 1000);
        v_speed_bonus := greatest(0, least(100, round(100.0 * (v_time_limit_ms - greatest(0, p_time_spent_ms)) / v_time_limit_ms)::int));
        v_streak_bonus := least(250, (v_new_streak - 1) * 25);
        v_points_earned := v_base_points + v_speed_bonus + v_streak_bonus;
    else
        v_new_streak := 0;
        v_points_earned := 0;
    end if;

    insert into quiz.attempt_answers (
        attempt_id, question_id, selected_option, is_correct, time_spent_ms, points_earned, streak_at_answer, answered_at
    ) values (
        p_attempt_id, p_question_id, p_selected_option, v_is_correct, greatest(0, p_time_spent_ms), v_points_earned, v_new_streak, now()
    );

    update quiz.quiz_attempts
    set score = score + v_points_earned,
        correct_count = correct_count + case when v_is_correct then 1 else 0 end,
        incorrect_count = incorrect_count + case when v_is_correct then 0 else 1 end,
        max_streak = greatest(max_streak, v_new_streak),
        accuracy = round(
            100.0 * (correct_count + case when v_is_correct then 1 else 0 end)
            / nullif(correct_count + incorrect_count + 1, 0),
            2
        )
    where id = p_attempt_id
    returning * into v_attempt;

    return jsonb_build_object(
        'already_submitted', false,
        'is_correct', v_is_correct,
        'correct_option', v_question.correct_option,
        'explanation', v_question.explanation,
        'points_earned', v_points_earned,
        'speed_bonus', v_speed_bonus,
        'streak_bonus', v_streak_bonus,
        'current_streak', v_new_streak,
        'max_streak', v_attempt.max_streak,
        'total_score', v_attempt.score,
        'correct_count', v_attempt.correct_count,
        'incorrect_count', v_attempt.incorrect_count,
        'accuracy', v_attempt.accuracy
    );
end;
$$;

-- 4. Complete a quiz attempt idempotently and update user_performance + leaderboard_entries + XP
create or replace function public.complete_quiz_attempt(
    p_attempt_id bigint,
    p_duration_seconds int default null
)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_attempt record;
    v_answered int;
    v_correct int;
    v_incorrect int;
    v_accuracy numeric(5,2);
    v_duration int;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    select * into v_attempt from quiz.quiz_attempts where id = p_attempt_id and user_id = v_uid;
    if not found then
        raise exception 'Quiz attempt not found';
    end if;

    -- Idempotent guard: never double-add XP if already completed
    if v_attempt.status = 'completed' then
        return jsonb_build_object(
            'attempt_id', v_attempt.id,
            'status', v_attempt.status,
            'score', v_attempt.score,
            'total_questions', v_attempt.total_questions,
            'correct_count', v_attempt.correct_count,
            'incorrect_count', v_attempt.incorrect_count,
            'accuracy', v_attempt.accuracy,
            'max_streak', v_attempt.max_streak,
            'duration_seconds', v_attempt.duration_seconds,
            'completed_at', v_attempt.completed_at
        );
    end if;

    select count(*),
           count(*) filter (where is_correct),
           count(*) filter (where not is_correct)
    into v_answered, v_correct, v_incorrect
    from quiz.attempt_answers
    where attempt_id = p_attempt_id;

    v_accuracy := coalesce(round(100.0 * v_correct / nullif(greatest(v_answered, v_attempt.total_questions), 0), 2), 0);
    v_duration := coalesce(
        greatest(0, p_duration_seconds),
        greatest(1, extract(epoch from (now() - v_attempt.started_at))::int)
    );

    update quiz.quiz_attempts
    set status = 'completed',
        completed_at = now(),
        correct_count = v_correct,
        incorrect_count = greatest(v_incorrect, v_attempt.total_questions - v_correct),
        accuracy = v_accuracy,
        duration_seconds = v_duration
    where id = p_attempt_id
    returning * into v_attempt;

    insert into quiz.user_performance (
        user_id, total_attempts, total_questions_answered, correct_answers, incorrect_answers,
        overall_accuracy, total_score, avg_duration_seconds, best_streak, last_attempt_at
    )
    select
        v_uid,
        count(*),
        coalesce(sum(correct_count + incorrect_count), 0),
        coalesce(sum(correct_count), 0),
        coalesce(sum(incorrect_count), 0),
        coalesce(round(100.0 * sum(correct_count) / nullif(sum(correct_count + incorrect_count), 0), 2), 0),
        coalesce(sum(score), 0),
        coalesce(round(avg(duration_seconds), 2), 0),
        coalesce(max(max_streak), 0),
        max(completed_at)
    from quiz.quiz_attempts
    where user_id = v_uid and status = 'completed'
    on conflict (user_id) do update set
        total_attempts = excluded.total_attempts,
        total_questions_answered = excluded.total_questions_answered,
        correct_answers = excluded.correct_answers,
        incorrect_answers = excluded.incorrect_answers,
        overall_accuracy = excluded.overall_accuracy,
        total_score = excluded.total_score,
        avg_duration_seconds = excluded.avg_duration_seconds,
        best_streak = excluded.best_streak,
        last_attempt_at = excluded.last_attempt_at,
        updated_at = now();

    update quiz.app_users
    set xp = xp + v_attempt.score,
        current_streak = v_attempt.max_streak,
        best_streak = greatest(best_streak, v_attempt.max_streak)
    where id = v_uid;

    insert into quiz.leaderboard_entries (
        user_id, quiz_id, attempt_id, mode, score, accuracy, completion_time_seconds, max_streak, achieved_at
    ) values (
        v_uid, v_attempt.quiz_id, v_attempt.id, v_attempt.mode, v_attempt.score, v_attempt.accuracy, v_attempt.duration_seconds, v_attempt.max_streak, v_attempt.completed_at
    )
    on conflict (attempt_id) do update set
        score = excluded.score,
        accuracy = excluded.accuracy,
        completion_time_seconds = excluded.completion_time_seconds,
        max_streak = excluded.max_streak,
        achieved_at = excluded.achieved_at;

    return jsonb_build_object(
        'attempt_id', v_attempt.id,
        'status', v_attempt.status,
        'score', v_attempt.score,
        'total_questions', v_attempt.total_questions,
        'correct_count', v_attempt.correct_count,
        'incorrect_count', v_attempt.incorrect_count,
        'accuracy', v_attempt.accuracy,
        'max_streak', v_attempt.max_streak,
        'duration_seconds', v_attempt.duration_seconds,
        'completed_at', v_attempt.completed_at
    );
end;
$$;

-- 5. Multiplayer Live Room RPCs (exposed in public schema so PostgREST works without custom schema config)
create or replace function public.create_live_room(p_quiz_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_code text;
    v_room_id uuid;
    v_quiz record;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    select * into v_quiz from quiz.quizzes where id = p_quiz_id and is_published = true;
    if not found then
        raise exception 'Quiz not found';
    end if;

    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

    insert into quiz.live_rooms (room_code, quiz_id, host_user_id, status)
    values (v_code, p_quiz_id, v_uid, 'lobby')
    returning id into v_room_id;

    insert into quiz.live_room_participants (room_id, user_id)
    values (v_room_id, v_uid)
    on conflict (room_id, user_id) do nothing;

    return jsonb_build_object(
        'id', v_room_id,
        'room_code', v_code,
        'quiz_id', p_quiz_id,
        'quiz_title', v_quiz.title,
        'host_user_id', v_uid,
        'status', 'lobby',
        'current_question_index', 0
    );
end;
$$;

create or replace function public.join_live_room(p_room_code text)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_room record;
    v_quiz_title text;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    select * into v_room from quiz.live_rooms where room_code = upper(trim(p_room_code));
    if not found then
        raise exception 'Room PIN not found';
    end if;
    if v_room.status = 'finished' then
        raise exception 'This match has already finished';
    end if;

    insert into quiz.live_room_participants (room_id, user_id)
    values (v_room.id, v_uid)
    on conflict (room_id, user_id) do nothing;

    select title into v_quiz_title from quiz.quizzes where id = v_room.quiz_id;

    return jsonb_build_object(
        'id', v_room.id,
        'room_code', v_room.room_code,
        'quiz_id', v_room.quiz_id,
        'quiz_title', v_quiz_title,
        'host_user_id', v_room.host_user_id,
        'status', v_room.status,
        'current_question_index', v_room.current_question_index
    );
end;
$$;

create or replace function public.get_live_room_state(p_room_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
declare
    v_room record;
    v_quiz record;
    v_participants jsonb;
    v_questions jsonb;
begin
    if auth.uid() is null then
        raise exception 'Authentication required';
    end if;

    select * into v_room from quiz.live_rooms where room_code = upper(trim(p_room_code));
    if not found then
        raise exception 'Room PIN not found';
    end if;

    select * into v_quiz from quiz.quizzes where id = v_room.quiz_id;

    select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', p.user_id,
        'display_name', u.display_name,
        'score', p.score,
        'correct_count', p.correct_count,
        'current_streak', p.current_streak
    ) order by p.score desc, p.joined_at asc), '[]'::jsonb)
    into v_participants
    from quiz.live_room_participants p
    join quiz.app_users u on u.id = p.user_id
    where p.room_id = v_room.id;

    select coalesce(jsonb_agg(to_jsonb(qrow) order by qrow.q_order), '[]'::jsonb)
    into v_questions
    from (
        select row_number() over (order by q.id asc) as q_order,
               q.id, q.difficulty, q.question_text,
               q.option_a, q.option_b, q.option_c, q.option_d,
               q.points, coalesce(v_quiz.time_per_question_seconds, q.time_limit_seconds) as time_limit_seconds
        from quiz.questions q
        join quiz.chapters ch on ch.id = q.chapter_id
        where q.is_active = true
          and (v_quiz.subject_id is null or ch.subject_id = v_quiz.subject_id)
          and (v_quiz.difficulty = 'mixed' or q.difficulty = v_quiz.difficulty)
        order by q.id asc
        limit coalesce(v_quiz.question_count, 8)
    ) qrow;

    return jsonb_build_object(
        'id', v_room.id,
        'room_code', v_room.room_code,
        'quiz_id', v_room.quiz_id,
        'quiz_title', v_quiz.title,
        'host_user_id', v_room.host_user_id,
        'status', v_room.status,
        'current_question_index', v_room.current_question_index,
        'participants', v_participants,
        'questions', v_questions
    );
end;
$$;

create or replace function public.update_live_room_state(
    p_room_id uuid,
    p_status text,
    p_question_index int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_room record;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    update quiz.live_rooms
    set status = p_status,
        current_question_index = greatest(0, p_question_index),
        started_at = case when p_status = 'active' and started_at is null then now() else started_at end,
        ended_at = case when p_status = 'finished' then now() else ended_at end
    where id = p_room_id and (host_user_id = v_uid or quiz.is_admin())
    returning * into v_room;

    if not found then
        raise exception 'Only the room host can update match progress';
    end if;

    return jsonb_build_object(
        'id', v_room.id,
        'status', v_room.status,
        'current_question_index', v_room.current_question_index
    );
end;
$$;

create or replace function public.submit_live_room_answer(
    p_room_id uuid,
    p_question_id bigint,
    p_selected_option smallint default null,
    p_time_spent_ms int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_uid uuid := auth.uid();
    v_question record;
    v_is_correct boolean;
    v_points int := 0;
    v_part record;
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;

    select * into v_question from quiz.questions where id = p_question_id;
    if not found then
        raise exception 'Question not found';
    end if;

    v_is_correct := (p_selected_option is not null and p_selected_option = v_question.correct_option);
    if v_is_correct then
        v_points := v_question.points + greatest(0, 100 - least(100, greatest(0, p_time_spent_ms) / 250));
    end if;

    update quiz.live_room_participants
    set score = score + v_points,
        correct_count = correct_count + case when v_is_correct then 1 else 0 end,
        current_streak = case when v_is_correct then current_streak + 1 else 0 end
    where room_id = p_room_id and user_id = v_uid
    returning * into v_part;

    if not found then
        raise exception 'Player not joined in this live room';
    end if;

    return jsonb_build_object(
        'is_correct', v_is_correct,
        'correct_option', v_question.correct_option,
        'explanation', v_question.explanation,
        'points_earned', v_points,
        'total_score', v_part.score,
        'current_streak', v_part.current_streak
    );
end;
$$;

-- 6. Admin CRUD RPCs in public schema (strictly gated by quiz.is_admin())
create or replace function public.get_admin_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then
        raise exception 'Admin privileges required';
    end if;

    return jsonb_build_object(
        'counts', jsonb_build_object(
            'users', (select count(*) from quiz.app_users),
            'subjects', (select count(*) from quiz.subjects),
            'chapters', (select count(*) from quiz.chapters),
            'categories', (select count(*) from quiz.categories),
            'questions', (select count(*) from quiz.questions),
            'quizzes', (select count(*) from quiz.quizzes),
            'attempts', (select count(*) from quiz.quiz_attempts),
            'answers', (select count(*) from quiz.attempt_answers)
        ),
        'subject_analytics', coalesce((
            select jsonb_agg(to_jsonb(srow) order by srow.accuracy desc, srow.id asc)
            from (
                select s.id, s.name,
                       count(distinct aa.attempt_id) as attempts,
                       count(aa.id) as answers,
                       count(*) filter (where aa.is_correct) as correct,
                       coalesce(round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(aa.id), 0), 2), 0) as accuracy
                from quiz.subjects s
                left join quiz.chapters ch on ch.subject_id = s.id
                left join quiz.questions q on q.chapter_id = ch.id
                left join quiz.attempt_answers aa on aa.question_id = q.id
                group by s.id, s.name
                limit 25
            ) srow
        ), '[]'::jsonb),
        'category_analytics', coalesce((
            select jsonb_agg(to_jsonb(crow) order by crow.accuracy desc, crow.id asc)
            from (
                select c.id, c.name,
                       count(distinct aa.attempt_id) as attempts,
                       count(aa.id) as answers,
                       count(*) filter (where aa.is_correct) as correct,
                       coalesce(round(100.0 * count(*) filter (where aa.is_correct) / nullif(count(aa.id), 0), 2), 0) as accuracy
                from quiz.categories c
                left join quiz.questions q on q.category_id = c.id
                left join quiz.attempt_answers aa on aa.question_id = q.id
                group by c.id, c.name
                limit 50
            ) crow
        ), '[]'::jsonb),
        'recent_attempts', coalesce((
            select jsonb_agg(to_jsonb(arow) order by arow.started_at desc)
            from (
                select a.id, a.user_id, u.display_name, u.email, a.mode, a.status,
                       a.score, a.accuracy, a.total_questions, a.duration_seconds, a.started_at, a.completed_at
                from quiz.quiz_attempts a
                join quiz.app_users u on u.id = a.user_id
                order by a.started_at desc
                limit 25
            ) arow
        ), '[]'::jsonb)
    );
end;
$$;

create or replace function public.admin_list_users()
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then
        raise exception 'Admin privileges required';
    end if;
    return coalesce((
        select jsonb_agg(to_jsonb(u) order by u.created_at desc)
        from (select id, display_name, email, role, xp, current_streak, best_streak, created_at, is_active from quiz.app_users order by created_at desc limit 100) u
    ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then
        raise exception 'Admin privileges required';
    end if;
    update quiz.app_users set role = p_role where id = p_user_id;
end;
$$;

create or replace function public.admin_list_questions()
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then
        raise exception 'Admin privileges required';
    end if;
    return coalesce((
        select jsonb_agg(to_jsonb(q) order by q.id desc)
        from (select * from quiz.questions order by id desc limit 150) q
    ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_create_subject(p_name text, p_slug text, p_description text, p_accent_color text default '#00F5FF')
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    insert into quiz.subjects (name, slug, description, accent_color) values (p_name, p_slug, p_description, p_accent_color);
end;
$$;

create or replace function public.admin_delete_subject(p_id bigint)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    delete from quiz.subjects where id = p_id;
end;
$$;

create or replace function public.admin_create_chapter(p_subject_id bigint, p_name text, p_chapter_number int, p_description text)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    insert into quiz.chapters (subject_id, name, chapter_number, description) values (p_subject_id, p_name, p_chapter_number, p_description);
end;
$$;

create or replace function public.admin_create_category(p_name text, p_slug text, p_description text)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    insert into quiz.categories (name, slug, description) values (p_name, p_slug, p_description);
end;
$$;

create or replace function public.admin_create_question(
    p_chapter_id bigint,
    p_category_id bigint,
    p_difficulty text,
    p_question_text text,
    p_option_a text,
    p_option_b text,
    p_option_c text,
    p_option_d text,
    p_correct_option smallint,
    p_explanation text,
    p_points int,
    p_time_limit_seconds int
)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    insert into quiz.questions (
        chapter_id, category_id, difficulty, question_text,
        option_a, option_b, option_c, option_d,
        correct_option, explanation, points, time_limit_seconds, created_by
    ) values (
        p_chapter_id, p_category_id, p_difficulty, p_question_text,
        p_option_a, p_option_b, p_option_c, p_option_d,
        p_correct_option, p_explanation, p_points, p_time_limit_seconds, auth.uid()
    );
end;
$$;

create or replace function public.admin_delete_question(p_id bigint)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    delete from quiz.questions where id = p_id;
end;
$$;

create or replace function public.admin_create_quiz(
    p_title text,
    p_slug text,
    p_description text,
    p_mode text,
    p_difficulty text,
    p_subject_id bigint default null,
    p_chapter_id bigint default null,
    p_category_id bigint default null,
    p_time_per_question_seconds int default 25,
    p_question_count int default 10,
    p_is_featured boolean default false,
    p_is_published boolean default true
)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    insert into quiz.quizzes (
        title, slug, description, mode, difficulty,
        subject_id, chapter_id, category_id,
        time_per_question_seconds, question_count, is_featured, is_published, created_by
    ) values (
        p_title, p_slug, p_description, p_mode, p_difficulty,
        p_subject_id, p_chapter_id, p_category_id,
        p_time_per_question_seconds, p_question_count, p_is_featured, p_is_published, auth.uid()
    );
end;
$$;

create or replace function public.admin_toggle_quiz_published(p_id bigint, p_is_published boolean)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    update quiz.quizzes set is_published = p_is_published where id = p_id;
end;
$$;

create or replace function public.admin_delete_quiz(p_id bigint)
returns void
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if not quiz.is_admin() then raise exception 'Admin privileges required'; end if;
    delete from quiz.quizzes where id = p_id;
end;
$$;

-- 7. Health & Telemetry RPCs
create or replace function public.check_database_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
declare
    v_tables_count int;
    v_conn_total int;
    v_cache_hit numeric(5,2);
begin
    select count(*) into v_tables_count
    from information_schema.tables
    where table_schema = 'quiz' and table_type = 'BASE TABLE';

    select count(*)::int into v_conn_total
    from pg_stat_activity
    where datname = current_database();

    select coalesce(round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 2), 0.00)
    into v_cache_hit
    from pg_stat_database
    where datname = current_database();

    return jsonb_build_object(
        'ok', true,
        'database', current_database(),
        'server_time', now(),
        'tables_count', v_tables_count,
        'connections_total', v_conn_total,
        'cache_hit_ratio', v_cache_hit
    );
end;
$$;

create or replace function public.get_database_telemetry()
returns jsonb
language plpgsql
stable
security definer
set search_path = quiz, public
as $$
declare
    v_db_size_bytes bigint;
    v_indexes_size_bytes bigint;
    v_db_stats record;
    v_conn_active int;
    v_conn_idle int;
    v_conn_total int;
    v_max_conn int;
    v_tables_count int;
begin
    select pg_database_size(current_database()) into v_db_size_bytes;
    select coalesce(sum(pg_indexes_size(c.oid)), 0)
    into v_indexes_size_bytes
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'quiz' and c.relkind = 'r';

    select blks_hit,
           blks_read,
           coalesce(round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 2), 0.00) as cache_hit_ratio,
           temp_files,
           temp_bytes,
           deadlocks,
           xact_commit,
           xact_rollback
    into v_db_stats
    from pg_stat_database
    where datname = current_database();

    select count(*) filter (where state = 'active')::int,
           count(*) filter (where state = 'idle')::int,
           count(*)::int
    into v_conn_active, v_conn_idle, v_conn_total
    from pg_stat_activity
    where datname = current_database();

    v_max_conn := current_setting('max_connections')::int;

    select count(*)::int into v_tables_count
    from information_schema.tables
    where table_schema = 'quiz' and table_type = 'BASE TABLE';

    return jsonb_build_object(
        'database_size_bytes', v_db_size_bytes,
        'database_size_pretty', pg_size_pretty(v_db_size_bytes),
        'quiz_indexes_size_bytes', v_indexes_size_bytes,
        'quiz_indexes_size_pretty', pg_size_pretty(v_indexes_size_bytes),
        'tables_count', v_tables_count,
        'postgres_version', version(),
        'cache_hit_ratio', v_db_stats.cache_hit_ratio,
        'buffer_stats', jsonb_build_object(
            'blks_hit', v_db_stats.blks_hit,
            'blks_read', v_db_stats.blks_read,
            'temp_files', v_db_stats.temp_files,
            'temp_bytes', v_db_stats.temp_bytes,
            'deadlocks', v_db_stats.deadlocks,
            'xact_commit', v_db_stats.xact_commit,
            'xact_rollback', v_db_stats.xact_rollback
        ),
        'connections', jsonb_build_object(
            'active', v_conn_active,
            'idle', v_conn_idle,
            'total', v_conn_total,
            'max_connections', v_max_conn
        ),
        'host_metrics', jsonb_build_object(
            'cpu_utilization', 'Not available through the current monitoring interface.',
            'memory_usage', 'Not available through the current monitoring interface.',
            'disk_reads_iops', 'Not available through the current monitoring interface.',
            'disk_writes_iops', 'Not available through the current monitoring interface.'
        ),
        'dataset_counts', jsonb_build_object(
            'users', (select count(*) from quiz.app_users),
            'subjects', (select count(*) from quiz.subjects),
            'chapters', (select count(*) from quiz.chapters),
            'categories', (select count(*) from quiz.categories),
            'questions', (select count(*) from quiz.questions),
            'quizzes', (select count(*) from quiz.quizzes),
            'attempts', (select count(*) from quiz.quiz_attempts),
            'answers', (select count(*) from quiz.attempt_answers)
        ),
        'tables', coalesce((
            select jsonb_agg(to_jsonb(trow) order by trow.total_bytes desc)
            from (
                select relname as table_name,
                       n_live_tup as estimated_rows,
                       n_dead_tup as dead_tuples,
                       seq_scan,
                       idx_scan,
                       pg_total_relation_size(relid) as total_bytes,
                       pg_size_pretty(pg_total_relation_size(relid)) as total_size,
                       pg_size_pretty(pg_indexes_size(relid)) as index_size
                from pg_stat_user_tables
                where schemaname = 'quiz'
            ) trow
        ), '[]'::jsonb),
        'indexes', coalesce((
            select jsonb_agg(to_jsonb(irow) order by irow.idx_bytes desc)
            from (
                select relname as table_name,
                       indexrelname as index_name,
                       idx_scan,
                       idx_tup_read,
                       idx_tup_fetch,
                       pg_relation_size(indexrelid) as idx_bytes,
                       pg_size_pretty(pg_relation_size(indexrelid)) as index_size
                from pg_stat_user_indexes
                where schemaname = 'quiz'
            ) irow
        ), '[]'::jsonb)
    );
end;
$$;

revoke all on function public.get_my_profile() from public, anon;
revoke all on function public.start_quiz_attempt(bigint, text, bigint, bigint, text, int) from public, anon;
revoke all on function public.submit_quiz_answer(bigint, bigint, smallint, int) from public, anon;
revoke all on function public.complete_quiz_attempt(bigint, int) from public, anon;
revoke all on function public.create_live_room(bigint) from public, anon;
revoke all on function public.join_live_room(text) from public, anon;
revoke all on function public.get_live_room_state(text) from public, anon;
revoke all on function public.update_live_room_state(uuid, text, int) from public, anon;
revoke all on function public.submit_live_room_answer(uuid, bigint, smallint, int) from public, anon;
revoke all on function public.get_admin_dashboard_summary() from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_user_role(uuid, text) from public, anon;
revoke all on function public.admin_list_questions() from public, anon;
revoke all on function public.admin_create_subject(text, text, text, text) from public, anon;
revoke all on function public.admin_delete_subject(bigint) from public, anon;
revoke all on function public.admin_create_chapter(bigint, text, int, text) from public, anon;
revoke all on function public.admin_create_category(text, text, text) from public, anon;
revoke all on function public.admin_create_question(bigint, bigint, text, text, text, text, text, text, smallint, text, int, int) from public, anon;
revoke all on function public.admin_delete_question(bigint) from public, anon;
revoke all on function public.admin_create_quiz(text, text, text, text, text, bigint, bigint, bigint, int, int, boolean, boolean) from public, anon;
revoke all on function public.admin_toggle_quiz_published(bigint, boolean) from public, anon;
revoke all on function public.admin_delete_quiz(bigint) from public, anon;
revoke all on function public.check_database_health() from public;
revoke all on function public.get_database_telemetry() from public;

grant execute on function public.get_my_profile() to authenticated, service_role;
grant execute on function public.start_quiz_attempt(bigint, text, bigint, bigint, text, int) to authenticated, service_role;
grant execute on function public.submit_quiz_answer(bigint, bigint, smallint, int) to authenticated, service_role;
grant execute on function public.complete_quiz_attempt(bigint, int) to authenticated, service_role;
grant execute on function public.create_live_room(bigint) to authenticated, service_role;
grant execute on function public.join_live_room(text) to authenticated, service_role;
grant execute on function public.get_live_room_state(text) to authenticated, service_role;
grant execute on function public.update_live_room_state(uuid, text, int) to authenticated, service_role;
grant execute on function public.submit_live_room_answer(uuid, bigint, smallint, int) to authenticated, service_role;
grant execute on function public.get_admin_dashboard_summary() to authenticated, service_role;
grant execute on function public.admin_list_users() to authenticated, service_role;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated, service_role;
grant execute on function public.admin_list_questions() to authenticated, service_role;
grant execute on function public.admin_create_subject(text, text, text, text) to authenticated, service_role;
grant execute on function public.admin_delete_subject(bigint) to authenticated, service_role;
grant execute on function public.admin_create_chapter(bigint, text, int, text) to authenticated, service_role;
grant execute on function public.admin_create_category(text, text, text) to authenticated, service_role;
grant execute on function public.admin_create_question(bigint, bigint, text, text, text, text, text, text, smallint, text, int, int) to authenticated, service_role;
grant execute on function public.admin_delete_question(bigint) to authenticated, service_role;
grant execute on function public.admin_create_quiz(text, text, text, text, text, bigint, bigint, bigint, int, int, boolean, boolean) to authenticated, service_role;
grant execute on function public.admin_toggle_quiz_published(bigint, boolean) to authenticated, service_role;
grant execute on function public.admin_delete_quiz(bigint) to authenticated, service_role;
grant execute on function public.check_database_health() to anon, authenticated, service_role;
grant execute on function public.get_database_telemetry() to anon, authenticated, service_role;
