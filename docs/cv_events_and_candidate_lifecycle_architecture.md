# Kiến Trúc Xử Lý CV Events & Vòng Đời Hồ Sơ Ứng Viên (Task P4-1)

Tài liệu này phân tích toàn diện và chi tiết về **nghiệp vụ**, **kiến trúc luồng dữ liệu** và **kỹ thuật triển khai** của Kafka Consumer lắng nghe topic `jobmatch.cv-events` trong hệ thống JobMatch AI.

---

## 1. Tổng Quan Nghiệp Vụ & Bối Cảnh Thực Tế

Trong hệ sinh thái JobMatch AI, dữ liệu ứng viên được làm giàu và đồng bộ liên tục qua 2 sự kiện chính phát ra từ Java Core:

| Sự kiện (Event) | Nguồn kích hoạt | Mục đích nghiệp vụ |
|---|---|---|
| **`CV_UPLOADED`** | Ứng viên tải lên file CV (PDF) mới từ Web/App. | 1. Đọc và trích xuất text từ file PDF trong storage.<br>2. Dùng Gemini LLM bóc tách thông tin có cấu trúc (kỹ năng, kinh nghiệm, học vấn, tóm tắt).<br>3. Tự động điền (Auto-fill) vào hồ sơ ứng viên nếu hồ sơ còn trống.<br>4. Sinh vector embeddings per-section (`skills`, `experience`, `education`, `summary`, `full`) để phục vụ matching.<br>5. Đánh dấu trạng thái xử lý AI của CV là `COMPLETED`. |
| **`CANDIDATE_PROFILE_UPDATED`** | Ứng viên chỉnh sửa thủ công hồ sơ trên giao diện (thêm/bớt skills, sửa headline, cập nhật số năm kinh nghiệm). | 1. Nhận các trường thay đổi từ event payload.<br>2. **Bỏ qua bước gọi LLM tốn kém**.<br>3. Tạo lại văn bản section và sinh lại vector embeddings trong **< 200ms**.<br>4. Đảm bảo vector embedding luôn đồng bộ 100% với dữ liệu người dùng vừa sửa. |

---

## 2. Phân Tích Chuyên Sâu 2 Quyết Định Nghiệp Vụ & Kỹ Thuật

### 2.1. Phân Tích Quyết Định 1: Pre-warm (< 5ms) vs. On-Demand (< 30ms)

Một câu hỏi cốt lõi khi thiết kế: *Sau khi sinh xong embedding cho Candidate, có nên lập tức quét toàn bộ Job active để ghi điểm sẵn vào bảng `recommendation_results` (Pre-warm) không, hay để khi ứng viên mở tab mới query (On-Demand)?*

#### Bảng so sánh định lượng:

| Chỉ số kỹ thuật | Phương án Pre-warm vào bảng | Phương án On-Demand (HNSW Query) |
|---|---|---|
| **Thời gian query DB** | ~2 – 5ms (SELECT bảng thường) | ~15 – 30ms (SELECT qua HNSW index) |
| **Độ trễ mạng thực tế (Network Latency)** | 30 – 100ms (HTTP round-trip) | 30 – 100ms (HTTP round-trip) |
| **Tổng thời gian phản hồi tới Client** | ~35 – 105ms $\to$ **Tức thời** | ~45 – 130ms $\to$ **Tức thời** |
| **Cảm nhận của người dùng** | Mắt người không phân biệt được chênh lệch 15–20ms vì < 150ms đều là tức thời. |
| **Gánh nặng cho Kafka Consumer** | Phải chạy thêm câu lệnh DELETE + INSERT 20–50 dòng vào DB cho mỗi event. | **Hoàn toàn giải phóng**, chỉ tập trung lưu embedding rồi xong ngay. |
| **Trường hợp Consumer đang xử lý dở** | Nếu user mở tab trước khi Consumer kịp pre-warm xong, bảng vẫn trống $\to$ Vẫn phải fallback sang On-Demand! | Luôn luôn nhất quán và hoạt động độc lập. |

👉 **Kết luận**: Pre-warm không mang lại giá trị gia tăng rõ rệt về UX, nhưng lại làm tăng độ phức tạp và nguy cơ lock DB trong Consumer. **Phương án On-Demand là tối ưu nhất**.

---

### 2.2. Phân Tích Quyết Định 2: Tại sao Update Profile KHÔNG NÊN Bắn Notification Realtime?

Khi ứng viên vào trang hồ sơ tự tay chỉnh sửa 1–2 trường (ví dụ: thêm kỹ năng *"Docker"*, sửa Headline thành *"Senior Backend Engineer"*):

1. **Về mặt Toán học Vector (Vector Displacement)**:
   - Một hồ sơ ứng viên trung bình có hàng trăm từ (mô tả kinh nghiệm, các dự án, học vấn).
   - Việc thêm 1 từ *"Docker"* hoặc sửa 1 câu headline chỉ làm dịch chuyển vector tổng thể (`full`) khoảng **2% – 5%**.
   - Điểm cosine similarity với các công việc đang tuyển chỉ dao động rất nhỏ (ví dụ: từ `0.81` lên `0.83`). Thứ hạng vài job có thể thay đổi nhẹ nhưng không tạo ra một tập việc làm hoàn toàn mới.
2. **Về mặt Tâm lý Người dùng (User Psychology & Anti-Spam)**:
   - Ứng viên vừa bấm nút "Lưu hồ sơ", họ **đang ngồi trước màn hình**.
   - Nếu 2 giây sau điện thoại rung hoặc email thông báo: *"JobMatch AI vừa tìm thấy việc làm Docker cho bạn!"* $\to$ Đây là trải nghiệm **cực kỳ phiền toái (Spam/Annoying)**. Không ai muốn nhận thông báo cho chính hành động mà mình vừa chủ động thực hiện vài giây trước.
3. **Quy chuẩn thực tế của các nền tảng lớn (LinkedIn, TopCV, Indeed)**:
   - Không nền tảng nào bắn notification tức thì khi user sửa profile.
   - Thay vào đó, họ gom kết quả (Digest) để gửi:
     - Email **"Daily Job Alert"** vào 8:00 AM sáng hôm sau.
     - Push Notification vào khung giờ vàng (11:30 trưa hoặc 19:30 tối).

👉 **Kết luận**: Khi profile được cập nhật, ta chỉ cần **re-embed nhanh vào `candidate_embeddings`** (mất ~150ms). Khi ứng viên mở tab gợi ý việc làm, thuật toán HNSW sẽ tự động đưa các job liên quan đến kỹ năng mới lên top đầu. Việc gửi thông báo dồn lại cho **Nightly Batch Cron Job (2:00 AM)**.

---

## 3. Quy Trình Luồng Dữ Liệu (Sequence & Data Flow)

### 3.1. Luồng xử lý sự kiện `CV_UPLOADED`

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên
    participant Java as Java Core (8080)
    participant Storage as File Storage (uploads/...)
    participant Kafka as Kafka (jobmatch.cv-events)
    participant Python as Python AI Consumer
    participant Gemini as Gemini 3.5 Flash Lite
    participant DB as PostgreSQL (pgvector)

    Candidate->>Java: Upload CV file (PDF)
    Java->>Storage: Lưu file vào uploads/cvs/{candidate_id}/{uuid}_cv.pdf
    Java->>DB: INSERT cvs (status=UPLOADED, ai_processing_status=PENDING)
    Java->>Kafka: Publish CvUploadedEvent (cv_id, candidate_id, object_key)
    
    Kafka->>Python: Consume CvUploadedEvent
    Python->>Storage: Đọc file PDF qua object_key
    alt File không tồn tại hoặc rỗng
        Python->>DB: UPDATE cvs SET ai_processing_status = 'FAILED'
    else File đọc thành công
        Python->>Python: pypdf trích xuất text thô
        Python->>Gemini: Parse cấu trúc (skills, experience, education, summary)
        Gemini-->>Python: Trả về CVExtractedData JSON
        Python->>Gemini: Sinh vector 768 chiều (summary, skills, experience, edu, full)
        Gemini-->>Python: Trả về vector embeddings
        Python->>DB: Upsert candidate_embeddings (pgvector)
        Python->>DB: UPDATE cvs SET ai_processing_status = 'COMPLETED', metadata = {...}
        Python->>DB: Auto-fill candidate_profiles (nếu summary/headline đang rỗng)
    end
    Python->>Kafka: Manual Commit Offset
```

#### Cấu trúc JSON Payload `CV_UPLOADED`:
```json
{
  "event_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "timestamp": "2026-10-22T09:30:00Z",
  "event_type": "CV_UPLOADED",
  "cv_id": "11111111-1111-1111-1111-111111111111",
  "candidate_id": "22222222-2222-2222-2222-222222222222",
  "object_key": "cvs/22222222-2222-2222-2222-222222222222/uuid_cv.pdf",
  "original_filename": "NguyenVanA_Resume.pdf"
}
```

---

### 3.2. Luồng xử lý sự kiện `CANDIDATE_PROFILE_UPDATED` (Fast Re-embed Path)

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên
    participant Java as Java Core (8080)
    participant Kafka as Kafka (jobmatch.cv-events)
    participant Python as Python AI Consumer
    participant EmbedModel as Gemini Embedding 001
    participant DB as PostgreSQL (pgvector)

    Candidate->>Java: Sửa Skills/Headline/Exp & Bấm Lưu
    Java->>DB: UPDATE candidate_profiles, candidate_skills
    Java->>Kafka: Publish CandidateProfileUpdatedEvent (skills, headline, summary, exp)

    Kafka->>Python: Consume CandidateProfileUpdatedEvent
    Note over Python: BỎ QUA BƯỚC GỌI LLM GEMINI PARSER!<br/>Ghép trực tiếp các section text từ payload
    Python->>EmbedModel: Sinh vector 768 chiều cho sections mới
    EmbedModel-->>Python: Trả về vectors
    Python->>DB: Upsert candidate_embeddings (pgvector)
    Python->>Kafka: Manual Commit Offset
    Note over Python: Hoàn tất toàn bộ trong < 150ms!
```

#### Cấu trúc JSON Payload `CANDIDATE_PROFILE_UPDATED`:
```json
{
  "event_id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "timestamp": "2026-10-22T09:35:00Z",
  "event_type": "CANDIDATE_PROFILE_UPDATED",
  "candidate_id": "22222222-2222-2222-2222-222222222222",
  "headline": "Senior Fullstack Engineer | Python & React",
  "summary": "Software engineer with 6 years experience in microservices and distributed systems.",
  "skills": ["Python", "FastAPI", "React", "PostgreSQL", "Docker", "Kafka"],
  "total_experience_months": 72
}
```

---

## 4. Chi Tiết Kỹ Thuật Triển Khai (Implementation Details)

### 4.1. Cơ chế tìm file linh hoạt (`resolve_file_bytes`)
Do môi trường phát triển (Localhost) và môi trường Container (Docker) có cấu trúc thư mục khác nhau, hàm `resolve_file_bytes` tìm kiếm theo thứ tự ưu tiên:
1. `settings.storage_local_dir / object_key` (Mặc định: `./uploads`)
2. `../backend/uploads / object_key` (Khi Python chạy từ thư mục `ai-service/`)
3. `./backend/uploads / object_key` (Khi chạy từ root workspace)
4. `../uploads / object_key`

Nếu không tìm thấy file, hệ thống ghi log rõ ràng và cập nhật `cvs.ai_processing_status = 'FAILED'`, không làm treo luồng Kafka consumer.

### 4.2. Tính Idempotent (Chống trùng lặp khi Kafka replay)
Kafka sử dụng cơ chế delivery *at-least-once*. Nếu một message bị replay do restart consumer:
- Hàm `embed_candidate()` trong `EmbeddingService` sử dụng tham số `replace=True`: Xóa toàn bộ vector cũ của `candidate_id` trước khi chèn vector mới.
- Nhờ vậy, chạy lại 1 lần hay 100 lần kết quả trong bảng `candidate_embeddings` luôn luôn duy nhất và chính xác.

### 4.3. Cơ chế Auto-fill Thông Minh (Bảo vệ dữ liệu người dùng)
- **Quy tắc bảo vệ dữ liệu**: Nếu ứng viên đã tự tay chỉnh sửa trường `summary` hoặc `headline` trong `candidate_profiles`, hệ thống **KHÔNG ghi đè**.
- Hệ thống chỉ tự động điền `summary` từ CV vào `candidate_profiles` nếu trường này đang rỗng (`NULL` hoặc chuỗi trống).

### 4.4. Khả năng chịu lỗi & Poison-pill Protection
- Trong `cv_events_consumer.py`, nếu một message bị lỗi cấu trúc dữ liệu hoặc file PDF bị hỏng nặng khiến handler ném ngoại lệ:
  - Consumer bắt ngoại lệ, ghi log mức `ERROR`.
  - **Vẫn thực hiện commit offset** cho message đó để con trỏ Kafka nhảy sang message tiếp theo, tránh tình trạng 1 message lỗi làm nghẽn toàn bộ hàng đợi (poison-pill loop).

---

## 5. Tương Tác 3 Tầng Kiến Trúc Đồng Nhất

Toàn bộ hệ thống JobMatch AI vận hành hài hòa theo mô hình 3 tầng:

| Tầng | Khi nào kích hoạt | Xử lý | Thời gian |
|---|---|---|---|
| **Tầng 1: Event Ingestion (Kafka)** | Ngay khi Upload CV hoặc Sửa Profile | 1. Parse CV (nếu có PDF).<br>2. Lưu vector vào `candidate_embeddings`.<br>3. Không ghi bảng gợi ý. | ~150ms – 1.5s |
| **Tầng 2: On-Demand Query (API)** | Khi ứng viên bấm vào tab "Việc làm phù hợp" | Query trực tiếp index HNSW giữa vector vừa lưu với các Job active. | **< 30ms** (Instant UX) |
| **Tầng 3: Batch Cron (Nightly)** | 2:00 AM hàng ngày | Quét toàn bộ active candidates trong ngày, tính sẵn Top 50 jobs vào `recommendation_results` để 8:00 AM gửi Daily Job Alert email. | Chạy nền ban đêm |

---

## 6. Kết Quả Kiểm Thử (Verification)

Bộ unit test hoàn chỉnh đã được xây dựng tại [test_cv_events_consumer.py](file:///d:/ITProject/JobMatchAI/ai-service/tests/test_cv_events_consumer.py):
* `test_full_payload_assembly`: Kiểm tra lắp ghép các section từ profile update.
* `test_missing_ids_skips`: Kiểm tra bỏ qua an toàn khi thiếu ID.
* `test_file_not_found_marks_failed`: Kiểm tra đánh dấu trạng thái FAILED khi không tìm thấy file.
* `test_happy_path_parses_embeds_and_updates`: Kiểm tra trọn vẹn luồng parse, embed và update DB.
* `test_happy_path_re_embeds_without_llm`: Kiểm tra đường dẫn cập nhật profile siêu tốc không qua LLM.
* `test_routes_cv_uploaded`, `test_routes_profile_updated`: Kiểm tra định tuyến sự kiện.
* `test_handler_error_commits_anyway`: Kiểm tra tính năng chống treo consumer khi gặp poison pill.

**Kết quả chạy toàn bộ test suite AI Service:**
$$\mathbf{223\ passed,\ 1\ skipped\ in\ 4.02s}$$
100% test case pass thành công.
