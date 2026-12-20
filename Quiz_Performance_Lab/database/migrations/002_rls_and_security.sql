-- QUIZARENA — Migration 002: Auth Sync, Role-Based Access Control (RBAC), Views & RLS
-- Protects answer keys (correct_option), PII (email), and admin operations.

-- Helper: check whether current authenticated user is an active admin
create or replace function quiz.is_admin()
returns boolean
language sql
stable
security definer
set search_path = quiz, public
as $$
    select exists (
        select 1
        from quiz.app_users u
        where u.id = auth.uid()
          and u.role = 'admin'
          and u.is_active = true
    );
$$;

-- Prevent students from self-escalating role or tampering with xp/streaks directly
create or replace function quiz.guard_app_user_update()
returns trigger
language plpgsql
security definer
set search_path = quiz, public
as $$
begin
    if auth.role() = 'service_role' or quiz.is_admin() then
        return new;
    end if;

    if new.role is distinct from old.role then
        raise exception 'Only admins may change user roles';
    end if;
    if new.is_active is distinct from old.is_active then
        raise exception 'Only admins may change user active status';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_guard_app_user_update on quiz.app_users;
create trigger trg_guard_app_user_update
before update on quiz.app_users
for each row execute function quiz.guard_app_user_update();

-- Automatically provision quiz.app_users + quiz.user_performance when a user registers via Supabase Auth
create or replace function quiz.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = quiz, public
as $$
declare
    v_display_name text;
begin
    v_display_name := coalesce(
        nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
        split_part(coalesce(new.email, 'player@quizarena.local'), '@', 1)
    );

    insert into quiz.app_users (id, display_name, email, role)
    values (new.id, v_display_name, coalesce(new.email, new.id::text || '@quizarena.local'), 'student')
    on conflict (id) do update
        set email = excluded.email,
            display_name = coalesce(nullif(trim(quiz.app_users.display_name), ''), excluded.display_name);

    insert into quiz.user_performance (user_id)
    values (new.id)
    on conflict (user_id) do nothing;

    return new;
end;
$$;

-- Attach trigger to auth.users if auth schema is present (Supabase)
do $$
begin
    if exists (select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'users') then
        drop trigger if exists on_auth_user_created_quizarena on auth.users;
        create trigger on_auth_user_created_quizarena
        after insert on auth.users
        for each row execute function quiz.handle_new_auth_user();
    end if;
end $$;

-- Schema & table privileges (least privilege!)
revoke all on all tables in schema quiz from anon, authenticated;
grant usage on schema quiz to anon, authenticated, service_role;

-- Public/Authenticated read access ONLY on non-sensitive catalog/leaderboard tables
grant select on quiz.subjects, quiz.chapters, quiz.categories, quiz.quizzes, quiz.quiz_questions, quiz.leaderboard_entries
    to anon, authenticated;

-- Authenticated user self-access tables (enforced by RLS)
grant select, update on quiz.app_users to authenticated;
grant select, insert, update on quiz.quiz_attempts to authenticated;
grant select, insert on quiz.attempt_answers to authenticated;
grant select on quiz.user_performance to authenticated;
grant select, insert, update, delete on quiz.live_rooms, quiz.live_room_participants to authenticated;

-- Admin / Authenticated CRUD permissions (gated strictly by RLS quiz.is_admin())
grant insert, update, delete on quiz.subjects, quiz.chapters, quiz.categories, quiz.questions, quiz.quizzes, quiz.quiz_questions
    to authenticated;
grant select on quiz.questions to authenticated; -- RLS allows ONLY admins to SELECT raw questions with correct_option!

-- Service role full access for seeding & backend maintenance
grant all on all tables in schema quiz to service_role;
grant all on all sequences in schema quiz to service_role;
grant usage, select on all sequences in schema quiz to authenticated;

-- Enable RLS on all tables
alter table quiz.app_users enable row level security;
alter table quiz.subjects enable row level security;
alter table quiz.chapters enable row level security;
alter table quiz.categories enable row level security;
alter table quiz.questions enable row level security;
alter table quiz.quizzes enable row level security;
alter table quiz.quiz_questions enable row level security;
alter table quiz.quiz_attempts enable row level security;
alter table quiz.attempt_answers enable row level security;
alter table quiz.user_performance enable row level security;
alter table quiz.leaderboard_entries enable row level security;
alter table quiz.live_rooms enable row level security;
alter table quiz.live_room_participants enable row level security;

-- Drop existing policies safely so migration is re-runnable
do $$
declare
    r record;
begin
    for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'quiz' loop
        execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    end loop;
end $$;

-- app_users policies
create policy app_users_select_own_or_admin on quiz.app_users
    for select to authenticated
    using (id = auth.uid() or quiz.is_admin());

create policy app_users_update_own_or_admin on quiz.app_users
    for update to authenticated
    using (id = auth.uid() or quiz.is_admin())
    with check (id = auth.uid() or quiz.is_admin());

-- subjects / chapters / categories policies (public active read without invoking is_admin; full admin CRUD)
create policy subjects_public_read on quiz.subjects
    for select to anon, authenticated
    using (is_active = true);
create policy subjects_admin_all on quiz.subjects
    for all to authenticated
    using (quiz.is_admin()) with check (quiz.is_admin());

create policy chapters_public_read on quiz.chapters
    for select to anon, authenticated using (true);
create policy chapters_admin_all on quiz.chapters
    for all to authenticated
    using (quiz.is_admin()) with check (quiz.is_admin());

create policy categories_public_read on quiz.categories
    for select to anon, authenticated using (true);
create policy categories_admin_all on quiz.categories
    for all to authenticated
    using (quiz.is_admin()) with check (quiz.is_admin());

-- questions policies: ONLY admins can directly read/write raw questions (protects correct_option!)
create policy questions_admin_only on quiz.questions
    for all to authenticated
    using (quiz.is_admin()) with check (quiz.is_admin());

-- quizzes & quiz_questions policies
create policy quizzes_public_read on quiz.quizzes
    for select to anon, authenticated
    using (is_published = true);
create policy quizzes_admin_all on quiz.quizzes
    for all to authenticated
    using (quiz.is_admin()) with check (quiz.is_admin());

create policy quiz_questions_public_read on quiz.quiz_questions
    for select to anon, authenticated
    using (
        exists (select 1 from quiz.quizzes qz where qz.id = quiz_id and qz.is_published = true)
    );
create policy quiz_questions_admin_all on quiz.quiz_questions
    for all to authenticated
    using (quiz.is_admin()) with check (quiz.is_admin());

-- quiz_attempts policies
create policy quiz_attempts_select_own_or_admin on quiz.quiz_attempts
    for select to authenticated
    using (user_id = auth.uid() or quiz.is_admin());
create policy quiz_attempts_insert_own on quiz.quiz_attempts
    for insert to authenticated
    with check (user_id = auth.uid() or quiz.is_admin());
create policy quiz_attempts_update_own_or_admin on quiz.quiz_attempts
    for update to authenticated
    using (user_id = auth.uid() or quiz.is_admin())
    with check (user_id = auth.uid() or quiz.is_admin());

-- attempt_answers policies
create policy attempt_answers_select_own_or_admin on quiz.attempt_answers
    for select to authenticated
    using (
        quiz.is_admin() or exists (
            select 1 from quiz.quiz_attempts a where a.id = attempt_id and a.user_id = auth.uid()
        )
    );
create policy attempt_answers_insert_own on quiz.attempt_answers
    for insert to authenticated
    with check (
        quiz.is_admin() or exists (
            select 1 from quiz.quiz_attempts a where a.id = attempt_id and a.user_id = auth.uid()
        )
    );

-- user_performance policies
create policy user_performance_select_own_or_admin on quiz.user_performance
    for select to authenticated
    using (user_id = auth.uid() or quiz.is_admin());

-- leaderboard_entries policies (publicly viewable standings)
create policy leaderboard_public_read on quiz.leaderboard_entries
    for select to anon, authenticated using (true);

-- live_rooms & participants policies (for authenticated multiplayer)
create policy live_rooms_auth_read on quiz.live_rooms
    for select to authenticated using (true);
create policy live_rooms_auth_insert on quiz.live_rooms
    for insert to authenticated with check (host_user_id = auth.uid());
create policy live_rooms_host_update on quiz.live_rooms
    for update to authenticated using (host_user_id = auth.uid() or quiz.is_admin());

create policy live_participants_auth_read on quiz.live_room_participants
    for select to authenticated using (true);
create policy live_participants_own_write on quiz.live_room_participants
    for insert to authenticated with check (user_id = auth.uid());
create policy live_participants_own_update on quiz.live_room_participants
    for update to authenticated using (user_id = auth.uid());

-- Public schema secure views (safe for PostgREST without exposing correct_option or user emails!)
create or replace view public.v_subjects as
select id, name, slug, description, icon, accent_color, is_active, created_at
from quiz.subjects;

create or replace view public.v_chapters as
select ch.id, ch.subject_id, s.name as subject_name, ch.name, ch.chapter_number, ch.description, ch.created_at
from quiz.chapters ch
join quiz.subjects s on s.id = ch.subject_id;

create or replace view public.v_categories as
select id, name, slug, description, created_at
from quiz.categories;

create or replace view public.v_quizzes as
select qz.id, qz.title, qz.slug, qz.description, qz.mode, qz.difficulty,
       qz.subject_id, s.name as subject_name,
       qz.chapter_id, ch.name as chapter_name,
       qz.category_id, c.name as category_name,
       qz.time_per_question_seconds, qz.question_count, qz.is_featured, qz.is_published, qz.created_at
from quiz.quizzes qz
left join quiz.subjects s on s.id = qz.subject_id
left join quiz.chapters ch on ch.id = qz.chapter_id
left join quiz.categories c on c.id = qz.category_id;

create or replace view public.v_leaderboard as
select le.id, le.user_id, u.display_name, u.avatar_url,
       le.quiz_id, qz.title as quiz_title, le.attempt_id, le.mode,
       le.score, le.accuracy, le.completion_time_seconds, le.max_streak, le.achieved_at
from quiz.leaderboard_entries le
join quiz.app_users u on u.id = le.user_id
left join quiz.quizzes qz on qz.id = le.quiz_id;

alter view public.v_subjects set (security_invoker = true);
alter view public.v_chapters set (security_invoker = true);
alter view public.v_categories set (security_invoker = true);
alter view public.v_quizzes set (security_invoker = true);
alter view public.v_leaderboard set (security_invoker = false);

revoke execute on function quiz.is_admin() from public;
grant execute on function quiz.is_admin() to authenticated, service_role;

grant select on public.v_subjects, public.v_chapters, public.v_categories, public.v_quizzes, public.v_leaderboard
    to anon, authenticated, service_role;
