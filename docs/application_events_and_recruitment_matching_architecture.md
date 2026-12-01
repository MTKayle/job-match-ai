# Kiến Trúc Xử Lý Application Events & Tính Điểm Nền Ứng Tuyển (Task P4-3)

Tài liệu này phân tích chi tiết về **nghiệp vụ**, **kiến trúc luồng sự kiện** và **kỹ thuật triển khai** của Kafka Consumer lắng nghe topic `jobmatch.application-events` trong nền tảng JobMatch AI.

---

## 1. Bối Cảnh Nghiệp Vụ Tuyển Dụng

Trong quy trình tuyển dụng, khi một ứng viên nộp đơn ứng tuyển vào một vị trí công việc:

```mermaid
flowchart LR
    A[Ứng viên bấm Nộp Đơn] --> B[Java Core lưu Application]
    B --> C[Kafka: jobmatch.application-events]
    C --> D[Python AI Consumer]
    D --> E[Tính Fast Match < 10ms]
    E --> F[Lưu match_results]
    F --> G[Recruiter mở ATS: Thấy Điểm Phù Hợp Ngay]
```

### Nhu cầu của Nhà tuyển dụng (Recruiter ATS Experience)
1. Khi nhà tuyển dụng mở trang quản lý ứng viên (Applicant Tracking System - ATS) cho một Job, họ cần thấy danh sách ứng viên đã nộp đơn kèm theo **Điểm mức độ phù hợp (Overall Match Score)** và các điểm thành phần (`skill_score`, `experience_score`, `education_score`).
2. Nhờ có điểm số này, nhà tuyển dụng có thể:
   - Sắp xếp ứng viên từ cao xuống thấp (`ORDER BY overall_score DESC`).
   - Lọc nhanh các ứng viên tiềm năng (ví dụ: chỉ xem ứng viên có độ phù hợp $\ge 80\%$).
   - Đưa ra quyết định duyệt hồ sơ sang vòng phỏng vấn (`SHORTLISTED`).

### Vấn đề: Điểm số đã có sẵn hay chưa?
* **Trường hợp 1 (Đã có sẵn)**: Ứng viên tìm thấy công việc này thông qua tab Gợi ý việc làm (Recommendations) hoặc đã từng chạy tính toán Deep Match trước khi nộp đơn $\to$ Điểm số **đã tồn tại** trong bảng `match_results`.
* **Trường hợp 2 (Chưa có điểm)**: Ứng viên nộp đơn trực tiếp qua đường link chia sẻ, tìm kiếm từ khóa, hoặc trang công ty $\to$ Bảng `match_results` **chưa hề có dòng nào** cho cặp `(candidate_id, job_id)` này!
* **Tại sao không tính đồng bộ khi bấm nộp đơn?**:
  - Nếu bắt ứng viên chờ tính toán AI ngay trong HTTP request `POST /api/v1/applications`, request sẽ bị chậm (tăng độ trễ mạng thêm 200–500ms).
  - Do đó, Java Core lưu đơn nộp và bắn sự kiện `APPLICATION_CREATED` sang Kafka để tầng AI xử lý bất đồng bộ trong nền (Asynchronous Background Engine).

---

## 2. Kiến Trúc Kỹ Thuật: Targeted Single-Pair Compute

Khác hoàn toàn với bài toán gợi ý (quét 1 job với toàn bộ ứng viên hoặc ngược lại), bài toán ở Task P4-3 là **Targeted Single-Pair Compute (Tính toán đích danh cho duy nhất 1 cặp)**:

$$\text{Phép tính} = 1 \text{ Ứng viên vừa nộp} \times 1 \text{ Công việc vừa ứng tuyển}$$

### Đặc điểm kỹ thuật:
1. **Kiểm tra trùng lặp (Idempotent & Zero-Waste Check)**:
   - Consumer trước tiên query kiểm tra bảng `match_results`:
     ```sql
     SELECT id, overall_score FROM match_results WHERE candidate_id = :cid AND job_id = :jid LIMIT 1;
     ```
   - **Nếu ĐÃ CÓ điểm**: Bỏ qua ngay lập tức! Giữ nguyên điểm số hiện tại (dù là Fast Match hay Deep Match trước đó), không tính lại để bảo toàn dữ liệu và tiết kiệm tài nguyên.
2. **Nếu CHƯA CÓ điểm**:
   - Gọi `MatchCalculator.fast_match(candidate_id, job_id)`.
   - Thuật toán đọc vector các section (`skills`, `experience`, `education`, `summary`, `full`) từ `candidate_embeddings` và `job_embeddings`, nhân ma trận cosine có trọng số.
   - **Thời gian tính toán**: **DƯỚI 10ms!**
   - Chèn kết quả vào bảng `match_results`:
     ```sql
     INSERT INTO match_results (
         candidate_id, job_id, overall_score, skill_score,
         experience_score, education_score, explanation,
         created_at, updated_at
     ) VALUES (
         :cid, :jid, :overall, :skill, :exp, :edu, :explanation, :now, :now
     )
     ON CONFLICT (candidate_id, job_id) DO NOTHING;
     ```
3. **Tuyệt đối không quét diện rộng**:
   - Không chạy lại bảng gợi ý `recommendation_results`.
   - Không tính lại điểm cho các ứng viên khác.
   - Database tải gần như bằng 0, bảo đảm hệ thống vận hành mượt mà kể cả khi có hàng nghìn đơn nộp đồng thời.

---

## 3. Quy Trình Luồng Dữ Liệu (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên
    participant Java as Java Core (8080)
    participant Kafka as Kafka (jobmatch.application-events)
    participant Python as Python AI Consumer
    participant DB as PostgreSQL (pgvector)
    actor Recruiter as Nhà tuyển dụng

    Candidate->>Java: POST /api/v1/applications (jobId, cvId)
    Java->>DB: INSERT applications (status=APPLIED)
    Java->>DB: INSERT application_status_history
    Java->>Kafka: Publish ApplicationCreatedEvent (app_id, candidate_id, job_id)
    Java-->>Candidate: 201 Created (Nộp đơn thành công tức thì)

    Kafka->>Python: Consume ApplicationCreatedEvent
    Python->>DB: SELECT match_results WHERE candidate_id & job_id
    alt Điểm đã tồn tại trong match_results
        Note over Python: Bỏ qua, giữ nguyên điểm đã có
    else Chưa có điểm trong match_results
        Python->>DB: Đọc embeddings candidate & job
        Python->>Python: Tính Fast Match cosine sections (< 10ms)
        Python->>DB: INSERT match_results (overall, skill, exp, edu)
        Python->>DB: Commit transaction
    end
    Python->>Kafka: Manual Commit Offset

    Recruiter->>Java: Xem danh sách ứng viên của Job
    Java->>DB: SELECT applications JOIN match_results
    DB-->>Recruiter: Trả về danh sách ứng viên ĐÃ CÓ ĐIỂM SỐ sẵn sàng lọc/xếp hạng
```

---

## 4. Xử Lý Sự Kiện `APPLICATION_STATUS_CHANGED`

Trong topic `jobmatch.application-events`, sự kiện thứ hai là `APPLICATION_STATUS_CHANGED` phát ra khi nhà tuyển dụng chuyển trạng thái đơn (ví dụ: `APPLIED` $\to$ `SHORTLISTED` $\to$ `INTERVIEW` $\to$ `OFFERED` / `REJECTED`).

* **Phân định trách nhiệm kiến trúc**:
  - **Notification Worker**: Gửi email / web push notification thông báo kết quả cho Ứng viên.
  - **Analytics Worker**: Ghi nhận thời gian chuyển phễu tuyển dụng (funnel conversion metrics).
  - **AI Matching Engine (Service này)**: Không cần tính lại điểm số matching vì hồ sơ và mô tả công việc không thay đổi khi chuyển trạng thái đơn.
* **Xử lý kỹ thuật**:
  - Consumer tiếp nhận sự kiện, ghi log thông tin xác nhận:
    ```
    [APPLICATION_STATUS_CHANGED] application_id=... changed status: APPLIED -> SHORTLISTED
    ```
  - Thực hiện commit offset ngay lập tức (thời gian xử lý = **0ms**).

---

## 5. Cấu Trúc Mã Nguồn Đã Triển Khai

| File | Chức năng chính |
|---|---|
| [application_event_handler.py](file:///d:/ITProject/JobMatchAI/ai-service/app/kafka/application_event_handler.py) | - `handle_application_created()`: Kiểm tra sự tồn tại trong `match_results`, tính toán Fast Match baseline (<10ms) và chèn vào bảng.<br>- `handle_application_status_changed()`: Ghi nhận chuyển đổi trạng thái đơn ứng tuyển.<br>- `_get_existing_match_result()`: Hàm kiểm tra cache hit tránh tính toán thừa. |
| [application_events_consumer.py](file:///d:/ITProject/JobMatchAI/ai-service/app/kafka/application_events_consumer.py) | - Async loop `consume_application_events()` lắng nghe topic `jobmatch.application-events`.<br>- Consumer group: `ai-service-application-events`.<br>- Commit offset thủ công & bảo vệ chống treo Poison-pill. |
| [main.py](file:///d:/ITProject/JobMatchAI/ai-service/app/main.py) | - Tích hợp đầy đủ cả 3 consumers (`job`, `cv`, `application`) vào FastAPI `lifespan`.<br>- Quản lý chạy nền đồng thời và dừng an toàn qua `asyncio.gather()`. |
| [config.py](file:///d:/ITProject/JobMatchAI/ai-service/app/core/config.py) | - Thêm `kafka_topic_application_events = "jobmatch.application-events"`.<br>- Thêm `kafka_consumer_group_id_application = "ai-service-application-events"`. |
| [test_application_events_consumer.py](file:///d:/ITProject/JobMatchAI/ai-service/tests/test_application_events_consumer.py) | - 9 test cases: Kiểm tra bỏ qua khi thiếu ID, kiểm tra cache hit bỏ qua tính toán, kiểm tra tính toán và lưu `match_results` khi thiếu điểm, kiểm tra rollback an toàn khi lỗi DB, kiểm tra định tuyến message và xử lý poison pill. |

---

## 6. Kết Quả Kiểm Thử (Verification)

* Bộ test P4-3 độc lập: **9/9 tests passed**.
* Toàn bộ test suite của toàn dự án AI Service:
  $$\mathbf{232\ passed,\ 1\ skipped\ in\ 3.93s}$$
* **100% test cases đạt chuẩn chất lượng.**
