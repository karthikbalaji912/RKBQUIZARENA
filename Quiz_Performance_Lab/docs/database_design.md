# QUIZARENA — Database Design & Indexing Strategy

## 1. Core Tables (`quiz` schema)
1. `app_users` (UUID PK, role `'student' | 'admin'`, XP, streaks, active status)
2. `subjects` (identity PK, unique slug/name, accent metadata)
3. `chapters` (FK `subject_id`, unique `(subject_id, chapter_number)` & `(subject_id, name)`)
4. `categories` (identity PK, unique slug/name)
5. `questions` (FK `chapter_id`, `category_id`, 5 difficulty tiers `'easy' | 'medium' | 'hard' | 'expert' | 'impossible'`, 4 answer options, `correct_option`, `explanation`, `points`, `time_limit_seconds`)
6. `quizzes` (FK optional subject/chapter/category, 6 modes, difficulty `'mixed'` or tier, timer/count)
7. `quiz_questions` (junction table with unique `(quiz_id, question_id)` and `(quiz_id, question_order)`)
8. `quiz_attempts` (FK `user_id`, `quiz_id`, status `'in_progress' | 'completed' | 'abandoned'`, consistent `score`, `correct_count`, `incorrect_count`, `accuracy`, `max_streak`, `duration_seconds`)
9. `attempt_answers` (FK `attempt_id` ON DELETE CASCADE, `question_id`, `selected_option` nullable for timeout, `is_correct`, `time_spent_ms`, `points_earned`, `streak_at_answer`, unique `(attempt_id, question_id)`)
10. `user_performance` (PK/FK `user_id`, transactional rollup maintained by `complete_quiz_attempt` and mock loader)
11. `leaderboard_entries` (FK `user_id`, `quiz_id`, unique `attempt_id`, mode, score, accuracy, completion time)
12. Optional Multiplayer Realtime tables: `live_rooms`, `live_room_participants`

## 2. Baseline vs Optimized Analytics Architecture
- **Baseline (`004_baseline_analytics.sql`)**: Minimal indexes (PK/unique only); `get_user_quiz_performance_baseline` scans `quiz_attempts` and `attempt_answers` repeatedly across separate CTEs (`overall`, `subject_agg`, `chapter_stats`, `category_stats`, `recent_questions`).
- **Optimized (`005_optimized_indexes_and_analytics.sql` + `indexes.sql`)**:
  - `idx_quiz_attempts_user_completed` on `(user_id, completed_at desc nulls last, id desc) include (...)`
  - `idx_attempt_answers_attempt_answered` on `(attempt_id, answered_at desc, id desc) include (...)`
  - `idx_chapters_subject_cover`, `idx_questions_chapter_category`, `idx_quiz_questions_quiz_order`, `idx_leaderboard_mode_score`
  - Materializes `user_attempts` and enriched `user_answers` **once** per invocation and rolls up subject, chapter, category, and recent question analytics directly from the compact in-memory CTE without repeating table scans or dimension joins.
