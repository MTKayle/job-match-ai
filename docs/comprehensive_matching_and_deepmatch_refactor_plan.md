# KẾ HOẠCH TÁI CẤU TRÚC TOÀN DIỆN (REFACTOR PLAN)
## Tách biệt Profile vs CV, Application Lifecycle, Deduplication & Dual Deep Match Engine

---

## 1. TỔNG QUAN & MỤC TIÊU CỐT LÕI

Hệ thống hiện tại đang gặp 5 điểm nghẽn lớn:
1. **Gộp chung Profile và CV vào 1 bộ vector duy nhất**: Ứng viên upload CV mới sẽ ghi đè toàn bộ vector của Profile, làm sai lệch Recommendation và không hỗ trợ Multi-CV.
2. **Thiếu Application Snapshot**: Đơn nộp phụ thuộc vào điểm của `(candidate_id, job_id)` chung, không snapshot theo bản CV thực tế nộp và không có cơ chế khóa sửa đổi (Status-based Locking).
3. **Mâu thuẫn nghiệp vụ Deep Match & Chi phí LLM**: Dùng chung 1 bảng `match_results` khiến NTD dùng miễn phí kết quả do ứng viên trả tiền, lộ điểm yếu của ứng viên, và chưa có cơ chế cắt giảm token/chống lãng phí LLM.
4. **Xung đột Auto-fill Profile**: Chưa có quy tắc phân định giữa lần upload CV đầu tiên (onboarding) và các lần sau (có nguy cơ ghi đè profile thủ công của người dùng).
5. **Lãng phí điện toán do upload CV trùng lặp**: Chưa có cơ chế nhận diện file CV giống nhau (Content Hashing SHA-256), dẫn đến việc gọi lại Gemini LLM và Embedding API nhiều lần vô ích cho cùng 1 file.

### Mục tiêu sau khi refactor:
- **Tách biệt 100% dữ liệu Profile và CV**: Profile dùng cho Recommendation & Lướt tìm việc; CV dùng cho từng Đơn nộp cụ thể.
- **Quy tắc Auto-fill an toàn**: Chỉ auto-fill ở lần tải CV đầu tiên (giúp hoàn thiện hồ sơ); từ lần thứ 2 trở đi không tự động ghi đè, bảo vệ Profile chỉnh sửa thủ công.
- **Chống trùng lặp thông minh (Content Hashing / SHA-256)**: Nhận diện file CV trùng lặp trong < 2ms, tái sử dụng vector có sẵn, giảm 100% chi phí AI cho các file upload lại.
- **Bảo toàn tính toàn vẹn dữ liệu đơn nộp (Application Integrity)**: Điểm nộp gắn chặt với CV được chọn, snapshot cố định, khóa chỉnh sửa khi NTD đã duyệt/phỏng vấn.
- **Phân tách 2 luồng Deep Match độc lập (B2C Career Coach vs B2B Recruiter Vetting)**:
  - Bảo mật tuyệt đối (Zero Data Leakage giữa Ứng viên và NTD).
  - Thu phí / Trừ quota độc lập ở cả 2 đầu.
  - Tối ưu hóa chi phí LLM (giảm 70% input token qua Fast Match Hint) và chịu tải cao qua Content Caching.

---

## 2. LỘ TRÌNH TRIỂN KHAI THEO TỪNG GIAI ĐOẠN (PHASED ROADMAP)

```mermaid
graph TD
    P1["Phase 1: Database Schema & Migration<br/>(Tách Vector, Bổ sung File Hash, Snapshot Tables)"] --> P2["Phase 2: Ingestion & Deduplication Pipeline<br/>(Băm SHA-256, Auto-fill Lần 1, Tách Embeddings)"]
    P2 --> P3["Phase 3: Application Snapshot & Locking Flow<br/>(Lưu điểm theo CV nộp, Khóa sửa khi Reviewing)"]
    P3 --> P4["Phase 4: Dual Deep Match Engine<br/>(B2C Coaching vs B2B Vetting, Token Pruning)"]
    P4 --> P5["Phase 5: JD Update & Stale Cache Management<br/>(Bắn Notification ứng viên, Quản lý jd_version)"]
    P5 --> P6["Phase 6: Backend Java Integration & Security Gating<br/>(Phân quyền dữ liệu, Trừ credit quota)"]
    P6 --> P7["Phase 7: End-to-End Testing & Verification"]
```

---

### GIAI ĐOẠN 1: TÁI CẤU TRÚC CƠ SỞ DỮ LIỆU (DATABASE SCHEMA MIGRATION)

#### 1.1. Backend Flyway Migration (`V4__cv_embeddings_and_dual_matching.sql`) & AI Service Models
Tạo các bảng và trường dữ liệu chuyên biệt hóa:

1. **Bổ sung cột Hash chống trùng lặp vào bảng `cvs`**:
   ```sql
   ALTER TABLE cvs 
   ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64),
   ADD COLUMN IF NOT EXISTS text_hash VARCHAR(64);
   CREATE INDEX IF NOT EXISTS ix_cvs_candidate_file_hash ON cvs (candidate_id, file_hash);
   ```
2. **`candidate_profile_embeddings`**:
   - Lưu vector của Profile tổng thể (`candidate_id`, `section`, `embedding vector(768)`).
   - Phục vụ: Recommendation Engine và Fast Match huy hiệu % khi lướt Job list ngoài portal.
   - Index HNSW: `ix_candidate_profile_embeddings_hnsw`.
3. **`cv_embeddings`**:
   - Lưu vector của từng bản CV cụ thể (`cv_id`, `candidate_id`, `section`, `embedding vector(768)`).
   - Khóa ngoại `REFERENCES cvs(id) ON DELETE CASCADE`.
   - Index HNSW: `ix_cv_embeddings_hnsw`.
4. **`application_matches`**:
   - Snapshot điểm Fast Match của đơn nộp: `application_id`, `cv_id`, `overall_score`, `skill_score`, `experience_score`, `education_score`, `created_at`.
   - Unique constraint trên `application_id`.
5. **`candidate_job_insights` (B2C - Ứng viên sở hữu)**:
   - `id`, `candidate_id`, `cv_id`, `job_id`, `jd_version`, `match_score`, `strengths` (JSONB), `skill_gaps` (JSONB), `cv_customization_tips` (JSONB), `interview_talking_points` (JSONB), `created_at`.
   - Unique: `(candidate_id, cv_id, job_id, jd_version)`.
6. **`recruiter_application_screenings` (B2B - NTD sở hữu)**:
   - `id`, `recruiter_id`, `application_id`, `job_id`, `jd_version`, `hiring_recommendation` (VARCHAR), `risk_analysis` (JSONB), `technical_fit_summary` (TEXT), `suggested_interview_questions` (JSONB), `created_at`.
   - Unique: `(application_id, jd_version)`.
7. **Thêm trường phiên bản & khóa cho `applications` và `jobs`**:
   - `jobs.version`: INTEGER DEFAULT 1 (Tăng khi NTD sửa yêu cầu cốt lõi).
   - `applications.is_locked`: BOOLEAN DEFAULT FALSE (Tự động chuyển TRUE khi `status != 'APPLIED'`).

---

### GIAI ĐOẠN 2: INGESTION, CHỐNG TRÙNG LẶP & VECTOR PIPELINE REFACTOR

#### 2.1. Cơ chế Chống trùng lặp 2 Lớp (Content Deduplication Pipeline)
Khi nhận file CV tải lên (ở cả trang Quản lý CV lẫn trong Popup Apply):

```mermaid
flowchart TD
    A["File CV Upload"] --> B["LỚP 1: Tính SHA-256 Byte File (file_hash)"]
    B --> C{"Đã có trong cvs của candidate_id?"}
    
    C -->|CÓ TRÙNG| D["TÁI SỬ DỤNG NGAY LẬP TỨC (<5ms):<br/>- Copy metadata từ bản ghi cũ<br/>- Gán liên kết vector cv_embeddings cũ<br/>- BỎ QUA GỌI GEMINI VÀ EMBEDDING (Tiết kiệm 100% token)"]
    
    C -->|KHÔNG TRÙNG| E["Lưu S3/MinIO & Gửi Event CV_UPLOADED sang Kafka"]
    E --> F["AI Service bóc tách Text qua Gemini"]
    F --> G["LỚP 2: Tính text_hash từ văn bản chuẩn hóa"]
    G --> H{"text_hash đã có trong DB?"}
    
    H -->|CÓ TRÙNG| I["Tái sử dụng vector cv_embeddings cũ (Không gọi lại Embedding API)"]
    H -->|KHÔNG TRÙNG| J["Gọi text-embedding-004 sinh vector mới và lưu cv_embeddings"]
```

#### 2.2. Quy tắc Auto-fill Profile (First Upload vs Subsequent Uploads)
Trong [cv_event_handler.py](file:///d:/ITProject/JobMatchAI/ai-service/app/kafka/cv_event_handler.py):
- **Kiểm tra số lượng CV hiện có của Ứng viên**:
  ```python
  cv_count = await db.scalar(
      select(func.count(Cv.id)).where(Cv.candidate_id == candidate_id)
  )
  ```
- **Lần đầu tiên (`cv_count == 1`)**:
  - Tự động điền dữ liệu bóc tách vào `candidate_profiles` (headline, summary, skills, experiences, educations).
  - Sinh vector cho Profile và lưu vào `candidate_profile_embeddings`.
  - Sinh vector cho CV và lưu vào `cv_embeddings`.
- **Từ lần thứ 2 trở đi (`cv_count > 1`)**:
  - **TUYỆT ĐỐI KHÔNG auto-fill vào Profile**, bảo vệ nguyên vẹn các chỉnh sửa thủ công của ứng viên.
  - Vẫn bóc tách và sinh vector đầy đủ để lưu vào `cv_embeddings` (gắn với `cv_id` mới) để phục vụ nộp đơn và tính Fast Match.

#### 2.3. Refactor `EmbeddingService` (`ai-service/app/ai/embedding_service.py`)
- Tách thành 2 hàm độc lập:
  - `embed_candidate_profile(candidate_id, sections)`: Ghi vào `candidate_profile_embeddings`.
  - `embed_cv(cv_id, candidate_id, sections)`: Ghi vào `cv_embeddings`.
- Không bao giờ ghi đè lên nhau.

---

### GIAI ĐOẠN 3: APPLICATION SNAPSHOT & STATUS-BASED LOCKING

#### 3.1. Refactor `application_event_handler.py` (`jobmatch.application-events`)
- Khi sự kiện `APPLICATION_CREATED` đến:
  - Payload nhận: `application_id`, `candidate_id`, `job_id`, `cv_id`.
  - Lấy vector từ `cv_embeddings` của đúng bản `cv_id` nộp đơn.
  - So khớp với `job_embeddings` của `job_id` qua `pgvector` Cosine Similarity (<10ms).
  - Ghi bản snapshot vào bảng `application_matches`.

#### 3.2. Xử lý sự kiện Ứng viên Cập nhật CV (`APPLICATION_CV_UPDATED`)
- **Kiểm tra trạng thái đơn nộp tại Backend Java**:
  - Nếu `application.status == 'APPLIED'`: Cho phép cập nhật `cv_id` mới $\to$ Bắn event `APPLICATION_CV_UPDATED` sang Kafka.
  - Nếu `application.status IN ('REVIEWING', 'SHORTLISTED', 'INTERVIEW', 'OFFER', 'REJECTED')`: Ném ngoại lệ `ApplicationLockedException("Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV.")`.
- **Tại AI Service**:
  - Tính lại Fast Match cho `(new_cv_id, job_id)` từ `cv_embeddings`.
  - Cập nhật dòng snapshot trong `application_matches`.
  - Đánh dấu bản Deep Match cũ (nếu có) thành `stale: true`.

---

### GIAI ĐOẠN 4: DUAL-PERSPECTIVE DEEP MATCH ENGINE (B2C VS B2B)

#### 4.1. Refactor `MatchCalculator` (`ai-service/app/ai/match_calculator.py`)
Tách logic Deep Match thành 2 phương thức riêng biệt:

1. **`deep_match_candidate(...)` (B2C: Career Coaching & Interview Advisory)**:
   - **Đầu vào**: Dữ liệu CV nộp, JD requirements, `fast_hint` (missing skills diff lấy từ chính bản CV Fast Match).
   - **System Prompt**: Đóng vai trò là Cố vấn Nghề nghiệp (Senior Career Coach & Interview Strategist).
   - **Nhiệm vụ**: Chỉ ra điểm mạnh, cách khắc phục điểm yếu, gợi ý sửa CV để tăng tỷ lệ đỗ, hướng dẫn trả lời phỏng vấn các kỹ năng còn thiếu.
2. **`deep_match_recruiter(...)` (B2B: Candidate Vetting & Risk Assessment)**:
   - **Đầu vào**: Dữ liệu CV nộp, JD requirements, `fast_hint`.
   - **System Prompt**: Đóng vai trò là Trợ lý Thẩm định Ứng viên (Senior Tech Recruiter & Bar Raiser).
   - **Nhiệm vụ**: Vạch trần điểm bất nhất/khai khống (Risk flags), đánh giá độ sâu kỹ thuật, sinh 3-5 câu hỏi phỏng vấn hóc búa kèm tiêu chí đánh giá câu trả lời.

#### 4.2. Triển khai Router Endpoints (`ai-service/app/api/internal/matching_router.py`)
- `POST /api/v1/internal/deep-match/candidate`:
  - Body: `{ candidate_id, cv_id, job_id }`.
  - Kiểm tra cache trong `candidate_job_insights`. Nếu đã có và `jd_version` trùng khớp $\to$ Trả về ngay (<5ms).
  - Nếu chưa có: Lấy Fast Hint từ `cv_embeddings` $\to$ Gọi Gemini 2.5 Flash (tiết kiệm 70% token) $\to$ Lưu DB $\to$ Trả kết quả.
- `POST /api/v1/internal/deep-match/recruiter`:
  - Body: `{ recruiter_id, application_id, job_id }`.
  - Kiểm tra cache trong `recruiter_application_screenings`.
  - Nếu chưa có: Gọi Gemini 2.5 Flash với Vetting Prompt $\to$ Lưu DB $\to$ Trả kết quả.

---

### GIAI ĐOẠN 5: QUẢN LÝ SỰ KIỆN KHI NTD CẬP NHẬT JD (JOB UPDATE FLOW)

#### 5.1. Khi NTD sửa JD (`job_event_handler.py`)
- Nhận event `JOB_UPDATED` từ Kafka topic `jobmatch.job-events`.
- Nếu có cập nhật `requirements` / `skills`:
  - Tăng `jobs.version = jobs.version + 1`.
  - Sinh lại `job_embeddings` cho phiên bản mới.
  - Gửi event notification cho Notification Service: Gửi thông báo đến danh sách tất cả các ứng viên đã nộp đơn vào Job này: *"Vị trí [Tên Job] vừa cập nhật yêu cầu tuyển dụng mới."*
- **Chi phí LLM = $0**: Tuyệt đối không tự động kích hoạt tính lại Deep Match hàng loạt. Bản phân tích cũ tự động mang trạng thái `stale` vì lệch `jd_version`.

#### 5.2. Luồng trải nghiệm của Ứng viên (UX Flow)
- Ứng viên click vào thông báo $\to$ Mở chi tiết đơn nộp:
  - Giao diện gọi API Fast Match realtime (<10ms) để hiển thị điểm phù hợp mới.
  - Hiển thị bảng so sánh (Diff): Yêu cầu mới vs Kỹ năng trong CV hiện tại.
  - Nếu đơn chưa bị khóa: Cung cấp nút *"Cập nhật CV mới để tối ưu cho yêu cầu này"*.
  - Cung cấp nút *"Phân tích lại bằng AI (Deep Match)"* (sử dụng quota B2C).

---

### GIAI ĐOẠN 6: BACKEND JAVA INTEGRATION & SECURITY GATING

#### 6.1. Phân quyền và Bảo mật dữ liệu (Zero Leakage Gating)
- **Ứng viên**:
  - Chỉ có quyền gọi `GET /api/v1/applications/{appId}/insights` (Đọc từ `candidate_job_insights`).
  - Hoàn toàn bị cấm truy cập (`403 FORBIDDEN`) vào các endpoint screening của NTD.
- **Nhà tuyển dụng**:
  - Chỉ có quyền gọi `POST /api/v1/recruitment/applications/{appId}/screen` (Đọc/ghi từ `recruiter_application_screenings`).
  - Hoàn toàn không có quyền đọc `candidate_job_insights`.
  - Trừ 1 Credit AI Screening trong gói doanh nghiệp mỗi khi chạy cho 1 đơn nộp mới.

#### 6.2. Hiển thị UI cho Nhà tuyển dụng khi Ứng viên sửa CV
- Nếu ứng viên cập nhật CV khi đơn còn ở `APPLIED`:
  - Trên bảng danh sách ứng viên (Candidate Ranking), hiển thị nhãn: `[CV Mới: v2]`.
  - Không tự ý re-render làm nhảy thứ tự dòng khi Recruiter đang xem.
  - Cung cấp nút: *"Có 1 ứng viên vừa cập nhật CV. Bấm để làm mới bảng xếp hạng"*.

---

## 3. CHECKLIST CÁC FILE CẦN THỰC THI (ACTIONABLE FILE LIST)

### AI Service (Python / FastAPI)
- [ ] `app/db/models.py`: Bổ sung `file_hash`, `text_hash` vào bảng `cvs`; thêm models `CvEmbedding`, `ApplicationMatch`, `CandidateJobInsight`, `RecruiterApplicationScreening`.
- [ ] `app/ai/embedding_service.py`: Tách `embed_candidate_profile` và `embed_cv`.
- [ ] `app/ai/match_calculator.py`: Tạo `deep_match_candidate` và `deep_match_recruiter` kèm Fast Hint Pruning.
- [ ] `app/api/internal/matching_router.py`: Cập nhật 2 endpoint B2C/B2B chuyên biệt.
- [ ] `app/kafka/cv_event_handler.py`: Bổ sung kiểm tra deduplication SHA-256 + quy tắc auto-fill lần đầu tiên vs các lần sau; lưu vector vào `cv_embeddings`.
- [ ] `app/kafka/application_event_handler.py`: Lưu Fast Match snapshot vào `application_matches`.
- [ ] `app/kafka/job_event_handler.py`: Xử lý versioning và đánh dấu stale cache khi JD thay đổi.
- [ ] `tests/test_dual_deep_matching.py`: Bộ test kiểm tra độc lập 2 luồng B2C và B2B.

### Backend (Java / Spring Boot)
- [ ] `db/migration/V4__cv_embeddings_and_dual_matching.sql`: Thêm `file_hash`, `text_hash` vào `cvs`, tạo các bảng mới và các ràng buộc khóa/index.
- [ ] `module/candidate/service/CvService.java`: Bổ sung logic tính SHA-256 checksum khi nhận file, tái sử dụng bản ghi nếu trùng lặp hoàn toàn.
- [ ] `module/application/entity/`: Các Entity tương ứng (`ApplicationMatch`, `CandidateJobInsight`, `RecruiterScreening`).
- [ ] `module/application/service/MatchService.java`: Phân tách hàm `getCandidateInsight` và `getRecruiterScreening`.
- [ ] `module/application/service/ApplicationService.java`: Kiểm tra trạng thái và ném ngoại lệ khi hồ sơ đã bị khóa.
- [ ] `core/client/AiServiceClient.java`: Bổ sung các Feign/RestClient methods gọi sang AI Service mới.

---

## 4. MA TRẬN ĐÁNH GIÁ TRƯỚC VÀ SAU REFACTOR

| Tiêu chí | Trước khi Refactor | Sau khi Refactor |
| :--- | :--- | :--- |
| **Quản lý CV & Profile** | 1 bộ vector duy nhất. Upload CV mới ghi đè Profile. | Tách biệt hoàn toàn: Profile dùng cho Job Alert/Recommender; CV dùng cho từng Đơn nộp. |
| **Quy tắc Auto-fill Profile** | Upload file nào cũng cố điền đè Profile. | Chỉ auto-fill ở lần đầu tiên (onboarding). Từ lần 2 trở đi bảo vệ Profile chỉnh sửa thủ công. |
| **Xử lý Upload CV Trùng lặp** | Upload lại cùng 1 file vẫn gọi AI bóc tách & embed từ đầu. | Băm SHA-256 nhận diện trùng trong < 2ms, tái sử dụng vector có sẵn, giảm 100% token lãng phí. |
| **Độ chính xác Fast Match Hint** | Lấy từ Profile, có thể lệch pha với CV nộp. | Lấy từ chính xác bản CV nộp qua `cv_embeddings` (<10ms). |
| **Bảo mật Deep Match** | Dùng chung 1 bảng `match_results`. NTD đọc được phân tích của ứng viên. | Tách đôi 2 bảng độc lập, bảo mật 100%, không rò rỉ chiến thuật/câu hỏi phỏng vấn. |
| **Mô hình Doanh thu** | Bị xung đột: NTD xài free của ứng viên. | Bán gói Pro cho ứng viên (Coaching) và bán Credit Screening cho doanh nghiệp. |
| **Chi phí Token LLM** | Gửi toàn bộ text thô (3,000 - 5,000 tokens/lần). | Token Pruning qua Fast Hint + Caching theo phiên bản (giảm 70% token). |
| **Xung đột sửa CV** | Sửa CV làm loạn ranking và mất audit trail. | Khóa sửa đổi khi chuyển sang `REVIEWING`. Báo tag mềm nếu sửa lúc `APPLIED`. |
