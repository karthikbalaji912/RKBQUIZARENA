-- QUIZARENA — Justified Workload Indexes & Statistics Refresh
-- Every index is justified by EXPLAIN (ANALYZE, BUFFERS, WAL, VERBOSE, SETTINGS) bottlenecks.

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
