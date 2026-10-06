# JobMatch AI — Task List & Progress Tracker

> Cập nhật: 2026-09-09 | Tích hợp phân tích DB từ ChatGPT review

---

## PHÂN TÍCH TIẾN ĐỘ HIỆN TẠI

### Đã hoàn thành

| Hạng mục | Chi tiết |
|---|---|
| Tuần 1 — Requirements | FR/NFR, User Story, Use Case, Business Workflow, AI design principles |
| Tuần 2 — Architecture | Tech stack research, AI Pipeline design, System Architecture |
| Backend Foundation | FastAPI app, Pydantic Settings, SQLAlchemy 2 async, Alembic |
| Auth Module (FULL) | Router→Service→Repository→DB: register, login, refresh, logout, /me |
| JWT Security | Access token 15min, refresh 14 days, Argon2, token rotation + revocation |
| RBAC | require_roles() dependency, UserRole enum (CANDIDATE/RECRUITER/ADMIN) |
| Database Schema v1 | 16 bảng + pgvector extension + 5 matching weights seeded |
| ORM Models | Auth, Candidate, Recruitment, Application, Matching models |
| Alembic Migrations | 0001_baseline + 0002_schema_v1 |
| Docker Compose | Backend + PostgreSQL/pgvector, healthcheck, volumes |
| Provider Abstractions | AIProvider + StorageProvider ABC interfaces |
| Tests (Auth) | 8 test cases |
| Quality Gates | Ruff, Black, Mypy, Pytest trong pyproject.toml |
| Docs | project-handoff.md, backend-architecture.md, database-design.md |

### Trạng thái DB coverage (theo ChatGPT review)

```
Auth              ██████████  95%   — rất tốt
Candidate         ██████████  90%   — tốt, cần skills normalization
Recruitment       ██████████  90%   — tốt, cần job_type + job lifecycle
Application       ██████████  95%   — rất tốt
Matching          █████░░░░░  50%   — thiếu match_results + embedding tables
Interview         ░░░░░░░░░░   0%   — chưa có gì
Assessment        ░░░░░░░░░░   0%   — chưa có gì
AI Processing     ████░░░░░░  40%   — thiếu processing status tách biệt
```

### Còn thiếu

| Module | Trạng thái | Thiếu gì |
|---|---|---|
| candidate | Chỉ có models.py | router, service, repository, schemas |
| recruitment | Chỉ có models.py | router, service, repository, schemas |
| application | Chỉ có models.py | router, service, repository, schemas |
| matching | Chỉ có MatchingWeight model | match_results table, AI logic, embedding tables |
| interview | Placeholder | Toàn bộ schema + logic |
| notification | Placeholder | Toàn bộ |
| Frontend | Server/ trống | Toàn bộ Next.js app |
| AI Integration | Chỉ có ABC interfaces | Gemini client, extractors, match calculator |

---

## GATE 0 — Xác minh Foundation (BẮT BUỘC trước mọi thứ)

- [ ] **G0-1** Copy `.env.example` → `.env`, set JWT_SECRET_KEY (>= 32 chars)
- [ ] **G0-2** `docker compose up --build` thành công, không lỗi
- [ ] **G0-3** `alembic upgrade head` xác nhận revision `0002_schema_v1`
- [ ] **G0-4** Kiểm tra `GET /health` → `{"status":"ok"}`
- [ ] **G0-5** Kiểm tra `GET /docs` → Swagger UI hiển thị auth endpoints
- [ ] **G0-6** Test auth flows với PostgreSQL thật (register, login, refresh, logout)
- [ ] **G0-7** `pytest` — tất cả 8 tests pass
- [ ] **G0-8** `ruff check app tests` — không có lỗi
- [ ] **G0-9** `black --check app tests` — không có lỗi
- [ ] **G0-10** `mypy app` — không có lỗi

---

## MIGRATION ROADMAP (thứ tự bắt buộc)

```
0001_baseline         ← done
0002_schema_v1        ← done (auth, candidate, recruitment, application, matching_weights)
0003_matching         ← Phase 1+2: skills normalization, job lifecycle, match_results
0004_embeddings       ← Phase 4: SAU KHI chốt embedding model + dimension
0005_interview        ← Phase 5: interview schema
0006_assessment       ← Phase 6 optional: assessment schema
0007_notifications    ← Phase 6: notification_logs
```

> KHÔNG gộp 0003 và 0004 vào cùng một migration — embedding dimension phụ thuộc vào việc chốt model.

---

## MIGRATION 0003 — Schema Improvements (làm TRƯỚC khi code business logic)

> Đây là các điểm ChatGPT review chỉ ra cần sửa TRƯỚC KHI viết service/repository.

### DB-1: Skills Normalization

**Vấn đề hiện tại:** `candidate_skills.name` và `job_requirements.name` là free text → không thể join hay index chính xác để matching.

**Giải pháp:** Tạo global `skills` table.

- [ ] **DB1-1** Migration 0003: tạo bảng `skills`:
  ```sql
  skills (id UUID PK, name VARCHAR(100) UNIQUE, normalized_name VARCHAR(100), category VARCHAR(50), created_at)
  ```
- [ ] **DB1-2** Cập nhật `candidate_skills`: thêm `skill_id UUID FK skills(id)` (nullable trong giai đoạn migration, NOT NULL sau khi data migrate)
- [ ] **DB1-3** Cập nhật `job_requirements`: thêm `skill_id UUID FK skills(id)` (nullable), `minimum_proficiency VARCHAR(50)` 
- [ ] **DB1-4** Seed initial skills table với danh sách skills phổ biến (Python, Java, React, v.v.)
- [ ] **DB1-5** Cập nhật ORM models `candidate_skills` và `job_requirements` tương ứng
- [ ] **DB1-6** Cập nhật UniqueConstraint: `(candidate_id, skill_id)` thay vì `(candidate_id, name)` khi skill_id NOT NULL

### DB-2: Job Lifecycle (status thay vì boolean)

**Vấn đề hiện tại:** `jobs.is_active` là boolean không thể phân biệt DRAFT vs PUBLISHED vs CLOSED vs ARCHIVED.

- [ ] **DB2-1** Migration 0003: thêm enum `job_status` (DRAFT, PUBLISHED, CLOSED, ARCHIVED)
- [ ] **DB2-2** Thêm column `jobs.job_status job_status NOT NULL DEFAULT 'DRAFT'`
- [ ] **DB2-3** Thêm column `jobs.job_type VARCHAR(30)` (FULL_TIME, PART_TIME, CONTRACT, INTERNSHIP)
- [ ] **DB2-4** Thêm column `jobs.job_level VARCHAR(30)` (INTERN, JUNIOR, MID, SENIOR, LEAD, MANAGER)
- [ ] **DB2-5** Thêm columns `jobs.salary_min INTEGER`, `jobs.salary_max INTEGER`, `jobs.salary_currency VARCHAR(10)`
- [ ] **DB2-6** Cập nhật ORM model `Job`
- [ ] **DB2-7** Cập nhật index: `(company_id, job_status)` thay vì `(company_id, is_active)`

> NOTE: Giữ `is_active` để backward compat, hoặc migrate data rồi drop. Quyết định trước khi chạy migration.

### DB-3: CV Delete Protection

**Vấn đề hiện tại:** `applications.cv_id SET NULL` → recruiter mất CV của candidate sau khi apply nếu candidate xóa CV.

- [ ] **DB3-1** Migration 0003: đổi `applications.cv_id` FK từ `ON DELETE SET NULL` thành `ON DELETE RESTRICT`
- [ ] **DB3-2** Logic service: CV đã được dùng trong application KHÔNG được xóa hard. Thay vào đó: `cv.status = 'ARCHIVED'`
- [ ] **DB3-3** Thêm enum `cv_status` (UPLOADED, PROCESSING, ACTIVE, ARCHIVED, PROCESSING_FAILED) — tách biệt CV lifecycle khỏi AI processing status
- [ ] **DB3-4** Thêm column `cvs.ai_processing_status VARCHAR(20) DEFAULT 'PENDING'` (PENDING, PROCESSING, READY, FAILED) — tách biệt với cv_status
  > Ví dụ: cv_status=ACTIVE nhưng ai_processing_status=FAILED → CV vẫn dùng được, chỉ không có embedding

### DB-4: Match Results Table

**Vấn đề hiện tại:** Không có bảng lưu kết quả matching → phải tính lại mỗi lần request.

- [ ] **DB4-1** Migration 0003: tạo bảng `match_results`:
  ```sql
  match_results (
    id UUID PK,
    candidate_id UUID FK candidate_profiles(id) ON DELETE CASCADE,
    job_id UUID FK jobs(id) ON DELETE CASCADE,
    total_score NUMERIC(5,2),         -- 0.00 - 100.00
    skills_score NUMERIC(5,2),
    experience_score NUMERIC(5,2),
    education_score NUMERIC(5,2),
    languages_score NUMERIC(5,2),
    certificates_score NUMERIC(5,2),
    evidence JSONB,                    -- matched_skills, missing_skills, score_breakdown
    explanation TEXT,                  -- LLM-generated natural language
    computed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    UNIQUE(candidate_id, job_id)
  )
  ```
- [ ] **DB4-2** evidence JSONB structure:
  ```json
  {
    "matched_skills": ["Python", "FastAPI"],
    "missing_skills": ["Docker", "Kubernetes"],
    "experience": {"required_years": 3, "candidate_years": 2},
    "skill_gap_level": "MEDIUM"
  }
  ```
- [ ] **DB4-3** Thêm ORM model `MatchResult` trong `matching/models.py`
- [ ] **DB4-4** Index: `(candidate_id, job_id)` unique, `(job_id, total_score DESC)` cho ranking

### DB-5: Cải thiện Certificate + Language fields

- [ ] **DB5-1** Migration 0003: thêm `certificates.expiry_date DATE`, `certificates.credential_id VARCHAR(255)`
- [ ] **DB5-2** languages đã có `proficiency` field → kiểm tra validation (BASIC/CONVERSATIONAL/PROFESSIONAL/NATIVE hoặc A1-C2)
- [ ] **DB5-3** Cập nhật ORM models

---

## PHASE 1 — Candidate Profile & CV Management

### 1.1 Candidate Profile CRUD

- [ ] **C1-1** Tạo `candidate/schemas.py` — ProfileCreate, ProfileUpdate, ProfileResponse
- [ ] **C1-2** Tạo `candidate/repository.py` — get_by_user_id, create, update CandidateProfile
- [ ] **C1-3** Tạo `candidate/service.py` — ownership check
- [ ] **C1-4** Tạo `candidate/router.py` — `GET/PUT /candidates/me/profile` (CANDIDATE only)
- [ ] **C1-5** Đăng ký candidate router vào `main.py`
- [ ] **C1-6** Viết tests: get profile, update profile, RECRUITER bị từ chối 403

### 1.2 Profile Details

- [ ] **C2-1** Schemas + Repository + Router cho Experience:
  - Fields: company_name, title, started_on (Date), ended_on (Date nullable), description
  - Backend tính years từ date range, KHÔNG nhận years do user tự nhập
  - `GET/POST /candidates/me/experiences`, `PUT/DELETE /candidates/me/experiences/{id}`
- [ ] **C2-2** Tương tự cho Education (institution, degree, field_of_study, started_on, ended_on)
- [ ] **C2-3** CandidateSkill — sau migration DB-1: accept skill_id hoặc skill_name (tạo skill mới nếu chưa có)
  - `GET/POST /candidates/me/skills`, `PUT/DELETE /candidates/me/skills/{id}`
- [ ] **C2-4** Certificate — sau migration DB-5: include expiry_date, credential_id
  - `GET/POST /candidates/me/certificates`, `PUT/DELETE /candidates/me/certificates/{id}`
- [ ] **C2-5** Language — validate proficiency enum (A1/A2/B1/B2/C1/C2/NATIVE)
  - `GET/POST /candidates/me/languages`, `PUT/DELETE /candidates/me/languages/{id}`
- [ ] **C2-6** Viết tests: ownership, validation, conflict 409

### 1.3 CV Upload & Management

- [ ] **C3-1** Implement `LocalStorageProvider(StorageProvider)` trong `integrations/storage.py`
- [ ] **C3-2** Implement `SupabaseStorageProvider(StorageProvider)` cho production
- [ ] **C3-3** Thêm config: `STORAGE_BACKEND`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `MAX_CV_SIZE_MB`
- [ ] **C3-4** Schemas: CVUploadResponse, CVResponse, CVListResponse
- [ ] **C3-5** Repository CV: list by candidate, get, create metadata, update status/ai_status, delete (chỉ nếu chưa có application)
- [ ] **C3-6** Service CV: validate PDF content type + size, generate object_key, gọi StorageProvider.put(), set cv_status=UPLOADED + ai_processing_status=PENDING
- [ ] **C3-7** Router:
  - `POST /candidates/me/cvs` — multipart upload PDF
  - `GET /candidates/me/cvs` — list
  - `GET /candidates/me/cvs/{id}` — detail
  - `DELETE /candidates/me/cvs/{id}` — chỉ được xóa nếu không có application; nếu có thì trả 409 "CV đã được dùng trong application"
  - `PUT /candidates/me/cvs/{id}/activate` — set là active CV
  - `PUT /candidates/me/cvs/{id}/archive` — archive thay vì delete
- [ ] **C3-8** Viết tests: upload PDF hợp lệ, sai content type (415), quá kích thước (413), ownership, delete CV đang dùng (409)

---

## PHASE 2 — Recruitment

### 2.1 Company & Recruiter Profile

- [ ] **R1-1** Schemas: CompanyCreate, CompanyUpdate, CompanyResponse, RecruiterProfileCreate, RecruiterProfileUpdate, RecruiterProfileResponse
- [ ] **R1-2** Repository: Company CRUD, RecruiterProfile CRUD, check recruiter belongs to company
- [ ] **R1-3** Service: Recruiter tự tạo company (không cần admin duyệt trong MVP), recruiter profile linking
- [ ] **R1-4** Router:
  - `POST /companies` — RECRUITER only (tạo company khi onboard)
  - `GET /companies/{id}` — public
  - `GET /companies` — public list (pagination)
  - `GET/PUT /recruiters/me/profile` — RECRUITER only
- [ ] **R1-5** Viết tests

### 2.2 Job Management

- [ ] **R2-1** Schemas: JobCreate, JobUpdate, JobResponse, JobListResponse (include job_type, job_level, salary, job_status)
- [ ] **R2-2** Repository: create/update job, list by status (pagination), list by company, get by id
- [ ] **R2-3** Service: ownership check (recruiter thuộc company), publish/unpublish/close/archive transitions
  - DRAFT → PUBLISHED (publish)
  - PUBLISHED → CLOSED (close)
  - PUBLISHED/CLOSED → ARCHIVED (archive)
- [ ] **R2-4** Router:
  - `POST /jobs` — RECRUITER only, tạo ở trạng thái DRAFT
  - `GET /jobs` — public (chỉ PUBLISHED), filters: title, location, job_type, job_level, salary range
  - `GET /jobs/{id}` — public
  - `PUT /jobs/{id}` — RECRUITER owner only
  - `DELETE /jobs/{id}` — RECRUITER: soft delete, chuyển sang ARCHIVED
  - `POST /jobs/{id}/publish` — DRAFT → PUBLISHED
  - `POST /jobs/{id}/close` — PUBLISHED → CLOSED
- [ ] **R2-5** Job Requirements CRUD: `GET/POST /jobs/{id}/requirements`, `PUT/DELETE /jobs/{id}/requirements/{req_id}`
  - Requirement fields: skill_id (FK), category, name (display), is_required, minimum_years, minimum_proficiency
- [ ] **R2-6** Viết tests: CRUD, job lifecycle transitions, cross-company access (403), public listing

---

## PHASE 3 — Application & Status Lifecycle

- [ ] **A1-1** Schemas: ApplicationCreate, ApplicationResponse, ApplicationListResponse, StatusUpdateRequest (to_status, note)
- [ ] **A1-2** Repository: create application, get by candidate, get by job (with match_score join), update status + insert history (atomic in same transaction)
- [ ] **A1-3** Service:
  - Candidate apply: check job.status == PUBLISHED (không apply job CLOSED/DRAFT)
  - Check unique(candidate_id, job_id) → 409 nếu đã apply
  - Validate cv_id ownership trước khi attach
  - Status transitions: APPLIED → SCREENING → SHORTLISTED → INTERVIEW → ACCEPTED/REJECTED
  - Mỗi status change: INSERT application_status_history trong cùng transaction với UPDATE application.status
- [ ] **A1-4** Router:
  - `POST /applications` — CANDIDATE only
  - `GET /applications/me` — CANDIDATE: list own (pagination, filter by status)
  - `GET /jobs/{id}/applications` — RECRUITER owner only (sort by match_score)
  - `PUT /applications/{id}/status` — RECRUITER only
  - `GET /applications/{id}` — owner (candidate hoặc recruiter của job)
- [ ] **A1-5** Viết tests: apply, duplicate apply (409), apply closed job (422), status transition, unauthorized

---

## PHASE 4 — AI Integration & Matching

### 4.1 AI Provider Implementation

- [ ] **AI1-1** Thêm dependencies: `google-genai>=1.0`, `pymupdf>=1.24`, `numpy>=2.0`
- [ ] **AI1-2** Implement `GeminiAIProvider(AIProvider)` trong `integrations/gemini.py`:
  - `generate(prompt, system_instruction) -> str`
  - `generate_structured(prompt, response_schema, system_instruction) -> dict` — JSON mode
  - `generate_embedding(text, task_type) -> list[float]` — text-embedding-004, 768 dims
  - Retry: exponential backoff 3 lần, timeout 30s
  - Raise `AIProviderError` (custom exception) khi fail sau retry
- [ ] **AI1-3** Thêm config: `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-1.5-flash`, `EMBEDDING_MODEL=text-embedding-004`, `GEMINI_MAX_RETRIES=3`, `GEMINI_TIMEOUT_SECONDS=30`
- [ ] **AI1-4** Custom exception: `AIProviderError`, `AIProviderTimeoutError` trong `core/exceptions.py`

### 4.2 Migration 0004 — Embedding Schema

> CHỈ tạo migration này SAU KHI chốt: embedding model, dimension (768 cho text-embedding-004), normalization strategy, index type.

- [ ] **AI2-1** Migration 0004: tạo `candidate_embeddings` table:
  ```sql
  candidate_embeddings (
    id UUID PK,
    candidate_id UUID FK candidate_profiles(id) ON DELETE CASCADE,
    section VARCHAR(50),      -- 'skills', 'experience', 'education', 'certificates', 'languages'
    source_text TEXT,         -- original text được embed
    embedding vector(768),
    model_name VARCHAR(100),  -- 'text-embedding-004'
    model_version VARCHAR(50),
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
  )
  ```
- [ ] **AI2-2** Migration 0004: tạo `job_embeddings` table (tương tự, FK jobs(id))
- [ ] **AI2-3** HNSW indexes:
  ```sql
  CREATE INDEX ON candidate_embeddings USING hnsw (embedding vector_cosine_ops);
  CREATE INDEX ON job_embeddings USING hnsw (embedding vector_cosine_ops);
  ```
- [ ] **AI2-4** Index `(candidate_id, section)` và `(job_id, section)` cho filter

### 4.3 CV Processing Pipeline

- [ ] **AI3-1** Tạo `app/ai/cv_extractor.py`:
  - `extract_text_from_pdf(file_bytes: bytes) -> str` — PyMuPDF
  - `parse_cv_with_llm(text: str, ai_provider: AIProvider) -> CVExtractedData` — Gemini JSON mode
  - `CVExtractedData` Pydantic schema: name, email, phone, skills[], experience[], education[], certificates[], languages[]
- [ ] **AI3-2** Tạo `app/ai/embedding_service.py`:
  - `embed_cv(cv_id, extracted_data, ai_provider, session) -> None` — tạo embeddings theo section, lưu vào candidate_embeddings
  - `embed_job(job_id, extracted_data, ai_provider, session) -> None`
  - Lưu model_name + model_version để có thể re-embed khi đổi model
- [ ] **AI3-3** `CVProcessingService`:
  - Sau upload: set ai_processing_status=PENDING
  - Background task: extract text → parse LLM → embed → store → update ai_processing_status=READY
  - Nếu lỗi bất kỳ bước nào: ai_processing_status=FAILED (không crash toàn hệ thống)
  - Endpoint check status: `GET /candidates/me/cvs/{id}/processing-status`
- [ ] **AI3-4** Viết tests với mock AIProvider

### 4.4 JD Processing Pipeline

- [ ] **AI4-1** `app/ai/jd_extractor.py`: `parse_jd_with_llm(jd_text, ai_provider) -> JDExtractedData`
  - JDExtractedData: required_skills[], preferred_skills[], experience_required, education_required, certificates[], languages[]
- [ ] **AI4-2** Trigger JD processing background task khi Recruiter tạo/update Job (sau commit)
- [ ] **AI4-3** Thêm `jobs.ai_processing_status` field (cùng migration 0003 hoặc 0004)

### 4.5 Match Score Calculator

- [ ] **AI5-1** `app/ai/match_calculator.py`:
  - `compute_match_score(candidate_id, job_id, session) -> MatchResult`
  - Load candidate_embeddings (section=skills) vs job_embeddings (section=skills) từ pgvector
  - Pairwise cosine similarity → best-match-per-JD-skill → skills_score
  - Tương tự cho experience, education, certificates
  - Languages: rule-based (compare language name + proficiency level)
  - Weighted score: theo `matching_weights` table
  - Identify missing_skills: JD required skills với similarity < 0.75
  - LLM KHÔNG tính score — chỉ backend tính
- [ ] **AI5-2** `MatchingService`: compute_and_save_match, get_match, list_matches_for_job (với sorting)
- [ ] **AI5-3** Trigger matching automatically khi candidate apply job (background task)

### 4.6 Explanation Generator

- [ ] **AI6-1** `app/ai/explanation_generator.py`:
  - `generate_explanation(cv_data, jd_data, match_result: MatchResult) -> str`
  - Input to LLM: structured data (KHÔNG để LLM tự tính score)
  - Output: 200-400 từ natural language tiếng Việt hoặc tiếng Anh
  - Fallback: nếu Gemini fail → return pre-built template từ match_result data
- [ ] **AI6-2** `generate_skill_gap_advice(missing_skills: list[str]) -> list[SkillAdvice]` — gợi ý cải thiện
- [ ] **AI6-3** Lưu explanation vào `match_results.explanation` field

### 4.7 Matching API Endpoints

- [ ] **AI7-1** Router:
  - `POST /jobs/{id}/compute-match` — CANDIDATE: trigger compute + save match (async)
  - `GET /jobs/{id}/match` — CANDIDATE: xem match score + breakdown
  - `GET /jobs/{id}/match/details` — CANDIDATE: explanation + skill gap + advice
  - `GET /jobs/{id}/applications/{app_id}/match` — RECRUITER: xem match của candidate

### 4.8 Job Recommendation

- [ ] **AI8-1** `GET /candidates/me/recommendations?limit=20` — CANDIDATE: top jobs phù hợp nhất
- [ ] **AI8-2** Logic: lấy active CV embedding (skills section) → pgvector cosine similarity với tất cả job_embeddings của jobs PUBLISHED → sort desc → top K
- [ ] **AI8-3** Cache: dùng match_results table, invalidate khi CV hoặc job thay đổi

### 4.9 Candidate Ranking

- [ ] **AI9-1** `GET /jobs/{id}/candidates/ranking` — RECRUITER: candidates sorted by total_score DESC
- [ ] **AI9-2** Response: candidate info + match score + skill gap summary + application status
- [ ] **AI9-3** Filters: min_score, status, page/limit

---

## PHASE 5 — Adaptive Mock Interview

### 5.1 Migration 0005 — Interview Schema

- [ ] **INT1-1** Tạo enums:
  - `interview_session_status`: ACTIVE, COMPLETED, ABANDONED
  - `question_type`: TECHNICAL, BEHAVIORAL, SITUATIONAL, SKILL_GAP
  - `difficulty_level`: EASY, MEDIUM, HARD
  - `answer_quality`: POOR, FAIR, GOOD, EXCELLENT
- [ ] **INT1-2** Bảng `interview_sessions`:
  ```sql
  interview_sessions (
    id UUID PK,
    candidate_id UUID FK candidate_profiles(id) ON DELETE CASCADE,
    job_id UUID FK jobs(id) ON DELETE SET NULL,
    cv_id UUID FK cvs(id) ON DELETE SET NULL,
    status interview_session_status DEFAULT 'ACTIVE',
    total_questions INTEGER DEFAULT 0,
    max_questions INTEGER DEFAULT 10,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
  )
  ```
- [ ] **INT1-3** Bảng `interview_questions`:
  ```sql
  interview_questions (
    id UUID PK,
    session_id UUID FK interview_sessions(id) ON DELETE CASCADE,
    sequence_number INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    question_type question_type,
    difficulty difficulty_level,
    topic VARCHAR(100),         -- "Java", "System Design", "Skill Gap: Docker"
    created_at TIMESTAMPTZ
  )
  ```
- [ ] **INT1-4** Bảng `interview_answers`:
  ```sql
  interview_answers (
    id UUID PK,
    question_id UUID FK interview_questions(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    answer_quality answer_quality,
    score NUMERIC(4,2),         -- 0-10
    technical_accuracy NUMERIC(4,2),
    communication NUMERIC(4,2),
    reasoning NUMERIC(4,2),
    feedback TEXT,
    missing_points JSONB,       -- ["Should mention X", "Forgot to explain Y"]
    created_at TIMESTAMPTZ
  )
  ```
- [ ] **INT1-5** Bảng `interview_summaries`:
  ```sql
  interview_summaries (
    id UUID PK,
    session_id UUID FK interview_sessions(id) ON DELETE CASCADE UNIQUE,
    overall_score NUMERIC(4,2),
    overall_assessment TEXT,
    strengths JSONB,
    areas_to_improve JSONB,
    suggested_resources JSONB,
    created_at TIMESTAMPTZ
  )
  ```
- [ ] **INT1-6** ORM models trong `interview/models.py`
- [ ] **INT1-7** Indexes: `(session_id, sequence_number)` trên interview_questions, `(candidate_id, created_at)` trên interview_sessions

### 5.2 Interview Engine

- [ ] **INT2-1** `app/ai/interview_engine.py`:
  - `generate_opening_question(cv_data, jd_data, skill_gap, ai_provider) -> GeneratedQuestion`
  - `evaluate_answer(question, answer_text, context, ai_provider) -> AnswerEvaluation`
    - Output: quality, score (0-10), technical_accuracy, communication, reasoning, feedback, missing_points[]
  - `generate_next_question(session_context, last_evaluation, ai_provider) -> GeneratedQuestion`
  - `generate_session_summary(session_id, questions_answers, ai_provider) -> SessionSummary`
- [ ] **INT2-2** Adaptive logic trong `generate_next_question`:
  - last_quality=POOR → drill-down cùng topic, difficulty giữ nguyên hoặc giảm
  - last_quality=FAIR → related topic hoặc follow-up
  - last_quality=GOOD/EXCELLENT → chuyển topic mới, tăng difficulty nếu liên tiếp GOOD
  - Priority order: SKILL_GAP topics → TECHNICAL → BEHAVIORAL → SITUATIONAL
  - Luân phiên question_type để không quá monotone
- [ ] **INT2-3** `SessionContext` Pydantic model: cv_data, jd_data, skill_gap, chat_history[], topics_covered[]

### 5.3 Interview API

- [ ] **INT3-1** Schemas: SessionCreate, SessionResponse, QuestionResponse, AnswerSubmitRequest, AnswerResponse, SummaryResponse
- [ ] **INT3-2** Repository: create session, get session, add question+answer, get messages, create summary, update session status
- [ ] **INT3-3** Service: validate candidate ownership, enforce max_questions limit, session state machine
- [ ] **INT3-4** Router:
  - `POST /interviews` — CANDIDATE: bắt đầu session (job_id, cv_id)
  - `GET /interviews` — CANDIDATE: list own sessions (pagination)
  - `GET /interviews/{id}` — session detail + questions/answers
  - `POST /interviews/{id}/answer` — CANDIDATE: submit answer, nhận evaluation + next question
  - `POST /interviews/{id}/end` — CANDIDATE: kết thúc → trigger summary generation
  - `GET /interviews/{id}/summary` — CANDIDATE: xem kết quả tổng hợp
- [ ] **INT3-5** Viết tests: start session, submit answers, adaptive logic (mock AI), end + summary, ownership

---

## PHASE 6 — Notifications

### 6.1 Migration 0007

- [ ] **N1-1** Enum `notification_type`: APPLICATION_RECEIVED, STATUS_UPDATED, JOB_RECOMMENDATION, MATCH_COMPUTED, INTERVIEW_REMINDER
- [ ] **N1-2** Bảng `notification_logs`:
  ```sql
  notification_logs (
    id UUID PK,
    user_id UUID FK users(id) ON DELETE CASCADE,
    type notification_type,
    title VARCHAR(255),
    body TEXT,
    metadata JSONB,     -- {job_id, application_id, ...}
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ
  )
  ```

### 6.2 Email Provider

- [ ] **N2-1** `EmailProvider(ABC)` interface: `send(to, subject, html_body) -> None`
- [ ] **N2-2** `ResendEmailProvider(EmailProvider)` — Resend API
- [ ] **N2-3** Config: `EMAIL_BACKEND`, `RESEND_API_KEY`, `FROM_EMAIL`, `EMAIL_ENABLED`
- [ ] **N2-4** Email templates: application_received.html, status_updated.html

### 6.3 Notification Service

- [ ] **N3-1** `NotificationService`:
  - `notify_application_received(recruiter_id, candidate_name, job_title)` → email + DB log
  - `notify_status_updated(candidate_id, application, new_status)` → email + DB log
  - Idempotency: check notification_logs trước khi gửi duplicate
- [ ] **N3-2** Tích hợp vào Application service (gọi AFTER commit transaction, không block)
- [ ] **N3-3** In-app API: `GET /notifications/me`, `PUT /notifications/{id}/read`, `PUT /notifications/read-all`

---

## PHASE 7 — Frontend (Next.js 14)

### 7.1 Project Setup

- [ ] **FE1-1** `npx create-next-app@latest frontend --typescript --tailwind --app --eslint`
- [ ] **FE1-2** Setup: Prettier, path aliases (@/), Zustand, React Hook Form, Zod
- [ ] **FE1-3** API client: axios instance + request interceptor (attach token) + response interceptor (auto-refresh on 401)
- [ ] **FE1-4** Auth store: Zustand (user, access_token, is_authenticated)
- [ ] **FE1-5** Route middleware: `middleware.ts` redirect unauthenticated, role-based guard

### 7.2 Auth Pages

- [ ] **FE2-1** Landing page `/` — hero, features, CTA
- [ ] **FE2-2** `/register` — role selection (CANDIDATE/RECRUITER), form với Zod validation
- [ ] **FE2-3** `/login` — form, error handling
- [ ] **FE2-4** Token: access token in memory (Zustand) + refresh token in httpOnly cookie

### 7.3 Candidate Portal

- [ ] **FE3-1** `/candidate/dashboard` — stats: applications count, active CVs, recent recommendations
- [ ] **FE3-2** `/candidate/profile` — edit form: headline, location, summary + tabbed sections (Experience, Education, Skills, Certificates, Languages)
- [ ] **FE3-3** `/candidate/cvs` — CV list (status badge, ai_processing_status indicator), upload modal, activate/archive actions
- [ ] **FE3-4** `/jobs` — job listing: search, filter by type/level/location, pagination
- [ ] **FE3-5** `/jobs/{id}` — job detail:
  - Job info + requirements
  - Match Score card (tổng + breakdown radar chart hoặc bar chart)
  - Skill Gap section (matched skills ✅, missing skills ❌ với advice)
  - AI Explanation text
  - Apply button
- [ ] **FE3-6** `/candidate/applications` — timeline view của application status
- [ ] **FE3-7** `/candidate/recommendations` — top jobs sorted by match score

### 7.4 Interview UI

- [ ] **FE4-1** `/candidate/interviews` — list sessions (status, job title, date, score nếu completed)
- [ ] **FE4-2** `/candidate/interviews/new` — chọn CV + Job → Start Interview
- [ ] **FE4-3** `/candidate/interviews/{id}` — chat interface:
  - Chat bubbles: AI question (left) + candidate answer (right)
  - Answer input: textarea + Send button
  - Feedback panel (slide-in sau mỗi answer): quality badge, feedback text, missing points
  - Progress: "Question 3/10"
  - End Interview button
- [ ] **FE4-4** `/candidate/interviews/{id}/summary` — kết quả:
  - Overall score + assessment
  - Strengths list
  - Areas to improve list
  - Suggested resources
  - Question/Answer history accordion

### 7.5 Recruiter Portal

- [ ] **FE5-1** `/recruiter/dashboard` — active jobs count, pending applications, recent activity
- [ ] **FE5-2** `/recruiter/company` — company profile form
- [ ] **FE5-3** `/recruiter/jobs` — list jobs với status badges (DRAFT/PUBLISHED/CLOSED)
- [ ] **FE5-4** `/recruiter/jobs/new` — create job: info + requirements table (add/remove rows)
- [ ] **FE5-5** `/recruiter/jobs/{id}` — edit job
- [ ] **FE5-6** `/recruiter/jobs/{id}/applicants` — candidate ranking:
  - Table sorted by match_score DESC
  - Columns: candidate name, match score (%), skill gap level, application status, applied date
  - Filter: score range, status
- [ ] **FE5-7** `/recruiter/jobs/{id}/applicants/{app_id}` — candidate detail:
  - CV info summary
  - Match Score breakdown (per criterion)
  - Skill Gap: matched vs missing
  - AI Explanation
  - Status update (dropdown + note + save)

---

## PHASE 8 — Production Readiness

### API Quality

- [ ] **Q1-1** Pagination helper dùng chung: `PaginatedResponse[T]` Pydantic generic + `PageParams` dependency
- [ ] **Q1-2** Chuẩn hóa error response: `{"error": {"code": "RESOURCE_NOT_FOUND", "message": "..."}}`
- [ ] **Q1-3** Rate limiting: `slowapi` middleware
- [ ] **Q1-4** CORS: update `cors_origins` list từ env
- [ ] **Q1-5** Structured logging: JSON format với request_id, user_id, latency
- [ ] **Q1-6** Request ID middleware: generate UUID per request, include in response header + logs
- [ ] **Q1-7** Health check mở rộng: check DB ping, check AI provider reachability

### Testing

- [ ] **T1-1** Thêm shared fixtures vào `conftest.py`: `candidate_user`, `recruiter_user`, `company`, `job`, `candidate_profile`
- [ ] **T1-2** Integration tests Candidate module
- [ ] **T1-3** Integration tests Recruitment module
- [ ] **T1-4** Integration tests Application module
- [ ] **T1-5** Unit tests AI pipelines (mock AIProvider responses)
- [ ] **T1-6** Unit tests match calculator (deterministic — không phụ thuộc LLM)
- [ ] **T1-7** E2E flow: register → profile → upload CV → browse jobs → apply → get match score

### Deployment

- [ ] **D1-1** Dockerfile multi-stage build (builder + runtime)
- [ ] **D1-2** docker-compose.prod.yml
- [ ] **D1-3** CI: GitHub Actions — test + lint on PR
- [ ] **D1-4** Deploy Backend: Railway/Render/Fly.io
- [ ] **D1-5** Deploy Frontend: Vercel
- [ ] **D1-6** Configure Supabase production + pgvector enabled

---

## CÂU HỎI CẦN QUYẾT ĐỊNH

| # | Câu hỏi | Tác động |
|---|---|---|
| OQ-1 | Recruiter tự tạo Company (MVP) hay cần Admin duyệt? | Workflow onboarding |
| OQ-2 | Embedding model chốt là `text-embedding-004` (768 dims)? | Migration 0004 dimension |
| OQ-3 | CV processing: FastAPI BackgroundTasks (simple) hay Celery (production)? | Infrastructure |
| OQ-4 | Job Recommendation: real-time compute hay dùng match_results cache? | Performance |
| OQ-5 | Mock Interview: max 10 câu/session? | UX + API cost |
| OQ-6 | Notification: email only (MVP) hay thêm in-app? | Scope |
| OQ-7 | Frontend bắt đầu tuần mấy? Song song hay sau khi Phase 3 xong? | Timeline |
| OQ-8 | Proficiency language: A1-C2 hay BASIC/CONVERSATIONAL/PROFESSIONAL/NATIVE? | Schema enum |
| OQ-9 | Skills normalization: seed từ đầu hay auto-create khi candidate nhập? | UX + data quality |

---

## KIẾN TRÚC & QUYẾT ĐỊNH

### UUID Primary Key — Giữ nguyên

**Kết luận: GIỮ UUID v4. KHÔNG đổi sang integer.**

Lý do: Migration v1 đã áp dụng. UUID phù hợp modular monolith → microservice-ready. pgvector + Supabase native UUID. Không lộ sequence ID.

Optimization nếu cần: dùng UUID v7 (time-sortable) cho migration MỚI. Không sửa migration cũ.

### Architecture — Điểm mạnh

- Router→Service→Repository→DB: nhất quán, auth là reference tốt
- Provider ABCs: dễ swap AI vendor (Gemini → OpenAI) mà không sửa business logic
- Tests với SQLite in-memory: không cần PostgreSQL cho unit tests
- Migration discipline: baseline tách schema, mỗi feature có migration riêng

### Architecture — Cần bổ sung

1. Shared test fixtures (conftest.py) cho các modules mới
2. Quyết định background task strategy trước Phase 4
3. AI processing status TÁCH BIỆT khỏi entity status (cv_status vs ai_processing_status)
4. Graceful degradation: AI fail không sập hệ thống, entity vẫn usable
5. Pagination helper dùng chung
6. Admin seeding mechanism

### Nguyên tắc AI trong DB

- Gemini output KHÔNG được lưu thẳng vào DB như business truth
- Flow đúng: Gemini → validated structured data → business logic → DB
- Match Score được tính bởi backend (cosine similarity + weights), KHÔNG bởi LLM
- LLM chỉ: extract, normalize, generate explanation, generate questions, evaluate answers

---

## TIMELINE GỢI Ý

| Tuần | Nội dung |
|---|---|
| Tuần 5 (hiện tại) | Gate 0 + Migration 0003 (DB improvements) + Phase 1 (Candidate) |
| Tuần 6 | Phase 2 (Recruitment) |
| Tuần 7 | Phase 3 (Application) |
| Tuần 8 | Phase 4 AI: Gemini client + CV/JD extraction + Migration 0004 |
| Tuần 9 | Phase 4 AI: Match calculator + Explanation + Matching API |
| Tuần 10 | Phase 5 (Interview) + Migration 0005 |
| Tuần 11 | Phase 6 (Notification) + Phase 7 setup + Auth/Candidate UI |
| Tuần 12 | Phase 7 Recruitment + Application + Interview UI |
| Tuần 13+ | Phase 8 (Production) + Polish + Report |
