-- QUIZARENA — Curated Initial Seed Data
-- Populates rich realistic subjects, chapters, categories, verified questions (Easy -> IMPOSSIBLE),
-- and playable quizzes across all 6 gameplay modes.
-- Idempotent via ON CONFLICT / WHERE NOT EXISTS guards.

-- 1. Core Curated Subjects
insert into quiz.subjects (name, slug, description, icon, accent_color) values
    ('Algorithms & Data Structures', 'algorithms-data-structures', 'Asymptotic complexity, trees, graphs, dynamic programming, and advanced data structures.', 'Cpu', '#00F5FF'),
    ('PostgreSQL & Database Internals', 'postgresql-database-internals', 'MVCC, WAL, B-Tree indexing, query planning, isolation levels, and SQL optimization.', 'Database', '#A855F7'),
    ('Artificial Intelligence & ML', 'artificial-intelligence-ml', 'Transformers, optimization theory, statistical learning, and deep neural architectures.', 'Brain', '#EC4899'),
    ('Mathematics & Discrete Logic', 'mathematics-discrete-logic', 'Number theory, linear algebra, probability, combinatorics, and formal proof systems.', 'Sigma', '#10B981'),
    ('Distributed & Systems Engineering', 'distributed-systems-engineering', 'Consensus protocols, lock-free concurrency, memory hierarchy, and fault tolerance.', 'Server', '#F59E0B')
on conflict (slug) do nothing;

-- 2. Core Chapters
insert into quiz.chapters (subject_id, name, chapter_number, description)
select s.id, v.name, v.num, v.descr
from (values
    ('algorithms-data-structures', 1, 'Asymptotics & Recurrences', 'Master theorem, amortized analysis, and recurrence bounds'),
    ('algorithms-data-structures', 2, 'Graph Algorithms & Shortest Paths', 'SCCs, Bellman-Ford, Dijkstra, Johnson, and flows'),
    ('algorithms-data-structures', 3, 'Strings & Advanced Heaps', 'Suffix automata, KMP, Fibonacci heaps, and tries'),
    ('postgresql-database-internals', 1, 'MVCC, Concurrency & Isolation', 'Snapshots, SSI, write skew, and vacuum internals'),
    ('postgresql-database-internals', 2, 'Storage, WAL & B-Tree Indexing', 'HOT updates, full_page_writes, covering indexes, and buffers'),
    ('postgresql-database-internals', 3, 'Query Planner & EXPLAIN ANALYZE', 'Cost models, join strategies, CTE materialization, and row estimates'),
    ('artificial-intelligence-ml', 1, 'Transformers & Attention Mechanics', 'Scaled dot-product attention, positional encodings, and KV caching'),
    ('artificial-intelligence-ml', 2, 'Optimization & Generalization Theory', 'Adam bias correction, VC dimension, regularization, and loss landscapes'),
    ('mathematics-discrete-logic', 1, 'Number Theory & Modular Arithmetic', 'Euler totient, CRT, modular inverses, and prime sieves'),
    ('mathematics-discrete-logic', 2, 'Linear Algebra & Probability', 'Eigenvalues, matrix lemmas, Bayes theorem, and variance'),
    ('distributed-systems-engineering', 1, 'Consensus & Replication', 'Raft safety invariants, Paxos quorums, and CAP/PACELC'),
    ('distributed-systems-engineering', 2, 'Concurrency & CPU Architecture', 'CAS ABA problem, cache coherence, and memory ordering')
) as v(slug, num, name, descr)
join quiz.subjects s on s.slug = v.slug
on conflict (subject_id, chapter_number) do nothing;

-- 3. Core Categories
insert into quiz.categories (name, slug, description) values
    ('Complexity & Asymptotics', 'complexity-asymptotics', 'Time, space, and amortized complexity analysis'),
    ('Query Optimization', 'query-optimization', 'SQL execution plans, indexing, and join tuning'),
    ('Storage & Transactions', 'storage-transactions', 'ACID, MVCC, WAL, and page layouts'),
    ('Graph & String Theory', 'graph-string-theory', 'Graph traversals, shortest paths, and string automata'),
    ('Deep Learning & Transformers', 'deep-learning-transformers', 'Modern neural architectures and optimization'),
    ('Pure & Applied Math', 'pure-applied-math', 'Discrete math, probability, and linear algebra'),
    ('Distributed Consensus', 'distributed-consensus', 'Fault-tolerant state machine replication'),
    ('Systems & Concurrency', 'systems-concurrency', 'Lock-free algorithms, memory, and CPU hardware')
on conflict (slug) do nothing;

-- 4. Curated Verified Questions (Easy, Medium, Hard, Expert, and IMPOSSIBLE MODE)
insert into quiz.questions (
    chapter_id, category_id, difficulty, question_text,
    option_a, option_b, option_c, option_d,
    correct_option, explanation, points, time_limit_seconds
)
select ch.id, c.id, v.difficulty, v.qtext, v.oa, v.ob, v.oc, v.od, v.ans, v.expl, v.pts, v.tlim
from (values
    -- EASY
    ('algorithms-data-structures', 1, 'complexity-asymptotics', 'easy',
     'What is the worst-case time complexity of binary search on a sorted array of n elements?',
     'O(n)', 'O(log n)', 'O(n log n)', 'O(1)', 2,
     'Each comparison halves the remaining search interval, yielding at most floor(log2(n)) + 1 comparisons.', 100, 20),
    ('postgresql-database-internals', 2, 'query-optimization', 'easy',
     'Which PostgreSQL command displays both the planner''s estimated cost and the actual measured execution timing and row counts?',
     'SHOW PLAN', 'EXPLAIN ANALYZE', 'DESCRIBE QUERY', 'ANALYZE TABLE', 2,
     'EXPLAIN ANALYZE actually executes the query and reports actual startup/total times, rows, and loops alongside estimates.', 100, 20),
    ('mathematics-discrete-logic', 2, 'pure-applied-math', 'easy',
     'If two fair six-sided dice are rolled independently, what is the probability that their sum equals 7?',
     '1/6', '1/12', '5/36', '7/36', 1,
     'Out of 36 equally likely outcomes, 6 pairs sum to 7: (1,6), (2,5), (3,4), (4,3), (5,2), (6,1), giving 6/36 = 1/6.', 100, 20),
    ('artificial-intelligence-ml', 1, 'deep-learning-transformers', 'easy',
     'Which activation function outputs values strictly in the open interval (0, 1) and is commonly used for binary classification probabilities?',
     'ReLU', 'Sigmoid (Logistic)', 'Leaky ReLU', 'Tanh', 2,
     'The logistic sigmoid sigma(z) = 1 / (1 + e^-z) maps real inputs smoothly into (0, 1).', 100, 20),

    -- MEDIUM
    ('postgresql-database-internals', 3, 'query-optimization', 'medium',
     'What is the primary advantage of a PostgreSQL covering index created with INCLUDE (col_a, col_b)?',
     'It compresses table heap rows by 50%',
     'It stores non-key payload columns at leaf level so queries can use an Index Only Scan without heap fetches',
     'It automatically shards the table across multiple schemas',
     'It enforces uniqueness across the included columns', 2,
     'INCLUDE columns are stored in index leaf pages only, enabling Index Only Scans when the visibility map marks pages all-visible.', 150, 25),
    ('algorithms-data-structures', 2, 'graph-string-theory', 'medium',
     'Why can Dijkstra''s algorithm produce incorrect shortest paths when a graph contains negative-weight edges?',
     'Priority queues cannot store negative integers',
     'Once a vertex is popped as finalized, Dijkstra assumes no future path through unvisited vertices can decrease its distance',
     'Adjacency lists ignore negative edge labels',
     'Bellman-Ford requires undirected edges', 2,
     'Negative edges allow a path visiting a higher-distance vertex later to drop below an already-finalized vertex''s distance.', 150, 25),
    ('distributed-systems-engineering', 1, 'distributed-consensus', 'medium',
     'In a Raft cluster with 5 nodes, what is the minimum number of nodes that must agree to commit a new log entry and how many node failures can the cluster tolerate?',
     '3 nodes; tolerates 2 failures',
     '4 nodes; tolerates 1 failure',
     '2 nodes; tolerates 3 failures',
     '5 nodes; tolerates 0 failures', 1,
     'Majority quorum for N=5 is floor(5/2) + 1 = 3, allowing up to 5 - 3 = 2 crash failures.', 150, 25),

    -- HARD
    ('postgresql-database-internals', 3, 'query-optimization', 'hard',
     'In PostgreSQL 12+, how does the planner treat a non-recursive CTE (WITH cte AS (...)) by default if neither MATERIALIZED nor NOT MATERIALIZED is specified?',
     'Always materializes it onto temporary disk files',
     'Inlines single-referenced non-side-effecting CTEs automatically unless referenced multiple times or forced with MATERIALIZED',
     'Executes every CTE in a separate background worker process',
     'Disables all index scans inside the CTE', 2,
     'Since PostgreSQL 12, non-volatile CTEs referenced only once are folded/inlined by default, whereas multi-referenced CTEs default to materialized.', 200, 30),
    ('algorithms-data-structures', 1, 'complexity-asymptotics', 'hard',
     'Using the Master Theorem for T(n) = 4T(n/2) + n^2 log n, what is the tight asymptotic bound for T(n)?',
     'Theta(n^2)',
     'Theta(n^2 log n)',
     'Theta(n^2 log^2 n)',
     'Theta(n^3)', 3,
     'Here n^(log_b a) = n^2, and f(n) = Theta(n^2 log^1 n). By the polylogarithmic extension (Case 2, k=1), T(n) = Theta(n^2 log^2 n).', 200, 30),
    ('artificial-intelligence-ml', 2, 'deep-learning-transformers', 'hard',
     'In Proximal Policy Optimization (PPO), what happens when the advantage A_t is negative and the probability ratio r_t(theta) rises above 1 + epsilon?',
     'The clipped objective continues encouraging higher r_t(theta) without bound',
     'The objective becomes r_t(theta) * A_t (unclipped penalty) because min chooses the more negative penalty when A_t < 0',
     'The gradient is zeroed out for all parameters',
     'The KL divergence penalty becomes negative', 2,
     'Wait: when A_t < 0, moving r_t > 1 + eps makes r_t * A_t MORE negative than (1+eps)*A_t; min picks r_t * A_t (penalizing bad probability increases) while clipping applies on the beneficial direction r_t < 1 - eps.', 200, 35),

    -- EXPERT
    ('postgresql-database-internals', 1, 'storage-transactions', 'expert',
     'In PostgreSQL EXPLAIN (ANALYZE, BUFFERS), what does "Heap Fetches: 0" on an Index Only Scan indicate?',
     'No rows matched the WHERE filter',
     'Every qualifying page was marked all-visible in the Visibility Map, so PostgreSQL verified tuple visibility without reading the table heap',
     'The table had zero rows on disk',
     'The query spilled 100% of its work to shared_buffers', 2,
     'Index Only Scans consult the Visibility Map; when pages are all-visible (maintained by VACUUM), heap visibility checks are skipped entirely.', 300, 35),
    ('algorithms-data-structures', 2, 'graph-string-theory', 'expert',
     'Which condition characterizes a minimum s-t cut (S, T) after Ford-Fulkerson / Dinic terminates on a flow network?',
     'S is the set of vertices reachable from s in the original graph',
     'S is the set of vertices reachable from s via non-saturated edges in the final residual graph G_f',
     'Every edge crossing from T to S has zero capacity',
     'S contains only s whenever the graph is planar', 2,
     'By the Max-Flow Min-Cut Theorem, all residual-reachable vertices from s form S; every forward edge from S to T is saturated and backward edge from T to S has zero flow.', 300, 35),
    ('mathematics-discrete-logic', 1, 'pure-applied-math', 'expert',
     'How many integers x in {0, 1, ..., 104} satisfy x ≡ 2 (mod 3), x ≡ 3 (mod 5), and x ≡ 2 (mod 7)?',
     '0 solutions', '1 unique solution: x = 23', '1 unique solution: x = 58', '2 solutions: x = 23 and x = 93', 2,
     'Moduli 3, 5, 7 are pairwise coprime with product 105. By CRT there is a unique solution mod 105: 23 mod 3 = 2, 23 mod 5 = 3, 23 mod 7 = 2.', 300, 40),

    -- IMPOSSIBLE MODE (Verified ultra-hard questions)
    ('algorithms-data-structures', 3, 'graph-string-theory', 'impossible',
     '[IMPOSSIBLE] For any string S of length n >= 3, what is the exact tight upper bound on the number of states in its minimal Suffix Automaton (SAM)?',
     'n + 1 states', '2n - 1 states', '2n + 1 states', 'n * (n + 1) / 2 states', 2,
     'By Blumer et al. (1985), the minimal suffix automaton of a string of length n >= 2 has at most 2n - 1 states (achieved by "abb...b") and at most 3n - 4 transitions for n >= 3.', 500, 45),
    ('algorithms-data-structures', 3, 'complexity-asymptotics', 'impossible',
     '[IMPOSSIBLE] In a Fibonacci heap with t(H) root-list trees and m(H) marked nodes, what amortized complexity and potential function Phi(H) establish DECREASE-KEY?',
     'O(log n) with Phi(H) = t(H) + m(H)',
     'O(1) with Phi(H) = t(H) + 2*m(H)',
     'O(1) with Phi(H) = t(H) + m(H)',
     'O(log* n) with Phi(H) = 2*t(H) + m(H)', 2,
     'The coefficient 2 on m(H) ensures each cascading cut of a marked node clears a mark (-1 tree added, -2 potential from unmarking = net -1 unit), paying for O(1) amortized cascading cuts.', 500, 45),
    ('postgresql-database-internals', 2, 'storage-transactions', 'impossible',
     '[IMPOSSIBLE] Under which exact condition can PostgreSQL execute a Heap-Only Tuple (HOT) update?',
     'No indexed column value changes AND sufficient free space exists on the same 8 KB heap page for the new tuple version',
     'The table uses a BRIN index AND autovacuum_vacuum_scale_factor < 0.1',
     'Isolation level is SERIALIZABLE AND synchronous_commit is off',
     'At least one B-tree primary key column is updated AND fillfactor = 100', 1,
     'HOT updates avoid writing new index entries by chaining old->new tuples within the same heap page; this requires unchanged indexed columns and same-page free space.', 500, 45),
    ('postgresql-database-internals', 1, 'storage-transactions', 'impossible',
     '[IMPOSSIBLE] Which concurrency anomaly is permitted by PostgreSQL REPEATABLE READ (Snapshot Isolation) yet strictly prevented by SERIALIZABLE (SSI)?',
     'Dirty Read',
     'Non-Repeatable Read',
     'Write Skew via disjoint-row rw-antidependency cycles',
     'Lost Update on the exact same row', 3,
     'PostgreSQL REPEATABLE READ uses Snapshot Isolation with first-committer-wins row locks (preventing dirty/non-repeatable/phantom reads and same-row lost updates), whereas SSI detects rw-antidependency cycles causing Write Skew.', 500, 45),
    ('postgresql-database-internals', 2, 'storage-transactions', 'impossible',
     '[IMPOSSIBLE] Why does PostgreSQL enable full_page_writes = on by default for the first modification of each page after a checkpoint?',
     'To eliminate the need for transaction commit records in WAL',
     'To prevent database corruption from torn 8 KB pages if a crash occurs mid-write across smaller OS/hardware blocks (512 B or 4 KB)',
     'To bypass shared_buffers for sequential scans',
     'To enable parallel index creation on unlogged tables', 2,
     'Because OS/disk writes are not atomic at 8 KB page granularity, logging the full after-checkpoint page image in WAL allows crash recovery to restore a clean page before replaying subsequent deltas.', 500, 45),
    ('mathematics-discrete-logic', 1, 'pure-applied-math', 'impossible',
     '[IMPOSSIBLE] Compute the exact value of Euler''s totient function phi(360).',
     '72', '96', '108', '120', 2,
     '360 = 2^3 * 3^2 * 5. Thus phi(360) = 360 * (1 - 1/2) * (1 - 1/3) * (1 - 1/5) = 360 * (1/2) * (2/3) * (4/5) = 96.', 500, 45),
    ('mathematics-discrete-logic', 2, 'pure-applied-math', 'impossible',
     '[IMPOSSIBLE] Let A = I_n + u * v^T for column vectors u, v in R^n (n >= 2) satisfying v^T u = 4. What is det(A)?',
     '4', '5', '4^n', '1 + 4n', 2,
     'By the Matrix Determinant Lemma, det(I + u v^T) = 1 + v^T u = 1 + 4 = 5 (eigenvalues are 1 with multiplicity n-1 and 1 + v^T u = 5 with multiplicity 1).', 500, 45),
    ('mathematics-discrete-logic', 2, 'pure-applied-math', 'impossible',
     '[IMPOSSIBLE] A clinical test has 99% sensitivity P(+|D)=0.99 and 99% specificity P(-|~D)=0.99. Given disease prevalence P(D)=0.001, what is P(D|+) rounded to two decimals?',
     '99.00%', '50.00%', '9.02%', '0.99%', 3,
     'By Bayes'' theorem: P(D|+) = (0.99 * 0.001) / (0.99 * 0.001 + 0.01 * 0.999) = 0.00099 / 0.01098 = 11/122 ≈ 9.02%.', 500, 50),
    ('artificial-intelligence-ml', 1, 'deep-learning-transformers', 'impossible',
     '[IMPOSSIBLE] If query q and key k in R^{d_k} have i.i.d. entries with mean 0 and variance 1, what is Var(q^T k) prior to scaling by 1 / sqrt(d_k)?',
     '1', 'sqrt(d_k)', 'd_k', 'd_k^2', 3,
     'Since E[q_i k_i] = 0 and Var(q_i k_i) = E[q_i^2]E[k_i^2] = 1, summing d_k independent terms yields Var(q^T k) = d_k; scaling by 1/sqrt(d_k) restores unit variance.', 500, 40),
    ('artificial-intelligence-ml', 2, 'deep-learning-transformers', 'impossible',
     '[IMPOSSIBLE] What is the exact Vapnik-Chervonenkis (VC) dimension of affine linear half-spaces {x -> sign(w^T x + b)} in R^d?',
     'd - 1', 'd', 'd + 1', '2^d', 3,
     'd+1 points in general position can always be shattered by an affine hyperplane in R^d, whereas Radon''s theorem guarantees no d+2 points can be shattered.', 500, 40),
    ('artificial-intelligence-ml', 2, 'deep-learning-transformers', 'impossible',
     '[IMPOSSIBLE] In Adam optimization with raw second-moment exponential decay beta_2 and v_0 = 0, why is the bias-corrected estimate v_hat_t = v_t / (1 - beta_2^t)?',
     'It projects gradients onto the unit L2 ball at every step',
     'Expanding v_t gives (1 - beta_2) * sum_{i=1}^t beta_2^{t-i} g_i^2, whose expectation under stationary E[g_i^2] is E[g_t^2] * (1 - beta_2^t)',
     'It prevents division by zero only when beta_1 = 1',
     'It forces the learning rate to double every epoch', 2,
     'Because v_0 = 0 biases early moving averages toward 0, dividing by sum of weights (1 - beta_2^t) yields an unbiased estimator of E[g_t^2] when second moments are stationary.', 500, 45),
    ('distributed-systems-engineering', 1, 'distributed-consensus', 'impossible',
     '[IMPOSSIBLE] In Raft, why is a new leader prohibited from committing log entries from a *previous* term purely by verifying they exist on a majority of servers?',
     'Followers discard previous-term entries during heartbeat RPCs',
     'A majority-replicated entry from an earlier term can still be overwritten by a future leader unless the current leader first commits an entry from its own current term',
     'Raft requires 100% unanimous agreement for entries older than 1 term',
     'Previous-term entries are only replicated after snapshot installation', 2,
     'Ongaro & Ousterhout (2014) Figure 8 demonstrates that a majority-stored older-term entry can be erased unless indirectly committed via a current-term entry on a majority.', 500, 50),
    ('distributed-systems-engineering', 2, 'systems-concurrency', 'impossible',
     '[IMPOSSIBLE] In lock-free programming with single-word Compare-And-Swap (CAS), what causes the ABA problem?',
     'Two threads execute CAS simultaneously on adjacent 64-byte cache lines',
     'Between thread T1 reading pointer A and executing CAS(ptr, A, new), another thread changes ptr A -> B -> A with a recycled node, causing T1''s CAS to succeed on stale assumptions',
     'A compiler reorders volatile stores across a full memory fence',
     'The OS scheduler preempts a mutex owner holding a kernel spinlock', 2,
     'Because single-word CAS only checks bit equality of the address, ABA requires version-tagged pointers (DWCAS), hazard pointers, or epoch-based reclamation to prevent premature node reuse.', 500, 45),
    ('algorithms-data-structures', 2, 'graph-string-theory', 'impossible',
     '[IMPOSSIBLE] In Johnson''s All-Pairs Shortest Path algorithm, how does vertex reweighting w''(u,v) = w(u,v) + h(u) - h(v) preserve shortest paths while enabling Dijkstra?',
     'Telescoping sums change every s->t path weight by the path-independent constant h(s) - h(t), and Bellman-Ford triangle inequality ensures w''(u,v) >= 0',
     'It removes all negative cycles by inverting negative edge signs',
     'It multiplies every edge weight by the minimum negative weight',
     'It converts the graph into a DAG before running topological sort', 1,
     'Along any path p = (v_0..v_k), internal h(v_i) terms telescope out leaving w''(p) = w(p) + h(v_0) - h(v_k), so shortest paths remain identical while Bellman-Ford''s triangle inequality h(v) <= h(u) + w(u,v) guarantees w''(u,v) = w(u,v) + h(u) - h(v) >= 0.', 500, 45),
    ('algorithms-data-structures', 1, 'complexity-asymptotics', 'impossible',
     '[IMPOSSIBLE] For any space-constructible function f(n) >= log n, what exact relationship does Savitch''s Theorem prove?',
     'NSPACE(f(n)) subseteq DSPACE(f(n))',
     'NSPACE(f(n)) subseteq DSPACE(f(n)^2)',
     'DTIME(f(n)) subseteq NSPACE(log f(n))',
     'NP = coNP', 2,
     'Savitch''s recursive midpoint reachability algorithm simulates an NSPACE(f(n)) configuration graph in O(f(n)^2) deterministic space, implying PSPACE = NPSPACE.', 500, 45)
) as v(subj_slug, ch_num, cat_slug, difficulty, qtext, oa, ob, oc, od, ans, expl, pts, tlim)
join quiz.subjects s on s.slug = v.subj_slug
join quiz.chapters ch on ch.subject_id = s.id and ch.chapter_number = v.ch_num
join quiz.categories c on c.slug = v.cat_slug
where not exists (
    select 1 from quiz.questions existing where existing.question_text = v.qtext
);

-- 5. Curated Quizzes across All 6 Gameplay Modes & Difficulty Tiers
insert into quiz.quizzes (
    title, slug, description, mode, difficulty, subject_id, chapter_id,
    time_per_question_seconds, question_count, is_featured, is_published
)
select v.title, v.slug, v.descr, v.mode, v.diff,
       (select id from quiz.subjects where slug = v.subj_slug),
       null,
       v.tlim, v.qcount, v.featured, true
from (values
    ('IMPOSSIBLE ARENA: Systems, Math & PG Internals', 'impossible-arena-gauntlet',
     '15 verified doctoral-level questions across PostgreSQL internals, Raft, algorithms, AI theory, and discrete math.',
     'impossible', 'impossible', null, 45, 15, true),
    ('PostgreSQL Internals & Query Mastery', 'postgresql-internals-challenge',
     'Master MVCC, WAL, HOT updates, covering indexes, and EXPLAIN ANALYZE diagnostics.',
     'subject_challenge', 'mixed', 'postgresql-database-internals', 30, 6, true),
    ('Algorithms & Complexity Blitz', 'algorithms-timed-blitz',
     'Beat the clock on asymptotic bounds, shortest paths, suffix automata, and Fibonacci heaps.',
     'timed', 'mixed', 'algorithms-data-structures', 25, 6, true),
    ('AI & Transformer Foundations Practice', 'ai-transformer-practice',
     'Explore attention scaling, Adam bias correction, PPO, and VC theory with instant explanations.',
     'practice', 'mixed', 'artificial-intelligence-ml', 35, 5, true),
    ('Distributed Systems Survival Mode', 'distributed-survival-gauntlet',
     'High-stakes survival challenge testing Raft safety invariants, quorums, and lock-free CAS.',
     'survival', 'hard', 'distributed-systems-engineering', 30, 5, false),
    ('Chapter Deep Dive: Storage, WAL & B-Trees', 'chapter-storage-wal-btrees',
     'Focused chapter challenge on PostgreSQL physical storage, HOT chains, and torn-page protection.',
     'chapter_challenge', 'mixed', 'postgresql-database-internals', 35, 4, false)
) as v(title, slug, descr, mode, diff, subj_slug, tlim, qcount, featured)
on conflict (slug) do nothing;

-- Attach chapter_id to the chapter challenge quiz cleanly
update quiz.quizzes qz
set chapter_id = (
    select ch.id from quiz.chapters ch
    join quiz.subjects s on s.id = ch.subject_id
    where s.slug = 'postgresql-database-internals' and ch.chapter_number = 2
    limit 1
)
where qz.slug = 'chapter-storage-wal-btrees' and qz.chapter_id is null;

-- Populate quiz_questions for the Impossible Arena quiz deterministically
insert into quiz.quiz_questions (quiz_id, question_id, question_order)
select qz.id, q.id, row_number() over (order by q.id asc)
from quiz.quizzes qz
join quiz.questions q on q.difficulty = 'impossible' and q.is_active = true
where qz.slug = 'impossible-arena-gauntlet'
on conflict (quiz_id, question_id) do nothing;
