# JobMatch AI — Tài Liệu Phân Tích Kiến Trúc Hệ Thống & Luồng Nghiệp Vụ AI

> **Ngày lập:** 2026-10-21  
> **Mục đích:** Ghi nhận toàn diện kiến trúc hiện tại, luồng dữ liệu tự động hóa (Kafka Ingestion), chiến lược phân định Fast Match vs Deep Match, và cấu trúc Prompt Engineering chi tiết để đội ngũ xem xét, đánh giá và tinh chỉnh ở các giai đoạn tiếp theo.

---

## MỤC LỤC
1. [Tổng Quan Kiến Trúc Hệ Thống (Polyglot Architecture)](#1-tổng-quan-kiến-trúc-hệ-thống)
2. [Cơ Chế Tự Động Hóa Dữ Liệu & Embedding (Event-Driven via Kafka)](#2-cơ-chế-tự-động-hóa-dữ-liệu--embedding)
3. [Chiến Lược So Khớp: Fast Match vs. Deep Match](#3-chiến-lược-so-khớp-fast-match-vs-deep-match)
4. [Phân Tích Chi Tiết Hệ Thống Prompts & AI Persona](#4-phân-tích-chi-tiết-hệ-thống-prompts--ai-persona)
5. [Tình Trạng Triển Khai Thực Tế & Gap Analysis](#5-tình-trạng-triển-khai-thực-tế--gap-analysis)
6. [Đề Xuất Tinh Chỉnh & Lộ Trình Giai Đoạn Sau](#6-đề-xuất-tinh-chỉnh--lộ-trình-giai-đoạn-sau)

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG

Dự án áp dụng mô hình kiến trúc phân tán đa ngôn ngữ (**Polyglot Architecture**), tách bạch rõ ràng giữa tầng **Business Core** và tầng **AI Processing Engine**:

```
                              ┌─────────────────────────────────────────┐
                              │           Next.js 14 Frontend           │
                              └────────────────────┬────────────────────┘
                                                   │ HTTP / REST
                                                   ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Java Spring Boot Core (Port 8080)                                                               │
│ ├── Auth & Security (JWT Token, User Roles: CANDIDATE, RECRUITER, ADMIN)                        │
│ ├── Business Modules: Candidate, Recruitment, Application, Interview                            │
│ ├── Database Manager: Flyway Migration (16 business tables)                                     │
│ └── Event Producer: Spring Kafka Template (Push events to Kafka Broker)                         │
└───────────────────────┬───────────────────────────────────┬─────────────────────────────────────┘
                        │                                   │
              SQL / JDBC│                                   │ HTTP (X-Internal-Key)
                        ▼                                   ▼
┌─────────────────────────────────────────┐       ┌───────────────────────────────────────────────┐
│ PostgreSQL 16 + pgvector (Port 5433)    │       │ Python FastAPI AI Service (Port 8000)         │
│ ├── Business Data (Users, Jobs, Apps)   │       │ ├── Model: Gemini 3.5 Flash Lite + Embeddings │
│ └── Vector Tables:                      │◄──────┤ ├── Internal REST: /internal/matching/*       │
│     * candidate_embeddings (768 dims)   │ async │ ├── Internal REST: /internal/interview/*      │
│     * job_embeddings (768 dims)         │ DB    │ ├── Database Manager: Alembic (Vector tables) │
│     * recommendation_results            │       │ └── Kafka Consumer: Background Engine (P4)    │
└─────────────────────────────────────────┘       └───────────────────────▲───────────────────────┘
                        ▲                                                 │
                        │               Pub / Sub                         │ Consume Events
                        └───────── Apache Kafka Broker (Port 9092) ────────┘
```

### Nguyên tắc phân định trách nhiệm:
1. **Java Spring Boot (`backend/`)**:
   - Chịu trách nhiệm toàn bộ logic nghiệp vụ, quản lý phiên người dùng, tính toàn vẹn dữ liệu ACID.
   - Quản trị viên của cơ sở dữ liệu quan hệ chính thông qua **Flyway**.
   - Giao tiếp với AI Service theo hình thức đồng bộ (Synchronous HTTP qua `AiServiceClient`) khi cần kết quả tức thì và bất đồng bộ (Kafka Events qua `EventPublisher`) cho các tác vụ tốn tài nguyên.
2. **Python FastAPI (`ai-service/`)**:
   - Chuyên biệt cho xử lý AI: OCR/Text extraction, Chunking, Vector embedding, Cosine similarity, LLM Reasoning, Phỏng vấn tương tác thông minh.
   - Quản lý các bảng vector (`candidate_embeddings`, `job_embeddings`) thông qua **Alembic**.
   - Tuyệt đối **không gọi ngược** lại Java Core theo chiều chủ động để tránh vòng lặp phụ thuộc (Circular dependency); chỉ phản hồi kết quả qua API Response hoặc ghi vào bảng kết quả dùng chung.

---

## 2. CƠ CHẾ TỰ ĐỘNG HÓA DỮ LIỆU & EMBEDDING

### 2.1. Thiết kế chuẩn theo kiến trúc (Design Spec)
Toàn bộ quá trình biến đổi từ văn bản (CV, JD) thành Vector Embeddings diễn ra **hoàn toàn tự động và bất đồng bộ** mà không làm chậm trải nghiệm của người dùng trên giao diện:

```mermaid
sequenceDiagram
    autonumber
    actor User as Recruiter / Candidate
    participant Java as Java Core (:8080)
    participant Kafka as Kafka Broker (:9092)
    participant AI as Python AI Worker (:8000)
    participant DB as PostgreSQL pgvector (:5433)

    alt Trường hợp 1: Recruiter xuất bản việc làm
        User->>Java: POST /api/v1/jobs/{id}/publish
        Java->>Java: Cập nhật Job status = PUBLISHED
        Java->>Kafka: Phát sự kiện "JobPublishedEvent" (topic: jobmatch.job-events)
        Java-->>User: Trả về 200 OK ngay lập tức (<50ms)
        Kafka->>AI: Consumer nhận JobPublishedEvent ngầm
        AI->>AI: Trích xuất JD & Cắt đoạn theo section (Requirements, Responsibilities, Benefits)
        AI->>AI: Gọi Gemini Embedding-001 (768 dims)
        AI->>DB: Lưu vào bảng "job_embeddings"
        AI->>DB: Quét & làm mới gợi ý việc làm trong "recommendation_results"
    else Trường hợp 2: Candidate upload CV hoặc sửa Profile
        User->>Java: POST /api/v1/candidates/me/cvs
        Java->>Java: Lưu file PDF & tạo bản ghi CV
        Java->>Kafka: Phát sự kiện "CvUploadedEvent" (topic: jobmatch.cv-events)
        Java-->>User: Trả về 201 Created (<100ms)
        Kafka->>AI: Consumer nhận CvUploadedEvent ngầm
        AI->>AI: Trích xuất nội dung PDF CV qua pypdf
        AI->>AI: Bóc tách cấu trúc bằng LLM & Chia đoạn (Experience, Skills, Education)
        AI->>AI: Gọi Gemini Embedding-001 (768 dims)
        AI->>DB: Lưu vào bảng "candidate_embeddings"
        AI->>DB: Cập nhật tự động điểm gợi ý công việc cho Candidate
    end
```

### 2.2. Chiến lược phân đoạn Section-based Embedding
Hệ thống không embed toàn bộ tài liệu thành một vector duy nhất (vì sẽ làm mất thông tin chi tiết), mà chia nhỏ thành các section độc lập:
* **Candidate Sections**: `summary`, `skills`, `experience`, `education`, `projects`.
* **Job Sections**: `role_summary`, `required_skills`, `preferred_skills`, `responsibilities`, `benefits`.
* **Kích thước Vector**: 768 chiều (`output_dimensionality=768`) sử dụng mô hình `gemini-embedding-001` tương thích hoàn hảo với kiểu dữ liệu `vector(768)` và HNSW index trong PostgreSQL.

---

## 3. CHIẾN LƯỢC SO KHỚP: FAST MATCH VS. DEEP MATCH

Kiến trúc định nghĩa hai tầng so khớp rõ rệt nhằm cân bằng tối ưu giữa **tốc độ phản hồi (Latency)** và **độ sâu phân tích (Intelligence)**:

| Tiêu chí | Fast Match (< 100ms) | Deep Match (~ 1.5s - 3s) |
| :--- | :--- | :--- |
| **Bản chất tính toán** | **pgvector Cosine Similarity + Logic Rules**: Tính tích vô hướng giữa các vector sections kết hợp trọng số kinh nghiệm, học vấn, kỹ năng bằng công thức xác định. | **Fast Match metrics + Gemini LLM Reasoning**: Đưa toàn bộ ngữ cảnh Fast Match và profile vào LLM để suy luận ngữ nghĩa, phân tích lỗ hổng và viết báo cáo chuyên sâu. |
| **Sử dụng LLM** | ❌ **Không dùng LLM** (Không tốn token API). |  **Có dùng Gemini 3.5 Flash Lite**. |
| **Độ trễ (Latency)** | Cực nhanh: **< 100ms**. | Xử lý suy luận: **1.5s - 3s**. |
| **Bảng lưu trữ DB** | Tính toán on-the-fly hoặc lưu snapshot điểm số. | Lưu toàn bộ phân tích vào bảng `match_results`. |
| **Thời điểm kích hoạt** | **1. Màn hình danh sách công việc (Job Search):** Hiển thị % phù hợp trên từng Job card.<br>**2. Gợi ý việc làm tự động:** Chạy ranking hàng trăm Job cho ứng viên.<br>**3. Khi ứng viên Nộp đơn (Apply):** Java Core chụp snapshot `match_score` tức thì vào bảng `applications`.<br>**4. Recruiter quét hồ sơ hàng loạt:** Lọc và sắp xếp nhanh danh sách ứng viên ban đầu. | **1. Ứng viên bấm "Xem đánh giá AI chi tiết":** (`GET /api/v1/jobs/{id}/match`) Muốn biết điểm mạnh, điểm yếu và khóa học gợi ý.<br>**2. Recruiter duyệt hồ sơ chi tiết:** Đọc bản tóm tắt sàng lọc (Recruiter Brief), xem rủi ro và câu hỏi phỏng vấn đề xuất trước khi quyết định mời phỏng vấn.<br>**3. Được Cache:** Chỉ chạy 1 lần cho mỗi cặp (Candidate, Job), các lần truy vấn sau đọc trực tiếp từ DB. |

---

## 4. PHÂN TÍCH CHI TIẾT HỆ THỐNG PROMPTS & AI PERSONA

Hệ thống **không chỉ gọi Gemini parse JSON đơn giản** mà áp dụng kỹ thuật **Role-Based Prompt Engineering** kết hợp với **Pydantic Structured Output** để đảm bảo phản hồi vừa có chiều sâu chuyên môn, vừa tuân thủ 100% schema.

### 4.1. Module Tạo Lời Giải Thích & Tư Vấn (`app/ai/explanation_generator.py`)

Module này định nghĩa 3 System Prompt riêng biệt tùy thuộc vào đối tượng thụ hưởng:

#### A. Prompt Dành Cho Ứng Viên (`_CANDIDATE_SYSTEM_PROMPT`)
* **Vai trò (Persona):** Career Coach tận tâm, thấu hiểu và giàu kinh nghiệm.
* **Nguyên tắc hành vi:**
  - Đồng cảm, khích lệ nhưng trung thực; không che giấu điểm yếu mà định hình chúng thành cơ hội phát triển.
  - Cụ thể, thực tế: Phải nêu đích danh tên công nghệ, kỹ năng, không nói chung chung.
  - **Quy tắc nghiêm ngặt:** Không sử dụng từ mang tính tiêu cực như *"unfortunately"*; các bước hành động tiếp theo (`next_steps`) bắt buộc dùng thể mệnh lệnh (e.g. *"Hãy làm nổi bật kinh nghiệm FastAPI"*, *"Hoàn thành chứng chỉ AWS Cloud Practitioner"*).

#### B. Prompt Dành Cho Nhà Tuyển Dụng (`_RECRUITER_SYSTEM_PROMPT`)
* **Vai trò (Persona):** Senior Technical Recruiter chuyên nghiệp.
* **Nguyên tắc hành vi:**
  - Phục vụ cho Hiring Manager bận rộn chỉ có dưới 30 giây để quét một hồ sơ.
  - Dựa trên dữ liệu định lượng: Đối chiếu số năm kinh nghiệm thực tế, điểm kỹ năng, điểm số Fast/Deep Match.
  - Thẳng thắn, không dùng lời khen sáo rỗng; **mỗi rủi ro (risk flag) phát hiện ra đều phải đi kèm một câu hỏi phỏng vấn gợi ý**.
  - Áp dụng ngưỡng khuyến nghị chuẩn hóa:
    - `deep_score >= 0.80`: Đề xuất phỏng vấn trực tiếp (`proceed_to_interview`).
    - `deep_score >= 0.60`: Sàng lọc qua điện thoại (`phone_screen`).
    - `deep_score >= 0.40`: Lưu hồ sơ xem xét sau (`hold_for_later`).
    - `deep_score < 0.40`: Từ chối (`reject`).

#### C. Prompt Xây Dựng Lộ Trình Bù Đắp Kỹ Năng (`_SKILL_GAP_SYSTEM_PROMPT`)
* **Vai trò (Persona):** Senior Software Engineer & Career Mentor.
* **Nguyên tắc hành vi:**
  - Với mỗi kỹ năng thiếu hụt, giải thích rõ **tại sao kỹ năng đó lại quan trọng đối với vị trí cụ thể này** (`why_it_matters`).
  - Đưa ra 2-4 bước hành động cụ thể, có thứ tự logic.
  - Đề xuất tài liệu học tập thật (Coursera, Official Documentation, sách kinh điển) kèm URL thực tế.
  - Đưa ra ước tính thời gian học (`estimated_weeks`) thực tế, không được phi thực tế (ví dụ: không thể học Kubernetes production trong 1 tuần).

---

### 4.2. Module Phỏng Vấn AI Thông Minh (`app/ai/interview_engine.py`)

Module này mô phỏng quy trình phỏng vấn kỹ thuật thực tế với **3 giai đoạn thích ứng (Adaptive Stages)**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Giai Đoạn 1: Xác Minh CV & Dự Án (Stage 1: Verify CV & Projects)         │
│ - Đóng vai Tech Lead phỏng vấn thực tế.                                 │
│ - Soi thẳng vào dự án nổi bật trong CV: kiến trúc, thách thức, giải pháp│
│ - Mục tiêu: Xác thực ứng viên có thực sự làm dự án đó hay không.       │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Giai Đoạn 2: Đào Sâu Chuyên Môn (Stage 2: Technical Deep Dive)          │
│ - Khai thác sâu về Concurrency, Scaling, Data Structures, Trade-offs.   │
│ - Thích ứng theo câu trả lời trước: Trả lời tốt thì tăng độ khó,        │
│   trả lời nông thì xoáy sâu vào cơ chế thực thi bên dưới.               │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Giai Đoạn 3: Thử Thách Lỗ Hổng Kỹ Năng (Stage 3: Skill Gap Probing)     │
│ - Tập trung vào các yêu cầu bắt buộc của JD mà CV chưa thể hiện rõ.     │
│ - Kiểm tra khả năng nắm bắt khái niệm nền tảng và tư duy học hỏi nhanh. │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Đánh Giá & Tổng Kết (Evaluation & Comprehensive Summary)                │
│ - Chấm điểm từng câu theo thang 0.0 - 1.0 (kèm Strength / Improvement)  │
│ - Sinh báo cáo tổng quan: Strengths, Weaknesses, Recruiter Notes.       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. TÌNH TRẠNG TRIỂN KHAI THỰC TẾ & GAP ANALYSIS

Dưới đây là bảng đối chiếu giữa Thiết kế lý thuyết và Mã nguồn thực tế tại ngày 2026-10-21:

| Hạng mục | Trạng thái | Chi tiết mã nguồn | Ghi chú vận hành hiện tại |
| :--- | :---: | :--- | :--- |
| **Java Core Backend** | ✅ Hoàn thành | `backend/src/main/java/com/jobmatch/` | Chạy trên cổng 8080, Tomcat UP, DB Flyway migrated. |
| **Java Kafka Producer** | ✅ Hoàn thành | `EventPublisher.java`, `KafkaProducerConfig.java` | Tự động bắn event khi Publish Job, Upload CV, Apply. |
| **AI Matching Calculator** | ✅ Hoàn thành | `ai-service/app/ai/match_calculator.py` | Tính toán Fast Match & Deep Match chuẩn xác. |
| **AI Explanation Generator**| ✅ Hoàn thành | `ai-service/app/ai/explanation_generator.py` | Đầy đủ 3 personas, Gemini Structured Output. |
| **AI Interview Engine** | ✅ Hoàn thành | `ai-service/app/ai/interview_engine.py` | 3 giai đoạn phỏng vấn thích ứng, chấm điểm & tổng kết. |
| **AI Internal REST API** | ✅ Hoàn thành | `ai-service/app/api/internal/matching_router.py` | Expose `/fast-match`, `/deep-match`, `/recommendations`. |
| **Python Kafka Consumers** | ⏳ **Chưa ghép nối** | Cần triển khai trong **Phase 8.4** (`P4-1`, `P4-2`) | **Hiện tại chưa auto-embed ngầm từ Kafka**. Tạm thời trigger thủ công qua REST API hoặc script. |
| **Frontend Next.js** | ⏳ Kế hoạch Tuần sau| Cần triển khai trong **Phase 9** | Sẽ gọi API qua Java Core (:8080). |

---

## 6. ĐỀ XUẤT TINH CHỈNH & LỘ TRÌNH GIAI ĐOẠN SAU

Để hệ thống hoàn thiện đạt chuẩn Production, các nội dung sau cần được ưu tiên trong các bước tiếp theo:

### 6.1. Ưu tiên cấp bách (Next Immediate Tasks)
1. **Triển khai Phase 8.4 (Kafka Event Consumers bên Python)**:
   - Sử dụng thư viện `aiokafka` hoặc `confluent-kafka` trong `ai-service`.
   - Lắng nghe topic `jobmatch.job-events` (`JOB_PUBLISHED`): Tự động kích hoạt `JDExtractor` -> `EmbeddingService` -> Lưu `job_embeddings`.
   - Lắng nghe topic `jobmatch.cv-events` (`CV_UPLOADED`): Tự động kích hoạt `CVExtractor` -> `EmbeddingService` -> Lưu `candidate_embeddings`.
2. **Cập nhật Flyway V3 cho bảng `match_results`**:
   - Đảm bảo các cột `overall_score`, `skill_score`, `experience_score`, `education_score`, `explanation` được lưu trữ đầy đủ để phục vụ caching cho Java Core.

### 6.2. Tinh chỉnh Prompts & LLM (AI Refinement)
1. **Hỗ trợ Đa ngôn ngữ (i18n)**:
   - Thêm tham số `language: "vi" | "en"` vào System Prompt để Gemini tự động sinh lời giải thích bằng Tiếng Việt chuẩn mực hoặc Tiếng Anh tùy theo đối tượng người dùng.
2. **Tối ưu hóa Chi phí & Quota Gemini**:
   - Áp dụng Redis Caching cho kết quả Fast Match và Recommendations.
   - Giới hạn số lần gọi Deep Match của mỗi Candidate trên một Job (Rate Limit: tối đa 3 lần/ngày) để tránh cạn kiệt API Quota.
3. **Cơ chế Fallback thông minh**:
   - Nếu Gemini gặp lỗi mạng hoặc vượt quá quota, hệ thống tự động suy diễn lời giải thích mẫu dựa trên các con số chi tiết của Fast Match mà không ném lỗi 500 ra ngoài.
