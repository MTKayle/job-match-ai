# JobMatch AI — Project Handoff & Implementation Guide

> **Mục đích:** Đây là tài liệu ngữ cảnh chuẩn cho người hoặc model mới tham gia dự án. Đọc toàn bộ tài liệu trước khi thay đổi mã. Nó mô tả sản phẩm, scope hiện tại, kiến trúc bắt buộc, dữ liệu, API, trạng thái thực thi, và thứ tự triển khai tiếp theo.

## 1. Tóm tắt dự án

JobMatch AI là hệ thống backend phục vụ quy trình tuyển dụng, nơi ứng viên quản lý hồ sơ/CV và ứng tuyển công việc; nhà tuyển dụng quản lý công ty, tin tuyển dụng và quy trình tuyển; hệ thống trong tương lai hỗ trợ chấm mức phù hợp giữa CV và công việc bằng AI.

Repository hiện tại chỉ có **backend foundation và authentication**. Chưa có frontend và không được tự ý khởi tạo frontend trong scope này. Các module nghiệp vụ khác đã có schema database để định hình hợp đồng dữ liệu, nhưng chưa có API CRUD hoặc business logic.

Đích kiến trúc là một **modular monolith**: một deployable FastAPI service, một PostgreSQL database; code được chia theo bounded context thay vì tách microservice quá sớm.

## 2. Scope, nguyên tắc và các giới hạn bắt buộc

### Đang có trong scope

- Python 3.12+, FastAPI, Pydantic Settings.
- SQLAlchemy 2 async, Alembic, PostgreSQL, extension `pgvector`.
- JWT access token + refresh token, Argon2 password hashing, RBAC dependency.
- Modules: `auth`, `candidate`, `recruitment`, `application`, `matching`, `interview`, `notification`.
- Docker Compose cho backend và PostgreSQL có pgvector.
- Pytest, Ruff, Black và Mypy được khai báo/cấu hình.

### Không nằm trong scope hiện tại

- Frontend/UI.
- MongoDB, Redis, Kafka, RabbitMQ, Kubernetes.
- Vector database riêng biệt.
- Gọi Gemini hay bất cứ AI vendor nào.
- Lưu binary PDF/CV trong PostgreSQL.
- Candidate/Job CRUD trước khi foundation được xác minh trong môi trường chạy được.

### Quy tắc thiết kế không được phá vỡ

1. Mỗi module phải giữ flow **Router → Service → Repository → Database**.
2. Router chỉ xử lý HTTP: parse/validate request, dependency, response; **không query DB trực tiếp**.
3. Repository giữ truy vấn SQLAlchemy; service giữ transaction, authorization và nghiệp vụ.
4. Mọi thay đổi schema phải đi qua Alembic migration, không chỉnh database thủ công.
5. Secrets chỉ đến từ environment; không hard-code JWT secret, credential hay API key.
6. Dùng UUID làm primary key và timestamp UTC có timezone.

## 3. Trạng thái workspace hiện tại

Các tài liệu cũ ở root (`Schedule.xlsx`, `week1_report.md`, `week2_guide.md`) được giữ nguyên. `Server/` tồn tại nhưng trống. Backend mới nằm độc lập tại `backend/`.

```text
backend/
├── app/
│   ├── core/                 # config, security, exception helpers
│   ├── db/                   # Base, session, model registry
│   ├── integrations/         # AIProvider và StorageProvider abstractions
│   └── modules/
│       ├── auth/             # fully implemented foundation module
│       ├── candidate/        # data models/schema foundation
│       ├── recruitment/      # data models/schema foundation
│       ├── application/      # data models/schema foundation
│       ├── matching/         # weights schema foundation
│       ├── interview/        # placeholder
│       └── notification/     # placeholder
├── alembic/
│   ├── env.py
│   └── versions/
│       ├── 0001_baseline.py
│       └── 0002_schema_v1.py
├── docs/
│   ├── architecture/backend-architecture.md
│   ├── database/database-design.md
│   └── project-handoff.md    # tài liệu này
├── tests/
├── Dockerfile
├── docker-compose.yml
├── pyproject.toml
└── README.md
```

## 4. Kiến trúc ứng dụng

```mermaid
flowchart LR
    Client[API Client] --> Router[FastAPI Router]
    Router --> Service[Domain Service]
    Service --> Repository[Repository]
    Repository --> DB[(PostgreSQL + pgvector)]
    Service --> Providers[Provider Abstractions]
    Providers -. future .-> AI[AI provider]
    Providers -. future .-> Storage[Object storage]
```

### Các lớp chính

| Lớp | Vị trí | Trách nhiệm | Không được làm |
| --- | --- | --- | --- |
| Router | `app/modules/<module>/router.py` | REST endpoint, status code, schemas, dependency injection | DB query, workflow nghiệp vụ phức tạp |
| Service | `app/modules/<module>/service.py` | rules, authorization, orchestration, transaction boundary | lộ HTTP concern, lặp SQL query |
| Repository | `app/modules/<module>/repository.py` | SQLAlchemy query và persistence | business policy |
| Models | `app/modules/<module>/models.py` | ORM entity/schema | endpoint hoặc request parsing |
| Schemas | `app/modules/<module>/schemas.py` | Pydantic request/response contract | ORM transaction |
| Core | `app/core/` | config, token/password helpers, common exception | domain-specific rule |

`auth` là module tham chiếu cho cách triển khai đầy đủ. Khi thêm module mới, tạo tối thiểu `router.py`, `service.py`, `repository.py`, `models.py`, `schemas.py` theo nhu cầu; không đưa logic vào `main.py`.

### Application entrypoint

- `app/main.py` tạo FastAPI app.
- `GET /health` trả `{"status":"ok"}`.
- Auth router được gắn dưới prefix cấu hình `API_V1_PREFIX` (mặc định `/api/v1`).
- OpenAPI/Swagger mặc định có tại `/openapi.json` và `/docs`.

## 5. Authentication và authorization đã hiện thực

### Roles

Enum `UserRole` có ba giá trị chính xác, viết hoa:

- `CANDIDATE`
- `RECRUITER`
- `ADMIN`

Public registration chỉ chấp nhận `CANDIDATE` hoặc `RECRUITER`. Request tự đăng ký `ADMIN` phải bị từ chối `403`. Việc tạo admin là một use case administrative riêng, cần endpoint/migration/seeding được bảo vệ về sau; không mở public registration cho ADMIN.

### Token lifecycle

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth API
    participant D as Database
    C->>A: register or login
    A->>D: persist user / refresh token hash + jti
    A-->>C: short-lived access JWT + refresh JWT
    C->>A: refresh(refresh JWT)
    A->>D: verify active hashed token; revoke old token
    A->>D: store new refresh token hash + jti
    A-->>C: rotated token pair
    C->>A: logout(refresh JWT)
    A->>D: revoke matching active refresh token
```

Quyết định bảo mật:

- Password được hash bằng Argon2 thông qua `pwdlib`; không lưu plaintext.
- Access token là JWT có claim `sub`, `role`, `type=access`, `exp`; mặc định sống 15 phút.
- Refresh token có `sub`, `jti`, `type=refresh`, `exp`; mặc định sống 14 ngày.
- Chỉ SHA-256 hash của refresh token được lưu vào `refresh_tokens`, không lưu raw token.
- Refresh xoay token: token cũ bị revoke trước khi token mới được persist.
- Logout revoke refresh token. Access token còn hiệu lực đến expiry; đây là trade-off stateless access token có chủ đích.
- `get_current_user` xác minh JWT access token, tìm user và kiểm tra `is_active`.
- `require_roles(*roles)` là dependency RBAC có thể tái sử dụng cho protected endpoints.

### API contract hiện có

| Method/path | Auth | Mục đích | Kết quả chính |
| --- | --- | --- | --- |
| `GET /health` | public | liveness check | `200 {"status":"ok"}` |
| `POST /api/v1/auth/register` | public | tạo candidate/recruiter | `201` token pair + user |
| `POST /api/v1/auth/login` | public | đăng nhập bằng email/password | `200` token pair + user |
| `POST /api/v1/auth/refresh` | refresh token body | rotate refresh token | `200` token pair |
| `POST /api/v1/auth/logout` | refresh token body | revoke refresh token | `204` |
| `GET /api/v1/auth/me` | Bearer access token | lấy user hiện tại | `200` user |

Ví dụ request register:

```json
{
  "email": "candidate@example.com",
  "password": "strong-password-123",
  "full_name": "Candidate One",
  "role": "CANDIDATE"
}
```

Response login/register có cấu trúc:

```json
{
  "access_token": "<JWT>",
  "refresh_token": "<JWT>",
  "token_type": "bearer",
  "user": {
    "id": "<UUID>",
    "email": "candidate@example.com",
    "full_name": "Candidate One",
    "role": "CANDIDATE",
    "is_active": true
  }
}
```

## 6. Database design v1

Migration `0002_schema_v1` là nguồn sự thật schema. Nó chạy `CREATE EXTENSION IF NOT EXISTS vector`, tạo các enum, bảng và seed weights. Migration `0001_baseline` là mốc Alembic ban đầu, không tạo bảng.

### ERD mức domain

```mermaid
erDiagram
    USERS ||--o| CANDIDATE_PROFILES : owns
    USERS ||--o| RECRUITER_PROFILES : owns
    USERS ||--o{ REFRESH_TOKENS : has
    COMPANIES ||--o{ RECRUITER_PROFILES : employs
    COMPANIES ||--o{ JOBS : posts
    USERS ||--o{ JOBS : creates
    CANDIDATE_PROFILES ||--o{ CVS : owns
    CANDIDATE_PROFILES ||--o{ EXPERIENCES : has
    CANDIDATE_PROFILES ||--o{ EDUCATIONS : has
    CANDIDATE_PROFILES ||--o{ CANDIDATE_SKILLS : has
    CANDIDATE_PROFILES ||--o{ CERTIFICATES : has
    CANDIDATE_PROFILES ||--o{ LANGUAGES : has
    JOBS ||--o{ JOB_REQUIREMENTS : defines
    CANDIDATE_PROFILES ||--o{ APPLICATIONS : submits
    JOBS ||--o{ APPLICATIONS : receives
    CVS ||--o{ APPLICATIONS : attaches
    APPLICATIONS ||--o{ APPLICATION_STATUS_HISTORY : records
```

### Bảng theo ownership

| Bounded context | Bảng | Mục đích và constraint quan trọng |
| --- | --- | --- |
| Auth | `users` | email unique, password hash, `UserRole`, `is_active` |
| Auth | `refresh_tokens` | FK user cascade; unique `jti`, unique hash; index `(user_id, revoked_at)` |
| Candidate | `candidate_profiles` | một profile cho một user (`user_id` unique) |
| Candidate | `cvs` | object key unique, filename/content type/metadata/version/status; chỉ metadata, **không PDF binary** |
| Candidate | `experiences`, `educations`, `candidate_skills`, `certificates`, `languages` | owned by candidate profile; skills/languages unique theo `(candidate_id, name)` |
| Recruitment | `companies` | company name unique |
| Recruitment | `recruiter_profiles` | mỗi user một recruiter profile; link company |
| Recruitment | `jobs` | owned by company, created by user; index `(company_id, is_active)` |
| Recruitment | `job_requirements` | unique `(job_id, category, name)` |
| Application | `applications` | unique `(candidate_id, job_id)`; enum current status |
| Application | `application_status_history` | immutable-oriented audit record của status change |
| Matching | `matching_weights` | global weight key unique, range 0..1 |

### Enums chính xác

`user_role`:

```text
CANDIDATE | RECRUITER | ADMIN
```

`application_status`:

```text
APPLIED | SCREENING | SHORTLISTED | INTERVIEW | ACCEPTED | REJECTED
```

### Matching weights được seed

| Key | Weight |
| --- | ---: |
| skills | 0.45 |
| experience | 0.25 |
| education | 0.15 |
| languages | 0.10 |
| certificates | 0.05 |

Chưa có matching calculation. Các weights chỉ là contract/config database cho use case sau này.

### Chính sách foreign key

- Aggregate con bị xóa cùng aggregate owner bằng `CASCADE` (ví dụ candidate profile → CV/details; job → requirements/applications).
- `jobs.created_by` và recruiter/company relationship dùng `RESTRICT` khi xóa có thể làm mất tham chiếu nghiệp vụ.
- `applications.cv_id` và `application_status_history.changed_by` dùng `SET NULL` để giữ hồ sơ ứng tuyển/audit khi ref tùy chọn bị xóa.

## 7. AI và file storage: định hướng nhưng chưa triển khai

Hai abstraction đã có ở `app/integrations/providers.py`:

- `AIProvider.generate(prompt, metadata=...) -> str`
- `StorageProvider.put(object_key, content, content_type)` và `delete(object_key)`

Các interface này là điểm cắm cho provider tương lai. Không thêm Gemini SDK, không hard-code vendor, và không gọi AI trong module hiện tại.

`pgvector` được enable trước nhưng **không có vector column/table**. Chỉ thêm embedding schema sau khi team chốt đồng thời:

1. embedding model/provider;
2. vector dimension cụ thể;
3. chiến lược chunking cho CV/job;
4. normalization và metric (cosine/L2);
5. index strategy (HNSW/IVFFlat), recall/latency target;
6. data lifecycle và re-embedding policy.

Khi đến giai đoạn đó, tạo migration mới; không sửa `0002_schema_v1` đã được áp dụng.

## 8. Cấu hình và chạy local

File mẫu: `backend/.env.example`. Trước khi chạy cần copy thành `.env` và thay `JWT_SECRET_KEY` bằng chuỗi ngẫu nhiên dài tối thiểu 32 ký tự.

Biến cần biết:

| Variable | Ý nghĩa | Mặc định/mẫu |
| --- | --- | --- |
| `APP_NAME` | FastAPI title | JobMatch AI API |
| `APP_ENV` | môi trường chạy | development |
| `DEBUG` | FastAPI debug | false/true local |
| `API_V1_PREFIX` | prefix API | `/api/v1` |
| `DATABASE_URL` | async SQLAlchemy URL | PostgreSQL asyncpg URL |
| `JWT_SECRET_KEY` | signing secret, bắt buộc | không có default |
| `JWT_ALGORITHM` | JWT algorithm | HS256 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | TTL access token | 15 |
| `REFRESH_TOKEN_EXPIRE_DAYS` | TTL refresh token | 14 |

Lệnh chuẩn:

```powershell
cd backend
Copy-Item .env.example .env
# sửa JWT_SECRET_KEY trong .env
docker compose up --build
```

Hoặc local Python 3.12+:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload
```

Lưu ý Docker backend dùng hostname `db`; chạy local ngoài Docker phải đổi `DATABASE_URL` thành hostname `localhost`.

## 9. Tests và mức xác minh hiện tại

Test hiện có:

- health endpoint và OpenAPI chứa auth path;
- register;
- login;
- `GET /auth/me` bằng access token;
- refresh-token rotation và không reuse token cũ;
- logout/revocation;
- duplicate email (`409`);
- ADMIN self-registration protection (`403`).

Các lệnh quality gate được chuẩn hóa:

```powershell
pytest
ruff check app tests
black --check app tests
mypy app
```

Trong workspace/host nơi foundation được tạo, các lệnh trên **chưa chạy thành công** vì Python/venv của host bị lỗi Access Denied và Docker chưa được cài. Đây là môi trường hạn chế, không phải kết quả test fail của source code. Người tiếp nhận phải chạy lại đủ bốn lệnh trong environment Python 3.12 hoạt động, sau đó chạy Docker Compose và test API với PostgreSQL thật trước khi triển khai CRUD.

Đã làm static sanity check không cần Python: toàn bộ dòng Python trong `app/` và `tests/` không quá 100 ký tự; migration có đủ tên 16 bảng v1 yêu cầu.

## 10. Hướng triển khai khuyến nghị

### Gate 0 — xác minh foundation (bắt buộc trước CRUD)

1. Tạo `.env` có secret hợp lệ.
2. `docker compose up --build` thành công.
3. `alembic current`/`alembic upgrade head` xác nhận revision `0002_schema_v1`.
4. Kiểm tra `/health`, `/docs`, các auth flows với PostgreSQL thật.
5. Chạy `pytest`, Ruff, Black, Mypy và sửa tất cả lỗi thực tế.

Không bắt đầu Candidate hoặc Job CRUD nếu Gate 0 chưa đạt.

### Phase 1 — candidate profile và CV metadata

- Candidate-only endpoint tạo/cập nhật/read profile.
- CV upload orchestration qua `StorageProvider`; validate size/content type; persist object key và metadata, không persist bytes.
- CRUD cho experience, education, skills, certificates, languages.
- Bắt buộc ownership check: candidate chỉ truy cập profile/CV của chính họ.
- Tạo tests về role, ownership, validation và migration state.

### Phase 2 — recruitment

- Admin/recruiter workflow tạo company và recruiter profile theo policy được chốt.
- Recruiter CRUD job và job requirements.
- Chỉ recruiter thuộc company/được ủy quyền có thể sửa job.
- Cần quyết định rõ job publishing lifecycle trước khi thêm enum/status mới.

### Phase 3 — applications

- Candidate apply job bằng CV thuộc ownership của candidate.
- Enforce unique candidate/job từ database và translate conflict sang HTTP phù hợp.
- Service kiểm tra transition hợp lệ của `ApplicationStatus`.
- Luôn ghi `application_status_history` trong cùng transaction với thay đổi status.
- RBAC matrix sơ bộ: candidate apply/read own; recruiter quản lý application của job công ty mình; admin override có audit.

### Phase 4 — matching và AI

- Chốt embedding design trước migration.
- Implement deterministic scoring từ weights trước hoặc song song semantic similarity; giải thích score component để recruiter tin cậy.
- AI provider failure cần timeout, retry policy có giới hạn, audit/observability và fallback rõ ràng.
- Không để AI tự ra quyết định tuyển dụng cuối cùng; matching là decision support.

### Phase 5 — interviews và notifications

- Thiết kế state/data model sau khi application lifecycle ổn định.
- Notification cần idempotency, preference, delivery log và retry policy; không nhét logic gửi mail trực tiếp vào router.

## 11. Quy tắc khi thay đổi mã và database

### Thêm endpoint

1. Xác định module owner và actor/role có quyền.
2. Viết Pydantic request/response schemas.
3. Thêm repository query có ownership filters.
4. Thêm service với validation/business rule/transaction.
5. Thêm router mỏng gọi service.
6. Thêm tests success, unauthorized, forbidden, cross-owner access và validation/error case.
7. Chạy quality gates.

### Thêm hoặc thay đổi schema

1. Cập nhật ORM model.
2. Tạo Alembic revision mới từ `head`; không sửa migration lịch sử đã được dùng.
3. Khai báo foreign key action, unique constraint, check constraint và index dựa vào access pattern.
4. Thử `upgrade head` và downgrade (khi khả thi) trên database local sạch.
5. Cập nhật `database-design.md` và tài liệu này nếu thay đổi quyết định cấp hệ thống.

### Error handling và security

- Không trả về password hash, raw refresh token stored record, stack trace hay secret.
- Chuẩn hóa invalid credential thành `401`, insufficient role/ownership thành `403`, missing resource thành `404`, duplicate/conflict thành `409`, malformed request thành `422` từ Pydantic/FastAPI.
- Đừng tin `role` claim một mình cho authorization nhạy cảm; dependency hiện tại lấy user từ DB và kiểm tra active state.
- Mọi endpoint mutate data phải kiểm tra actor có sở hữu entity hoặc có quyền domain rõ ràng.

## 12. Hướng dẫn ngắn cho model/người tiếp quản

Nếu được giao một task tiếp theo, hãy áp dụng context sau:

```text
You are continuing JobMatch AI's backend-only modular monolith in backend/.
Do not create a frontend or introduce MongoDB, Redis, Kafka, RabbitMQ, Kubernetes,
or a separate vector database. Preserve Router -> Service -> Repository -> Database;
routers must never directly access the database. Auth is implemented and is the reference module.
The v1 Alembic schema is already defined by 0001_baseline and 0002_schema_v1; create a new
migration for every schema change. Use UUID primary keys, UTC timestamps, ownership checks,
and role-based authorization. Do not start candidate/job CRUD until foundation verification
(PostgreSQL migration, auth tests, lint/format/type-check) is complete. AIProvider and
StorageProvider are vendor-neutral abstractions only: do not call Gemini or add embeddings
until model/dimension/index decisions are explicitly made. CV files belong in object storage;
the database stores object keys and metadata only.
```

Trước mỗi thay đổi, xem `README.md`, `docs/architecture/backend-architecture.md`, `docs/database/database-design.md`, rồi tài liệu handoff này. Nếu yêu cầu mới mâu thuẫn với các ràng buộc ở đây, làm rõ với product/tech lead trước khi mở rộng scope.
