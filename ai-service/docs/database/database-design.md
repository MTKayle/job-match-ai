# Database design v1

All primary keys are UUIDs and all timestamps are UTC `timestamptz`. The `0002_schema_v1` Alembic migration enables PostgreSQL's `vector` extension and creates the schema plus five initial matching weights.

## ERD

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
  USERS ||--o{ APPLICATION_STATUS_HISTORY : changes
```

## Ownership, constraints, and indexes

| Area | Tables / ownership | Constraints and lookup indexes |
| --- | --- | --- |
| Auth | `users`; user-owned `refresh_tokens` | unique email/JTI/token hash; `users.email`; active tokens by `(user_id, revoked_at)` |
| Candidate | user-owned one-to-one `candidate_profiles`; profile-owned CV/details | one profile/user; unique CV object key; unique skill/language per profile; candidate FK indexes; CV `(candidate_id, status)` |
| Recruitment | `companies`; user/company-owned recruiter profiles and jobs | unique company and recruiter profile/user; jobs `(company_id, is_active)` and creator index; unique requirement `(job, category, name)` |
| Application | candidate-job-owned `applications`; application-owned history | one application per `(candidate, job)`; job/status and history `(application, created_at)` indexes |
| Matching | global `matching_weights` | unique key, weight constrained to 0..1; seeds: skills .45, experience .25, education .15, languages .10, certificates .05 |

Foreign keys cascade when their owned aggregate is removed. `jobs.created_by` and `recruiter_profiles.company_id` use `RESTRICT`; history actor and attached CV use `SET NULL` so immutable history/application records survive those optional references.

## Explicitly deferred

`CREATE EXTENSION vector` is present to establish the PostgreSQL capability, but there are no embedding tables or vector columns yet. The embedding provider/model, dimension, normalization strategy, and index type must be selected together in a subsequent migration. CV files are never blobs in this schema: `cvs.object_key`, metadata, version, and status point to future object storage.
