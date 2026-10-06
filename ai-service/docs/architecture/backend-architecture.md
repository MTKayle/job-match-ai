# Backend architecture

## Scope and style

JobMatch AI is a backend-only **modular monolith**. Python 3.12+, FastAPI, SQLAlchemy 2 async, Alembic, PostgreSQL/pgvector, and Pydantic Settings form the foundation. The deployment unit is one API service and one PostgreSQL service.

Each implemented domain follows a strict boundary:

```mermaid
flowchart LR
  Client --> Router
  Router --> Service
  Service --> Repository
  Repository --> Database[(PostgreSQL)]
  Service --> Providers[AIProvider / StorageProvider]
```

Routers validate HTTP concerns and delegate only to services. Repositories contain database queries. Services own authorization and transaction/business rules. The `AIProvider` and `StorageProvider` interfaces are intentionally vendor-neutral; no Gemini call, storage adapter, or AI logic exists in v1.

## Modules

| Module | Present responsibility | Status |
| --- | --- | --- |
| `auth` | identity, JWT, refresh-token rotation/revocation, RBAC dependency | implemented |
| `candidate` | candidate data ownership and CV metadata schema | schema foundation |
| `recruitment` | companies, recruiters, jobs, requirements schema | schema foundation |
| `application` | applications and status history schema | schema foundation |
| `matching` | configurable scoring weights | schema foundation |
| `interview`, `notification` | future bounded contexts | package placeholders |

## Security decisions

- Secrets are loaded from environment only; startup requires a 32+ character `JWT_SECRET_KEY`.
- Passwords use Argon2 through `pwdlib`; plaintext passwords are never stored.
- Access tokens are short-lived JWTs. Refresh tokens are hashed at rest, tied to a `jti`, rotated at refresh, and revoked on logout.
- Public registration permits CANDIDATE and RECRUITER only. ADMIN creation is an administrative concern, not a public endpoint.
- `get_current_user` and `require_roles(...)` are reusable dependencies; no role enforcement is embedded in routers.

## Deferred decisions

- Embedding tables and `vector(n)` columns wait for an explicit embedding model and dimension.
- CV binary content is stored outside PostgreSQL via `StorageProvider`; the database retains metadata and object keys only.
- Candidate/job CRUD, interview scheduling, notification delivery, matching algorithms, queues, Redis, Kafka/RabbitMQ, Kubernetes, MongoDB, and a frontend are outside this foundation task.
