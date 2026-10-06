# JobMatch AI — Task List & Progress Tracker

> Ngày tạo: 2026-09-09 | Phân tích toàn bộ codebase

---

## PHÂN TÍCH TIẾN ĐỘ HIỆN TẠI

### Đã hoàn thành

| Hạng mục | Chi tiết |
|---|---|
| Tuần 1 — Requirements | FR/NFR, User Story, Use Case, Business Workflow, AI design principles |
| Tuần 2 — Architecture | Tech stack research, AI Pipeline design, System Architecture |
| Backend Foundation | FastAPI app, Pydantic Settings config, SQLAlchemy 2 async, Alembic |
| Auth Module (full) | Router→Service→Repository→DB: register, login, refresh, logout, /me |
| JWT Security | Access token 15min, refresh 14 days, Argon2, token rotation + revocation |
| RBAC | `require_roles()` dependency, UserRole enum (CANDIDATE/RECRUITER/ADMIN) |
| Database Schema v1 | 16 bảng + pgvector extension + 5 matching weights seeded |
| ORM Models | Auth, Candidate, Recruitment, Application, Matching models đầy đủ |
| Alembic Migrations | 0001_baseline + 0002_schema_v1 |
| Docker Compose | Backend + PostgreSQL/pgvector, healthcheck, volumes |
| Provider Abstractions | AIProvider và StorageProvider ABC interfaces |
| Tests (Auth) | 8 test cases: register, login, /me, refresh rotation, reuse rejection, logout, duplicate email, admin guard |
| Quality Gates | Ruff, Black, Mypy, Pytest khai báo trong pyproject.toml |
| Docs | project-handoff.md, backend-architecture.md, database-design.md |

### Còn thiếu (chưa có ngoài models)

| Module | Trạng thái | Thiếu gì |
|---|---|---|
| `candidate` | Chỉ có models.py | router, service, repository, schemas |
| `recruitment` | Chỉ có models.py | router, service, repository, schemas |
| `application` | Chỉ có models.py | router, service, repository, schemas |
| `matching` | Chỉ có models.py (MatchingWeight) | AI matching logic, embedding schema, match_results table |
| `interview` | Placeholder __init__.py | Toàn bộ |
| `notification` | Placeholder __init__.py | Toàn bộ |
| Frontend | Server/ trống | Toàn bộ Next.js app |
| AI Integration | Chỉ có ABC interfaces | Gemini client, CV extractor, embedding service, match calculator |
| File Storage | Chỉ có ABC interface | LocalStorageProvider, SupabaseStorageProvider |

---

## GATE 0 — Xac minh Foundation (Bat buoc truoc moi thu)

- [ ] **G0-1** Copy `.env.example` → `.env`, set JWT_SECRET_KEY (>= 32 chars)
- [ ] **G0-2** `docker compose up --build` thanh cong, khong loi
- [ ] **G0-3** `alembic upgrade head` xac nhan revision `0002_schema_v1`
- [ ] **G0-4** Kiem tra `GET /health` → `{"status":"ok"}`
- [ ] **G0-5** Kiem tra `GET /docs` → Swagger UI hien thi auth endpoints
- [ ] **G0-6** Test auth flows voi PostgreSQL that (register, login, refresh, logout)
- [ ] **G0-7** `pytest` — tat ca tests pass
- [ ] **G0-8** `ruff check app tests` — khong co loi
- [ ] **G0-9** `black --check app tests` — khong co loi
- [ ] **G0-10** `mypy app` — khong co loi

---

## PHASE 1 — Candidate Profile & CV Management

### 1.1 Candidate Profile CRUD

- [ ] **C1-1** Tao `candidate/schemas.py` — ProfileCreate, ProfileUpdate, ProfileResponse
- [ ] **C1-2** Tao `candidate/repository.py` — get_by_user_id, create, update CandidateProfile
- [ ] **C1-3** Tao `candidate/service.py` — ownership check, auto-create profile on register
- [ ] **C1-4** Tao `candidate/router.py` — `GET/PUT /candidates/me/profile` (CANDIDATE only)
- [ ] **C1-5** Dang ky candidate router vao `main.py`
- [ ] **C1-6** Viet tests: get profile, update profile, RECRUITER bi tu choi 403

### 1.2 Profile Details (Experience, Education, Skills, Certificates, Languages)

- [ ] **C2-1** Schemas + Repository + Router cho Experience (`GET/POST /candidates/me/experiences`, `PUT/DELETE /candidates/me/experiences/{id}`)
- [ ] **C2-2** Tuong tu cho Education
- [ ] **C2-3** Tuong tu cho CandidateSkill (unique: candidate_id + name → 409 neu trung)
- [ ] **C2-4** Tuong tu cho Certificate
- [ ] **C2-5** Tuong tu cho Language (unique: candidate_id + name → 409 neu trung)
- [ ] **C2-6** Viet tests: ownership, validation, conflict (409)

### 1.3 CV Upload & Management

- [ ] **C3-1** Implement `LocalStorageProvider(StorageProvider)` trong `integrations/storage.py` cho dev
- [ ] **C3-2** Implement `SupabaseStorageProvider(StorageProvider)` cho production
- [ ] **C3-3** Them config: `STORAGE_BACKEND`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `MAX_CV_SIZE_MB`
- [ ] **C3-4** Schemas: CVCreate, CVResponse, CVListResponse
- [ ] **C3-5** Repository CV: list by candidate, get, create metadata, update status, delete
- [ ] **C3-6** Service CV: validate PDF content type + size, generate object_key, goi StorageProvider.put()
- [ ] **C3-7** Router: `POST /candidates/me/cvs` (multipart), `GET /candidates/me/cvs`, `GET /candidates/me/cvs/{id}`, `DELETE /candidates/me/cvs/{id}`
- [ ] **C3-8** Endpoint set active CV: `PUT /candidates/me/cvs/{id}/activate`
- [ ] **C3-9** Viet tests: upload PDF hop le, sai content type (415), qua kich thuoc (413), ownership

---

## PHASE 2 — Recruitment (Company, Recruiter Profile, Jobs)

### 2.1 Company & Recruiter Profile

- [ ] **R1-1** Schemas: CompanyCreate, CompanyResponse, RecruiterProfileCreate, RecruiterProfileResponse
- [ ] **R1-2** Repository: Company CRUD, RecruiterProfile CRUD
- [ ] **R1-3** Service: company creation, recruiter profile linking va ownership check
- [ ] **R1-4** Router: `POST /companies`, `GET /companies/{id}` (public); `GET/PUT /recruiters/me/profile` (RECRUITER)
- [ ] **R1-5** Viet tests

### 2.2 Job Management

- [ ] **R2-1** Schemas: JobCreate, JobUpdate, JobResponse, JobListResponse, JobRequirementCreate
- [ ] **R2-2** Repository: create/update/soft-delete job, list active jobs (pagination), list by company
- [ ] **R2-3** Service: ownership check (recruiter thuoc company), job requirement upsert, publish/unpublish
- [ ] **R2-4** Router:
  - `POST /jobs` — RECRUITER only
  - `GET /jobs` — public, filters (title, location, is_active), pagination
  - `GET /jobs/{id}` — public
  - `PUT /jobs/{id}` — RECRUITER owner only
  - `DELETE /jobs/{id}` — RECRUITER owner only (soft delete)
  - `POST /jobs/{id}/publish`, `POST /jobs/{id}/unpublish`
- [ ] **R2-5** Job Requirements CRUD: `POST/GET/PUT/DELETE /jobs/{id}/requirements`
- [ ] **R2-6** Migration 0003: them `job_type` enum (FULL_TIME, PART_TIME, CONTRACT, INTERNSHIP), salary_min, salary_max, job_level
- [ ] **R2-7** Viet tests: CRUD, cross-company access (403), public listing

---

## PHASE 3 — Application & Status Lifecycle

- [ ] **A1-1** Schemas: ApplicationCreate, ApplicationResponse, ApplicationListResponse, StatusUpdateRequest
- [ ] **A1-2** Repository: create application, get by candidate, get by job, update status + insert history (atomic)
- [ ] **A1-3** Service:
  - Candidate apply: kiem tra unique(candidate_id, job_id) → 409 neu da apply
  - Validate CV ownership truoc khi attach cv_id
  - Status transition: APPLIED → SCREENING → SHORTLISTED → INTERVIEW → ACCEPTED/REJECTED
  - Moi status change phai ghi application_status_history trong cung transaction
- [ ] **A1-4** Router:
  - `POST /applications` — CANDIDATE only
  - `GET /applications/me` — CANDIDATE: list own applications
  - `GET /jobs/{id}/applications` — RECRUITER owner only
  - `PUT /applications/{id}/status` — RECRUITER only
  - `GET /applications/{id}` — owner (candidate or recruiter of job)
- [ ] **A1-5** Viet tests: apply, duplicate apply (409), status transition, unauthorized

---

## PHASE 4 — AI Integration & Matching

### 4.1 AI Provider Implementation

- [ ] **AI1-1** Them dependencies vao pyproject.toml: `google-genai>=1.0`, `pymupdf>=1.24`, `numpy>=2.0`
- [ ] **AI1-2** Implement `GeminiAIProvider(AIProvider)` trong `integrations/gemini.py`:
  - `generate(prompt)` — text generation
  - `generate_structured(prompt, schema)` — JSON mode voi response_schema
  - `generate_embedding(text)` — text-embedding-004, 768 dims
  - Retry logic exponential backoff, timeout handling
- [ ] **AI1-3** Them config: `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-1.5-flash`, `EMBEDDING_MODEL=text-embedding-004`, `GEMINI_TIMEOUT_SECONDS=30`

### 4.2 CV Processing Pipeline

- [ ] **AI2-1** Tao `app/ai/cv_extractor.py`:
  - `extract_text_from_pdf(file_bytes) -> str` — PyMuPDF
  - `parse_cv_with_llm(text) -> CVExtractedData` — Gemini JSON mode
  - CVExtractedData schema: name, email, skills[], experience[], education[], certificates[], languages[]
- [ ] **AI2-2** Migration 0003: them `cv_embeddings` table (id, cv_id FK, section, text, embedding vector(768)), HNSW index; them `cv_embedding_status` field trong cvs (PENDING/PROCESSING/READY/FAILED)
- [ ] **AI2-3** `CVProcessingService`: upload → trigger FastAPI BackgroundTask → extract → parse → embed → store → update status READY
- [ ] **AI2-4** Viet tests voi mock Gemini client

### 4.3 JD Processing Pipeline

- [ ] **AI3-1** Tao `app/ai/jd_extractor.py`: `parse_jd_with_llm(jd_text) -> JDExtractedData`
- [ ] **AI3-2** Migration 0003 (cung migration): them `jd_embeddings` table (id, job_id FK, section, text, embedding vector(768)), HNSW index
- [ ] **AI3-3** Trigger JD processing khi Recruiter tao/update Job

### 4.4 Match Score Calculator

- [ ] **AI4-1** Tao `app/ai/match_calculator.py`:
  - Load CV vectors + JD vectors tu pgvector
  - Pairwise cosine similarity cho skills, experience, education, certificates, languages
  - Weighted scoring theo `matching_weights` table (skills=0.45, exp=0.25, edu=0.15, lang=0.10, cert=0.05)
  - Identify Skill Gap: JD required skills khong match trong CV (threshold < 0.75)
  - Return: MatchResult(total_score, breakdown, skill_gap, missing_skills)
- [ ] **AI4-2** Migration 0004: them `match_results` table (id, candidate_id, job_id, total_score, skills_score, experience_score, education_score, certificates_score, languages_score, skill_gap JSONB, explanation Text, created_at, updated_at; UniqueConstraint(candidate_id, job_id))
- [ ] **AI4-3** MatchingService: compute_match, get_match, list_matches_for_job

### 4.5 Explanation & Skill Gap API

- [ ] **AI5-1** `app/ai/explanation_generator.py`: generate_explanation(cv_data, jd_data, match_result) → 200-400 words
- [ ] **AI5-2** `generate_skill_gap_advice(skill_gap) -> SkillGapAdvice` — goi y cai thien tung ky nang
- [ ] **AI5-3** API endpoints:
  - `GET /jobs/{id}/match` — CANDIDATE: xem match score voi job
  - `GET /jobs/{id}/match/details` — CANDIDATE: explanation + skill gap
  - `GET /jobs/{id}/applications/{app_id}/match` — RECRUITER: xem match cua candidate

### 4.6 Job Recommendation

- [ ] **AI6-1** `GET /candidates/me/recommendations` — top-K jobs phu hop nhat voi active CV
- [ ] **AI6-2** Logic: active CV embedding → pgvector cosine similarity voi tat ca JD → sort desc → top 20

### 4.7 Candidate Ranking

- [ ] **AI7-1** `GET /jobs/{id}/candidates/ranking` — RECRUITER: candidates sorted by match_score desc
- [ ] **AI7-2** Filter: score range, status, pagination

---

## PHASE 5 — Adaptive Mock Interview

### 5.1 Interview Data Model

- [ ] **INT1-1** Migration 0005:
  - `interview_sessions`: id, candidate_id FK, job_id FK, cv_id FK, status (ACTIVE/COMPLETED/ABANDONED), total_questions, created_at, completed_at
  - `interview_messages`: id, session_id FK, role (ASSISTANT/USER), content Text, question_type (TECHNICAL/BEHAVIORAL/SITUATIONAL), answer_quality (GOOD/FAIR/POOR), feedback Text, created_at
  - `interview_summaries`: id, session_id FK unique, overall_assessment Text, strengths JSONB, areas_to_improve JSONB, suggested_resources JSONB, created_at
- [ ] **INT1-2** ORM models trong `interview/models.py`

### 5.2 Interview Engine

- [ ] **INT2-1** `app/ai/interview_engine.py`:
  - `generate_opening_question(cv_data, jd_data, skill_gap) -> Question`
  - `evaluate_answer(question, answer, context) -> AnswerEvaluation` — quality + feedback + missing_points
  - `generate_next_question(history, cv_data, jd_data, skill_gap, last_quality) -> Question` — Adaptive
  - `generate_session_summary(messages) -> InterviewSummary`
- [ ] **INT2-2** Adaptive logic:
  - quality=poor → drill-down cung topic
  - quality=fair → related topic hoac follow-up
  - quality=good → move to new topic
  - Priority: Skill Gap → Technical → Behavioral → Situational

### 5.3 Interview API

- [ ] **INT3-1** Schemas, Repository, Service (ownership, max questions, session state machine)
- [ ] **INT3-2** Router:
  - `POST /interviews` — CANDIDATE: bat dau session (cv_id + job_id)
  - `GET /interviews` — CANDIDATE: list own sessions
  - `GET /interviews/{id}` — session detail + messages
  - `POST /interviews/{id}/answer` — submit answer, nhan feedback + next question
  - `POST /interviews/{id}/end` — ket thuc session + get summary
  - `GET /interviews/{id}/summary` — xem ket qua
- [ ] **INT3-3** Viet tests

---

## PHASE 6 — Notifications

- [ ] **N1-1** Migration 0006: `notification_logs` (id, user_id FK, type, title, body, read_at, created_at)
- [ ] **N1-2** `EmailProvider(ABC)` interface + `ResendEmailProvider` implementation
- [ ] **N1-3** Config: `EMAIL_BACKEND`, `RESEND_API_KEY`, `FROM_EMAIL`
- [ ] **N1-4** NotificationService: notify_application_received, notify_status_updated, idempotency check
- [ ] **N1-5** Tich hop vao Application service (sau commit transaction)
- [ ] **N1-6** In-app: `GET /notifications/me`, `PUT /notifications/{id}/read`

---

## PHASE 7 — Frontend (Next.js 14)

### 7.1 Project Setup

- [ ] **FE1-1** `npx create-next-app@latest frontend --typescript --tailwind --app` 
- [ ] **FE1-2** Setup: ESLint, Prettier, path aliases
- [ ] **FE1-3** API client: axios + interceptor JWT auto-refresh on 401
- [ ] **FE1-4** Auth state: Zustand store (user, tokens)
- [ ] **FE1-5** Route middleware: redirect unauthenticated, role-based guard

### 7.2 Auth Pages

- [ ] **FE2-1** Landing page `/` — hero, features, CTA
- [ ] **FE2-2** `/register` — form voi role selection (CANDIDATE/RECRUITER)
- [ ] **FE2-3** `/login` — form dang nhap
- [ ] **FE2-4** Token management: httpOnly cookie hoac memory + refresh on 401

### 7.3 Candidate Portal

- [ ] **FE3-1** `/candidate/dashboard` — overview stats
- [ ] **FE3-2** `/candidate/profile` — edit profile form + details (exp, edu, skills...)
- [ ] **FE3-3** `/candidate/cvs` — list + upload CV, set active
- [ ] **FE3-4** `/jobs` — job listing, search/filter
- [ ] **FE3-5** `/jobs/{id}` — job detail + Match Score card + Skill Gap + Apply button
- [ ] **FE3-6** `/candidate/applications` — theo doi application status
- [ ] **FE3-7** `/candidate/recommendations` — goi y jobs

### 7.4 Interview UI

- [ ] **FE4-1** `/candidate/interviews` — list past sessions
- [ ] **FE4-2** `/candidate/interviews/new` — chon CV + Job → start
- [ ] **FE4-3** `/candidate/interviews/{id}` — chat interface: chat bubbles, feedback panel, progress indicator
- [ ] **FE4-4** `/candidate/interviews/{id}/summary` — ket qua tong hop

### 7.5 Recruiter Portal

- [ ] **FE5-1** `/recruiter/dashboard` + `/recruiter/company`
- [ ] **FE5-2** `/recruiter/jobs` — list jobs
- [ ] **FE5-3** `/recruiter/jobs/new` + `/recruiter/jobs/{id}` — tao/sua job + requirements
- [ ] **FE5-4** `/recruiter/jobs/{id}/applicants` — candidate ranking list
- [ ] **FE5-5** `/recruiter/jobs/{id}/applicants/{app_id}` — candidate detail: CV viewer, Match Score breakdown, Skill Gap

---

## PHASE 8 — Production Readiness

- [ ] **Q1-1** Pagination helper shared cho tat ca list endpoints (offset + limit)
- [ ] **Q1-2** Chuan hoa error response: `{"error": {"code": "...", "message": "..."}}`
- [ ] **Q1-3** Rate limiting middleware (slowapi)
- [ ] **Q1-4** CORS config dung cho production domain
- [ ] **Q1-5** Structured logging JSON format
- [ ] **Q1-6** Health check mo rong: DB connection + AI provider availability
- [ ] **T1-1** Integration tests Candidate, Recruitment, Application modules
- [ ] **T1-2** Unit tests AI pipelines (mock Gemini)
- [ ] **T1-3** Unit tests match calculator (deterministic scoring)
- [ ] **T1-4** E2E flow: register → upload CV → browse jobs → apply → match score
- [ ] **D1-1** Dockerfile production multi-stage build
- [ ] **D1-2** Deploy Backend: Railway/Render/Fly.io
- [ ] **D1-3** Deploy Frontend: Vercel
- [ ] **D1-4** Configure Supabase production + pgvector

---

## CÂU HOI CAN QUYET DINH

| # | Cau hoi | Tac dong |
|---|---|---|
| OQ-1 | Recruiter tu tao Company hay can Admin duyet? | Workflow onboarding recruiter |
| OQ-2 | Job Recommendation real-time hay batch? | Performance vs freshness |
| OQ-3 | Mock Interview gioi han so cau (de xuat: 10 cau)? | UX + API cost |
| OQ-4 | Match Score co cache? Invalidate khi nao (CV/JD update)? | Performance + correctness |
| OQ-5 | Notification real-time hay batch queue? | Infrastructure complexity |
| OQ-6 | CV extractor sync hay async background task? | UX vs API timeout |
| OQ-7 | Frontend bat dau tuan may? Song song hay sau backend? | Timeline |

---

## UUID & KIEN TRUC — PHAN TICH

### UUID Primary Key — Nen giu hay doi?

**Ket luan: GIU UUID. KHONG nen doi sang integer.**

**Ly do:**
1. Schema v1 da chay (migration applied) — doi PK type = pha migration history + xoa data
2. UUID phu hop modular monolith → de tach microservice sau neu can
3. Khong lo sequence ID ra ngoai (security concern cho external-facing IDs)
4. pgvector + Supabase native UUID support
5. Foreign keys giua modules hoat dong tot

**Trade-off nho cua UUID v4:**
- Index size lon hon integer (16 bytes vs 4-8 bytes)
- Random UUID v4 gay index fragmentation trong PostgreSQL B-tree

**Optimize neu muon:** Su dung **UUID v7** (time-sortable) thay UUID v4 cho cac migration moi.
UUID v7 co prefix timestamp → sequential → giam fragmentation. Khong sua migration cu.

### Kien truc hien tai — Danh gia

**Diem manh:**
- Router→Service→Repository→DB pattern nhat quan
- Auth module la reference implementation tot (Argon2, JWT rotation, revocation)
- pgvector san sang cho embedding
- Provider abstractions de swap vendor
- Alembic migration discipline tot
- Tests voi SQLite in-memory — khong can PostgreSQL khi chay unit tests

**Diem can cai thien:**
1. Can them shared test fixtures (candidate user, recruiter user) vao conftest.py
2. Background tasks (CV processing): can quyet dinh FastAPI BackgroundTasks (don gian) vs Celery (production-grade)
3. Chua co pagination helper dung chung
4. Chua co admin seeding mechanism
5. cors_origins = [] can update cho production

---

## TIMELINE GOI Y

| Tuan | Phase | Deliverable |
|---|---|---|
| Tuan 5 (hien tai) | Gate 0 + Phase 1 | Foundation verified, Candidate Profile + CV upload |
| Tuan 6 | Phase 2 | Company, Recruiter, Job CRUD |
| Tuan 7 | Phase 3 | Apply job, status tracking |
| Tuan 8-9 | Phase 4 | CV/JD processing, Match Score, Explanation, Recommendation |
| Tuan 10 | Phase 5 | Adaptive Mock Interview |
| Tuan 11 | Phase 6 + Phase 7 start | Notifications + Frontend basic |
| Tuan 12 | Phase 7 completion + Phase 8 | Full UI, production deploy |
| Tuan 13+ | Polish, testing, report | Final deliverables |
