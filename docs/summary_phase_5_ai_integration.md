# Phân tích Chi Tiết Phase 5: AI Integration (Kiến trúc REST + Kafka Hybrid)

Phase 5 là cầu nối cốt lõi trong kiến trúc Polyglot của JobMatchAI. Sau khi tối ưu hóa, hệ thống sử dụng kiến trúc lai (Hybrid Architecture) kết hợp giữa **REST (Synchronous)** và **Kafka (Asynchronous / Event-driven)** để giao tiếp giữa **Java Core (Quản lý nghiệp vụ)** và **Python FastAPI (Xử lý AI)**.

---

## 1. Kiến trúc Kỹ thuật & Tách biệt Trách nhiệm (Boundaries)

### a. Nguyên lý "Java Orchestrates, Python Computes"
- **Java Core:** Đóng vai trò là Business Orchestrator. Java ra quyết định nghiệp vụ, quản lý state, và phát các sự kiện (Events).
- **Python AI:** Đóng vai trò là Computation Engine. Nhận lệnh hoặc lắng nghe sự kiện, tính toán bằng AI/Vector, và lưu vào cơ sở dữ liệu AI-owned.
- **Direction (Hướng gọi):** Chỉ chạy 1 chiều từ **Java → Python** (qua REST hoặc Kafka). Python tuyệt đối KHÔNG chủ động gọi HTTP callback ngược lại Java để tránh Circular Dependency và rác luồng xử lý. 

### b. Giao tiếp REST vs Kafka
Hệ thống sử dụng kết hợp REST API và Apache Kafka, trong đó mỗi cơ chế phục vụ một loại nghiệp vụ khác nhau:

**Kafka (Event-driven / Asynchronous Processing):**
Được sử dụng cho các nghiệp vụ xử lý nền, có độ trễ cao hoặc cần tách rời giữa các service.
- `CV_UPLOADED`: Trigger trích xuất file PDF CV, auto-fill profile và sinh initial candidate embedding.
- `CANDIDATE_PROFILE_UPDATED`: Trigger cập nhật candidate embedding khi profile (skills, experiences...) thay đổi và refresh các Job recommendations liên quan cho Candidate này.
- `JOB_PUBLISHED` / `JOB_UPDATED`: Trigger trích xuất JD, sinh job embedding và refresh recommendation bằng cách tìm Top-K Candidate phù hợp.
- `APPLICATION_CREATED` / `STATUS_CHANGED`: Trigger background matching và các xử lý Notification.

*Lưu ý về Recommendation Engine:* Nó là một domain độc lập, có thể được kích hoạt từ cả 2 phía (Candidate thay đổi hoặc Job thay đổi). Cả hai hướng đều sử dụng `pgvector` để tìm Top-K Semantic Similarity, sau đó áp dụng Business Filtering và Fast Match scoring.

**REST (Synchronous Communication):**
Được sử dụng cho các API mà Frontend cần kết quả ngay lập tức:
- `GET Fast Match`: Tính toán logic nhanh (Vector + Constraints).
- `GET / POST Deep Match`: LLM phân tích chi tiết.
- `AI Interview`: Các bước phỏng vấn thời gian thực.

---

## 2. 3 Cấp độ Matching (Phân tách rõ ràng)

Hệ thống phân tách Matching thành 3 loại với mục đích và chi phí khác nhau:

### 1. Fast Match (Nhanh, Rẻ - REST)
- **Công nghệ:** Vector Similarity (`pgvector`) + Deterministic Scoring (Công thức logic: Exp, Edu, Skills). **Không dùng Gemini**.
- **Mục đích:** Giúp Candidate biết nhanh mức độ phù hợp trước khi apply (<100ms).
- **Ứng dụng:** Hiển thị phần trăm (VD: 🔥 87% Match) trên Job List và Job Detail.

### 2. Deep Match (Chậm, Sâu - REST/Kafka)
- **Công nghệ:** Fast Match + Gemini LLM.
- **Mục đích:** Giải thích chi tiết (Explanation) và chỉ ra lỗ hổng (Skill Gap).
- **Ứng dụng:** Khi Candidate bấm "Phân tích AI trước khi nộp" (giới hạn lượt/ngày) hoặc khi HR xem chi tiết Match Details của một Application. Kết quả sẽ được Java lưu snapshot.

### 3. Recommendation (Event-driven - Kafka)
- **Công nghệ:** Vector Retrieval -> Fast Ranking.
- **Mục đích:** Gợi ý việc làm tự động.
- **Flow:** Khi Job được publish -> Kafka `JOB_PUBLISHED` -> Python tìm Top-K Candidates -> Lưu vào bảng `recommendation_results` (Python owned). Java Core chỉ việc query bảng này để hiển thị trên Homepage hoặc gửi Daily Email Digest.

---

## 3. Phân Tích Cụ Thể Các Flow Cốt Lõi

### Flow 1: Data Ingestion & Recommendation Engine (Bất đồng bộ qua Kafka)
Đây là kiến trúc Recommendation hai chiều (Symmetrical) cực kỳ tối ưu:

**Hướng 1: Job-centric (Khi Job thay đổi)**
1. **HR Publish/Update Job:** Java cập nhật trạng thái và đẩy event `JOB_PUBLISHED` hoặc `JOB_UPDATED` vào Kafka.
2. **Python AI xử lý:** 
   - Trích xuất thông tin, sinh Job Embedding.
   - Quét `pgvector` tìm Top-K Candidates. Lọc qua Business Rules -> Tính Fast Match -> Cập nhật bảng `recommendation_results`.

**Hướng 2: Candidate-centric (Khi Candidate thay đổi)**
1. **Ứng viên Upload CV hoặc Cập nhật Profile:** Java đẩy event `CV_UPLOADED` (khi upload file PDF mới) hoặc `CANDIDATE_PROFILE_UPDATED` (khi sửa profile/skills/experiences).
2. **Python AI xử lý:** 
   - Trích xuất thông tin, cập nhật Candidate Embedding.
   - Quét `pgvector` tìm Top-K Jobs. Tính Fast Match -> Cập nhật bảng `recommendation_results`.

**Trải nghiệm người dùng:** Candidate truy cập Homepage, Java query trực tiếp `recommendation_results` trả về danh sách Jobs chưa tới 10ms. Không cần gọi AI realtime.
**CronJob (Daily Digest):** Lúc 08:00 sáng, Java lấy Top các recommendation chưa gửi (Score >= 80%) và gửi Notification/Email.

### Flow 2: Application Flow & Xử Lý Sự Kiện (`APPLICATION_CREATED`, `APPLICATION_STATUS_CHANGED`)

Nguyên tắc cốt lõi: **"Phát event không có nghĩa là mọi subscriber đều chạy một tác vụ nặng ngay lập tức."** Tác vụ nền phải xuất phát từ chi phí xử lý và nghiệp vụ thực tế.

#### 1. Khi Ứng viên Nộp đơn (`apply()`):
1. **Java Core lưu đơn:** Tạo record `applications`, lưu snapshot `match_score` (nếu ứng viên đã từng chạy Fast Match trước đó). Trả về kết quả thành công ngay lập tức cho ứng viên.
2. **Java phát event `APPLICATION_CREATED`:**
   - **Subscriber 1 — In-App Notification:** Cập nhật badge count hồ sơ mới trên Dashboard của Recruiter (ví dụ: "Có 5 hồ sơ mới") gần thời gian thực.
   - **Subscriber 2 — Email Worker (Batching/Digest):** KHÔNG gửi email lẻ tẻ cho từng đơn nộp (tránh biến hộp thư HR thành bãi rác email khi có hàng trăm hồ sơ). Thay vào đó, gom đơn theo lô (Batch Digest) gửi theo ca hoặc 08:00 sáng mỗi ngày: *"Bạn có 18 ứng viên mới cho vị trí Java Backend Developer"*.
   - **Subscriber 3 — Background Match Computation (Per-candidate only):**
     * Nếu hồ sơ đó **chưa có điểm match** hoặc CV đã cập nhật mới: Đưa vào hàng đợi tính Fast Match cho riêng ứng viên đó và lưu vào DB.
     * **KHÔNG tính lại toàn bộ bảng xếp hạng bằng AI.** Việc xếp hạng ứng viên đã nộp đơn chỉ là câu truy vấn SQL:
       `SELECT * FROM applications WHERE job_id = :jobId ORDER BY match_score DESC`.
   - **Deep Match (Gemini LLM):** Tuyệt đối KHÔNG chạy mặc định khi nộp đơn. Chỉ chạy khi Recruiter bấm "Xem phân tích chi tiết AI" (On-demand) cho hồ sơ cụ thể.

#### 2. Khi Recruiter Cập nhật Trạng thái (`updateStatus()`):
1. **Java Core lưu trạng thái mới & lịch sử transition.**
2. **Java phát event `APPLICATION_STATUS_CHANGED`:**
   - **Subscriber 1 — Notification Service:** Gửi email / web notification cho ứng viên (ví dụ: hồ sơ chuyển sang *Interview Scheduled* hoặc *Offer*).
   - **Subscriber 2 — Analytics / Audit Worker:** Ghi nhận timeline và số liệu chuyển đổi (conversion funnel) cho báo cáo tuyển dụng.

---

### Khối 3: AI Interview Engine (Phỏng vấn tự động qua REST - Luồng 3 Giai Đoạn Thực Tế)
Hệ thống phỏng vấn mô phỏng quy trình phỏng vấn kỹ thuật thực tế thay vì hỏi dồn dập vào điểm yếu:
- **Giai đoạn 1 — CV & Project Verification (`generateOpeningQuestion`):** Đọc CV, chọn dự án/kinh nghiệm nổi bật nhất liên quan tới JD để chất vấn nhằm xác thực tính trung thực và chiều sâu của hồ sơ.
- **Giai đoạn 2 — Deep Dive & Technical Architecture (`evaluateAnswer` & `generateNextQuestion`):** Đào sâu vào các quyết định kỹ thuật, cách giải quyết sự cố thực tế trong dự án.
- **Giai đoạn 3 — Skill Gap Probing (`generateNextQuestion` với `sessionContext.skillGap`):** Khi đã verify xong nền tảng, AI mới sử dụng danh sách `skillGap` để thử thách khả năng thích ứng với các công nghệ còn thiếu.
- **Giai đoạn 4 — Tổng kết (`generateSummary`):** Đưa ra báo cáo điểm mạnh, điểm yếu và gợi ý tuyển dụng cho HR.
