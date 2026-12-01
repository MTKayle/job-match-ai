# JobMatch AI — Chiến Lược Phân Tách & Mở Rộng Kiến Trúc Microservices (Decoupling & Scaling Strategy)

> **Tài liệu tham chiếu kiến trúc dài hạn**  
> **Phiên bản:** 1.0  
> **Mục tiêu:** Định hướng lộ trình tiến hóa từ mô hình hiện tại (Pragmatic Modular Monolith / Shared DB) sang **Kiến trúc Microservices hoàn chỉnh (Database-per-Service, Event-Driven, gRPC)** khi hệ thống tăng trưởng về quy mô dữ liệu và người dùng.

---

## MỤC LỤC
1. [Đánh Giá Hiện Trạng: Microservices-Ready vs. Pure Microservices](#1-đánh-giá-hiện-trạng-microservices-ready-vs-pure-microservices)
2. [Điểm Nghẽn Hiện Tại: Bẫy "Shared Database"](#2-điểm-nghẽn-hiện-tại-bẫy-shared-database)
3. [Kiến Trúc Đích (Target Microservices Architecture)](#3-kiến-trúc-đích-target-microservices-architecture)
4. [Các Trụ Cột Kỹ Thuật Phân Tách](#4-các-trụ-cột-kỹ-thuật-phân-tách)
   - [4.1. Phân Tách Cơ Sở Dữ Liệu (Database-per-Service)](#41-phân-tách-cơ-sở-dữ-liệu-database-per-service)
   - [4.2. Xóa Bỏ Khóa Ngoại Ràng Buộc & Tính Nhất Quán Cuối Cùng (Eventual Consistency)](#42-xóa-bỏ-khóa-ngoại-ràng-buộc--tính-nhất-quán-cuối-cùng-eventual-consistency)
   - [4.3. Quản Lý Dữ Liệu Nghiệp Vụ AI (CQRS & Transactional Outbox)](#43-quản-lý-dữ-liệu-nghiệp-vụ-ai-cqrs--transactional-outbox)
   - [4.4. Nâng Cấp Giao Thức Giao Tiếp: REST sang gRPC & Protobuf](#44-nâng-cấp-giao-thức-giao-tiếp-rest-sang-grpc--protobuf)
5. [Lộ Trình Triển Khai Từng Bước (Phased Migration Roadmap)](#5-lộ-trình-triển-khai-từng-bước-phased-migration-roadmap)
6. [Ma Trận Đánh Giá Đánh Đổi (Trade-Off Matrix)](#6-ma-trận-đánh-giá-đánh-đổi-trade-off-matrix)

---

## 1. ĐÁNH GIÁ HIỆN TRẠNG: MICROSERVICES-READY VS. PURE MICROSERVICES

Hiện tại, JobMatch AI đã đạt được phần lớn các tiêu chí cốt lõi của **Microservices-Ready**:

| Tiêu chí | Trạng thái hiện tại | Đánh giá |
| :--- | :--- | :--- |
| **Chia tách tiến trình (Process Isolation)** | Java Spring Boot (Port 8080) và Python FastAPI (Port 8001) chạy hoàn toàn độc lập trong các container/process riêng. | Đạt |
| **Giao tiếp bất đồng bộ (Asynchronous Pub/Sub)** | Đã dùng Apache Kafka (`cv-events`, `job-events`, `application-events`) cho toàn bộ luồng nặng (PDF Ingestion, OCR, Embedding). | Đạt |
| **Đơn hướng phụ thuộc (Unidirectional Flow)** | Java gọi Python qua HTTP; Python **tuyệt đối không gọi ngược** lại Java (tránh circular dependency). | Đạt |
| **Đa ngôn ngữ chuyên biệt (Polyglot Stack)** | Java gánh Transactional ACID & Auth; Python tối ưu cho AI/LLM/Vector Math. | Đạt |
| **Cơ sở dữ liệu độc lập (Database-per-Service)** | **Chưa đạt**: Cả hai đang cắm chung vào 1 PostgreSQL DB (`jobmatch`). | **Cần tái cấu trúc khi scale** |

---

## 2. ĐIỂM NGHẼN HIỆN TẠI: BẪY "SHARED DATABASE"

Mặc dù việc dùng chung PostgreSQL giúp MVP phát triển thần tốc, khi scale lên hàng triệu người dùng, mô hình **Shared Database** sẽ gây ra 4 vấn đề nghiêm trọng:

```
                  ┌───────────────────────────────────────────────┐
                  │                 VẤN ĐỀ CHÍNH                  │
                  └───────────────────────┬───────────────────────┘
                                          │
         ┌────────────────────────────────┼────────────────────────────────┐
         ▼                                ▼                                ▼
[Tranh chấp tài nguyên]         [Xung đột Migration]            [Khóa ngoại cứng (FK)]
Vector Search (pgvector HNSW)   Flyway và Alembic cùng          Bảng AI không thể tách rời
ngốn 100% CPU/RAM làm chậm      chạy trên 1 DB dễ gây           khỏi bảng Core nếu có cứng
các câu lệnh SELECT/UPDATE Auth lock hoặc race condition.       REFERENCES jobs(id).
```

1. **Tranh chấp tài nguyên tính toán (Resource Contention):**
   * Các truy vấn `vector_cosine_ops` với HNSW index ngốn rất nhiều RAM (để load graph vào memory) và CPU đa luồng.
   * Nếu chạy chung DB, một đợt matching hàng loạt có thể làm nghẽn connection pool, khiến ứng viên không login hay xem job được.
2. **Khóa cứng phụ thuộc (Tight Coupling via Foreign Keys):**
   * Bảng `candidate_profile_embeddings`, `cv_embeddings`, `application_matches` hiện có `REFERENCES candidate_profiles(id) ON DELETE CASCADE`.
   * Khóa ngoại này ngăn cản việc di dời bảng AI sang một cụm server database khác.
3. **Quản trị Schema phân mảnh (Dual Schema Tooling):**
   * Flyway (Java) và Alembic (Python) cùng thay đổi cấu trúc bảng, đòi hỏi kỹ sư phải cẩn trọng giữ đồng bộ cả 2 bên.

---

## 3. KIẾN TRÚC ĐÍCH (TARGET MICROSERVICES ARCHITECTURE)

Khi scale lên Microservices độc lập, hệ thống sẽ chuyển sang mô hình sau:

```
                                 ┌─────────────────────────┐
                                 │     API Gateway         │
                                 │  (Kong / Spring Cloud)  │
                                 └────────────┬────────────┘
                                              │
                     ┌────────────────────────┴────────────────────────┐
                     │ REST (Public)                                   │ REST (Public)
                     ▼                                                 ▼
      ┌─────────────────────────────┐                   ┌─────────────────────────────┐
      │   Core Business Service     │                   │      AI Match Service       │
      │   (Java Spring Boot)        │                   │      (Python FastAPI)       │
      │   Port 8080                 │                   │      Port 8001              │
      └──────────────┬──────────────┘                   └──────────────┬──────────────┘
                     │                                                 │
        gRPC Internal│◄────────────────────────────────────────────────┤ gRPC Internal
        (Port 9090)  │               (High-Speed Binary)               │ (Port 9091)
                     ▼                                                 ▼
      ┌─────────────────────────────┐                   ┌─────────────────────────────┐
      │     CORE DATABASE           │                   │      AI VECTOR STORE        │
      │  PostgreSQL 16 (Port 5432)  │                   │  Qdrant / Milvus / pgvector │
      │  ├── Users, Roles, Auth     │                   │  (Port 6333 / 5434)         │
      │  ├── Companies, Jobs        │                   │  ├── cv_embeddings          │
      │  ├── Applications, Resumes  │                   │  ├── candidate_embeddings   │
      │  └── Subscriptions, Payment │                   │  └── job_embeddings         │
      │                             │                   │                             │
      │  *Managed 100% by Flyway*   │                   │  *Managed 100% by Alembic*  │
      └─────────────────────────────┘                   └─────────────────────────────┘
                     ▲                                                 ▲
                     │               Apache Kafka Broker               │
                     └───────────────── (Event-Driven) ────────────────┘
                         Topics: core.jobs, core.cvs, ai.match-results
```

---

## 4. CÁC TRỤ CỘT KỸ THUẬT PHÂN TÁCH

### 4.1. Phân Tách Cơ Sở Dữ Liệu (Database-per-Service)
* **Core Database (PostgreSQL)**:
  * Thuộc quyền sở hữu duy nhất của **Java Spring Boot**.
  * Chứa: `users`, `candidate_profiles`, `candidate_skills`, `experiences`, `jobs`, `applications`, `subscriptions`.
  * Công cụ quản lý schema: **Chỉ dùng Flyway**.
* **AI Database (Dedicated Vector DB hoặc PostgreSQL chuyên dụng)**:
  * Thuộc quyền sở hữu duy nhất của **Python AI Service**.
  * Có thể tiếp tục dùng PostgreSQL 16 + pgvector chạy trên container/VPS riêng, hoặc chuyển sang Vector DB chuyên dụng như **Qdrant** hoặc **Milvus** để hỗ trợ scale hàng chục triệu vector.
  * Chứa: `candidate_profile_embeddings`, `cv_embeddings`, `job_embeddings`.
  * Công cụ quản lý schema: **Chỉ dùng Alembic** (hoặc Qdrant Collections API).

### 4.2. Xóa Bỏ Khóa Ngoại Ràng Buộc & Tính Nhất Quán Cuối Cùng (Eventual Consistency)
* **Loại bỏ SQL `FOREIGN KEY`**:
  * Các bảng phía AI sẽ không còn `REFERENCES jobs(id)` hay `REFERENCES candidate_profiles(id)`.
  * Thay vào đó, AI service chỉ lưu trường `job_id: UUID`, `candidate_id: UUID` dưới dạng ID logic.
* **Xử lý Xóa/Cập nhật dữ liệu bằng Kafka Events**:
  * Thay vì dùng `ON DELETE CASCADE` của SQL, Java Core sẽ phát sự kiện ra Kafka:
    * Khi ứng viên xóa CV -> Phát `CV_DELETED` event.
    * Khi ứng viên xóa tài khoản -> Phát `CANDIDATE_DELETED` event.
    * Khi NTD xóa Job -> Phát `JOB_DELETED` event.
  * Python AI Service lắng nghe các topic này và chạy lệnh xóa vector tương ứng trong DB của nó:
    ```python
    # AI Consumer
    async def handle_job_deleted(payload: dict):
        job_id = payload["job_id"]
        await vector_store.delete_vectors(filter={"job_id": job_id})
    ```

### 4.3. Quản Lý Dữ Liệu Nghiệp Vụ AI (CQRS & Transactional Outbox)
Hiện tại, các bảng `application_matches`, `candidate_job_insights`, `recruiter_application_screenings` đang đứng giữa ranh giới (AI tính toán nhưng Java đọc ra phục vụ người dùng). Khi tách microservice, có 2 giải pháp:

#### Giải pháp Đề xuất: Event-Carried State Transfer (CQRS)
1. Python AI Service tính toán Deep Match / Screening xong -> Ghi vào AI DB của nó.
2. Đồng thời, AI Service bắn sự kiện `AI_DEEP_MATCH_COMPLETED` lên Kafka kèm theo toàn bộ JSON kết quả.
3. Java Core Service lắng nghe sự kiện này và lưu kết quả vào bảng `application_insights_read_model` nằm ngay trong Core DB.
4. **Lợi ích**:
   * Khi ứng viên hoặc NTD mở ứng dụng xem kết quả, Java đọc trực tiếp từ DB nội bộ của nó với tốc độ cực nhanh (< 2ms), không phải gọi HTTP/gRPC sang AI Service.
   * AI Service có bảo trì hoặc sập tạm thời thì người dùng vẫn xem lại được toàn bộ kết quả cũ.

#### Đảm bảo không mất tin cậy với Transactional Outbox Pattern:
Ở phía Java Core, để tránh tình trạng "DB đã commit nhưng Kafka broker bị lỗi không gửi được event":
* Dùng bảng `outbox_events` trong Core DB để lưu event trong cùng 1 Local Transaction.
* Một background worker (Debezium CDC hoặc Scheduled Task) quét bảng outbox và đẩy lên Kafka với bảo đảm **At-least-once delivery**.

### 4.4. Nâng Cấp Giao Thức Giao Tiếp: REST sang gRPC & Protobuf
Với các tác vụ đồng bộ đòi hỏi độ trễ cực thấp (như **Fast Match** khi user lướt xem tin tuyển dụng cần phản hồi < 50ms):
* Chuyển đổi từ JSON REST sang **gRPC over HTTP/2**:
  * Định nghĩa file hợp đồng chung `jobmatch_matching.proto`:
    ```protobuf
    syntax = "proto3";
    package jobmatch.matching;

    service MatchingService {
      rpc CalculateFastMatch (FastMatchRequest) returns (FastMatchResponse);
      rpc TriggerDeepMatch (DeepMatchRequest) returns (DeepMatchResponse);
    }

    message FastMatchRequest {
      string candidate_id = 1;
      string job_id = 2;
      optional string cv_id = 3;
    }

    message FastMatchResponse {
      double overall_score = 1;
      double skill_score = 2;
      double experience_score = 3;
      repeated string matched_skills = 4;
      repeated string missing_skills = 5;
    }
    ```
* **Lợi ích**:
  * Giảm kích thước payload truyền tải qua mạng từ 60% - 80% nhờ Binary Serialization.
  * Tận dụng HTTP/2 Connection Multiplexing (không tốn chi phí bắt tay TCP TLS lặp lại).
  * Sinh mã tự động (Code Generation) cho cả Java và Python, không sợ sai lệch kiểu dữ liệu DTO.

---

## 5. LỘ TRÌNH TRIỂN KHAI TỪNG BƯỚC (PHASED MIGRATION ROADMAP)

Để quá trình chuyển đổi không làm gián đoạn hệ thống đang chạy, lộ trình 4 giai đoạn được thiết kế như sau:

```mermaid
timeline
    title Lộ trình phân tách Microservices
    Giai đoạn 1 (Hiện tại) : Modular Monolith & Shared DB : Flyway làm Single Source DDL : Kafka Event Ingestion
    Giai đoạn 2 (Tách Logic) : Bỏ ràng buộc Foreign Key : Dùng UUID logic : Chuẩn bị API Contracts gRPC
    Giai đoạn 3 (Tách Physical DB) : Dựng cụm Database thứ 2 riêng cho AI : Tách Flyway (Core DB) và Alembic (AI DB) : Độc lập hoàn toàn
    Giai đoạn 4 (Hoàn thiện Microservice) : Triển khai API Gateway & gRPC : Scale độc lập Kubernetes Pods (HPA) : CQRS Read Models
```

### Bước 1: Giai đoạn 1 (Hiện tại - Pragmatic Monolith)
* Giữ nguyên Shared Database PostgreSQL.
* Flyway phụ trách DDL tự động cho toàn hệ thống.
* Kafka xử lý các tác vụ nền bất đồng bộ.

### Bước 2: Giai đoạn 2 (Tách rời Logic - Logical Decoupling)
* Sửa migration: Xóa các câu lệnh `FOREIGN KEY ... ON DELETE CASCADE` trong các bảng AI.
* Thay thế xóa cascade bằng Kafka Events (`CANDIDATE_DELETED`, `JOB_DELETED`).
* Viết file `.proto` chuẩn hóa hợp đồng giao tiếp giữa Java và Python.

### Bước 3: Giai đoạn 3 (Tách rời Physical Database - Database Decoupling)
* Khởi tạo container/instance PostgreSQL thứ hai (`jobmatch-ai-db` hoặc Qdrant).
* Trỏ Python AI Service sang DB mới:
  * Alembic chạy độc lập trên `jobmatch-ai-db`.
  * Flyway chỉ chạy trên `jobmatch-core-db`.
  * Xóa bỏ hoàn toàn các bảng vector ra khỏi Flyway.
* Hai team phát triển có thể sửa DB độc lập 100% mà không bao giờ lo xung đột migration với nhau.

### Bước 4: Giai đoạn 4 (Tối ưu hóa Vận hành & Auto-scaling)
* Đưa hệ thống lên Kubernetes (K8s):
  * **Java Core Pods**: Cấu hình HPA theo CPU & Memory (phục vụ web traffic).
  * **Python AI Pods**: Cấu hình HPA theo hàng đợi Kafka Lag và GPU/Compute Load (phục vụ AI/LLM traffic).
* Áp dụng API Gateway (Spring Cloud Gateway hoặc Kong) để quản lý Rate Limiting, Authentication và Routing tập trung.

---

## 6. MA TRẬN ĐÁNH GIÁ ĐÁNH ĐỔI (TRADE-OFF MATRIX)

| Tiêu chí | Mô hình hiện tại (Shared DB) | Mô hình Đích (Microservices / DB-per-service) |
| :--- | :--- | :--- |
| **Tốc độ phát triển ban đầu (Velocity)** | 🟢 **Rất nhanh**: Dễ join bảng, dễ debug, deploy 1 cụm DB. | 🟡 **Chậm hơn**: Cần viết code đồng bộ Kafka, bù trừ lỗi. |
| **Khả năng Scale độc lập (Scalability)** | 🔴 **Hạn chế**: DB chịu tải kép của cả nghiệp vụ lẫn vector math. | 🟢 **Tối đa**: Có thể scale riêng AI DB lên server có GPU/RAM lớn mà không ảnh hưởng Core DB. |
| **Độ độc lập của Team (Team Autonomy)** | 🟡 **Phụ thuộc**: Sửa bảng cần phối hợp cả Java lẫn Python migration. | 🟢 **Hoàn toàn độc lập**: Team AI và Team Backend tự deploy DB riêng. |
| **Độ phức tạp hạ tầng (Operational Overhead)** | 🟢 **Đơn giản**: 1 PostgreSQL, 1 Kafka, 2 services. | 🔴 **Cao**: Quản lý nhiều DB, giám sát Kafka data consistency, Distributed Tracing (OpenTelemetry). |
| **Tính toàn vẹn dữ liệu (Data Consistency)** | 🟢 **ACID tức thì** nhờ Foreign Key và Database Locks. | 🟡 **Eventual Consistency**: Cần quản lý Dead Letter Queue (DLQ) và Retry. |

---

## 7. KẾT LUẬN & KHUYẾN NGHỊ

* **Ở thời điểm hiện tại (Giai đoạn MVP / Đầu tư tính năng)**: Quyết định dùng Shared Database kết hợp Flyway làm "tổng chỉ huy DDL" và Kafka làm cầu nối bất đồng bộ là **lựa chọn hoàn toàn đúng đắn**. Nó giúp đội ngũ tập trung giải quyết các bài toán hóc búa về nghiệp vụ AI (Fast Match, Deep Match, B2B Vetting) mà không bị sa lầy vào chi phí vận hành phân tán quá sớm.
* **Khi nào nên kích hoạt Lộ trình Microservices?**
  * Khi số lượng Job và CV vượt quá **100.000 bản ghi**.
  * Khi RAM của PostgreSQL server bị nghẽn do index HNSW vector cạnh tranh với cache của bảng nghiệp vụ.
  * Khi đội ngũ tách thành 2 team kỹ thuật độc lập: Team Core Backend và Team AI/Data Platform.
* Tài liệu này đóng vai trò là **kim chỉ nam kiến trúc** để đội ngũ có thể chuyển đổi mượt mà mà không phải đập đi xây lại hệ thống từ đầu.
