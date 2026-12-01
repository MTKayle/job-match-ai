# Kiến Trúc Hybrid Recommendation Engine & Thiết Kế Nghiệp Vụ JobMatch AI

Tài liệu này phân tích chi tiết về **nghiệp vụ** và **kỹ thuật kiến trúc** của hệ thống gợi ý việc làm (Job Recommendation Engine) trong nền tảng JobMatch AI, giải thích lý do chuyển đổi từ mô hình *Real-time Eager Fan-out* sang mô hình **3-Tier Hybrid Architecture (Real-time Ingestion + On-Demand Retrieval + Offline Batch Cron)**.

---

## 1. Bối cảnh & Vấn đề thực tế (Problem Statement)

Trong một nền tảng tuyển dụng có quy mô từ **50.000 đến hàng triệu ứng viên**, bài toán gợi ý việc làm gặp phải mâu thuẫn cốt lõi giữa:
- **Tính tươi mới của dữ liệu (Data Freshness)**: Ứng viên muốn thấy ngay công việc vừa được đăng tuyển vài giây trước.
- **Chi phí tài nguyên & Khả năng chịu tải (Database CPU & Write Amplification)**: Hệ thống không thể chịu nổi việc quét và ghi điểm lại cho toàn bộ cơ sở dữ liệu mỗi khi có một công việc mới xuất hiện.

### Vấn đề của mô hình Real-time Eager Fan-out (Tính toán tức thời toàn bộ)

Trước đây, khi có sự kiện `JOB_PUBLISHED`, nếu kích hoạt quét toàn bộ ứng viên và ghi vào bảng `recommendation_results`:
1. **Bùng nổ phép tính vector (Compute Explosion)**: Nếu nhà tuyển dụng đăng 20 jobs (hoặc import hàng loạt), và hệ thống có 200.000 ứng viên:
   $$\text{Số phép tính vector} = 20 \times 200.000 = 4.000.000 \text{ phép tính khoảng cách 768 chiều}$$
   Điều này khiến CPU của PostgreSQL vọt lên 100%, gây nghẽn toàn bộ các nghiệp vụ đăng nhập, nộp đơn của người dùng khác.
2. **Khuếch đại thao tác ghi (Write Amplification)**: Xóa và chèn lại hàng trăm nghìn dòng dữ liệu vào `recommendation_results` làm phình to Transaction Log (WAL) và gây tranh chấp khóa (row locks).
3. **Lãng phí tài nguyên tính toán (Wasted Compute)**: Khoảng **90–95% ứng viên được tính điểm lúc đó không hề online**. Đến khi họ đăng nhập lại (sau 1 tuần hoặc 1 tháng), các công việc đó có thể đã đóng, hết hạn tuyển dụng, khiến điểm số đã tính trở nên vô nghĩa.

---

## 2. So sánh 3 Mô hình Kiến trúc Gợi ý

| Tiêu chí | Mô hình 1: Pure Real-time Fan-out | Mô hình 2: Pure Offline Batch | Mô hình 3: 3-Tier Hybrid (JobMatch AI) |
|---|---|---|---|
| **Thời điểm tính điểm** | Ngay khi Job đăng tuyển | Định kỳ ban đêm (Cron) | Kết hợp On-Demand và Cron |
| **Data Freshness** | Tức thời (<1s) | Chậm (độ trễ đến 24h) | **Tức thời (<50ms khi user mở app)** |
| **Tải Database** | Cực kỳ nặng, dễ sập DB khi bulk publish | Nhẹ, gom tải vào ban đêm | **Nhẹ, phân tán theo truy cập thực tế** |
| **Phục vụ Email Digest / Push Notification** | Khó gom nhóm dữ liệu | Rất tốt | **Rất tốt (được lưu sẵn trong DB)** |
| **Chi phí tính toán** | Lãng phí 90%+ tính toán cho user offline | Tối ưu | **Tối ưu 100%, chỉ tính cho Active Users** |

---

## 3. Kiến trúc 3 Tầng Chi tiết (3-Tier Hybrid Architecture)

Hệ thống được tổ chức thành 3 tầng vận hành độc lập nhưng bổ trợ chặt chẽ:

```mermaid
flowchart TD
    subgraph Tier 1: Real-time Ingestion [Tầng 1: Real-time Event Ingestion]
        J[Recruiter publishes Job] -->|Kafka: jobmatch.job-events| K[AIOKafka Consumer]
        K --> S1[Stage 1: Gemini JDExtractor]
        S1 --> S2[Stage 2: Section Embeddings]
        S2 -->|Insert/Upsert| JE[(job_embeddings pgvector)]
    end

    subgraph Tier 2: On-Demand Retrieval [Tầng 2: User On-Demand Query]
        C[Candidate opens Recommendations Feed] -->|HTTP GET /internal/matching/recommendations| MR[matching_router.py]
        MR --> Q1{Có trong recommendation_results?}
        Q1 -->|Có| R1[Trả về kết quả Cached tức thời < 5ms]
        Q1 -->|Chưa có / Hết hạn| Q2[Query pgvector HNSW Index]
        JE -.-> Q2
        CE[(candidate_embeddings)] -.-> Q2
        Q2 --> R2[Trả về kết quả tươi mới < 50ms]
    end

    subgraph Tier 3: Offline Batch Cron [Tầng 3: Scheduled Batch Job]
        CRON[Cron Job / Spring Scheduler 2:00 AM] --> BS[recommendation_batch_service.py]
        BS --> AF[Lọc Candidate Active trong 30 ngày]
        AF --> VS[Batch Vector Search HNSW top 50 jobs]
        VS -->|Upsert match_type='BATCH_CRON'| RR[(recommendation_results)]
        RR --> EMAIL[8:00 AM: Gửi Daily Job Alert Email / Push Noti]
    end
```

---

### Tầng 1: Real-time Event Ingestion (Kafka Consumer)
* **Kích hoạt**: Bất đồng bộ qua sự kiện Kafka `JOB_PUBLISHED` hoặc `JOB_UPDATED`.
* **Trách nhiệm**:
  1. **Stage 1 (JD Extraction)**: Gọi Gemini LLM (`gemini-3.5-flash-lite`) bóc tách văn bản JD thành cấu trúc chuẩn: role summary, responsibilities, required skills, preferred skills, min experience.
  2. **Stage 2 (Vector Embedding)**: Dùng `gemini-embedding-001` sinh vector 768 chiều cho từng section (`title`, `summary`, `responsibilities`, `requirements`, `preferred`, `full`), lưu vào bảng `job_embeddings`.
  3. **Stage 3 (Fan-out Write)**: **BỎ QUA (Skipped)** ở chế độ mặc định (`settings.enable_realtime_reco_refresh = False`).
* **Thời gian xử lý**: < 1.0 giây / job. Không gây block hay khóa bảng.
* **Kết quả**: Ngay khi Stage 2 hoàn tất, Job đã sẵn sàng trong index HNSW để mọi ứng viên có thể tìm thấy ở Tầng 2.

---

### Tầng 2: On-Demand Retrieval (Truy vấn tức thời khi người dùng tương tác)
* **Kích hoạt**: Khi ứng viên mở màn hình "Việc làm phù hợp" trên Web/App (gọi qua `GET /internal/matching/recommendations?candidate_id=...`).
* **Chiến lược Read-Through**:
  1. **Ưu tiên 1 (Precomputed Cache)**: Kiểm tra bảng `recommendation_results`. Nếu ứng viên đã có điểm được tính từ đợt Batch Cron gần nhất → trả về ngay lập tức (< 5ms).
  2. **Ưu tiên 2 (Live HNSW Vector Search)**: Nếu chưa có trong bảng (ứng viên mới, hoặc vừa cập nhật CV):
     ```sql
     SELECT j.*, (1 - (je.embedding <=> ce.embedding)) as score
     FROM candidate_embeddings ce
     CROSS JOIN job_embeddings je
     JOIN jobs j ON je.job_id = j.id
     WHERE ce.candidate_id = :candidate_id
       AND ce.section = 'full'
       AND je.section = 'full'
       AND j.is_active = true
       AND j.job_status = 'PUBLISHED'
     ORDER BY ce.embedding <=> je.embedding ASC
     LIMIT :limit;
     ```
     Nhờ index HNSW (`vector_cosine_ops`), câu query hoàn thành trong **10–35ms**.
  3. **Ưu tiên 3 (Cold-start Fallback)**: Nếu ứng viên chưa upload CV (chưa có embedding), trả về danh sách công việc mới nhất đang tuyển để không bị trống trang.

---

### Tầng 3: Offline Batch Cron (Tính toán nền định kỳ)
* **Kích hoạt**: Chạy vào khung giờ thấp điểm (ví dụ **2:00 AM hàng ngày** hoặc định kỳ mỗi 4–6 tiếng).
* **Mục đích nghiệp vụ**:
  - Chuẩn bị sẵn dữ liệu top 20–50 việc làm phù hợp nhất cho từng ứng viên.
  - Phục vụ dịch vụ gửi email **"Daily Job Alert"** hoặc thông báo đẩy trên mobile vào lúc **8:00 AM**.
  - Giúp lượt truy cập đầu tiên trong ngày của ứng viên đạt tốc độ tối đa (load ngay từ bảng cache).
* **Chiến lược lọc Active Candidates (Tránh lãng phí)**:
  - Chỉ quét những ứng viên có hoạt động (`updated_at` trong `candidate_profiles` hoặc `users`) trong vòng **30 ngày gần nhất** (`days_active = 30`).
  - Toàn bộ tài khoản không hoạt động > 30 ngày sẽ bị bỏ qua, tiết kiệm đến **80% tài nguyên CPU/RAM**.
* **Bảo vệ Database qua Chunking**:
  - Xử lý và commit theo từng nhóm **200 ứng viên** (`batch_size = 200`), tránh transaction kéo dài làm lock table.

---

## 4. Thiết Kế Bảng `recommendation_results`

Bảng `recommendation_results` đóng vai trò là **Materialized Cache Table** phục vụ đọc nhanh:

| Tên cột | Kiểu dữ liệu | Ý nghĩa |
|---|---|---|
| `id` | `UUID` | Khóa chính (Primary Key). |
| `candidate_id` | `UUID` | ID ứng viên (Foreign Key tới `candidate_profiles`). |
| `job_id` | `UUID` | ID công việc được gợi ý (Foreign Key tới `jobs`). |
| `score` | `NUMERIC(5,4)` | Điểm tương đồng cosine (từ 0.0000 đến 1.0000). |
| `match_type` | `VARCHAR(50)` | Phân loại nguồn gốc: `FAST_MATCH` hoặc `BATCH_CRON`. |
| `created_at` | `TIMESTAMPTZ` | Thời điểm tính toán. Dùng để kiểm tra độ trễ (TTL). |

**Ràng buộc duy nhất (Unique Constraint)**: `(candidate_id, job_id)` đảm bảo mỗi cặp ứng viên - việc làm chỉ có 1 dòng ghi điểm duy nhất, cho phép cập nhật idempotent.

---

## 5. Hướng Dẫn Vận Hành & Kích Hoạt Batch Cron

### Cách 1: Chạy trực tiếp qua CLI Script (Phù hợp Crontab Linux / Kubernetes CronJob)

```bash
cd ai-service

# Chạy với tham số mặc định (30 ngày active, top 50 jobs, commit mỗi 200 candidates)
python scripts/run_recommendation_batch.py

# Hoặc tùy biến tham số
python scripts/run_recommendation_batch.py --days-active 14 --top-k 30 --batch-size 100
```

Cấu hình Cron trên server (ví dụ chạy lúc 2:00 sáng mỗi ngày):
```crontab
0 2 * * * cd /app/ai-service && /app/ai-service/.venv/bin/python scripts/run_recommendation_batch.py >> /var/log/jobmatch_batch_reco.log 2>&1
```

---

### Cách 2: Gọi qua Internal REST API (Phù hợp Spring Boot `@Scheduled`)

Java Backend hoặc API Gateway có thể kích hoạt batch job thông qua endpoint nội bộ:

* **Endpoint**: `POST /internal/matching/batch-refresh`
* **Headers**: `X-Internal-Key: <ai_internal_key>`
* **Body** (Tùy chọn):
  ```json
  {
    "days_active": 30,
    "top_k": 50,
    "batch_size": 200
  }
  ```
* **Response**:
  ```json
  {
    "status": "completed",
    "candidates_scanned": 1250,
    "recommendations_upserted": 62500,
    "duration_seconds": 18.42
  }
  ```

---

## 6. Cấu Hình Hệ Thống (`app/core/config.py`)

Các tham số có thể điều chỉnh qua biến môi trường trong file `.env`:

```env
# Bật/tắt quét real-time fan-out trong Kafka Consumer (Mặc định: False)
ENABLE_REALTIME_RECO_REFRESH=False

# Số ngày active để quét batch (Mặc định: 30)
BATCH_RECO_DAYS_ACTIVE=30

# Số lượng công việc lưu cho mỗi ứng viên trong đợt batch (Mặc định: 50)
BATCH_RECO_TOP_K=50

# Số ứng viên xử lý mỗi lần commit transaction (Mặc định: 200)
BATCH_RECO_CANDIDATE_BATCH_SIZE=200
```

---

## 7. Tổng Kết

| Đặc điểm | Trước đây (Eager Fan-out) | Hiện tại (3-Tier Hybrid) |
|---|---|---|
| **Thời gian xử lý Kafka Event** | 2–10 giây (tùy số lượng ứng viên) | **~0.3–0.8 giây (cố định, độc lập số lượng user)** |
| **Tải Database khi Recruiter đăng Job** | Rất cao (Spike CPU & Write locks) | **Bình thường (chỉ ghi 1 job vào `job_embeddings`)** |
| **Độ trễ thấy Job mới của Ứng viên** | Ngay lập tức | **Ngay lập tức (<50ms qua HNSW query)** |
| **Tính sẵn sàng cho Email Alert 8:00 AM** | Dữ liệu rải rác | **Chuẩn bị sẵn 100% qua Batch Cron 2:00 AM** |
| **Khả năng mở rộng (Scalability)** | Kém khi đạt >50.000 users | **Mở rộng dễ dàng lên 1.000.000+ users** |
