# JobMatch AI — Task List (Kiến trúc: Java Core + Python AI)

> Cập nhật: 2026-09-09 | Sau quyết định polyglot architecture

---

## KIẾN TRÚC ĐÃ CHỐT

```
Next.js (Frontend)
      │
      ▼
Java Spring Boot Core (port 8080)     ← Business logic, Auth, CRUD
      │
      ├── PostgreSQL (port 5432)
      │     + pgvector
      │
      └── Python FastAPI AI (port 8001)   ← AI processing, Gemini
              │
              ▼
           Gemini API
```

**Communication:** Java → Python qua HTTP REST (internal network). Python KHÔNG gọi ngược Java.  
**Security internal:** Header `X-Internal-Key` cho `/internal/*` endpoints trên Python.  
**DB Migrations:**
- **Flyway** (Java) → quản lý business tables (users, candidate, recruitment, application, interview, notification)
- **Alembic** (Python AI) → quản lý AI tables (candidate_embeddings, job_embeddings, match_results)

---

## CẤU TRÚC THƯ MỤC SAU MIGRATION

```
JobMatchAI/
├── backend/               ← Spring Boot Core (Java)
│   ├── src/main/java/com/jobmatch/
│   │   ├── JobMatchApplication.java
│   │   ├── config/
│   │   ├── module/
│   │   │   ├── auth/
│   │   │   ├── candidate/
│   │   │   ├── recruitment/
│   │   │   ├── application/
│   │   │   ├── interview/
│   │   │   └── notification/
│   │   └── integration/ai/
│   ├── src/main/resources/
│   │   ├── application.yml
│   │   └── db/migration/    ← Flyway SQL files
│   └── pom.xml
│
├── ai-service/            ← Python FastAPI AI (rename từ backend/)
│   ├── app/
│   │   ├── api/internal/  ← endpoints chỉ Java Core gọi
│   │   ├── ai/            ← CV extractor, embedding, matching, interview engine
│   │   ├── core/
│   │   └── integrations/
│   ├── alembic/           ← giữ nguyên, quản lý AI tables
│   └── pyproject.toml
│
├── frontend/              ← Next.js (tuần sau)
├── docker-compose.yml     ← orchestrate tất cả
└── .env                   ← shared secrets
```

---

## TIẾN ĐỘ HIỆN TẠI (trước khi bắt đầu migrate)

| Thành phần | Trạng thái | Ghi chú |
|---|---|---|
| DB Schema v1 (16 bảng) | ✅ Giữ nguyên | Chỉ cần chuyển DDL sang Flyway SQL |
| Auth module (FastAPI) | 🔄 Rewrite sang Java | Logic giữ nguyên, language đổi |
| Business ORM models | 🔄 Rewrite sang JPA | Tương đương, map cùng bảng |
| Provider ABCs (AIProvider, StorageProvider) | ✅ Giữ trong Python | |
| Alembic 0001 + 0002 | ✅ Giữ trong Python AI | AI service vẫn dùng |
| Docker Compose PostgreSQL | ✅ Giữ nguyên | |
| Tests (Auth - FastAPI) | ⚠️ Reference only | Viết lại sang JUnit |

---

## PHASE 0 — Architecture Migration (HOÀN THÀNH)

### 0.1 Folder Restructure

- [x] **M0-1** Rename thư mục `backend/` → `ai-service/` (giữ nguyên code Python)
- [x] **M0-2** Tạo thư mục `backend/` mới cho Java Spring Boot

### 0.2 Spring Boot Project Setup

- [x] **M0-3** Khởi tạo Spring Boot project tại `backend/` (Maven, Java 21, Spring Boot 3.3.3, package `com.jobmatch`)
- [x] **M0-4** Tạo `backend/src/main/resources/application.yml` (JPA validate, Flyway, JWT, AI client properties)
- [x] **M0-5** Tạo package structure (`config`, `core`, `module`, `integration`)

### 0.3 Flyway Migration Setup

- [x] **M0-6** Tạo `backend/src/main/resources/db/migration/V1__baseline.sql` — empty placeholder
- [x] **M0-7** Tạo `backend/src/main/resources/db/migration/V2__schema_v1.sql` — full schema DDL (16 tables, extensions, enums, indexes, seed data)
- [x] **M0-8** Cập nhật `ai-service/alembic/env.py`: exclude business tables khỏi Alembic autogenerate qua `FLYWAY_MANAGED_TABLES`

### 0.4 Python AI Service Restructure

- [x] **M0-9** Dọn dẹp `ai-service/app/`: xóa auth router/service/schemas/dependencies và `core/security.py`
- [x] **M0-10** Tạo `ai-service/app/api/internal/` package với `router.py`
- [x] **M0-11** Thêm internal API security middleware: `verify_internal_key` qua `X-Internal-Key` header
- [x] **M0-12** Cập nhật `ai-service/app/core/config.py`: thêm `ai_internal_key`, `java_core_url`, `gemini_api_key`

### 0.5 Docker Compose Update

- [x] **M0-13** Tạo `docker-compose.yml` ở root level: postgres, backend (Java), ai-service (Python)
- [x] **M0-14** Tạo `.env` và `.env.example` ở root level với đầy đủ secrets
- [x] **M0-15** Dockerfile cho `backend` (multi-stage Maven + Temurin 21 JRE) và cập nhật `ai-service/Dockerfile` (port 8001)

---

## PHASE 1 — Java Core: Auth Module (HOÀN THÀNH)

### 1.1 JPA Entities

- [x] **J1-1** `User.java` entity (map bảng `users`, `@Enumerated`, `@JdbcType(PostgreSQLEnumJdbcType.class)`)
- [x] **J1-2** `RefreshToken.java` entity (map bảng `refresh_tokens`, token hash SHA-256)
- [x] **J1-3** `UserRole.java` enum: CANDIDATE, RECRUITER, ADMIN
- [x] **J1-4** `UserRepository.java` (findByEmail, existsByEmail, findByIdAndIsActiveTrue)
- [x] **J1-5** `RefreshTokenRepository.java` (findByTokenHashAndRevokedAtIsNull, revokeAllByUserId)

### 1.2 Security Setup

- [x] **J1-6** `JwtService.java` (access token 15 min, refresh token 14 days, token rotation hash SHA-256)
- [x] **J1-7** `JwtAuthenticationFilter.java` (OncePerRequestFilter, Bearer token extraction & validation)
- [x] **J1-8** `SecurityConfig.java` (Stateless, CORS enabled, public permit for auth/swagger/health, Argon2id encoder)
- [x] **J1-9** `CorsConfig.java` & `OpenApiConfig.java` (Swagger UI BearerAuth)

### 1.3 Auth Service + Controller

- [x] **J1-10** `AuthService.java`: register (chặn ADMIN), login, refresh (rotation), logout (revoke), getCurrentUser
- [x] **J1-11** `AuthController.java`: /register, /login, /refresh, /logout, /me
- [x] **J1-12** DTOs: `RegisterRequest`, `LoginRequest`, `RefreshTokenRequest`, `AuthResponse`, `TokenResponse`, `UserResponse`
- [x] **J1-13** `GlobalExceptionHandler.java`: chuẩn hóa ErrorResponse cho AppException, validation errors, bad credentials, access denied

### 1.4 Tests

- [x] **J1-14** Unit tests `AuthServiceTest.java` (9 tests passed: register success/forbidden/conflict, login success/wrong-password/inactive, refresh success/expired, logout)
- [x] **J1-15** WebMvc tests `AuthControllerTest.java` (10 tests passed: register 201/400/409/403, login 200/401, refresh 200, logout 204, me 200)

---

## PHASE 2 — Java Core: Candidate Module (HOÀN THÀNH)

### 2. Phase 2: Candidate Management & Database 
- [x] Create Entity layer for `CandidateProfile`, `CV`, `Experience`, `Education`, `Skill`, `Certificate`, `Language`.
- [x] Build Repositories with JPA specifications for search.
- [x] Create `CandidateService` and `CVService`.
- [x] Implement REST APIs in `CandidateController`.
- [x] Set up local File Storage for CV uploads.

### 2.5 Clean Service Boundary Refactor (Current)
- [x] Remove Python SQLAlchemy models mapping Java business tables
- [x] Implement Java Internal Authentication Filter
- [x] Implement Java Internal AI Controller and DTOs
- [x] Create Python `CoreClient` and Schemas
- [x] Add tests for Java and Python integration boundaries

- [x] **J2-1** JPA Entities: `CandidateProfile`, `CV`, `Experience`, `Education`, `CandidateSkill`, `Certificate`, `Language` (map đúng DDL V2)
- [x] **J2-2** Repositories: `CandidateProfileRepository`, `CVRepository`, `ExperienceRepository`, `EducationRepository`, `CandidateSkillRepository`, `CertificateRepository`, `LanguageRepository`
- [x] **J2-3** `CandidateService.java`: Profile CRUD, CV upload/delete/activate/archive, experiences/educations/skills/certs/languages CRUD với nghiệp vụ cấm xóa CV đã apply (409 Conflict)
- [x] **J2-4** `CandidateController.java`: Endpoints `/api/v1/candidates/me/**` đầy đủ REST operations và Swagger OpenAPI tags
- [x] **J2-5** `StorageService.java` & `LocalStorageService.java`: Upload PDF, kiểm tra MIME, giới hạn dung lượng 10MB, chống path traversal, lưu file an toàn
- [x] **J2-6** Tests: `CandidateServiceTest.java` (9 tests) + `LocalStorageServiceTest.java` (5 tests) (tổng 33 tests trong backend PASS 100%)

---

## PHASE 3 — Java Core: Recruitment Module

- [ ] **J3-1** JPA Entities: `Company`, `RecruiterProfile`, `Job`, `JobRequirement`
  - Job: thêm job_status enum (DRAFT/PUBLISHED/CLOSED/ARCHIVED), job_type, job_level, salary_min, salary_max
  - JobRequirement: skill_id (FK), category, name, is_required, minimum_years, minimum_proficiency
- [ ] **J3-2** Flyway migration `V3__matching_improvements.sql`:
  - Thêm `skills` table (global skills normalization)
  - Thêm `skill_id` FK vào candidate_skills và job_requirements
  - Thêm `job_status` enum + column vào jobs
  - Thêm `job_type`, `job_level`, `salary_min`, `salary_max` vào jobs
  - Thêm `match_results` table
  - Thêm `cv_status` enum + `ai_processing_status` column vào cvs
  - Sửa `applications.cv_id` FK từ SET NULL → RESTRICT
  - Thêm `expiry_date`, `credential_id` vào certificates
- [ ] **J3-3** `RecruitmentService.java`:
  - Company tự tạo (không cần admin duyệt - MVP)
  - RecruiterProfile: link với company
  - Job: CRUD, lifecycle transitions (DRAFT→PUBLISHED→CLOSED→ARCHIVED)
  - Ownership check: recruiter thuộc company mới sửa được job
  - Trigger JD processing khi publish job: `aiServiceClient.processJd(jobId, description)`
- [ ] **J3-4** Controllers + DTOs:
  - `POST /api/v1/companies`, `GET /api/v1/companies`, `GET /api/v1/companies/{id}`
  - `GET/PUT /api/v1/recruiters/me/profile`
  - `POST /api/v1/jobs` (DRAFT), `GET /api/v1/jobs` (public, PUBLISHED only, pagination+filter)
  - `GET /api/v1/jobs/{id}` (public)
  - `PUT /api/v1/jobs/{id}` (owner), `POST /api/v1/jobs/{id}/publish`, `POST /api/v1/jobs/{id}/close`
  - `GET/POST/PUT/DELETE /api/v1/jobs/{id}/requirements`
- [ ] **J3-5** Tests

---

## PHASE 4 — Java Core: Application Module

- [ ] **J4-1** JPA Entities: `Application`, `ApplicationStatusHistory`
- [ ] **J4-2** `ApplicationService.java` (@Transactional):
  - apply: check job PUBLISHED, check unique(candidate, job) → 409, check CV ownership → attach cv_id
  - Status update: INSERT status_history + UPDATE application.status trong cùng 1 transaction
  - Status transition validation: APPLIED→SCREENING→SHORTLISTED→INTERVIEW→ACCEPTED/REJECTED
  - Sau khi apply: trigger `aiServiceClient.computeMatch(candidateId, jobId)` async
  - Sau khi update status: `notificationService.notifyStatusUpdated(...)`
- [ ] **J4-3** Controllers + DTOs:
  - `POST /api/v1/applications` (CANDIDATE)
  - `GET /api/v1/applications/me` (CANDIDATE, pagination, filter by status)
  - `GET /api/v1/jobs/{id}/applications` (RECRUITER owner, sort by match_score)
  - `PUT /api/v1/applications/{id}/status` (RECRUITER)
  - `GET /api/v1/applications/{id}` (owner)
- [ ] **J4-4** Matching endpoints (Java delegate sang Python AI):
  - `GET /api/v1/jobs/{id}/match` — Java gọi Python, cache result trong match_results
  - `GET /api/v1/jobs/{id}/match/details` — explanation + skill gap
  - `GET /api/v1/candidates/me/recommendations` — top-K jobs
  - `GET /api/v1/jobs/{id}/candidates/ranking` (RECRUITER)
- [ ] **J4-5** Tests: apply, duplicate (409), closed job (422), status transitions

---

## PHASE 5 — Java Core: AIServiceClient (Java ↔ Python bridge)

- [ ] **J5-1** `AIServiceClient.java` (Spring RestTemplate hoặc WebClient):
  - `processCv(UUID cvId, String objectKey, UUID candidateId)` — async (CompletableFuture)
  - `processJd(UUID jobId, String description)` — async
  - `computeMatch(UUID candidateId, UUID jobId) -> MatchResult`
  - `getRecommendations(UUID candidateId, int limit) -> List<JobScore>`
  - `generateOpeningQuestion(CVData, JDData, List<String> skillGap) -> Question`
  - `evaluateAnswer(Question, String answer, SessionContext) -> Evaluation`
  - `generateNextQuestion(SessionContext) -> Question`
  - `generateSummary(UUID sessionId) -> Summary`
- [ ] **J5-2** Error handling: `AIServiceException` — nếu Python AI unavailable → graceful degradation
  - `computeMatch` fail → trả về empty MatchResult với score=null
  - `processCv` fail → update cv.ai_processing_status = FAILED (Java cập nhật qua DB trực tiếp)
- [ ] **J5-3** Timeout config: 30s cho synchronous calls, async cho processing tasks
- [ ] **J5-4** Tests: mock AIServiceClient trong unit tests

---

## PHASE 6 — Java Core: Interview Module

- [ ] **J6-1** Flyway `V5__interview_schema.sql`:
  - `interview_sessions`, `interview_questions`, `interview_answers`, `interview_summaries` tables
- [ ] **J6-2** JPA Entities: InterviewSession, InterviewQuestion, InterviewAnswer, InterviewSummary
- [ ] **J6-3** `InterviewService.java`:
  - startSession: validate candidate owns CV, load match result (phải có, nếu không thì trigger compute)
  - submitAnswer: lưu answer → gọi `aiServiceClient.evaluateAnswer()` → lưu evaluation → gọi `aiServiceClient.generateNextQuestion()` → trả về next question
  - endSession: gọi `aiServiceClient.generateSummary()` → lưu summary → update session status=COMPLETED
  - Max questions: 10 (configurable)
- [ ] **J6-4** Controllers:
  - `POST /api/v1/interviews` — start session
  - `GET /api/v1/interviews`, `GET /api/v1/interviews/{id}`
  - `POST /api/v1/interviews/{id}/answer`
  - `POST /api/v1/interviews/{id}/end`
  - `GET /api/v1/interviews/{id}/summary`
- [ ] **J6-5** Tests

---

## PHASE 7 — Java Core: Notification Module

- [ ] **J7-1** Flyway `V7__notifications.sql`: `notification_logs` table
- [ ] **J7-2** `EmailProvider` interface + `ResendEmailProvider` implementation
- [ ] **J7-3** `NotificationService.java`:
  - `notifyApplicationReceived(...)`, `notifyStatusUpdated(...)` — email + DB log
  - Gọi sau commit transaction (không block)
- [ ] **J7-4** `GET /api/v1/notifications/me`, `PUT /api/v1/notifications/{id}/read`

---

## PHASE 8 — Python AI Service

### 8.1 Internal API Endpoints

- [ ] **P1-1** `ai-service/app/api/internal/cv_router.py`:
  ```
  POST /internal/cv/process
  Body: {cv_id, object_key, candidate_id}
  Auth: X-Internal-Key header
  Response: {status: "accepted"}
  ```
  Background task: download PDF → PyMuPDF extract text → Gemini JSON parse → generate embeddings → store in candidate_embeddings → update cv.ai_processing_status = READY

- [ ] **P1-2** `ai-service/app/api/internal/jd_router.py`:
  ```
  POST /internal/jd/process
  ```
  Background task: Gemini parse JD → generate embeddings → store in job_embeddings

- [ ] **P1-3** `ai-service/app/api/internal/matching_router.py`:
  ```
  POST /internal/matching/compute → MatchResult (sync hoặc async)
  GET /internal/matching/recommendations?candidate_id=&limit=
  ```

- [ ] **P1-4** `ai-service/app/api/internal/interview_router.py`:
  ```
  POST /internal/interview/opening-question
  POST /internal/interview/evaluate-answer
  POST /internal/interview/next-question
  POST /internal/interview/summary
  ```

### 8.2 Alembic Migration cho AI Tables

- [x] **Clean up legacy AI service modules:** Review the `ai-service/` directory for any remaining business-domain modules, services, or dependencies now that the core logic has been migrated to the Java `backend/`.
- [x] **Validate Alembic versioning:** Ensure the existing Alembic migration files in `ai-service/alembic/versions/` correctly reflect the current state and are synchronized with the architectural changes (i.e., excluding business-domain tables managed by Flyway).

- [ ] **P2-1** `ai-service/alembic/versions/0004_embeddings.py`:
  - `candidate_embeddings` table (id, candidate_id FK, section, source_text, embedding vector(768), model_name, created_at)
  - `job_embeddings` table (id, job_id FK, section, source_text, embedding vector(768), model_name, created_at)
  - HNSW indexes
  > NOTE: Cần cấu hình env.py để Alembic KHÔNG detect/modify các bảng do Flyway quản lý (include=None cho business tables)

- [ ] **P2-2** `ai-service/alembic/versions/0005_match_results.py`:
  - `match_results` table với JSONB evidence field

### 8.3 AI Logic Implementation

- [ ] **P3-1** Implement `GeminiAIProvider(AIProvider)` trong `ai-service/app/integrations/gemini.py`
- [ ] **P3-2** `app/ai/cv_extractor.py`: PDF text extraction + LLM parse → CVExtractedData
- [ ] **P3-3** `app/ai/embedding_service.py`: generate + store embeddings per section
- [ ] **P3-4** `app/ai/jd_extractor.py`: JD text → JDExtractedData
- [ ] **P3-5** `app/ai/match_calculator.py`: cosine similarity + weighted scoring + skill gap
- [ ] **P3-6** `app/ai/explanation_generator.py`: LLM generate explanation + skill gap advice
- [ ] **P3-7** `app/ai/interview_engine.py`: opening question, evaluate answer (adaptive), next question (adaptive), summary

---

## PHASE 9 — Frontend (Next.js 14)

_(Không thay đổi so với plan trước — thứ tự và nội dung giữ nguyên)_

- [ ] `npx create-next-app@latest frontend --typescript --tailwind --app --eslint`
- [ ] API client → trỏ vào Java Core (port 8080)
- [ ] Auth pages (register, login)
- [ ] Candidate portal
- [ ] Recruiter portal
- [ ] Interview chat UI

---

## PHASE 10 — Production Readiness

- [ ] Spring Boot: Actuator health endpoint, structured logging (Logback JSON)
- [ ] Spring Boot: pagination chuẩn (Pageable), global exception handler chuẩn hóa error
- [ ] Implement Global Rate Limit for Authentication and core APIs (Bucket4j/Spring Boot Rate Limiter/Nginx)
- [ ] Python AI: structured logging JSON
- [ ] Dockerfile multi-stage cho Java (builder + JRE 21 slim)
- [ ] Dockerfile cho Python AI (giữ nguyên approach hiện tại)
- [ ] GitHub Actions CI: test Java + test Python
- [ ] Deploy: Java → Railway/Render; Python AI → Railway/Render; Frontend → Vercel

---

## DB MIGRATION OWNERSHIP MAP

| Table | Quản lý bởi | Migration file |
|---|---|---|
| users | Flyway (Java) | V2__schema_v1.sql |
| refresh_tokens | Flyway (Java) | V2__schema_v1.sql |
| candidate_profiles + child tables | Flyway (Java) | V2__schema_v1.sql |
| companies, recruiter_profiles | Flyway (Java) | V2__schema_v1.sql |
| jobs, job_requirements | Flyway (Java) | V2__schema_v1.sql |
| applications, status_history | Flyway (Java) | V2__schema_v1.sql |
| matching_weights | Flyway (Java) | V2__schema_v1.sql + seed |
| skills (global normalization) | Flyway (Java) | V3__matching.sql |
| match_results | Flyway (Java) | V3__matching.sql |
| interview_sessions + child | Flyway (Java) | V5__interview.sql |
| notification_logs | Flyway (Java) | V7__notifications.sql |
| **candidate_embeddings** | **Alembic (Python)** | 0004_embeddings.py |
| **job_embeddings** | **Alembic (Python)** | 0004_embeddings.py |

> Quy tắc: Business tables = Flyway. AI/Vector tables = Alembic.

---

## TIMELINE SAU MIGRATION

| Tuần | Nội dung |
|---|---|
| Tuần 5 (hiện tại) | Phase 0: Migration setup (Spring Boot project, folder restructure, Docker Compose, Flyway V1+V2) |
| Tuần 6 | Phase 1: Java Auth module + tests |
| Tuần 7 | Phase 2: Java Candidate module + CV upload + StorageService |
| Tuần 8 | Phase 3+4: Java Recruitment + Application + V3 migration (skills normalization, match_results) |
| Tuần 9 | Phase 5+8.1: AIServiceClient + Python AI internal APIs + CV/JD pipeline |
| Tuần 10 | Phase 8.2+8.3: Embedding + Match Calculator + Explanation |
| Tuần 11 | Phase 6+7: Interview (Java + Python) + Notification |
| Tuần 12 | Phase 9: Frontend |
| Tuần 13+ | Phase 10: Production + testing + báo cáo |

---

## CÂU HỎI CÒN MỞ

| # | Câu hỏi | Ảnh hưởng |
|---|---|---|
| OQ-1 | BCrypt hay Argon2 cho password trong Java? | SecurityConfig |
| OQ-2 | Maven hay Gradle cho Spring Boot? | Build tool |
| OQ-3 | jjwt hay spring-security-oauth2 cho JWT? | Auth implementation |
| OQ-4 | Python AI có expose /docs (Swagger) public không? Hay chỉ internal? | Security |
| OQ-5 | StorageService Java: Supabase Storage API hay local disk cho dev? | C3-1 task |
| OQ-6 | Match Score: Java gọi Python sync (chờ kết quả) hay async (trả job_id, poll later)? | UX |
