# JobMatch AI — Sổ Tay Nghiệp Vụ Matching & Phân Tích Các Ca Xử Lý Biên (Business Logic Notes & Edge Cases)

> **Ngày lập:** 2026-10-21  
> **Trạng thái:** Tài liệu lưu ý nghiệp vụ (Notes & Brainstorming for Next Phases)  
> **Mục đích:** Ghi nhận toàn bộ các bài toán nghiệp vụ cốt lõi, so sánh với các hệ thống lớn (LinkedIn, Indeed), và phân tích chuyên sâu các ca xử lý biên (Edge Cases) như: **Ứng viên sửa CV sau khi có Deep Match, Apply lại Job, Cơ chế xóa Cache (Cache Invalidation) và Tính nhất quán dữ liệu.**

---

## MỤC LỤC
1. [Bản Chất & Vai Trò Của Bảng `match_results`](#1-bản-chất--vai-trò-của-bảng-match_results)
2. [Luồng Nghiệp Vụ Sau Fast-Match & Mô Hình Two-Stage Chuẩn Quốc Tế](#2-luồng-nghiệp-vụ-sau-fast-match--mô-hình-two-stage)
3. [Bài Toán Tối Ưu Quy Mô: Tại Sao Tuyệt Đối Không Quét Hết Database?](#3-bài-toán-tối-ưu-quy-mô-khi-upload-cv--publish-job)
4. [Vấn Đề Trọng Tâm: Ứng Viên Sửa CV Sau Khi Đã Tính Deep Match](#4-vấn-đề-trọng-tâm-ứng-viên-sửa-cv-sau-khi-đã-tính-deep-match)
5. [Các Kịch Bản Ứng Tuyển Lại (Re-Apply) & Nhất Quán Dữ Liệu](#5-các-kịch-bản-ứng-tuyển-lại-re-apply--nhất-quán-dữ-liệu)
6. [Đề Xuất Kiến Trúc & Giải Pháp Kỹ Thuật Cho Giai Đoạn Sau](#6-đề-xuất-kiến-trúc--giải-pháp-kỹ-thuật-cho-giai-đoạn-sau)

---

## 1. BẢN CHẤT & VAI TRÒ CỦA BẢNG `match_results`

### 1.1. Bảng `match_results` lưu những gì?
Trong cơ sở dữ liệu (xem migration `V3__matching_improvements.sql` và Entity `MatchResult.java`), bảng này lưu kết quả phân tích chuyên sâu (**Deep Match**) giữa 1 ứng viên và 1 công việc:

| Trường | Kiểu dữ liệu | Ý nghĩa nghiệp vụ |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Định danh kết quả match |
| `candidate_id` | UUID (FK) | Trỏ tới `candidate_profiles` |
| `job_id` | UUID (FK) | Trỏ tới `jobs` |
| `overall_score` | NUMERIC(5,4) | Điểm tổng hợp (0.0000 đến 1.0000) |
| `skill_score` | NUMERIC(5,4) | Điểm tương thích kỹ năng |
| `experience_score` | NUMERIC(5,4) | Điểm tương thích kinh nghiệm |
| `education_score` | NUMERIC(5,4) | Điểm tương thích học vấn |
| `explanation` | TEXT | Văn bản nhận xét tự nhiên do Gemini LLM sinh ra |
| `created_at` / `updated_at` | TIMESTAMPTZ | Thời gian phân tích |

> **Ràng buộc quan trọng:** Bảng hiện có ràng buộc duy nhất:  
> `CONSTRAINT uq_match_results_candidate_job UNIQUE (candidate_id, job_id)`

### 1.2. Bảng này được ghi và đọc khi nào?
* **Được đọc (Read):**
  * Khi ứng viên mở trang chi tiết việc làm và xem mục **"Đánh giá từ AI"** (`GET /api/v1/jobs/{jobId}/match`).
  * Khi nhà tuyển dụng xem danh sách ứng viên xếp hạng theo AI (`GET /api/v1/jobs/{jobId}/candidates/ranking`).
* **Được ghi (Write - Cơ chế Read-Through Cache):**
  * Java Backend luôn truy vấn bảng `match_results` trước:
    * Nếu **đã tồn tại** bản ghi: Trả về ngay lập tức (< 5ms), **không gọi Python AI, không tốn chi phí token Gemini**.
    * Nếu **chưa tồn tại**: Java Core gọi `POST /internal/matching/deep-match` sang Python AI. Sau khi Gemini phân tích xong (~ 1.5s - 3s), Java Core lưu bản ghi vào `match_results` để tái sử dụng vĩnh viễn cho các lần xem tiếp theo.

---

## 2. LUỒNG NGHIỆP VỤ SAU FAST-MATCH & MÔ HÌNH TWO-STAGE

Fast-Match là cơ chế tính điểm siêu nhanh (< 100ms) dựa trên **tích vô hướng Cosine Similarity giữa các vector embeddings trong PostgreSQL (`pgvector`)**, hoàn toàn **không gọi LLM**.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        TÍNH TOÁN FAST MATCH                            │
│  (pgvector HNSW Cosine Similarity giữa CV Sections và JD Sections)     │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
         ┌─────────────────────────┼─────────────────────────┐
         ▼                         ▼                         ▼
┌──────────────────┐      ┌──────────────────┐      ┌──────────────────┐
│ 1. Job Feed      │      │ 2. On-Apply      │      │ 3. Candidate     │
│ Recommendations  │      │ Snapshot Score   │      │ Pre-Screening    │
├──────────────────┤      ├──────────────────┤      ├──────────────────┤
│ Gợi ý Top N việc │      │ Khi ứng viên     │      │ Lọc thô từ hàng  │
│ làm; gắn nhãn    │      │ bấm "Nộp đơn",   │      │ ngàn hồ sơ lấy ra│
│ % Phù Hợp trực   │      │ điểm Fast Match  │      │ Top 20-30 hồ sơ  │
│ quan trên Card   │      │ được lưu làm điểm│      │ tiềm năng trước  │
│ (ví dụ: Match 88%)│     │ sàn ban đầu.     │      │ khi chạy LLM.    │
└──────────────────┘      └──────────────────┘      └──────────────────┘
```

---

## 3. BÀI TOÁN TỐI ƯU QUY MÔ KHI UPLOAD CV & PUBLISH JOB

### 3.1. Tại sao không thể quét toàn bộ Database?
Giả sử hệ thống có quy mô thực tế:
$$\text{Số ứng viên } (M) = 100.000, \quad \text{Số việc làm } (N) = 10.000$$

* Nếu mỗi lần 1 Job được xuất bản mà chạy quét hết $100.000$ ứng viên:
  $$\text{Số phép tính vector} = 1 \times 100.000 = 100.000 \text{ phép tính/job}$$
  Nếu 10 nhà tuyển dụng cùng đăng tin $\to$ $1.000.000$ phép tính $\to$ **PostgreSQL sẽ cạn kiệt CPU, nghẽn hàng đợi (connection pool exhaustion) và sập server.**
* Tương tự, một ứng viên upload CV không thể đối sánh với toàn bộ $10.000$ việc làm (vì một lập trình viên Java không có lý do gì phải đối sánh với các job Kế toán, Y tế hay Marketing).

### 3.2. Mô hình Two-Stage Retrieval chuẩn của LinkedIn / Indeed / TopCV
Các hệ thống tuyển dụng lớn trên thế giới giải quyết bài toán này bằng mô hình **Phễu lọc 2 tầng (Two-Stage Pipeline)**:

```
[ 1.000.000 Việc Làm Trên Hệ Thống ]
                │
                ▼
┌──────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 1: Retrieval (Lọc Thô) — Tương Đương FAST MATCH│
│ - Thuật toán: HNSW Approximate Nearest Neighbor (ANN)    │
│ - Tốc độ: < 10ms                                         │
│ - Chi phí: 0đ (Không tốn token LLM)                      │
│ - Kết quả: Rút gọn từ 1.000.000 xuống còn TOP 50 Job     │
└───────────────────────────┬──────────────────────────────┘
                            │
                            ▼ (Chỉ lấy Top 50)
┌──────────────────────────────────────────────────────────┐
│ GIAI ĐOẠN 2: Reranking & Reasoning — DEEP MATCH          │
│ - Thuật toán: LLM (Gemini) + Cross-Encoder Scoring       │
│ - Tốc độ: 1.5s - 3s                                      │
│ - Chi phí: Tiêu tốn token LLM                            │
│ - Kết quả: Xếp hạng chi tiết và sinh giải thích cho Top  │
└──────────────────────────────────────────────────────────┘
```

* **Nguyên tắc "Lazy Evaluation" (Tính toán theo nhu cầu):** Hệ thống chỉ tính điểm khi có người dùng tương tác mở xem.
* **Nguyên tắc "Top-K Vector Index":** Dùng toán tử khoảng cách `<=>` với HNSW index để database tự nhảy theo đồ thị vector tìm ra 20 kết quả gần nhất mà không cần duyệt toàn bộ bảng.

---

## 4. VẤN ĐỀ TRỌNG TÂM: ỨNG VIÊN SỬA CV SAU KHI ĐÃ TÍNH DEEP MATCH

Đây là bài toán nghiệp vụ kinh điển nhưng phức tạp bậc nhất trong hệ thống tuyển dụng thông minh.

### 4.1. Bối cảnh diễn ra trong thực tế
1. Ứng viên Nguyễn Văn A xem Job **Senior Java Backend** $\to$ Bấm xem Đánh giá AI.
2. AI phân tích: **Điểm 65%**. Lỗ hổng kỹ năng: *Thiếu kinh nghiệm Apache Kafka và Docker*. Lời khuyên: *“Hãy bổ sung kinh nghiệm về Message Queue và Containerization”*.
3. Ứng viên nhận ra mình có làm Kafka nhưng quên ghi vào CV $\to$ **Ứng viên vào sửa lại Profile / Upload bản CV mới đã bổ sung Kafka**.
4. Ứng viên quay lại trang Job đó:
   * **Nếu hệ thống giữ nguyên Cache trong `match_results`:** Kết quả trả về vẫn là **65% (bản cũ)** $\to$ **Ứng viên thất vọng vì đã sửa CV nhưng điểm không đổi!**
   * **Nếu hệ thống tính lại hoàn toàn:** Làm sao để biết khi nào cần tính lại, và tính lại như thế nào để không bị lạm dụng phá hoại tài nguyên API (Spam Gemini)?

### 4.2. Phân tích các trường hợp nghiệp vụ (Use Cases)

```mermaid
graph TD
    A[Ứng viên sửa CV / Cập nhật Profile] --> B{Ứng viên đã nộp đơn chưa?}
    
    B -->|CHƯA NỘP ĐƠN| C[Case 1: Xem lại trang Job]
    C --> C1[Cache Cũ Đã Hết Hạn / Bị Hủy]
    C1 --> C2[Tính lại Fast Match & Cho phép bấm Deep Match mới]

    B -->|ĐÃ NỘP ĐƠN RỒI| D[Case 2: Hồ Sơ Đang Trong Quy Trình Tuyển Dụng]
    D --> D1{Chính sách tuyển dụng?}
    D1 -->|Snapshot Bất Biến| D2[Bảo lưu CV & Điểm cũ của đơn đã nộp]
    D1 -->|Cho phép Cập Nhật Đơn| D3[Cập nhật Application + Báo cho Recruiter về Version mới]
```

#### Case 1: Ứng viên chưa nộp đơn (Chỉ đang tham khảo công việc)
* **Yêu cầu:** Kết quả matching phải phản ánh hồ sơ mới nhất của ứng viên.
* **Vấn đề:** Bảng `match_results` đang lưu điểm cũ dựa trên vector cũ.
* **Giải pháp:** Cần cơ chế **Hủy Cache (Cache Invalidation)**. Khi CV thay đổi, các bản ghi `match_results` liên quan đến ứng viên đó phải bị đánh dấu là "Cũ" (Stale) hoặc xóa đi.

#### Case 2: Ứng viên đã nộp đơn (Application đã tồn tại)
* **Vấn đề xung đột:** Nếu ứng viên sửa CV sau khi nộp đơn, Nhà tuyển dụng (Recruiter) sẽ chấm điểm theo bản CV nào?
  * *Nguyên tắc tuyển dụng:* Nhà tuyển dụng cần sự **công bằng và tính lịch sử (Auditability)**. Khi ứng viên nộp đơn ngày 20/10, Recruiter mở xem ngày 21/10 phải thấy đúng bản CV và điểm số tại thời điểm nộp đơn đó.
  * Nếu ứng viên âm thầm sửa CV sau khi bị từ chối rồi đòi đổi điểm thì sẽ làm loạn quy trình tuyển dụng.

---

## 5. CÁC KỊCH BẢN ỨNG TUYỂN LẠI (RE-APPLY) & NHẤT QUÁN DỮ LIỆU

### 5.1. Ứng viên có được nộp đơn lại (Re-apply) vào cùng một Job không?
Hiện tại, `ApplicationService.java` đang kiểm tra:
```java
if (applicationRepository.existsByCandidateIdAndJobId(candidate.getId(), job.getId())) {
    throw new ConflictException("You have already applied for this job");
}
```
* **Nghiệp vụ thực tế:**
  1. **Khi đơn đang mở (Status: APPLIED, SCREENING):** Không được nộp đơn đè. Thay vào đó, nếu hệ thống cho phép thì là tính năng **"Cập nhật hồ sơ ứng tuyển" (Update Application)**.
  2. **Khi đơn đã đóng (Status: REJECTED):** Một số công ty quy định "Thời gian chờ" (Cool-down period - ví dụ 3 tháng hoặc 6 tháng) mới được ứng tuyển lại vị trí đó để tránh spam.

### 5.2. Quản lý Đa CV (Multiple CVs)
Một ứng viên có thể có nhiều bản CV khác nhau trong tài khoản:
* CV 1: *Chuyên sâu Java Backend*.
* CV 2: *Chuyên sâu Fullstack (Java + React)*.
* **Vấn đề:** Ràng buộc `UNIQUE(candidate_id, job_id)` trong bảng `match_results` hiện tại là **chưa đủ chiều sâu**, vì nó không biết điểm số đó đang được tính cho bản CV nào! Nếu ứng viên đổi sang nộp bằng CV 2 thì điểm số phải khác CV 1.

---

## 6. ĐỀ XUẤT KIẾN TRÚC & GIẢI PHÁP KỸ THUẬT CHO GIAI ĐOẠN SAU

Để giải quyết triệt để các vấn đề trên khi bước vào giai đoạn tinh chỉnh sâu, dưới đây là các giải pháp kỹ thuật cụ thể:

### Giải pháp 1: Cơ chế Hủy Cache qua Kafka Events (Event-Driven Cache Invalidation)
Khi ứng viên cập nhật Profile hoặc tải lên CV mới:
1. Java Core phát sự kiện `CandidateProfileUpdatedEvent` hoặc `CvUploadedEvent` lên Kafka topic `jobmatch.cv-events`.
2. Python AI Service (Consumer) nhận sự kiện và thực hiện:
   * Sinh lại vector mới trong `candidate_embeddings`.
   * **Xóa hoặc đánh dấu hết hạn:**
     ```sql
     -- Hủy cache các kết quả Deep Match cũ của ứng viên này
     DELETE FROM match_results WHERE candidate_id = :candidate_id;
     ```
   * Khi ứng viên quay lại trang Job, hệ thống thấy không còn cache $\to$ Cho phép tính toán Deep Match lại trên nền CV mới!

### Giải pháp 2: Nâng Cấp Khóa Bảng `match_results` Hỗ Trợ Phiên Bản (Versioning)
Nâng cấp bảng `match_results` để hỗ trợ đa CV và theo dõi phiên bản:
```sql
ALTER TABLE match_results 
    DROP CONSTRAINT uq_match_results_candidate_job,
    ADD COLUMN cv_id UUID REFERENCES cvs(id) ON DELETE CASCADE,
    ADD COLUMN profile_version INT DEFAULT 1,
    ADD CONSTRAINT uq_match_results_versioned UNIQUE (candidate_id, cv_id, job_id, profile_version);
```
* Mỗi khi ứng viên sửa CV/Profile $\to$ Tăng `profile_version = profile_version + 1`.
* Khi so khớp, hệ thống đối chiếu version hiện tại với version của bản ghi match. Nếu lệch version $\to$ Cache tự động vô hiệu lực.

### Giải pháp 3: Tách Biệt Rạch Ròi Giữa "Hồ Sơ Đơn Ứng Tuyển" và "Hồ Sơ Cá Nhân"
* **Application Record (Snapshot Bất Biến):**
  * Khi nộp đơn: Lưu cứng `cv_id`, `cv_snapshot_url`, `match_score_at_apply` trong bảng `applications`.
  * Nhà tuyển dụng luôn thấy chính xác phiên bản mà ứng viên đã gửi.
* **Candidate Profile (Hồ Sơ Động):**
  * Ứng viên có thể sửa hồ sơ cá nhân tùy thích.
  * Trên trang Job Detail, ứng viên nhìn thấy điểm Deep Match của **hồ sơ hiện tại**, kèm dòng trạng thái: *“Bạn đã nộp đơn với bản CV cũ (Điểm: 65%). Hồ sơ hiện tại của bạn đạt: 88%.”*
  * Cung cấp nút: **"Cập nhật CV mới vào đơn ứng tuyển đã nộp"** (kèm điều kiện đơn chưa vào vòng phỏng vấn).

### Giải pháp 4: Chống Lạm Dụng Token AI (Rate Limiting Cho Deep Match)
Vì Deep Match gọi Gemini LLM tốn token API:
* Giới hạn mỗi ứng viên chỉ được bấm **"Yêu cầu AI phân tích lại" (Re-analyze)** tối đa **3 lần / ngày** cho cùng một vị trí tuyển dụng.
* Đưa ra cảnh báo: *“Bạn đã phân tích vị trí này. Nếu bạn vừa cập nhật CV, hãy bấm 'Phân tích lại' (Còn 2 lượt hôm nay)”*.

---

### TÓM TẮT HÀNH ĐỘNG CHO GIAI ĐOẠN TIẾP THEO (ACTION CHECKLIST)
- [ ] **Mở rộng Schema `match_results`:** Bổ sung cột `cv_id` hoặc `version` để hỗ trợ đa CV.
- [ ] **Xây dựng Kafka Consumer Invalidation (Phase 8.4):** Viết logic tự động dọn dẹp kết quả match cũ khi có event `CANDIDATE_PROFILE_UPDATED`.
- [ ] **Thiết kế UI/UX Trạng Thái Cache:** Hiển thị thời điểm AI phân tích (ví dụ: *Được phân tích 2 ngày trước*) và cung cấp nút *“Cập nhật phân tích mới”* khi CV thay đổi.
- [ ] **Xác lập chính sách Re-Apply:** Thống nhất quy tắc cho phép nộp lại hoặc cập nhật đơn ứng tuyển đối với phía Nhà tuyển dụng.
