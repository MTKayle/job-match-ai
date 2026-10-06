# BÁO CÁO TIẾN ĐỘ TUẦN 1 – JobMatch AI

**Đề tài:** JobMatch AI – Hệ thống kết nối việc làm, so khớp hồ sơ và giả lập phỏng vấn thông minh  
**Tên tiếng Anh:** JobMatch AI: An Intelligent Job Matching and Adaptive Interview Simulation Platform  
**Thời gian:** 08/08/2026 – 14/08/2026  
**Giai đoạn:** Khởi tạo & Xác định yêu cầu  
**Ngày cập nhật báo cáo:** 21/08/2026

---

## 1. Mục tiêu tuần 1

Tuần đầu tiên tập trung làm rõ bài toán, xác định mục tiêu, phạm vi hệ thống và phân tích các yêu cầu nghiệp vụ.

| # | Mục tiêu | Trạng thái |
|---|---|---|
| 1 | Xác định bài toán và nhu cầu thực tế | ✅ Hoàn thành |
| 2 | Xác định đối tượng sử dụng hệ thống | ✅ Hoàn thành |
| 3 | Xác định phạm vi đề tài | ✅ Hoàn thành |
| 4 | Xác định các chức năng chính | ✅ Hoàn thành |
| 5 | Phân tích Functional Requirements | ✅ Hoàn thành |
| 6 | Phân tích Non-functional Requirements | ✅ Hoàn thành |
| 7 | Xây dựng User Story ban đầu | ✅ Hoàn thành |
| 8 | Xác định các Use Case chính | ✅ Hoàn thành |
| 9 | Xây dựng Business Workflow tổng quan | ✅ Hoàn thành |
| 10 | Xác định sơ bộ phạm vi ứng dụng AI | ✅ Hoàn thành |

---

## 2. Xác định bài toán

### 2.1 Vấn đề từ phía Candidate

| # | Vấn đề |
|---|---|
| 1 | Khó xác định bản thân có phù hợp với một Job hay không |
| 2 | Không biết CV đang đáp ứng được bao nhiêu phần yêu cầu của JD |
| 3 | Khó xác định những kỹ năng còn thiếu |
| 4 | Không biết cần cải thiện CV như thế nào |
| 5 | Thiếu môi trường luyện phỏng vấn được cá nhân hóa theo từng vị trí |

### 2.2 Vấn đề từ phía Recruiter

| # | Vấn đề |
|---|---|
| 1 | Phải đọc và sàng lọc số lượng lớn CV |
| 2 | Việc so sánh CV với JD phụ thuộc nhiều vào thao tác thủ công |
| 3 | Keyword Matching có thể bỏ sót kỹ năng có ý nghĩa tương đương |
| 4 | Khó xếp hạng ứng viên một cách nhất quán |
| 5 | Chưa có công cụ hỗ trợ sàng lọc ứng viên được cá nhân hóa |

### 2.3 Bài toán đề xuất

Xây dựng nền tảng tuyển dụng ứng dụng:
- **LLM** (Large Language Model) để trích xuất và phân tích ngôn ngữ
- **Semantic Matching** để so khớp ngữ nghĩa CV ↔ JD
- **Vector Embedding** để biểu diễn kỹ năng trong không gian vector
- **AI-assisted Interview** để giả lập phỏng vấn cá nhân hóa

Hỗ trợ toàn bộ luồng: **Tìm việc → Matching → Ứng tuyển → Phỏng vấn / Sàng lọc**

---

## 3. Xác định Actor

| Actor | Mô tả |
|---|---|
| **Candidate** | Ứng viên tìm việc, quản lý CV, xem Match Score, thực hiện Mock Interview |
| **Recruiter** | Nhà tuyển dụng đăng JD, xem ứng viên, sử dụng kết quả AI để hỗ trợ sàng lọc |

> [!NOTE]
> Hệ thống không có Admin role trong phạm vi MVP. Có thể bổ sung ở giai đoạn mở rộng.

---

## 4. Phạm vi hệ thống

### 4.1 Core Features (Bắt buộc — phải hoàn thành)

| Module | Tên | Chức năng chính |
|---|---|---|
| M01 | Authentication & Authorization | Đăng ký, Đăng nhập, JWT, RBAC |
| M02 | Candidate Management | Profile, thông tin cá nhân |
| M03 | CV Management | Upload PDF, quản lý nhiều phiên bản CV |
| M04 | Job Management | CRUD Job, Publish/Unpublish |
| M05 | Application | Apply Job, theo dõi trạng thái |
| M06 | CV–JD Matching | Embedding, Cosine Similarity, Match Score |
| M07 | Match Score | Tính điểm theo từng tiêu chí |
| M08 | Skill Gap & Explanation | Phân tích kỹ năng thiếu, giải thích kết quả |
| M09 | Job Recommendation | Gợi ý Job phù hợp theo CV |
| M10 | Adaptive Mock Interview | Phỏng vấn giả lập cá nhân hóa |

### 4.2 Additional Feature (Mở rộng — nếu đủ thời gian)

| Module | Tên | Ghi chú |
|---|---|---|
| M11 | AI Screening Assessment | Recruiter tạo bộ câu hỏi, AI phân tích câu trả lời; **cần xin ý kiến GVHD** |

### 4.3 Ngoài phạm vi (Out of Scope)

| Tính năng | Lý do |
|---|---|
| Suspicious Behavior Monitoring | Nhạy cảm về đạo đức, pháp lý; không có trong đặc tả gốc |
| Camera Monitoring | Yêu cầu quyền truy cập phức tạp, rủi ro về quyền riêng tư |
| Tab Switching Detection | Dấu hiệu không đủ mạnh để kết luận; phức tạp kỹ thuật |
| Risk Score (gian lận) | AI không được phép tự kết luận hành vi; không phù hợp với phạm vi học thuật |

---

## 5. Functional Requirements

### 5.1 Danh sách tổng quan

| Mã | Nhóm | Nội dung |
|---|---|---|
| FR-01 | Authentication | Đăng ký / Đăng nhập |
| FR-02 | Authorization | Phân quyền Candidate / Recruiter (RBAC) |
| FR-03 | Candidate | Quản lý hồ sơ ứng viên |
| FR-04 | CV | Upload và quản lý CV (PDF, nhiều phiên bản) |
| FR-05 | Job | Quản lý Job Description |
| FR-06 | Application | Ứng tuyển và theo dõi trạng thái |
| FR-07 | Matching | CV–JD Semantic Matching |
| FR-08 | Match Score | Tính điểm tương thích theo từng tiêu chí |
| FR-09 | Skill Gap | Phân tích kỹ năng còn thiếu |
| FR-10 | Explanation | Giải thích kết quả Matching bằng ngôn ngữ tự nhiên |
| FR-11 | Recommendation | Gợi ý Job phù hợp |
| FR-12 | Interview | Phỏng vấn giả lập (Mock Interview) |
| FR-13 | Adaptive Interview | Điều chỉnh câu hỏi theo câu trả lời |
| FR-14 | Assessment | AI Screening Assessment *(Additional Feature)* |
| FR-15 | Notification | Thông báo liên quan ứng tuyển |
| FR-16 | Ranking | Xếp hạng Candidate theo Match Score |

### 5.2 Chi tiết Functional Requirements — Candidate

| ID | Requirement | Ghi chú | Priority |
|---|---|---|---|
| FR-C01 | Candidate đăng ký tài khoản bằng email/password | — | Must Have |
| FR-C02 | Candidate đăng nhập | — | Must Have |
| FR-C03 | Candidate quản lý thông tin cá nhân (tên, email, vị trí mong muốn, ...) | — | Must Have |
| FR-C04 | Candidate tải lên CV dạng PDF | Hỗ trợ nhiều phiên bản | Must Have |
| FR-C05 | Candidate chọn CV active để dùng cho Matching và Interview | — | Must Have |
| FR-C06 | Candidate tìm kiếm Job theo từ khóa, ngành nghề, địa điểm | — | Must Have |
| FR-C07 | Candidate nhận gợi ý Job phù hợp dựa trên CV (Job Recommendation) | Dựa vào Semantic Matching | Must Have |
| FR-C08 | Candidate xem Match Score khi xem chi tiết một Job | — | Must Have |
| FR-C09 | Candidate xem Explanation — điểm phù hợp và chưa phù hợp | — | Must Have |
| FR-C10 | Candidate xem Skill Gap — kỹ năng còn thiếu và gợi ý cải thiện | — | Must Have |
| FR-C11 | Candidate Apply Job | — | Must Have |
| FR-C12 | Candidate theo dõi trạng thái Application | — | Must Have |
| FR-C13 | Candidate bắt đầu phiên Mock Interview với CV + Job đã chọn | — | Must Have |
| FR-C14 | Candidate trả lời câu hỏi phỏng vấn theo hội thoại | — | Must Have |
| FR-C15 | Candidate nhận Feedback sau mỗi câu trả lời | — | Must Have |
| FR-C16 | Candidate xem kết quả tổng hợp sau phỏng vấn | — | Must Have |
| FR-C17 | Candidate xem lịch sử các phiên Interview | — | Should Have |
| FR-C18 | Candidate nhận thông báo email về trạng thái Application | — | Should Have |

### 5.3 Chi tiết Functional Requirements — Recruiter

| ID | Requirement | Ghi chú | Priority |
|---|---|---|---|
| FR-R01 | Recruiter đăng ký tài khoản | — | Must Have |
| FR-R02 | Recruiter đăng nhập | — | Must Have |
| FR-R03 | Recruiter quản lý thông tin công ty (Company Profile) | — | Must Have |
| FR-R04 | Recruiter tạo Job Description | — | Must Have |
| FR-R05 | Recruiter chỉnh sửa và xóa Job | — | Must Have |
| FR-R06 | Recruiter Publish / Unpublish Job | — | Must Have |
| FR-R07 | Recruiter xem danh sách Candidate đã Apply | — | Must Have |
| FR-R08 | Recruiter xem CV của từng Candidate | — | Must Have |
| FR-R09 | Recruiter xem Match Score và Skill Gap của từng Candidate | — | Must Have |
| FR-R10 | Recruiter xem Candidate Ranking (sắp xếp theo Match Score) | — | Must Have |
| FR-R11 | Recruiter cập nhật trạng thái Application | Pending → Reviewing → Accepted / Rejected | Should Have |
| FR-R12 | Recruiter nhận thông báo khi có Application mới | — | Should Have |
| FR-R13 | Recruiter bật Assessment cho một Job *(Additional)* | — | Could Have |
| FR-R14 | Recruiter tạo Question Set cho Assessment *(Additional)* | — | Could Have |
| FR-R15 | Recruiter xem Assessment Report của Candidate *(Additional)* | — | Could Have |

### 5.4 Chi tiết Functional Requirements — AI System

| ID | Requirement | Công nghệ | Priority |
|---|---|---|---|
| FR-AI01 | Trích xuất thông tin từ CV PDF → JSON có cấu trúc | PyMuPDF + Gemini API | Must Have |
| FR-AI02 | Trích xuất yêu cầu từ JD text → JSON có cấu trúc | Gemini API | Must Have |
| FR-AI03 | Chuẩn hóa Skills, Experience, Education, Certificates, Languages | Gemini API | Must Have |
| FR-AI04 | Sinh Vector Embedding cho từng thành phần CV và JD | text-embedding-004 | Must Have |
| FR-AI05 | Tính Cosine Similarity và Match Score theo từng tiêu chí | pgvector + Backend | Must Have |
| FR-AI06 | Sinh Explanation từ kết quả Matching | Gemini API | Must Have |
| FR-AI07 | Phân tích và liệt kê Skill Gap | Gemini API | Must Have |
| FR-AI08 | Gợi ý cải thiện CV dựa trên Skill Gap | Gemini API | Should Have |
| FR-AI09 | Sinh câu hỏi phỏng vấn từ CV + JD + Skill Gap | Gemini API | Must Have |
| FR-AI10 | Điều chỉnh câu hỏi tiếp theo dựa trên lịch sử hội thoại (Adaptive) | Gemini API + History | Must Have |
| FR-AI11 | Đánh giá câu trả lời và sinh per-answer Feedback | Gemini API | Must Have |
| FR-AI12 | Tổng hợp kết quả toàn bộ phiên phỏng vấn | Gemini API | Must Have |
| FR-AI13 | Phân tích câu trả lời Assessment *(Additional)* | Gemini API | Could Have |

---

## 6. Non-functional Requirements

| ID | Nhóm | Yêu cầu | Mục tiêu / Ghi chú |
|---|---|---|---|
| NFR-01 | Performance | Thời gian phản hồi API thông thường | < 2 giây |
| NFR-02 | Performance | Thời gian xử lý AI Pipeline (CV extraction + Embedding + Matching) | < 30 giây |
| NFR-03 | Performance | Thời gian phản hồi mỗi turn trong Mock Interview | < 10 giây |
| NFR-04 | Performance | Thời gian tải danh sách Job / Candidate | < 3 giây |
| NFR-05 | Security | Password Hashing | bcrypt hoặc argon2 |
| NFR-06 | Security | JWT Authentication | Access Token 15 phút / Refresh Token 7 ngày |
| NFR-07 | Security | RBAC — phân quyền đúng role, không lộ dữ liệu chéo | 100% enforced |
| NFR-08 | Security | API Authentication — mọi endpoint cần xác thực | Bearer Token |
| NFR-09 | Security | Bảo vệ Gemini API Key | Lưu trong .env, không expose ra client |
| NFR-10 | Reliability | Xử lý lỗi khi AI API timeout hoặc lỗi | Fallback message + retry logic |
| NFR-11 | Reliability | Không để lỗi AI làm sập toàn bộ hệ thống | Try-catch, error boundaries |
| NFR-12 | Maintainability | Tách biệt Frontend / Backend / AI Service / Database / Storage | Module hóa rõ ràng |
| NFR-13 | Maintainability | API được tài liệu hóa đầy đủ | Swagger / OpenAPI tự động (FastAPI) |
| NFR-14 | Maintainability | Coding convention thống nhất trong nhóm | ESLint (FE) + Black/Ruff (BE) |
| NFR-15 | Scalability | Thiết kế để có thể tăng số lượng Candidate và Job | Pagination, query tối ưu |
| NFR-16 | Scalability | Có thể thay thế hoặc nâng cấp AI Model | AI Service tách biệt, interface rõ ràng |
| NFR-17 | Scalability | Có thể thêm chức năng trong tương lai | Kiến trúc modular |
| NFR-18 | Privacy | CV và dữ liệu ứng tuyển chỉ được truy cập bởi đúng người dùng | RBAC + Row-level security (Supabase) |
| NFR-19 | Privacy | Dữ liệu truyền qua mạng được mã hóa | HTTPS / TLS |
| NFR-20 | Usability | Giao diện responsive | Desktop-first, hỗ trợ Mobile |

---

## 7. User Story

### 7.1 Candidate User Stories

| ID | User Story | Acceptance Criteria (tóm tắt) |
|---|---|---|
| US-C01 | Là một Candidate, tôi muốn **tải CV lên hệ thống** để hệ thống có thể phân tích hồ sơ của tôi. | CV PDF được upload thành công; hệ thống trích xuất và lưu dữ liệu; Candidate thấy trạng thái "CV đã sẵn sàng". |
| US-C02 | Là một Candidate, tôi muốn **xem mức độ phù hợp giữa CV và Job** để biết mình có phù hợp với vị trí hay không. | Match Score hiển thị dạng % hoặc 0-100; có breakdown theo Skills, Exp, Edu; có label Excellent/Good/Fair/Low. |
| US-C03 | Là một Candidate, tôi muốn **biết những kỹ năng mình còn thiếu** để có kế hoạch cải thiện. | Hiển thị danh sách Missing Skills từ JD; có gợi ý cải thiện cụ thể; có Explanation từ AI. |
| US-C04 | Là một Candidate, tôi muốn **thực hiện Mock Interview dựa trên CV và Job** để luyện tập phỏng vấn. | Candidate chọn CV + Job; hệ thống sinh câu hỏi; Candidate trả lời; hệ thống đánh giá và sinh câu tiếp theo; hiển thị kết quả tổng hợp sau phỏng vấn. |
| US-C05 | Là một Candidate, tôi muốn **theo dõi trạng thái Application** để biết tiến độ xét duyệt của mình. | Hiển thị trạng thái: Pending / Reviewing / Accepted / Rejected; có timestamp cập nhật. |
| US-C06 | Là một Candidate, tôi muốn **nhận gợi ý Job phù hợp** để không bỏ lỡ cơ hội việc làm tốt. | Danh sách gợi ý được sắp xếp theo Match Score giảm dần dựa trên CV hiện tại. |

### 7.2 Recruiter User Stories

| ID | User Story | Acceptance Criteria (tóm tắt) |
|---|---|---|
| US-R01 | Là một Recruiter, tôi muốn **tạo Job Description** để đăng tuyển ứng viên. | Form tạo JD đầy đủ trường; có thể lưu nháp và Publish; JD được AI trích xuất thành JSON. |
| US-R02 | Là một Recruiter, tôi muốn **xem danh sách ứng viên và Match Score** để hỗ trợ sàng lọc. | Danh sách Candidate sắp xếp theo Match Score; có bộ lọc theo score range; xem được tên, vị trí và điểm. |
| US-R03 | Là một Recruiter, tôi muốn **xem Skill Gap và Explanation của ứng viên** để hiểu rõ kết quả Matching. | Xem được breakdown Match Score, Missing Skills, Explanation từ AI; Explanation dễ hiểu, không phải số liệu thuần túy. |
| US-R04 | Là một Recruiter, tôi muốn **tạo Assessment cho một Job** để đánh giá sơ bộ ứng viên trước phỏng vấn chính thức. *(Additional)* | Tạo được Question Set; bật/tắt Assessment cho Job; xem được Assessment Report của từng Candidate; AI không tự quyết định đậu/rớt. |

---

## 8. Use Case

### 8.1 Candidate — Use Cases

```
Candidate
   │
   ├── UC-C01: Đăng ký tài khoản
   ├── UC-C02: Đăng nhập
   ├── UC-C03: Quản lý Profile
   ├── UC-C04: Upload CV (PDF)
   │           └── <<include>> UC-AI01: Trích xuất CV → JSON
   │           └── <<include>> UC-AI04: Sinh Embedding
   ├── UC-C05: Tìm kiếm Job
   ├── UC-C06: Xem gợi ý Job (Recommendation)
   │           └── <<include>> UC-AI05: Job Recommendation
   ├── UC-C07: Xem Match Score
   │           └── <<include>> UC-AI06: Tính Match Score
   │           └── <<include>> UC-AI07: Sinh Explanation
   ├── UC-C08: Xem Skill Gap
   │           └── <<include>> UC-AI08: Phân tích Skill Gap
   ├── UC-C09: Apply Job
   ├── UC-C10: Theo dõi Application
   └── UC-C11: Thực hiện Mock Interview
               └── <<include>> UC-AI09: Sinh câu hỏi phỏng vấn
               └── <<include>> UC-AI10: Adaptive Question
               └── <<include>> UC-AI11: Đánh giá câu trả lời
               └── <<include>> UC-AI12: Tổng hợp kết quả
```

### 8.2 Recruiter — Use Cases

```
Recruiter
   │
   ├── UC-R01: Đăng nhập
   ├── UC-R02: Quản lý Company Profile
   ├── UC-R03: Tạo / Chỉnh sửa / Xóa Job
   │           └── <<include>> UC-AI02: Trích xuất JD → JSON
   │           └── <<include>> UC-AI04: Sinh Embedding
   ├── UC-R04: Publish / Unpublish Job
   ├── UC-R05: Xem danh sách Candidate đã Apply
   │           └── <<include>> UC-AI06: Tính Match Score
   ├── UC-R06: Xem CV của Candidate
   ├── UC-R07: Xem Match Score + Skill Gap + Explanation
   ├── UC-R08: Xem Candidate Ranking
   ├── UC-R09: Cập nhật trạng thái Application
   └── UC-R10: Quản lý Assessment (<<extend>> — Additional Feature)
               └── UC-R10a: Tạo Question Set
               └── UC-R10b: Bật / Tắt Assessment cho Job
               └── UC-R10c: Xem Assessment Report
```

### 8.3 AI System — Use Cases (nội bộ)

```
AI System
   │
   ├── UC-AI01: Trích xuất CV PDF → JSON
   ├── UC-AI02: Trích xuất JD text → JSON
   ├── UC-AI03: Chuẩn hóa dữ liệu (Skills, Exp, Edu, Cert, Lang)
   ├── UC-AI04: Sinh Vector Embedding
   ├── UC-AI05: Job Recommendation
   ├── UC-AI06: Tính Match Score (Cosine Similarity + Weighted Score)
   ├── UC-AI07: Sinh Explanation (Matching)
   ├── UC-AI08: Phân tích Skill Gap + Gợi ý cải thiện
   ├── UC-AI09: Sinh câu hỏi phỏng vấn (CV + JD + Skill Gap)
   ├── UC-AI10: Điều chỉnh câu hỏi Adaptive (dựa vào lịch sử)
   ├── UC-AI11: Đánh giá câu trả lời → per-answer Feedback
   ├── UC-AI12: Tổng hợp kết quả phỏng vấn
   └── UC-AI13: Phân tích câu trả lời Assessment (<<extend>> — Additional)
```

---

## 9. Business Workflow

### 9.1 Candidate Workflow

```
[Candidate]
     │
     ▼
Đăng ký / Đăng nhập
     │
     ▼
Cập nhật Profile
     │
     ▼
Upload CV (PDF)
     │         └─ [AI Pipeline] PDF → Text → Gemini → JSON
     │                          └─ Sinh Embedding → Lưu pgvector
     ▼
Tìm kiếm Job / Xem gợi ý Job
     │         └─ [AI] Semantic Match CV ↔ tất cả Job → gợi ý Top-K
     ▼
Xem chi tiết Job
     │         └─ [AI] Tính Match Score (Cosine Similarity + Weighted)
     │         └─ [AI] Sinh Explanation
     │         └─ [AI] Phân tích Skill Gap + Gợi ý
     ▼
Apply Job
     │         └─ Tạo Application → Recruiter nhận notification
     ▼
Theo dõi Application
     │         └─ Trạng thái: Pending → Reviewing → Accepted/Rejected
     ▼
Mock Interview
     │
     ├─ Chọn CV + Job
     │
     ├─ [AI] Sinh câu hỏi đầu tiên (từ CV + JD + Skill Gap)
     │
     ├─ Candidate trả lời
     │         └─ [AI] Đánh giá câu trả lời → Feedback
     │         └─ [AI] Xác định chất lượng câu trả lời
     │
     ├─ [AI] Sinh câu hỏi tiếp theo (Adaptive — dựa vào lịch sử)
     │         └─ Nếu answer quality = poor → đào sâu chủ đề đó
     │         └─ Nếu answer quality = good → chuyển chủ đề mới
     │         └─ Ưu tiên hỏi về Skill Gap
     │
     ├─ Lặp lại N câu
     │
     └─ [AI] Tổng hợp kết quả + Overall Feedback
               └─ Lưu lịch sử phiên phỏng vấn
```

### 9.2 Recruiter Workflow

```
[Recruiter]
     │
     ▼
Đăng nhập
     │
     ▼
Tạo Company Profile
     │
     ▼
Tạo Job Description
     │         └─ [AI Pipeline] JD text → Gemini → JSON có cấu trúc
     │                          └─ Sinh Embedding → Lưu pgvector
     ▼
[Optional] Enable Assessment cho Job này
     │         └─ Tạo Question Set (tự soạn hoặc AI gợi ý)
     ▼
Publish Job
     │         └─ Job xuất hiện trong hệ thống cho Candidate tìm kiếm
     ▼
Nhận Application từ Candidate
     │         └─ [AI Tự động] Tính Match Score cho mỗi Application mới
     ▼
Xem Candidate Ranking
     │         └─ Sắp xếp theo Match Score giảm dần
     ▼
Xem chi tiết từng Candidate
     │         └─ CV đầy đủ
     │         └─ Match Score breakdown (Skills / Exp / Edu / Cert / Lang)
     │         └─ Explanation (AI giải thích)
     │         └─ Skill Gap (kỹ năng thiếu + gợi ý)
     ▼
[Nếu Assessment được bật]
     │         └─ Candidate thực hiện Assessment
     │         └─ [AI] Phân tích câu trả lời Assessment
     │         └─ Tính Assessment Score (Backend, không phải LLM)
     │         └─ Recruiter xem Assessment Report
     ▼
Recruiter cập nhật Application Status
     │         └─ Candidate nhận notification
     ▼
Recruiter ra quyết định (con người quyết định, AI chỉ hỗ trợ)
```

---

## 10. Định hướng xử lý AI

### 10.1 Nguyên tắc thiết kế AI trong hệ thống

> [!IMPORTANT]
> **Nguyên tắc cốt lõi:** LLM (Gemini) chỉ xử lý ngôn ngữ và giải thích — **không được phép tự quyết định Match Score hoặc kết quả tuyển dụng.**

| Việc LLM làm | Việc Backend làm |
|---|---|
| Trích xuất thông tin từ CV/JD | Tính Cosine Similarity |
| Chuẩn hóa ngôn ngữ (Skills, Exp,...) | Tính Match Score theo công thức |
| Sinh Explanation | Lưu và truy vấn Vector (pgvector) |
| Phân tích Skill Gap | Tính Weighted Score |
| Sinh câu hỏi phỏng vấn | Kiểm soát luồng interview |
| Đánh giá câu trả lời | Xác định số câu hỏi, kết thúc phiên |
| Tổng hợp Interview Summary | Lưu lịch sử hội thoại |

### 10.2 Pipeline CV/JD Processing

```
[Input: PDF file / JD text]
          │
          ▼
   Text Extraction          ← PyMuPDF (cho PDF)
          │
          ▼
   LLM: Parsing & Normalize ← Gemini Flash (JSON mode)
          │
   Output JSON:
   {
     "skills": ["Python", "FastAPI", "PostgreSQL"],
     "experience": [
       { "title": "Backend Developer", "years": 2, "domain": "web backend" }
     ],
     "education": [
       { "degree": "Bachelor", "field": "Computer Science" }
     ],
     "certificates": ["AWS Cloud Practitioner"],
     "languages": [{ "name": "English", "level": "B2" }]
   }
          │
          ▼
   Embedding Generation     ← text-embedding-004 (Google)
   (từng thành phần: skill, exp, edu,...)
          │
          ▼
   Lưu vào pgvector (PostgreSQL/Supabase)
          │
          ▼
   [Sẵn sàng cho Matching]
```

### 10.3 Semantic Matching Pipeline

```
[Trigger: Candidate xem Job / Apply Job]
          │
          ▼
   Load CV vectors + JD vectors từ pgvector
          │
          ▼
   Tính Cosine Similarity theo từng tiêu chí:
   ┌────────────────────────────────────────────────────────┐
   │ Skills:       pairwise match (CV skills vs JD skills)  │
   │ Experience:   similarity + so sánh số năm kinh nghiệm │
   │ Education:    similarity + so sánh cấp bậc bằng cấp   │
   │ Certificates: similarity matching                       │
   │ Languages:    rule-based (trực tiếp)                   │
   └────────────────────────────────────────────────────────┘
          │
          ▼
   Tính Weighted Match Score:
   Score = Skills×0.40 + Experience×0.25 + Education×0.20
         + Certificates×0.10 + Languages×0.05
   (Normalize: 0 – 100)
   
   ⚠️ Trọng số cụ thể sẽ được nghiên cứu và thống nhất ở tuần 2–3
          │
          ▼
   Xác định Skill Gap:
   Missing Skills = JD required skills không có trong CV
   (dựa trên ngưỡng similarity)
          │
          ▼
   LLM Sinh Explanation:
   Input = CV data + JD data + Score breakdown + Skill Gap
   Output = Giải thích ngôn ngữ tự nhiên (200-400 từ)
          │
          ▼
   Lưu kết quả Matching vào database
          │
          ▼
   [Trả về Frontend]
```

### 10.4 Adaptive Mock Interview Pipeline

```
[Candidate bắt đầu phiên phỏng vấn]
   Context: CV JSON + JD JSON + Skill Gap list
          │
          ▼
   [AI] Sinh câu hỏi đầu tiên
   Prompt strategy:
   - Kết hợp Technical + Behavioral
   - Ưu tiên hỏi về điểm nổi bật trong CV
          │
          ▼
   Candidate trả lời
          │
          ▼
   [AI] Đánh giá câu trả lời
   Output: {
     "quality": "good" | "fair" | "poor",
     "missing_points": ["..."],
     "feedback": "..."
   }
          │
          ▼
   [AI] Sinh câu hỏi tiếp theo (Adaptive logic):
   ┌─────────────────────────────────────────────────────┐
   │ Nếu quality = "poor"  → Đào sâu vào chủ đề đó      │
   │ Nếu quality = "fair"  → Follow-up hoặc chủ đề liên  │
   │ Nếu quality = "good"  → Chuyển chủ đề mới           │
   │ Ưu tiên: Skill Gap → Technical → Behavioral          │
   │ Luân phiên: Technical → Behavioral → Situational     │
   └─────────────────────────────────────────────────────┘
          │
          ▼
   Lặp lại (N câu hỏi hoặc giới hạn thời gian)
          │
          ▼
   [AI] Tổng hợp kết quả phiên
   Output: {
     "overall_assessment": "...",
     "strengths": ["..."],
     "areas_to_improve": ["..."],
     "suggested_resources": ["..."]
   }
          │
          ▼
   Lưu lịch sử phiên vào database
```

---

## 11. Định hướng AI Screening Assessment *(Additional Feature)*

> [!NOTE]
> Module này chưa được xác nhận là bắt buộc. **Cần xin ý kiến GVHD trước khi đưa vào phạm vi chính thức.** Nhóm trình bày như một định hướng mở rộng.

### 11.1 Quy trình dự kiến

```
[Recruiter tạo Job]
          │
          ▼
[Recruiter Enable Assessment cho Job này]
          │
          ▼
[Recruiter tạo Question Set]
   (Tự soạn hoặc AI hỗ trợ gợi ý câu hỏi)
          │
          ▼
[Candidate Apply Job]
          │
          ▼
[Nếu Job có Assessment] → Candidate thực hiện Assessment
          │
          ▼
[AI phân tích câu trả lời] ← Gemini API
          │
          ▼
[Backend tính Assessment Score]
   (Không để LLM tự cho điểm)
          │
          ▼
[Recruiter xem Assessment Report]
   (Điểm + Phân tích + Điểm mạnh/yếu)
          │
          ▼
[Recruiter ra quyết định] ← Con người quyết định
```

### 11.2 Nguyên tắc

- Assessment chỉ cung cấp **kết quả sàng lọc sơ bộ**, không tự động quyết định Candidate đậu/rớt.
- AI phân tích chất lượng câu trả lời, **Backend tính điểm** dựa trên phân tích đó.
- Recruiter luôn là người ra quyết định cuối cùng.

---

## 12. Thống nhất phạm vi cuối tuần 1

### Core Features (Must Have — tuần 5 đến 12)

| # | Chức năng |
|---|---|
| 1 | Authentication & RBAC (Candidate / Recruiter) |
| 2 | Candidate Management (Profile) |
| 3 | CV Management (Upload PDF, nhiều phiên bản, chọn active) |
| 4 | Job Management (CRUD, Publish/Unpublish) |
| 5 | Application (Apply, theo dõi trạng thái) |
| 6 | CV–JD Semantic Matching |
| 7 | Match Score (theo từng tiêu chí, Weighted) |
| 8 | Skill Gap Analysis |
| 9 | Explanation (AI sinh ngôn ngữ tự nhiên) |
| 10 | Job Recommendation |
| 11 | Adaptive Mock Interview |
| 12 | Notification (email hoặc in-app) |
| 13 | Candidate Ranking (cho Recruiter) |

### Additional Feature (Could Have — nếu đủ thời gian)

| # | Chức năng | Điều kiện |
|---|---|---|
| 1 | AI Screening Assessment | Cần xin ý kiến GVHD; triển khai sau tuần 12 nếu có thời gian |

### Ngoài phạm vi (Out of Scope — không triển khai)

| # | Chức năng | Lý do |
|---|---|---|
| 1 | Suspicious Behavior Monitoring | Không có trong đặc tả gốc; nhạy cảm pháp lý |
| 2 | Camera Monitoring | Phức tạp, rủi ro quyền riêng tư |
| 3 | Tab Switching / Window Blur Detection | Kỹ thuật phức tạp, kết luận không đáng tin cậy |
| 4 | Risk Score tự động | AI không được tự kết luận gian lận |

---

## 13. Technology Stack dự kiến (xác nhận tuần 2)

| Thành phần | Công nghệ dự kiến | Ghi chú |
|---|---|---|
| Frontend | Next.js 14 (App Router) | TypeScript, Tailwind CSS |
| Backend | FastAPI (Python) | Async, Pydantic, tự sinh Swagger |
| Database | PostgreSQL (Supabase) | Managed, free tier đủ cho project |
| Vector Storage | pgvector (trên Supabase) | Extension của PostgreSQL |
| LLM | Google Gemini 1.5 Flash | Free tier, 1M token context |
| Embedding | text-embedding-004 (Google) | 768 dimensions, free |
| PDF Parsing | PyMuPDF (fitz) | Python library |
| File Storage | Supabase Storage | Lưu CV PDF |
| Email | Resend hoặc SendGrid | Free tier |
| Deployment | Vercel (FE) + Railway/Render (BE) | Production |
| Version Control | Git + GitHub | Repository riêng cho FE và BE |

> [!NOTE]
> Technology stack sẽ được xác nhận chính thức sau tuần 2 (Nghiên cứu công nghệ & Thiết kế kiến trúc).

---

## 14. Tóm tắt mức độ hoàn thành tuần 1

| Hạng mục | % Hoàn thành | Ghi chú |
|---|---|---|
| Xác định bài toán | 100% | ✅ Đầy đủ |
| Xác định Actor & đối tượng | 100% | ✅ Đầy đủ |
| Phạm vi hệ thống (Module) | 100% | ✅ Đầy đủ |
| Functional Requirements | 100% | ✅ Chi tiết theo từng Actor |
| Non-functional Requirements | 100% | ✅ Có mục tiêu cụ thể |
| User Story | 90% | ✅ Sơ bộ đủ; cần bổ sung Acceptance Criteria chi tiết |
| Use Case | 80% | ✅ Đã liệt kê; cần vẽ Use Case Diagram (tuần 3) |
| Business Workflow | 80% | ✅ Đã mô tả text; cần vẽ Activity Diagram (tuần 3) |
| Định hướng AI | 100% | ✅ Rõ ràng, có nguyên tắc thiết kế |
| Thống nhất phạm vi | 100% | ✅ Core / Additional / Out of Scope rõ ràng |
| **Tổng thể tuần 1** | **~95%** | Còn lại: vẽ diagram (tuần 3) |

---

## 15. Việc cần làm tiếp theo

| Tuần | Công việc chính |
|---|---|
| **Tuần 2** | Nghiên cứu Gemini API, pgvector, Semantic Matching; thiết kế kiến trúc và AI Pipeline |
| **Tuần 3** | Thiết kế ERD, Class Diagram, Sequence Diagram; vẽ Use Case Diagram, Activity Diagram; bắt đầu viết Chương 1–2 báo cáo |
| **Tuần 4** | Thiết kế UI/UX (Wireframe); setup dự án (Git, môi trường, chuẩn code) |
| **Tuần 5** | Bắt đầu code: Auth, JWT, RBAC, tích hợp PostgreSQL/Supabase |

---

*Báo cáo được tổng hợp và hoàn chỉnh ngày 21/08/2026*  
*Dựa trên kết quả làm việc tuần 1: 08/08/2026 – 14/08/2026*
