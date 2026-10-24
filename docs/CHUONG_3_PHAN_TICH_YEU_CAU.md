# CHƯƠNG 3: PHÂN TÍCH YÊU CẦU (REQUIREMENTS ANALYSIS)

## 3.1 Yêu cầu từ người dùng (User Requirements)

Hệ thống JobMatch AI phục vụ 3 nhóm tác nhân chính (Stakeholders). Mỗi nhóm tác nhân có vai trò và kỳ vọng nghiệp vụ riêng biệt:

---

> **[CHÈN HÌNH 3.1 TẠI ĐÂY]**  
> **Hình 3.1: Sơ đồ cấu trúc các bên liên quan (Stakeholders) trong hệ thống JobMatch AI**

*Mô tả sơ đồ:* Sơ đồ Hình 3.1 thể hiện cấu trúc 3 nhóm tác nhân chính bao gồm: Nhóm Ứng viên (Candidate) tập trung vào việc quản lý hồ sơ, đo lường độ phù hợp và luyện phỏng vấn; Nhóm Nhà tuyển dụng (Recruiter) tập trung vào đăng tin tuyển dụng, tiếp nhận sàng lọc ứng viên và quản lý quy trình phỏng vấn; Nhóm Quản trị viên (Admin) chịu trách nhiệm quản trị tài khoản, kiểm duyệt nội dung, giám sát hạ tầng và thiết lập hạn ngạch tài nguyên AI.

---

### 3.1.1 Phân tích chi tiết vai trò và yêu cầu của từng nhóm tác nhân

#### A. Nhóm Ứng viên («Candidate» [ỨNG VIÊN - CANDIDATE])
Là nhóm người dùng đầu cuối (B2C), sử dụng nền tảng để tìm kiếm cơ hội việc làm phù hợp, nâng cao năng lực ứng tuyển và tối ưu hóa hồ sơ cá nhân:
1. **Tải lên & quản lý CV (Multi-CV Management):**
   - Ứng viên có nhu cầu lưu trữ nhiều phiên bản CV (ví dụ: CV chuyên môn Frontend, CV Fullstack, CV Tiếng Anh/Tiếng Việt) để ứng tuyển linh hoạt vào các vị trí khác nhau mà không làm nhiễu hồ sơ gốc.
   - Yêu cầu hệ thống hỗ trợ định dạng PDF chuẩn, dung lượng tối đa 10 MB, kiểm tra mã độc và đảm bảo tính an toàn dữ liệu cá nhân.
   - Hệ thống tự động nhận diện tài liệu trùng lặp để tiết kiệm thời gian xử lý và bảo vệ hồ sơ thủ công (chỉ tự động điền thông tin ở lần đầu tiên đăng ký tài khoản).
2. **Đo lường độ phù hợp CV-JD (Match Scoring & Skill Gap):**
   - Ứng viên cần biết chính xác mình phù hợp bao nhiêu phần trăm với một công việc cụ thể trước khi quyết định nộp đơn, tránh việc ứng tuyển rải rác không hiệu quả.
   - Yêu cầu hệ thống cung cấp điểm số tương thích đa chiều: Kỹ năng chuyên môn, kinh nghiệm thực chiến, trình độ học vấn.
   - Cung cấp lời giải thích tự nhiên (Natural Language Explanation), chỉ rõ danh sách kỹ năng còn thiếu (Skill Gap) và hướng dẫn cải thiện CV để tăng tỷ lệ trúng tuyển.
3. **Giả lập phỏng vấn AI (Adaptive Mock Interview):**
   - Ứng viên cần một môi trường luyện tập phỏng vấn thực tế, phản hồi nhanh để khắc phục điểm yếu và rèn luyện tâm lý trước khi bước vào buổi phỏng vấn chính thức.
   - Hệ thống đóng vai trò Nhà tuyển dụng kỹ thuật, đưa ra câu hỏi bám sát điểm yếu trong CV đối chiếu với JD mục tiêu.
   - Nhận phản hồi tức thì (Instant Feedback) sau mỗi câu trả lời (phân tích điểm đạt, điểm thiếu sót, gợi ý cấu trúc STAR) và xuất báo cáo tổng hợp sau khi hoàn thành phiên phỏng vấn.
4. **Theo dõi trạng thái nộp (Application Tracking & Locking):**
   - Ứng viên cần theo dõi minh bạch vòng đời của hồ sơ theo thời gian thực: Đã nộp (APPLIED), Đang sàng lọc (SCREENING), Danh sách ngắn (SHORTLISTED), Mời phỏng vấn (INTERVIEW), Chấp nhận tuyển dụng (ACCEPTED) hoặc Từ chối (REJECTED).
   - Có quyền cập nhật đổi file CV khi đơn còn ở bước tiếp nhận ban đầu, đồng thời tuân thủ quy định khóa hồ sơ bất biến một khi Nhà tuyển dụng đã bắt đầu quy trình đánh giá.

#### B. Nhóm Nhà tuyển dụng («Recruiter» [NHÀ TUYỂN DỤNG - RECRUITER])
Là nhóm khách hàng doanh nghiệp (B2B), chịu trách nhiệm vận hành công tác tuyển dụng nhân sự cho tổ chức:
1. **Đăng tin tuyển dụng (JD Management):**
   - Nhà tuyển dụng cần công cụ soạn thảo, thiết lập tiêu chí tuyển dụng (tiêu đề, địa điểm, mức lương, số năm kinh nghiệm, kỹ năng cốt lõi bắt buộc và ưu tiên).
   - Hệ thống tự động phân tích và chuẩn hóa văn bản JD thành các trường dữ liệu có cấu trúc phục vụ việc tìm kiếm ngữ nghĩa.
   - Quản lý vòng đời tin tuyển dụng linh hoạt: Bản nháp (DRAFT), Đang công khai (PUBLISHED), Tạm dừng nhận đơn (CLOSED), Lưu trữ lịch sử (ARCHIVED).
2. **Tiếp nhận & lọc ứng viên (Candidate Screening & Ranking):**
   - Khi có hàng trăm hồ sơ nộp về, Nhà tuyển dụng cần danh sách ứng viên được xếp hạng tự động từ cao xuống thấp dựa trên điểm số tương thích ngữ nghĩa (Semantic Fast Match).
   - Hỗ trợ bộ lọc nâng cao theo khoảng điểm, kỹ năng, kinh nghiệm và trạng thái xét duyệt để nhanh chóng tiếp cận nhóm ứng viên tiềm năng nhất.
3. **Xem báo cáo phân tích AI (Bar Raiser Vetting):**
   - Nhà tuyển dụng cần báo cáo thẩm định chuyên sâu từ AI độc lập: Phân tích các "cờ đỏ" (Red Flags) bất thường về số năm kinh nghiệm hoặc tính nhất quán trong hồ sơ.
   - Hệ thống tự động gợi ý bộ câu hỏi phỏng vấn khai thác sâu vào các điểm nghi vấn trong CV ứng viên để hội đồng tuyển dụng sử dụng trực tiếp trong vòng phỏng vấn.
   - Đảm bảo bảo mật Zero Data Leakage: Báo cáo thẩm định và câu hỏi phỏng vấn của Nhà tuyển dụng là tuyệt mật, ứng viên không thể nhìn thấy.
4. **Quản lý quy trình phỏng vấn (Interview Pipeline & Status Workflow):**
   - Thực hiện chuyển trạng thái hồ sơ theo đúng quy trình xét duyệt của công ty, ghi chú đánh giá nội bộ của hội đồng tuyển dụng.
   - Khi chuyển trạng thái xét duyệt, hệ thống tự động khóa tính năng thay đổi CV của ứng viên nhằm đảm bảo tính toàn vẹn và công bằng của dữ liệu đánh giá.

#### C. Nhóm Quản trị viên («Admin» [QUẢN TRỊ VIÊN - ADMIN])
Là đội ngũ vận hành hệ thống, chịu trách nhiệm bảo đảm an toàn, ổn định và tuân thủ chính sách của nền tảng:
1. **Quản trị tài khoản (User & IAM Management):**
   - Quản lý danh sách người dùng, kích hoạt hoặc khóa tài khoản khi có dấu hiệu vi phạm điều khoản dịch vụ.
   - Phân quyền nghiêm ngặt dựa trên vai trò (RBAC) gồm CANDIDATE, RECRUITER, ADMIN.
2. **Kiểm duyệt tin tuyển dụng (Job Content Moderation):**
   - Giám sát các tin tuyển dụng được đăng tải trên nền tảng, ngăn chặn tin tuyển dụng ảo, nội dung lừa đảo, đa cấp hoặc vi phạm pháp luật lao động.
   - Có quyền gỡ bỏ hoặc chuyển trạng thái tin tuyển dụng về CLOSED hoặc ARCHIVED.
3. **Giám sát hệ thống & AI (System & Pipeline Monitoring):**
   - Theo dõi trạng thái hoạt động của cụm dịch vụ: Java Spring Boot Core, Python FastAPI AI Service, cơ sở dữ liệu PostgreSQL + pgvector, hàng đợi tin nhắn Apache Kafka.
   - Giám sát độ trễ xử lý sự kiện (Kafka Consumer Lag), tỷ lệ thành công của các pipeline bóc tách CV và tỷ lệ Cache Hit của bộ đệm Deduplication.
4. **Cấu hình hạn mức (Quota & Token Governance):**
   - Thiết lập và quản lý hạn ngạch gọi API mô hình ngôn ngữ lớn (Gemini LLM) cho từng gói tài khoản để kiểm soát ngân sách vận hành.
   - Cấu hình số lượt yêu cầu tối đa (Rate Limiting) cho tính năng Deep Match và Mock Interview nhằm chống tấn công từ chối dịch vụ và lạm dụng tài nguyên.

---

### 3.1.2 Bảng phân tích User Stories và Tiêu chí chấp nhận (Acceptance Criteria)

Các yêu cầu người dùng được cụ thể hóa thành hệ thống User Stories chuẩn hóa theo định dạng Agile kèm kịch bản nghiệm thu kiểm thử (Given - When - Then):

| Mã Story | Tác nhân | Câu chuyện người dùng (User Story) | Tiêu chí chấp nhận (Acceptance Criteria) |
| :---: | :---: | :--- | :--- |
| **US-C01** | Candidate | Là một Ứng viên, tôi muốn tải lên CV dạng PDF để hệ thống tự động trích xuất thông tin kỹ năng và học vấn. | **Given:** Ứng viên đã đăng nhập tài khoản hợp lệ.<br>**When:** Tải lên file PDF dung lượng $\le 10\text{ MB}$.<br>**Then:** Hệ thống lưu file an toàn, kiểm tra hash chống trùng lặp, bóc tách cấu trúc JSON trong $\le 15\text{ giây}$ và chuyển trạng thái PARSED. |
| **US-C02** | Candidate | Là một Ứng viên, tôi muốn xem điểm tương thích và kỹ năng còn thiếu với một JD để biết mình cần bổ sung gì. | **Given:** Ứng viên có ít nhất 1 CV hợp lệ.<br>**When:** Mở trang chi tiết một công việc.<br>**Then:** Hiển thị điểm Fast Match (0-100%), danh sách Missing Skills và phân tích chi tiết Career Coach từ AI. |
| **US-C03** | Candidate | Là một Ứng viên, tôi muốn tham gia phỏng vấn thử với AI để luyện phản xạ trả lời câu hỏi chuyên môn. | **Given:** Ứng viên chọn 1 CV và 1 JD mục tiêu.<br>**When:** Bấm "Bắt đầu phỏng vấn".<br>**Then:** AI đặt câu hỏi chuyên môn thích ứng; ứng viên trả lời; AI phản hồi nhận xét tức thì và chuyển câu tiếp theo; xuất báo cáo tổng kết sau buổi phỏng vấn. |
| **US-C04** | Recruiter | Là một Nhà tuyển dụng, tôi muốn đăng tin tuyển dụng mới với các yêu cầu kỹ thuật rõ ràng. | **Given:** Recruiter thuộc công ty đã kích hoạt.<br>**When:** Soạn thảo tiêu đề, mô tả, kỹ năng và bấm "Xuất bản".<br>**Then:** Công việc chuyển trạng thái PUBLISHED, AI tự động vector hóa JD và kích hoạt sự kiện Kafka thông báo. |
| **US-C05** | Recruiter | Là một Nhà tuyển dụng, tôi muốn danh sách ứng viên nộp đơn được tự động xếp hạng theo độ tương thích. | **Given:** Tin tuyển dụng có ứng viên nộp hồ sơ.<br>**When:** Recruiter truy cập bảng quản lý đơn ứng tuyển.<br>**Then:** Danh sách hiển thị tự động sắp xếp theo điểm Fast Match giảm dần, có gắn cờ trạng thái xử lý rõ ràng. |
| **US-C06** | Recruiter | Là một Nhà tuyển dụng, tôi muốn nhận báo cáo thẩm định AI chuyên sâu cho một ứng viên cụ thể. | **Given:** Đơn ứng tuyển đang ở trạng thái hợp lệ.<br>**When:** Recruiter yêu cầu "AI Bar Raiser Vetting".<br>**Then:** Hệ thống hiển thị phân tích rủi ro hồ sơ (Red Flags) và bộ câu hỏi phỏng vấn chuyên biệt dành riêng cho nhà tuyển dụng. |
| **US-C07** | Admin | Là một Quản trị viên, tôi muốn kiểm soát hạn mức gọi AI để bảo vệ ngân sách vận hành hệ thống. | **Given:** Đăng nhập với quyền ADMIN.<br>**When:** Thiết lập hạn ngạch Token hoặc lượt gọi/ngày cho người dùng.<br>**Then:** Hệ thống tự động từ chối yêu cầu vượt hạn mức với thông báo Rate Limit rõ ràng. |

---

## 3.2 Yêu cầu chức năng (Functional Requirements)

Hệ thống JobMatch AI được tổ chức thành 8 phân hệ chức năng chính:

### 3.2.1 FR-M01: Quản trị Định danh & Xác thực (Auth & RBAC)
- **FR-01.1 (Đăng ký tài khoản phân vai):** Cho phép người dùng đăng ký tài khoản với vai trò rõ ràng: `ROLE_CANDIDATE` hoặc `ROLE_RECRUITER`. Hệ thống xác thực tính hợp lệ của định dạng email và độ phức tạp mật khẩu.
- **FR-01.2 (Mã hóa mật khẩu an toàn):** Áp dụng thuật toán băm mật khẩu một chiều Argon2id (hoặc BCrypt cấu hình vòng lặp cao), chống tấn công vét cạn và dò từ điển.
- **FR-01.3 (Quản lý phiên làm việc với JWT Rotation):** Sinh cặp Access Token (thời hạn 15-30 phút) và Refresh Token (thời hạn 7 ngày). Hỗ trợ cơ chế thu hồi token khi đăng xuất.
- **FR-01.4 (Kiểm soát truy cập dựa trên vai trò - RBAC):** Phân định ranh giới tài nguyên tuyệt đối giữa 3 vai trò:
  - `CANDIDATE`: Chỉ truy cập hồ sơ cá nhân, CV của mình, nộp đơn và luyện phỏng vấn.
  - `RECRUITER`: Chỉ xem các đơn nộp vào công ty của mình, quản lý JD của công ty mình.
  - `ADMIN`: Quản trị toàn hệ thống, kiểm duyệt nội dung và giám sát hạ tầng.

### 3.2.2 FR-M02: Quản lý Hồ sơ Ứng viên & CV Đa phiên bản (Candidate & Multi-CV)
- **FR-02.1 (Tải lên CV PDF an toàn):** Hỗ trợ upload file định dạng PDF, kích thước $\le 10\text{ MB}$. Kiểm tra Magic Bytes chống giả mạo định dạng. Tên file lưu trên ổ cứng được thay bằng UUIDv4 để triệt tiêu lỗ hổng Path Traversal.
- **FR-02.2 (Cơ chế chống trùng lặp 2 tầng - Two-Tier Deduplication):**
  - *Tầng 1 (Binary Hash):* Backend tính `SHA-256(file_bytes)`. Nếu hash trùng với file ứng viên đã tải trước đó, hệ thống tái sử dụng ngay kết quả bóc tách trong vòng $< 2\text{ ms}$, không gọi AI.
  - *Tầng 2 (Normalized Text Hash):* Khi file được xuất lại khác metadata nhưng nội dung giống nhau 100%, AI Service tính `SHA-256(normalized_text)` để tái sử dụng vector có sẵn, tiết kiệm 100% token LLM.
- **FR-02.3 (Bóc tách dữ liệu có cấu trúc qua AI):** AI Service sử dụng `pypdf` đọc văn bản thô và đưa qua Gemini Structured Outputs để trích xuất thành JSON chuẩn: Kỹ năng (technical skills, soft skills), Kinh nghiệm làm việc (work experience), Học vấn (education), Chứng chỉ (certifications).
- **FR-02.4 (Vòng đời trạng thái CV - CvStatus):** Quản lý trạng thái CV chính xác theo mã nguồn: `UPLOADED` $\to$ `PARSING` $\to$ `PARSED` (hoặc `FAILED`); cho phép đánh dấu CV hoạt động (`ACTIVE`) hoặc lưu trữ (`ARCHIVED`).
- **FR-02.5 (Bảo vệ hồ sơ chỉnh sửa thủ công):** Tính năng Auto-fill từ CV vào bảng hồ sơ `candidate_profiles` chỉ được kích hoạt một lần duy nhất khi người dùng mới tạo tài khoản (Onboarding). Các lần tải CV sau chỉ tạo bản ghi `cvs` mới, không bao giờ ghi đè lên các chỉnh sửa thủ công của ứng viên.

### 3.2.3 FR-M03: Quản lý Tuyển dụng & Vòng đời JD (Recruitment & Job Lifecycle)
- **FR-03.1 (Hồ sơ công ty):** Quản lý thông tin doanh nghiệp: Tên công ty, logo, địa chỉ, website, quy mô nhân sự và mô tả văn hóa làm việc.
- **FR-03.2 (Soạn thảo và đăng tin tuyển dụng):** Nhập thông tin việc làm gồm: Tiêu đề, vị trí, cấp bậc (`JobLevel`: INTERN, FRESHER, JUNIOR, MIDDLE, SENIOR, LEAD), loại hình làm việc (`JobType`: FULL_TIME, PART_TIME, CONTRACT, REMOTE, HYBRID), dải lương và yêu cầu công việc.
- **FR-03.3 (Bóc tách tiêu chí JD tự động):** AI Service tự động phân loại yêu cầu công việc thành 2 nhóm: Kỹ năng bắt buộc (Must-have) và Kỹ năng ưu tiên (Nice-to-have) phục vụ tính điểm tương thích.
- **FR-03.4 (Máy trạng thái tin tuyển dụng - JobStatus):** Hỗ trợ chuyển tiếp trạng thái theo chuẩn:
  - `DRAFT`: Đang biên tập nội dung, chưa hiển thị công khai.
  - `PUBLISHED`: Đang mở nhận hồ sơ, đưa vào hệ thống tìm kiếm và so khớp.
  - `CLOSED`: Tạm dừng nhận hồ sơ ứng tuyển.
  - `ARCHIVED`: Đã kết thúc đợt tuyển dụng và lưu trữ lịch sử.
- **FR-03.5 (Quản lý phiên bản JD - Job Versioning):** Khi Nhà tuyển dụng thay đổi các yêu cầu cốt lõi của công việc đã công bố, hệ thống tự động tăng `jobs.version` để đảm bảo tính nhất quán của dữ liệu đánh giá lịch sử.

### 3.2.4 FR-M04: So khớp Thông minh Đa tầng (Two-Tier Hybrid Matching Engine)
- **FR-04.1 (Tầng 1 - Fast Match bằng Vector Cosine Similarity):**
  - Hệ thống vector hóa 6 phân đoạn độc lập của CV và JD bằng mô hình `text-embedding-004` (không gian 768 chiều).
  - Sử dụng chỉ mục HNSW trên PostgreSQL `pgvector` để tính toán độ tương đồng Cosine theo trọng số:
    $$\text{FastMatchScore} = w_s \cdot \text{Sim}_{\text{skills}} + w_e \cdot \text{Sim}_{\text{exp}} + w_d \cdot \text{Sim}_{\text{edu}}$$
  - Trả về kết quả trong thời gian tính bằng mili-giây, phục vụ lọc và xếp hạng ứng viên tức thì.
- **FR-04.2 (Tầng 2 - Deep Match B2C: Career Coach cho Ứng viên):**
  - Áp dụng kỹ thuật Fast Hint Token Pruning (chỉ đưa các điểm nghi vấn và độ lệch kỹ năng từ Fast Match vào prompt, cắt giảm ~70% token đầu vào).
  - AI đóng vai trò chuyên gia tư vấn nghề nghiệp: Giải thích nguyên nhân điểm số, chỉ rõ các kỹ năng còn thiếu (Skill Gap) và hướng dẫn cải thiện CV. Dữ liệu lưu độc lập tại bảng `candidate_job_insights`.
- **FR-04.3 (Tầng 2 - Deep Match B2B: Bar Raiser Vetting cho Doanh nghiệp):**
  - AI đóng vai trò chuyên gia thẩm định kỹ thuật: Phát hiện các điểm bất thường ("cờ đỏ" - Red Flags), đánh giá mức độ tương xứng giữa số năm kinh nghiệm và chiều sâu dự án, tự động sinh bộ câu hỏi phỏng vấn chuyên sâu cho hội đồng tuyển dụng. Dữ liệu lưu độc lập tại bảng `recruiter_application_screenings`.
  - Cam kết Zero Data Leakage: Ứng viên không thể xem dữ liệu thẩm định và bộ câu hỏi phỏng vấn của Nhà tuyển dụng; Nhà tuyển dụng không xem các ghi chú cải thiện riêng tư của ứng viên.

### 3.2.5 FR-M05: Gợi ý Việc làm Cá nhân hóa (Hybrid Recommendation System)
- **FR-05.1 (Gợi ý việc làm thời gian thực):** Sử dụng vector đại diện năng lực cá nhân `candidate_profile_embeddings` để quét tìm và gợi ý Top-K công việc có độ tương đồng cao nhất đang mở tuyển (`PUBLISHED`).
- **FR-05.2 (Bộ lọc cứng kết hợp):** Lọc theo các tiêu chí thực tế: Địa điểm làm việc, hình thức làm việc (Remote/Hybrid), dải lương mong muốn.
- **FR-05.3 (Cập nhật định kỳ Batch Recommender):** Tiến trình Cron định kỳ tính toán trước ma trận gợi ý việc làm cho các người dùng thường xuyên hoạt động, lưu vào bảng đệm để thời gian tải trang gợi ý $< 300\text{ ms}$.

### 3.2.6 FR-M06: Quản lý Đơn ứng tuyển & Khóa trạng thái (Application Lifecycle & Status-Based Locking)
- **FR-06.1 (Nộp đơn ứng tuyển):** Cho phép ứng viên chọn 1 bản CV cụ thể từ danh sách CV của mình để nộp vào công việc đang mở tuyển. Khi nộp, hệ thống chụp nhanh (Snapshot) điểm Fast Match lưu vào bảng `application_matches`.
- **FR-06.2 (Máy trạng thái đơn ứng tuyển - ApplicationStatus):** Hỗ trợ luồng chuyển đổi trạng thái nghiêm ngặt bám sát logic `ApplicationService.java`:
  $$\text{APPLIED} \longrightarrow \text{SCREENING} \longrightarrow \text{SHORTLISTED} \longrightarrow \text{INTERVIEW} \longrightarrow \text{ACCEPTED} \;\big/\; \text{REJECTED}$$
  *(Lưu ý: Có thể chuyển sang REJECTED từ bất kỳ trạng thái nào; có thể chuyển thẳng từ APPLIED sang SHORTLISTED).*
- **FR-06.3 (Cơ chế Khóa trạng thái - Status-Based Locking):**
  - Khi đơn ở trạng thái `APPLIED`, ứng viên được phép đổi file CV đã nộp. Hệ thống cập nhật CV và đánh dấu cờ tính toán lại.
  - Ngay khi Nhà tuyển dụng chuyển trạng thái đơn sang bất kỳ trạng thái nào khác `APPLIED` (như `SCREENING`, `SHORTLISTED`), thuộc tính `is_locked` lập tức chuyển thành `true`.
  - Mọi yêu cầu thay đổi file CV sau khi đã bị khóa sẽ bị hệ thống chặn lại và ném ngoại lệ `ApplicationLockedException` (HTTP 409 Conflict: *"Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV"*).

### 3.2.7 FR-M07: Giả lập Phỏng vấn Tương tác Thích ứng (Adaptive AI Mock Interview)
- **FR-07.1 (Khởi tạo phiên phỏng vấn thông minh):** Thiết lập phiên phỏng vấn tương tác dựa trên: CV ứng viên đã chọn + JD công việc mục tiêu + Danh sách lỗ hổng kỹ năng (Skill Gap) đã phát hiện từ bước so khớp.
- **FR-07.2 (Dẫn dắt câu hỏi thích ứng - Adaptive Questioning):**
  - AI sinh câu hỏi đầu tiên theo ngữ cảnh.
  - Dựa trên câu trả lời của ứng viên: Nếu trả lời sơ sài $\to$ AI hỏi đào sâu (Drill-down); nếu trả lời tốt $\to$ AI nâng cao độ khó hoặc chuyển sang khía cạnh kỹ năng khác.
- **FR-07.3 (Phản hồi đánh giá theo lượt - Per-turn Feedback):** Sau mỗi lượt trả lời, hệ thống chấm điểm nhanh và đưa ra nhận xét: Điểm đạt, điểm thiếu sót, gợi ý cách trả lời chuẩn theo mô hình STAR.
- **FR-07.4 (Báo cáo tổng kết phiên phỏng vấn):** Khi kết thúc phiên (5-7 câu), AI tổng hợp toàn bộ lịch sử trao đổi, xuất báo cáo điểm số tổng quan (0-100), đánh giá năng lực tư duy, giao tiếp và đề xuất lộ trình ôn tập.

### 3.2.8 FR-M08: Quản trị Hệ thống & Sự kiện Bất đồng bộ (Admin & Event-driven Bus)
- **FR-08.1 (Giao tiếp bất đồng bộ qua Apache Kafka):** Tách rời các tác vụ nặng khỏi luồng xử lý web chính bằng các sự kiện: `CV_UPLOADED`, `JOB_PUBLISHED`, `APPLICATION_CREATED`, `APPLICATION_STATUS_CHANGED`, `APPLICATION_CV_UPDATED`. Đảm bảo hệ thống phản hồi tức thì cho người dùng.
- **FR-08.2 (Bảng điều khiển quản trị Admin):** Cung cấp giao diện quản lý người dùng, duyệt/hạ tin tuyển dụng, xem nhật ký kiểm toán hệ thống.
- **FR-08.3 (Quản trị hạn mức API & Chi phí AI):** Kiểm soát số lượt gọi Deep Match và Mock Interview của từng tài khoản, ngăn chặn lạm dụng và bảo vệ ngân sách API Gemini.

---

## 3.3 Yêu cầu phi chức năng (Non-Functional Requirements)

Bảng phân tích chi tiết các yêu cầu phi chức năng của hệ thống:

| Nhóm yêu cầu | Mã NFR | Nội dung yêu cầu chi tiết | Chỉ số định lượng (Target Metric) |
| :--- | :---: | :--- | :--- |
| **Hiệu năng & Độ trễ (Performance)** | **NFR-P01** | Thời gian phản hồi API CRUD thông thường | $95\text{th percentile} \le 500\text{ ms}$ |
| | **NFR-P02** | Tốc độ phát hiện file trùng lặp (Deduplication) | $\le 2\text{ ms}$ (không phát sinh token AI) |
| | **NFR-P03** | Thời gian xử lý Pipeline bóc tách CV và tạo Vector | $\le 15 - 20\text{ giây}$ |
| | **NFR-P04** | Tốc độ tính toán Fast Match Cosine trên pgvector | $\le 200\text{ ms}$ cho $10.000$ việc làm |
| | **NFR-P05** | Độ trễ phản hồi mỗi lượt hỏi đáp Mock Interview | $\le 3 - 5\text{ giây}$ |
| | **NFR-P06** | Mức độ cắt giảm token qua Fast Hint Token Pruning | Giảm $60\% - 75\%$ lượng token đầu vào LLM |
| **Bảo mật & An toàn (Security)** | **NFR-S01** | Mã hóa mật khẩu người dùng | Argon2id với độ phức tạp cao |
| | **NFR-S02** | Quản lý phiên làm việc | JWT Token Rotation (Access 15p, Refresh 7d) |
| | **NFR-S03** | Cách ly dữ liệu tuyển dụng (Zero Data Leakage) | Phân tách bảng B2C vs B2B, chặn rò rỉ 100% |
| | **NFR-S04** | Bảo mật tải file & phòng chống Path Traversal | Băm UUIDv4, kiểm tra Magic Bytes PDF |
| | **NFR-S05** | Mã hóa đường truyền và bảo vệ API Key | HTTPS/TLS 1.3, API Key lưu tại `.env` an toàn |
| **Khả năng mở rộng (Scalability)** | **NFR-SC01** | Khả năng chịu tải đồng thời | $\ge 1.000$ người dùng đồng thời (Concurrent Users) |
| | **NFR-SC02** | Khả năng tiếp nhận đơn ứng tuyển | $\ge 100$ đơn nộp/phút không nghẽn hệ thống |
| | **NFR-SC03** | Khả năng mở rộng cơ sở dữ liệu vector | Đảm bảo hiệu năng truy vấn trên $\ge 500.000$ CVs |
| **Độ tin cậy & Sẵn sàng (Reliability)** | **NFR-R01** | Tỷ lệ khả dụng của toàn hệ thống (Uptime) | Đạt tối thiểu $99.5\%$ |
| | **NFR-R02** | Tính toàn vẹn dữ liệu ứng tuyển (Status Lock) | $100\%$ tuân thủ khóa hồ sơ khi $\ge$ `SCREENING` |
| | **NFR-R03** | Tỷ lệ bao phủ kiểm thử tự động (Test Coverage) | Đạt $\ge 85\%$ kiểm thử cho các module cốt lõi |

---

## 3.4 Sơ đồ Use Case và các sơ đồ UML (Use Case & UML Diagrams)

### 3.4.1 Sơ đồ Use Case tổng thể toàn hệ thống

---

> **[CHÈN HÌNH 3.2 TẠI ĐÂY]**  
> **Hình 3.2: Sơ đồ Use Case tổng thể toàn hệ thống JobMatch AI**

*Mô tả sơ đồ:* Sơ đồ Hình 3.2 thể hiện tổng quan tương tác giữa 3 tác nhân người dùng (Ứng viên, Nhà tuyển dụng, Quản trị viên) và tác nhân hệ thống tự động (Dịch vụ AI). Các quan hệ `<<include>>` biểu thị các tác vụ phân tích AI tự động được kích hoạt khi người dùng tải CV, đăng tin hoặc luyện phỏng vấn.

---

### 3.4.2 Bảng đặc tả chi tiết các Use Case cốt lõi

#### A. Đặc tả Use Case UC-C02: Tải lên và Bóc tách CV Đa phiên bản

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-C02** |
| **Tên Use Case** | Tải lên và Quản lý CV Đa phiên bản (Upload & Manage Multi-CV) |
| **Tác nhân** | Ứng viên (Candidate), Hỗ trợ: AI Extraction Service |
| **Mục đích** | Cho phép ứng viên tải lên file CV PDF mới để hệ thống trích xuất thông tin kỹ năng, kinh nghiệm và tính toán vector ngữ nghĩa. |
| **Điều kiện tiên quyết** | Ứng viên đã đăng nhập tài khoản hợp lệ. |
| **Điều kiện sau** | File CV được lưu an toàn, bản ghi `cvs` được tạo với trạng thái `PARSED`, vector được lưu vào `cv_embeddings`. |
| **Luồng sự kiện chính (Main Flow)** | 1. Ứng viên chọn "Tải lên CV" trên giao diện quản lý CV.<br>2. Ứng viên chọn file PDF từ máy tính và gửi yêu cầu.<br>3. Backend kiểm tra file: Định dạng MIME `application/pdf`, dung lượng $\le 10\text{ MB}$.<br>4. Backend tính toán mã băm `SHA-256(file_bytes)`.<br>5. Nếu hash chưa tồn tại: Đổi tên file thành UUIDv4, lưu file vào ổ cứng, tạo bản ghi `cvs` với trạng thái `UPLOADED`.<br>6. Backend phát sự kiện `CV_UPLOADED` vào Kafka.<br>7. AI Service tiêu thụ sự kiện, chuyển trạng thái CV sang `PARSING`, trích xuất văn bản qua `pypdf`, gửi prompt cấu trúc đến Gemini trích xuất JSON kỹ năng/kinh nghiệm/học vấn.<br>8. AI Service gọi `text-embedding-004` vector hóa các phân đoạn và lưu vào `cv_embeddings`.<br>9. Cập nhật trạng thái CV thành `PARSED` và hiển thị bản xem trước lên màn hình ứng viên. |
| **Luồng sự kiện phụ (Alternative Flow)** | **4a. Phát hiện file trùng lặp (Deduplication Hit):**<br>- Nếu mã hash nhị phân đã tồn tại đối với ứng viên này, hệ thống thông báo file đã có sẵn, liên kết trực tiếp dữ liệu cũ trong vòng $< 2\text{ ms}$, không gọi AI, tiết kiệm 100% token. |
| **Luồng ngoại lệ (Exception Flow)** | **3a. File sai quy cách:** File không phải PDF hoặc dung lượng $> 10\text{ MB}$ $\to$ Báo lỗi HTTP 400 Bad Request.<br>**7a. Lỗi trích xuất AI:** Dịch vụ AI timeout hoặc file PDF dạng ảnh quét $\to$ Cập nhật trạng thái `FAILED`, thông báo ứng viên thử lại. |

#### B. Đặc tả Use Case UC-C06: Nộp đơn ứng tuyển & Khóa trạng thái (Apply Job & Status-Based Locking)

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-C06** |
| **Tên Use Case** | Ứng tuyển việc làm và Cơ chế Khóa trạng thái hồ sơ |
| **Tác nhân** | Ứng viên (Candidate), Nhà tuyển dụng (Recruiter) |
| **Mục đích** | Đảm bảo ứng viên nộp hồ sơ chuẩn xác và bảo vệ tính bất biến của hồ sơ khi Nhà tuyển dụng đã bắt đầu xét duyệt. |
| **Điều kiện tiên quyết** | Ứng viên đã có CV trạng thái `PARSED`; Công việc đang ở trạng thái `PUBLISHED`. |
| **Điều kiện sau** | Bản ghi `applications` được tạo với trạng thái `APPLIED`; Snapshot Fast Match được lưu; CV bị khóa khi trạng thái $\ne$ `APPLIED`. |
| **Luồng sự kiện chính (Main Flow)** | 1. Ứng viên xem chi tiết công việc và bấm "Ứng tuyển ngay".<br>2. Hệ thống hiển thị danh sách các CV của ứng viên kèm điểm tương thích gợi ý.<br>3. Ứng viên chọn 1 CV và xác nhận nộp.<br>4. Backend kiểm tra: Đảm bảo công việc đang `PUBLISHED` và ứng viên chưa từng nộp đơn vào vị trí này.<br>5. Backend tạo đơn với trạng thái `APPLIED`, lưu lịch sử trạng thái `ApplicationStatusHistory`, phát sự kiện `APPLICATION_CREATED`.<br>6. AI Service tính toán Fast Match và lưu snapshot vào `application_matches`.<br>7. Nhà tuyển dụng tiếp nhận hồ sơ, mở xem chi tiết và chuyển trạng thái sang `SCREENING`.<br>8. Hệ thống tự động chuyển cờ `is_locked = true`. |
| **Luồng sự kiện phụ (Alternative Flow)** | **3a. Cập nhật lại CV khi chưa bị khóa:**<br>- Khi đơn còn ở trạng thái `APPLIED` và `is_locked = false`, ứng viên gọi API đổi CV $\to$ Hệ thống chấp nhận và đánh dấu tính lại điểm so khớp. |
| **Luồng ngoại lệ (Exception Flow)** | **3b. Cố tình sửa CV khi đã bị khóa:**<br>- Khi đơn đã chuyển sang `SCREENING`, `SHORTLISTED`, v.v., ứng viên cố tình gửi yêu cầu đổi CV $\to$ Hệ thống ném ngoại lệ `ApplicationLockedException` (HTTP 409 Conflict: *"Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV"*). |

#### C. Đặc tả Use Case UC-R05: Thẩm định chuyên sâu B2B (Bar Raiser Vetting)

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-R05** |
| **Tên Use Case** | Thẩm định chuyên sâu hồ sơ ứng viên dành cho Doanh nghiệp |
| **Tác nhân** | Nhà tuyển dụng (Recruiter), Hỗ trợ: AI Bar Raiser Engine |
| **Mục đích** | Cung cấp góc nhìn phân tích rủi ro, kiểm chứng năng lực ứng viên và chuẩn bị câu hỏi phỏng vấn cho hội đồng tuyển dụng. |
| **Điều kiện tiên quyết** | Đơn ứng tuyển thuộc quyền quản lý của công ty Nhà tuyển dụng. |
| **Điều kiện sau** | Báo cáo thẩm định được lưu an toàn tại bảng `recruiter_application_screenings` (Zero Data Leakage). |
| **Luồng sự kiện chính (Main Flow)** | 1. Nhà tuyển dụng chọn 1 ứng viên trong danh sách và bấm "AI Thẩm định chuyên sâu".<br>2. Backend kiểm tra quyền sở hữu của Recruiter đối với công việc.<br>3. Backend chuyển tiếp yêu cầu đến AI Service qua API nội bộ.<br>4. AI Service kiểm tra cache trong bảng `recruiter_application_screenings`. Nếu đã có và không yêu cầu làm mới $\to$ Trả về kết quả ngay lập tức.<br>5. Nếu chưa có: Áp dụng kỹ thuật Fast Hint Token Pruning, chỉ đưa các điểm nghi vấn và yêu cầu cốt lõi vào prompt.<br>6. Gemini xử lý theo Persona "Senior Tech Recruiter & Bar Raiser": Phân tích các cờ đỏ (Red Flags), điểm cần kiểm chứng và tạo bộ câu hỏi phỏng vấn chuẩn.<br>7. Lưu kết quả vào cơ sở dữ liệu và hiển thị lên giao diện quản lý của Nhà tuyển dụng. |
| **Luồng ngoại lệ (Exception Flow)** | **2a. Không có quyền truy cập:** Recruiter cố tình xem hồ sơ của công ty khác $\to$ Báo lỗi HTTP 403 Forbidden.<br>**4a. Vượt quá hạn ngạch:** Tài khoản công ty đã hết Credit gọi AI $\to$ Thông báo nạp thêm lượt sử dụng. |

---

### 3.4.3 Sơ đồ Hoạt động (Activity Diagrams) mô tả luồng nghiệp vụ cốt lõi

#### A. Sơ đồ Hoạt động: Luồng Xử lý So khớp Đa tầng (Two-Tier Matching Pipeline)

---

> **[CHÈN HÌNH 3.3 TẠI ĐÂY]**  
> **Hình 3.3: Sơ đồ Hoạt động luồng xử lý So khớp Đa tầng (Two-Tier Matching Pipeline)**

*Mô tả sơ đồ:* Sơ đồ Hình 3.3 thể hiện quy trình so khớp 2 tầng: Tầng 1 thực hiện kiểm tra trùng lặp (Deduplication) để tái sử dụng vector trong vòng dưới 2ms, tính điểm Cosine Similarity trên pgvector. Tầng 2 áp dụng kỹ thuật Fast Hint Token Pruning để cắt giảm 70% token đầu vào và phân tách độc lập thành hai luồng dữ liệu riêng biệt: B2C Career Coach cho Ứng viên và B2B Bar Raiser Vetting cho Nhà tuyển dụng, đảm bảo tính bảo mật Zero Data Leakage.

---

#### B. Sơ đồ Hoạt động: Luồng Quản lý Đơn ứng tuyển và Khóa trạng thái (Status-Based Locking)

---

> **[CHÈN HÌNH 3.4 TẠI ĐÂY]**  
> **Hình 3.4: Sơ đồ Hoạt động luồng Quản lý Đơn ứng tuyển và Khóa trạng thái (Status-Based Locking)**

*Mô tả sơ đồ:* Sơ đồ Hình 3.4 mô tả quá trình nộp đơn và cơ chế khóa bất biến. Khi đơn ở trạng thái ban đầu (APPLIED), ứng viên vẫn có quyền cập nhật file CV. Tuy nhiên, ngay khi Nhà tuyển dụng chuyển trạng thái sang SCREENING hoặc SHORTLISTED, hệ thống tự động kích hoạt cờ khóa `is_locked = true` và ném ngoại lệ `ApplicationLockedException` (HTTP 409 Conflict) nếu có bất kỳ nỗ lực thay đổi CV nào sau đó.

---

### 3.4.4 Sơ đồ Máy trạng thái (State Machine Diagrams)

#### A. Vòng đời Tin tuyển dụng (Job Lifecycle)

---

> **[CHÈN HÌNH 3.5 TẠI ĐÂY]**  
> **Hình 3.5: Sơ đồ Máy trạng thái Vòng đời Tin tuyển dụng (Job Lifecycle)**

*Mô tả sơ đồ:* Sơ đồ Hình 3.5 thể hiện các trạng thái của tin tuyển dụng: Bắt đầu từ DRAFT (Soạn thảo), chuyển sang PUBLISHED (Công khai nhận hồ sơ), có thể tạm dừng nhận đơn với CLOSED hoặc đưa vào kho lưu trữ với ARCHIVED. Mỗi khi tin tuyển dụng PUBLISHED có sự thay đổi tiêu chuẩn, hệ thống tự động tăng phiên bản `jobs.version`.

---

#### B. Vòng đời Đơn ứng tuyển (Application Lifecycle) & Ranh giới Khóa

---

> **[CHÈN HÌNH 3.6 TẠI ĐÂY]**  
> **Hình 3.6: Sơ đồ Máy trạng thái Vòng đời Đơn ứng tuyển (Application Lifecycle) và Ranh giới Khóa**

*Mô tả sơ đồ:* Sơ đồ Hình 3.6 phản ánh chính xác máy trạng thái được cài đặt trong phương thức `isValidTransition` tại `ApplicationService.java`. Hồ sơ bắt đầu ở trạng thái APPLIED (cho phép sửa CV). Khi chuyển sang SCREENING, SHORTLISTED, INTERVIEW hoặc ACCEPTED, hồ sơ bước vào vùng khóa bất biến (Cấm sửa đổi CV). Ứng viên có thể bị từ chối (REJECTED) từ bất kỳ bước nào trong quy trình.

---

## 3.5 Các yêu cầu đặc thù hệ thống trí tuệ nhân tạo (AI-Specific Requirements)

### 3.5.1 Tính công bằng và Loại bỏ Định kiến (AI Fairness & Anti-Bias)
1. **Loại bỏ dữ liệu nhạy cảm (De-biasing Input):**
   - Trước khi đưa thông tin ứng viên vào mô hình ngôn ngữ lớn để thẩm định hoặc gợi ý, hệ thống loại bỏ các dữ liệu nhân thân: Ảnh đại diện, giới tính, tôn giáo, dân tộc, quê quán.
   - Điểm số và đánh giá bắt buộc phải thuần túy dựa trên các dữ kiện năng lực thực tế: Kỹ năng chuyên môn, dự án đã làm, số năm kinh nghiệm và học vấn.
2. **Khả năng giải thích của mô hình (Explainable AI - XAI):**
   - Tuyệt đối không đưa ra điểm số dưới dạng hộp đen bí ẩn (Black-box Scoring). Mọi kết quả chấm điểm đều phải đi kèm bảng giải thích minh bạch: Chỉ rõ vì sao đạt điểm cao, vì sao bị trừ điểm, thiếu chứng chỉ hay thiếu công nghệ nào so với JD.

### 3.5.2 Nguyên tắc "Con người giữ quyền quyết định" (Human-in-the-Loop)
- **AI đóng vai trò Tham mưu, không ra quyết định thay:**
  - Hệ thống AI tuyệt đối không tự động gửi thư từ chối (Auto-Reject) hoặc tự ý phê duyệt ứng viên mà không có sự xác nhận của Nhà tuyển dụng.
  - Điểm tương thích và các cờ đỏ (Red Flags) chỉ là thông tin hỗ trợ giúp Nhà tuyển dụng tiết kiệm thời gian đọc CV; quyền quyết định chuyển trạng thái đơn hoàn toàn thuộc về con người.

### 3.5.3 Quản trị chi phí Token và Kiểm soát lưu lượng (Token Budget & Rate Limiting)
1. **Tối ưu hóa Token đầu vào (Fast Hint Pruning):**
   - Không đưa toàn bộ văn bản thô dài hàng ngàn từ của CV và JD vào mô hình LLM.
   - Tận dụng kết quả từ Tầng 1 (Fast Match Vector Cosine) để khoanh vùng trước các lỗ hổng kỹ năng, chỉ gửi phần tóm tắt sai lệch này vào prompt của Gemini. Nhờ đó, một lượt phân tích Deep Match giảm từ $\sim 4.000\text{ tokens}$ xuống chỉ còn $\sim 800 - 1.000\text{ tokens}$ (tiết kiệm hơn 70% chi phí API).
2. **Kiểm soát lưu lượng (Rate Limiting):**
   - Áp dụng thuật toán giới hạn tốc độ tại Gateway và tầng Service: Mỗi ứng viên chỉ được kích hoạt tối đa 5 lượt Deep Match/ngày và 3 lượt Mock Interview/ngày, ngăn chặn hành vi lạm dụng tài nguyên điện toán đám mây.

---

## TỔNG KẾT CHƯƠNG 3

Chương 3 đã hoàn thành toàn diện việc khảo sát, phân tích và mô hình hóa chi tiết các yêu cầu của hệ thống **JobMatch AI**:
1. **Bám sát cấu trúc Stakeholders:** Làm rõ vai trò, nỗi đau và kỳ vọng nghiệp vụ của 3 nhóm tác nhân chính: «Candidate» [Ứng viên], «Recruiter» [Nhà tuyển dụng] và «Admin» [Quản trị viên].
2. **Cụ thể hóa 8 phân hệ chức năng (Functional Requirements):** Khớp 100% với mã nguồn hệ thống từ xác thực phân vai, quản lý CV đa phiên bản chống trùng lặp 2 tầng, thuật toán so khớp 2 tầng (Fast Match + Dual Deep Match), đến quy trình nộp đơn với cơ chế khóa trạng thái hồ sơ (Status-Based Locking).
3. **Thiết lập hệ thống chỉ tiêu phi chức năng (Non-Functional Requirements):** Các tiêu chuẩn khắt khe về thời gian đáp ứng ($< 2\text{ ms}$ cho Deduplication, $< 500\text{ ms}$ cho API), bảo mật Zero Data Leakage giữa Ứng viên và Doanh nghiệp, cùng khả năng mở rộng với Kafka và pgvector.
4. **Mô hình hóa trực quan và mạch lạc bằng hệ thống biểu đồ UML:** Đã thiết kế vị trí chú thích rõ ràng cho các sơ đồ Use Case, Sơ đồ hoạt động và Sơ đồ máy trạng thái bám sát logic mã nguồn Java và Python.
5. **Đảm bảo các chuẩn mực đạo đức AI:** Tính công bằng, khả năng giải thích được (XAI), nguyên tắc con người giữ quyền quyết định (Human-in-the-loop) và chiến lược tối ưu hóa chi phí Token.

Toàn bộ các phân tích yêu cầu trong chương này là cơ sở kỹ thuật trực tiếp để định hình Thiết kế Kiến trúc (Chương 4) và Triển khai Cài đặt Kiểm thử (Chương 5) trong các phần tiếp theo của đề tài.
