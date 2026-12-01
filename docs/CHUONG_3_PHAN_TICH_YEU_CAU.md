# CHƯƠNG 3: PHÂN TÍCH YÊU CẦU (REQUIREMENTS ANALYSIS)

## LỜI MỞ ĐẦU CHƯƠNG 3

Phân tích yêu cầu là bước chuyển tiếp mang tính quyết định trong toàn bộ vòng đời phát triển phần mềm, đóng vai trò cầu nối chuyển hóa các ý tưởng và mục tiêu đề tài (đã xác định tại Chương 1) cùng nền tảng cơ sở lý thuyết (tại Chương 2) thành các đặc tả kỹ thuật chuẩn hóa, rõ ràng và có thể kiểm chứng được. Chương này là cơ sở nền tảng duy nhất để định hình Kiến trúc hệ thống (Chương 4), hiện thực hóa mã nguồn (Chương 5) và thiết lập kịch bản kiểm thử nghiệm thu (Chương 6).

Để đảm bảo tính khoa học và thực tiễn, phân tích yêu cầu của dự án **JobMatch AI** tập trung giải quyết triệt để hai câu hỏi cốt lõi:
1. **Hệ thống sẽ phục vụ đối tượng nào?** Xác định rõ các bên liên quan (Stakeholders), phân loại nhóm người dùng trực tiếp và gián tiếp, phân tích sâu sắc các "nỗi đau" (pain points) thực tế và kỳ vọng nghiệp vụ riêng biệt của từng nhóm.
2. **Hệ thống cần thực hiện những tác vụ gì?** Đặc tả tường minh danh mục yêu cầu chức năng (Functional Requirements), yêu cầu phi chức năng (Non-Functional Requirements) với chỉ số định lượng cụ thể, các biểu đồ mô hình hóa phần mềm chuẩn UML (Use Case, Sequence, Activity, State Machine) và các yêu cầu đặc thù của hệ thống AI hiện đại (Tính công bằng, đạo đức, giải thích được và kiểm soát chi phí điện toán).

---

## 3.1 Yêu cầu từ người dùng (User Requirements)

### 3.1.1 Nhận diện các bên liên quan (Stakeholder Identification)

Hệ thống JobMatch AI được xây dựng theo mô hình hai chiều B2C (Business-to-Consumer) và B2B (Business-to-Business), phục vụ 3 nhóm tác nhân chính (Stakeholders) cùng 1 tác nhân hệ thống tự động:

```mermaid
graph TD
    classDef primary fill:#e3f2fd,stroke:#1565c0,stroke-width:2px;
    classDef actor fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    classDef core fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;

    System["HỆ THỐNG JOBMATCH AI"]:::core

    Candidate["«Candidate»<br><b>Ứng viên tìm việc</b><br>(Khách hàng cá nhân - B2C)"]:::actor
    Recruiter["«Recruiter»<br><b>Nhà tuyển dụng</b><br>(Khách hàng doanh nghiệp - B2B)"]:::actor
    Admin["«Admin»<br><b>Quản trị viên</b><br>(Vận hành hệ thống)"]:::actor
    AIService["«System Agent»<br><b>Dịch vụ AI & LLM</b><br>(Gemini / pgvector Engine)"]:::actor

    Candidate -->|Quản lý Multi-CV<br>Xem Match Score & Lỗ hổng kỹ năng<br>Luyện Mock Interview thích ứng<br>Theo dõi trạng thái đơn nộp| System
    Recruiter -->|Đăng & quản lý vòng đời JD<br>Lọc & Xếp hạng ứng viên tức thì<br>Xem báo cáo AI Bar Raiser Vetting<br>Điều phối Pipeline phỏng vấn| System
    Admin -->|Quản trị tài khoản & IAM (RBAC)<br>Kiểm duyệt tin tuyển dụng<br>Giám sát hạ tầng & Kafka Pipeline<br>Quản lý hạn ngạch Token / Rate Limit| System
    AIService -->|Bóc tách cấu trúc CV / JD (JSON)<br>Vector nhúng đa tầng (768 chiều)<br>Thẩm định chuyên sâu & Phỏng vấn ảo| System
```

**Hình 3.1: Sơ đồ cấu trúc các bên liên quan (Stakeholders) trong hệ thống JobMatch AI**

*Mô tả sơ đồ:* Sơ đồ Hình 3.1 phân định rõ ranh giới và trách nhiệm của 3 nhóm tác nhân con người tương tác trực tiếp với giao diện người dùng, cùng tác nhân nền tảng là Dịch vụ AI & LLM phối hợp bất đồng bộ để thực hiện các tác vụ tính toán thông minh nặng.

---

### 3.1.2 Phân tích chi tiết vai trò và yêu cầu của từng nhóm người dùng

#### A. Nhóm Ứng viên («Candidate» - Người dùng cá nhân B2C)
Ứng viên là các kỹ sư phần mềm, chuyên viên công nghệ thông tin hoặc sinh viên mới tốt nghiệp tìm kiếm cơ hội nghề nghiệp. Nhóm người dùng này gặp phải các khó khăn lớn trên các nền tảng tuyển dụng truyền thống: (1) Rải hồ sơ hàng loạt nhưng không rõ lý do bị từ chối; (2) Không biết mình còn thiếu kỹ năng gì so với yêu cầu nhà tuyển dụng; (3) Thiếu môi trường cọ xát phỏng vấn kỹ thuật thực tế.

Do đó, Ứng viên đặt ra các yêu cầu cốt lõi đối với hệ thống:
1. **Quản lý CV đa phiên bản linh hoạt (Multi-CV Management):**
   - Ứng viên cần khả năng lưu trữ đồng thời nhiều phiên bản CV chuyên biệt (ví dụ: một CV tập trung Frontend React, một CV Fullstack Java-Spring, hoặc CV Tiếng Anh/Tiếng Việt) để ứng tuyển phù hợp vào các vị trí khác nhau mà không bị ghi đè thông tin.
   - Hệ thống phải tiếp nhận tệp định dạng chuẩn PDF (kích thước tối đa 10 MB), tự động trích xuất các trường thông tin (kỹ năng, kinh nghiệm làm việc, trình độ học vấn, chứng chỉ).
   - Cơ chế phát hiện tệp trùng lặp tức thì: Nếu ứng viên tải lại cùng một tệp PDF, hệ thống phải nhận diện ngay trong thời gian mili-giây, không bắt người dùng chờ phân tích lại và không tiêu tốn tài nguyên AI vô ích.
   - Bảo vệ quyền riêng tư và dữ liệu cá nhân: Dữ liệu hồ sơ chỉ được chia sẻ cho Nhà tuyển dụng khi Ứng viên chủ động nộp hồ sơ vào tin tuyển dụng của công ty đó.
2. **Đo lường độ tương thích và Phân tích khoảng cách kỹ năng (Match Scoring & Skill Gap):**
   - Ứng viên cần biết chính xác điểm tương thích giữa CV của mình và một tin tuyển dụng (JD) cụ thể trước khi quyết định nộp đơn.
   - Điểm số không thể là một con số "hộp đen", mà phải đi kèm lời giải thích tự nhiên, minh bạch:
     - Danh sách kỹ năng đáp ứng tốt (Matched Skills).
     - Danh sách kỹ năng còn thiếu hoặc chưa đạt yêu cầu (Missing Skills / Skill Gap).
     - Lời khuyên định hướng (Career Coach Advice) gợi ý các công nghệ cần bổ sung để gia tăng cơ hội trúng tuyển.
3. **Giả lập phỏng vấn kỹ thuật tương tác thích ứng (Adaptive AI Mock Interview):**
   - Ứng viên cần một không gian luyện tập phỏng vấn an toàn, thực tế trước khi bước vào vòng phỏng vấn chính thức với doanh nghiệp.
   - Trợ lý AI đóng vai trò người phỏng vấn kỹ thuật, tự động tổng hợp thông tin từ CV của ứng viên, JD mục tiêu và đặc biệt là các kỹ năng còn thiếu để đặt câu hỏi xoáy sâu vào điểm yếu.
   - Cung cấp phản hồi đánh giá tức thì (Instant Feedback) sau từng câu trả lời: Phân tích điểm đạt, điểm thiếu sót và hướng dẫn trả lời theo cấu trúc STAR (Situation - Task - Action - Result).
   - Tổng kết buổi phỏng vấn bằng bảng điểm năng lực toàn diện (tư duy logic, chuyên môn kỹ thuật, kỹ năng giao tiếp) và đề xuất lộ trình cải thiện.
4. **Theo dõi vòng đời đơn nộp và Bảo đảm tính toàn vẹn hồ sơ (Application Tracking & Locking):**
   - Ứng viên cần theo dõi trạng thái đơn ứng tuyển minh bạch theo thời gian thực (Đã nộp $\to$ Đang sàng lọc $\to$ Danh sách ngắn $\to$ Mời phỏng vấn $\to$ Trúng tuyển / Từ chối).
   - Quyền hạn cập nhật: Ứng viên được phép đổi file CV đã nộp khi đơn còn ở bước tiếp nhận ban đầu (APPLIED). Tuy nhiên, khi Nhà tuyển dụng đã bắt đầu xét duyệt hồ sơ, hệ thống phải kích hoạt cơ chế khóa để đảm bảo tính công bằng và toàn vẹn dữ liệu.

#### B. Nhóm Nhà tuyển dụng («Recruiter» - Khách hàng doanh nghiệp B2B)
Nhà tuyển dụng là các chuyên viên nhân sự (HR), Trưởng nhóm kỹ thuật (Engineering Lead) hoặc Ban giám đốc của các doanh nghiệp đối tác. Khó khăn lớn nhất của nhóm này là tình trạng "bội thực hồ sơ" (spam CV) với chất lượng không đồng đều, tốn trung bình 3-5 phút cho mỗi CV chỉ để loại các hồ sơ không phù hợp.

Nhà tuyển dụng đặt ra các yêu cầu khắt khe đối với hệ thống:
1. **Soạn thảo và Quản lý vòng đời tin tuyển dụng (JD Lifecycle Management):**
   - Hỗ trợ công cụ biên soạn tin tuyển dụng trực quan, chuẩn hóa các trường thông tin: Vị trí, cấp bậc (Intern, Fresher, Junior, Middle, Senior, Lead), hình thức làm việc (Full-time, Remote, Hybrid), dải lương, địa điểm.
   - Hệ thống tự động phân tách và chuẩn hóa danh mục kỹ năng bắt buộc (Must-have) và kỹ năng ưu tiên (Nice-to-have).
   - Quản lý trạng thái tin tuyển dụng: Soạn thảo (DRAFT), Xuất bản nhận đơn (PUBLISHED), Tạm dừng (CLOSED), Lưu trữ lịch sử (ARCHIVED). Khi sửa đổi yêu cầu công việc đã công bố, hệ thống tự động tăng phiên bản (Job Versioning) để bảo lưu dữ liệu đánh giá cũ.
2. **Sàng lọc và Tự động xếp hạng ứng viên tức thì (Candidate Screening & Ranking):**
   - Khi có hàng trăm hồ sơ nộp về một vị trí, hệ thống phải tự động tính toán điểm tương thích ngữ nghĩa và sắp xếp danh sách ứng viên từ cao xuống thấp trong thời gian tính bằng mili-giây.
   - Cung cấp bộ lọc đa tiêu chí: Lọc theo khoảng điểm phù hợp, cấp độ kinh nghiệm, kỹ năng cốt lõi và trạng thái đơn nộp.
3. **Thẩm định hồ sơ chuyên sâu chuẩn doanh nghiệp (Bar Raiser Vetting):**
   - Nhà tuyển dụng cần một trợ lý AI thẩm định độc lập đóng vai trò "Bar Raiser":
     - Phát hiện các dấu hiệu bất thường, mâu thuẫn hoặc thổi phồng năng lực trong CV ("cờ đỏ" - Red Flags).
     - Đối chiếu thời gian làm việc với các dự án thực tế.
     - Tự động sinh ra bộ câu hỏi phỏng vấn kỹ thuật khai thác trực tiếp vào các điểm nghi vấn trong CV của ứng viên, giúp hội đồng phỏng vấn sử dụng ngay trong buổi phỏng vấn.
   - **Yêu cầu bảo mật tuyệt đối (Zero Data Leakage):** Báo cáo thẩm định rủi ro và bộ câu hỏi phỏng vấn của Nhà tuyển dụng là thông tin nội bộ của doanh nghiệp, ứng viên tuyệt đối không thể nhìn thấy dưới mọi hình thức.
4. **Quản lý quy trình phỏng vấn (Hiring Pipeline Management):**
   - Thực hiện thao tác chuyển trạng thái ứng viên mượt mà trên giao diện bảng Kanban hoặc danh sách.
   - Ghi chú đánh giá nội bộ, xếp lịch phỏng vấn và gửi thông báo tự động cho ứng viên.

#### C. Nhóm Quản trị viên («Admin» - Vận hành hệ thống)
Quản trị viên là đội ngũ kỹ thuật và vận hành nền tảng, chịu trách nhiệm bảo đảm an ninh, tính liên tục của dịch vụ và tối ưu hóa chi phí:
1. **Quản trị người dùng và Phân quyền (User & IAM Governance):**
   - Quản lý danh mục người dùng, khóa hoặc kích hoạt tài khoản khi có dấu hiệu vi phạm điều khoản sử dụng.
   - Kiểm soát tính hợp lệ của cơ chế phân quyền dựa trên vai trò (RBAC), ngăn chặn triệt để tình trạng leo thang đặc quyền.
2. **Kiểm duyệt nội dung tin tuyển dụng (Job Content Moderation):**
   - Giám sát các tin tuyển dụng được xuất bản trên toàn hệ thống, tự động quét và cảnh báo các nội dung có dấu hiệu lừa đảo, đa cấp hoặc vi phạm chính sách lao động.
   - Có thẩm quyền gỡ bỏ hoặc đóng các tin tuyển dụng vi phạm.
3. **Giám sát hạ tầng và Đường ống dữ liệu (Infrastructure & Pipeline Observability):**
   - Theo dõi trạng thái hoạt động của cụm dịch vụ phân tán: Java Spring Boot Core, Python FastAPI AI Engine, PostgreSQL pgvector, Apache Kafka.
   - Giám sát độ trễ tiêu thụ sự kiện (Kafka Consumer Lag), tỷ lệ bóc tách CV thành công, tỷ lệ Cache Hit của cơ chế chống trùng lặp dữ liệu.
4. **Quản lý hạn mức và Kiểm soát chi phí Token (Quota & Token Governance):**
   - Thiết lập hạn ngạch số lượt gọi API mô hình ngôn ngữ lớn (Gemini LLM) cho từng cấp độ tài khoản (ví dụ: giới hạn số lượt Deep Match và Mock Interview mỗi ngày của ứng viên).
   - Bảo vệ hệ thống khỏi các cuộc tấn công từ chối dịch vụ (DDoS) hoặc lạm dụng tài nguyên gây cạn kiệt ngân sách đám mây.

---

### 3.1.3 Bảng User Stories và Kịch bản chấp nhận (Acceptance Criteria)

Các yêu cầu người dùng được mô hình hóa theo định dạng chuẩn Agile User Story kèm kịch bản kiểm thử nghiệm thu theo cú pháp Given - When - Then:

| Mã Story | Tác nhân | Câu chuyện người dùng (User Story) | Kịch bản chấp nhận (Acceptance Criteria) |
| :---: | :---: | :--- | :--- |
| **US-01** | Candidate | Là một Ứng viên, tôi muốn tải lên CV định dạng PDF để hệ thống tự động bóc tách kỹ năng, học vấn và kinh nghiệm vào hồ sơ. | **Given:** Ứng viên đã đăng nhập thành công vào hệ thống.<br>**When:** Ứng viên chọn tải lên tệp PDF có kích thước $\le 10\text{ MB}$.<br>**Then:** Hệ thống kiểm tra mã băm SHA-256; nếu tệp mới, lưu trữ an toàn, bóc tách cấu trúc dữ liệu JSON trong $\le 20\text{ giây}$ và hiển thị trạng thái `PARSED`. |
| **US-02** | Candidate | Là một Ứng viên, tôi muốn hệ thống nhận diện tức thì nếu tôi tải lại CV cũ để không phải chờ đợi phân tích lại. | **Given:** Ứng viên đã có tệp CV được tải lên trước đó.<br>**When:** Ứng viên tải lên tệp có mã băm nhị phân trùng khớp.<br>**Then:** Hệ thống thông báo nhận diện tệp có sẵn, liên kết dữ liệu trong $\le 2\text{ ms}$, không gọi dịch vụ AI và không phát sinh chi phí token. |
| **US-03** | Candidate | Là một Ứng viên, tôi muốn xem điểm số tương thích và các kỹ năng còn thiếu với một vị trí công việc cụ thể. | **Given:** Ứng viên đã có ít nhất một CV hợp lệ trên hệ thống.<br>**When:** Ứng viên truy cập trang chi tiết việc làm đang mở tuyển.<br>**Then:** Hệ thống hiển thị điểm Fast Match (0-100%), biểu đồ kỹ năng đáp ứng và danh sách Missing Skills kèm giải thích từ AI Career Coach. |
| **US-04** | Candidate | Là một Ứng viên, tôi muốn tham gia buổi phỏng vấn thử với AI bám sát điểm yếu của mình để rèn luyện phản xạ. | **Given:** Ứng viên chọn một CV và một JD mục tiêu.<br>**When:** Bấm "Bắt đầu phỏng vấn AI".<br>**Then:** AI khởi tạo phiên hỏi đáp thích ứng, đưa ra câu hỏi kỹ thuật; sau mỗi câu trả lời, AI nhận xét điểm mạnh/yếu ngay lập tức; kết thúc buổi xuất báo cáo tổng kết. |
| **US-05** | Candidate | Là một Ứng viên, tôi muốn đổi file CV đã nộp khi đơn chưa được duyệt và nhận thông báo khóa khi đã xét duyệt. | **Given:** Đơn nộp đang ở trạng thái `APPLIED`.<br>**When:** Ứng viên chọn đổi sang bản CV khác và gửi yêu cầu.<br>**Then:** Hệ thống cập nhật CV thành công. Nếu đơn đã chuyển sang `SCREENING`, hệ thống từ chối và báo lỗi HTTP 409 Conflict. |
| **US-06** | Recruiter | Là một Nhà tuyển dụng, tôi muốn đăng tin tuyển dụng mới với các tiêu chí kỹ năng bắt buộc và ưu tiên rõ ràng. | **Given:** Nhà tuyển dụng đã đăng nhập và thuộc công ty hợp lệ.<br>**When:** Nhập đầy đủ thông tin vị trí, kỹ năng và bấm "Xuất bản".<br>**Then:** Hệ thống lưu tin với trạng thái `PUBLISHED`, AI tự động vector hóa JD và kích hoạt sự kiện Kafka thông báo. |
| **US-07** | Recruiter | Là một Nhà tuyển dụng, tôi muốn danh sách ứng viên nộp hồ sơ được tự động xếp hạng theo độ phù hợp từ cao xuống thấp. | **Given:** Tin tuyển dụng có nhiều hồ sơ nộp về.<br>**When:** Nhà tuyển dụng mở bảng điều khiển đơn ứng tuyển.<br>**Then:** Danh sách hiển thị theo thứ tự giảm dần của điểm Fast Match; hỗ trợ lọc theo khoảng điểm và trạng thái xử lý. |
| **US-08** | Recruiter | Là một Nhà tuyển dụng, tôi muốn nhận báo cáo thẩm định AI chuyên sâu phát hiện cờ đỏ (Red Flags) của ứng viên. | **Given:** Đơn ứng tuyển hợp lệ thuộc quyền quản lý của công ty.<br>**When:** Bấm yêu cầu "AI Bar Raiser Vetting".<br>**Then:** Hệ thống hiển thị phân tích tính nhất quán của CV, cảnh báo rủi ro và bộ câu hỏi phỏng vấn bí mật dành riêng cho nhà tuyển dụng. |
| **US-09** | Admin | Là một Quản trị viên, tôi muốn thiết lập hạn mức số lượt sử dụng AI của người dùng để bảo vệ ngân sách vận hành. | **Given:** Quản trị viên đăng nhập với quyền `ADMIN`.<br>**When:** Cấu hình hạn mức (ví dụ: tối đa 5 lượt Deep Match/ngày).<br>**Then:** Hệ thống ghi nhận cấu hình; người dùng vượt hạn mức sẽ nhận thông báo HTTP 429 Too Many Requests kèm giải thích. |

---

## 3.2 Yêu cầu chức năng (Functional Requirements)

Toàn bộ hệ thống JobMatch AI được module hóa thành 8 phân hệ chức năng cốt lõi (Functional Requirement Modules - FR-M01 đến FR-M08), ánh xạ trực tiếp và chuẩn xác với cấu trúc gói trong mã nguồn Java Spring Boot và Python FastAPI:

```mermaid
graph LR
    classDef module fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef core fill:#fff3e0,stroke:#f57c00,stroke-width:2px;

    SystemCore["HỆ THỐNG CHỨC NĂNG JOBMATCH AI"]:::core

    M01["FR-M01: Xác thực & RBAC"]:::module
    M02["FR-M02: Hồ sơ & Multi-CV"]:::module
    M03["FR-M03: Tin tuyển dụng JD"]:::module
    M04["FR-M04: So khớp Hybrid AI"]:::module
    M05["FR-M05: Gợi ý việc làm"]:::module
    M06["FR-M06: Đơn nộp & Status Lock"]:::module
    M07["FR-M07: Phỏng vấn ảo Adaptive"]:::module
    M08["FR-M08: Quản trị & Kafka Bus"]:::module

    SystemCore --> M01
    SystemCore --> M02
    SystemCore --> M03
    SystemCore --> M04
    SystemCore --> M05
    SystemCore --> M06
    SystemCore --> M07
    SystemCore --> M08
```

---

### 3.2.1 FR-M01: Quản trị Định danh & Kiểm soát Truy cập (Auth & RBAC)
- **FR-01.1 (Đăng ký tài khoản phân định vai trò):** Cho phép người dùng đăng ký tài khoản mới với sự phân định vai trò rõ ràng: `ROLE_CANDIDATE` (Ứng viên) hoặc `ROLE_RECRUITER` (Nhà tuyển dụng). Kiểm tra định dạng email và độ mạnh mật khẩu (tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt).
- **FR-01.2 (Mã hóa mật khẩu thích ứng):** Mật khẩu người dùng bắt buộc được mã hóa một chiều bằng thuật toán Argon2id hoặc BCrypt với hệ số chi phí (Cost Factor) tối ưu, chống các cuộc tấn công Rainbow Table và dò vét cạn.
- **FR-01.3 (Quản lý phiên làm việc bằng JWT Token Rotation):**
  - Khi đăng nhập thành công, hệ thống cấp phát cặp mã xác thực: `accessToken` (thời hạn ngắn: 15-30 phút) và `refreshToken` (thời hạn 7 ngày).
  - Cung cấp API làm mới token (`/api/v1/auth/refresh`) hỗ trợ cơ chế luân chuyển (Token Rotation), tự động vô hiệu hóa token cũ khi phát hiện hành vi tái sử dụng trái phép.
  - Hỗ trợ đăng xuất an toàn bằng cách hủy bỏ Refresh Token trong cơ sở dữ liệu.
- **FR-01.4 (Kiểm soát truy cập dựa trên vai trò - RBAC):** Thiết lập ranh giới tài nguyên bảo mật nghiêm ngặt thông qua Spring Security Filter Chain:
  - `CANDIDATE`: Chỉ có quyền truy cập thông tin cá nhân, quản lý CV của chính mình, xem kết quả so khớp B2C, nộp đơn ứng tuyển và tham gia phỏng vấn thử.
  - `RECRUITER`: Chỉ có quyền xem thông tin công ty mình quản lý, đăng bài tuyển dụng, xem danh sách ứng viên nộp vào tin của công ty, xem báo cáo thẩm định B2B và điều phối trạng thái tuyển dụng.
  - `ADMIN`: Có toàn quyền quản trị tài khoản, kiểm duyệt tin tức và cấu hình tham số hệ sinh thái.

---

### 3.2.2 FR-M02: Quản lý Hồ sơ Ứng viên & CV Đa phiên bản (Candidate & Multi-CV)
- **FR-02.1 (Tải lên CV PDF an toàn):** Hỗ trợ nhận tệp tải lên định dạng PDF, kích thước tối đa 10 MB. Hệ thống thực hiện kiểm tra chữ ký tệp nhị phân (Magic Bytes `%PDF-`) để loại bỏ hoàn toàn các tệp thực thi giả mạo đuôi file.
- **FR-02.2 (Cơ chế chống trùng lặp 2 tầng - Two-Tier Deduplication):**
  - *Tầng 1 (Binary Hash):* Backend Java tính toán mã băm nhị phân `SHA-256(file_bytes)`. Nếu mã băm đã tồn tại đối với ứng viên đó trong hệ thống, lập tức tái sử dụng kết quả bóc tách trước đó trong thời gian $< 2\text{ ms}$, không gọi AI Service và không phát sinh chi phí tính toán.
  - *Tầng 2 (Normalized Text Hash):* Đối với các tệp PDF được xuất lại từ phần mềm (thay đổi metadata nhưng nội dung văn bản giống nhau 100%), AI Service chuẩn hóa văn bản và tính `SHA-256(normalized_text)`. Nếu trùng khớp, hệ thống tái sử dụng ngay bộ vector nhúng hiện hữu, tiết kiệm 100% token LLM.
- **FR-02.3 (Bóc tách dữ liệu có cấu trúc bằng Structured Outputs):** Sử dụng thư viện `pypdf` đọc văn bản thô, sau đó chuyển giao văn bản qua mô hình Gemini với cơ chế ép kiểu Schema đầu ra (Gemini Structured Outputs), bảo đảm dữ liệu trả về 100% tuân thủ cấu trúc JSON:
  - Kỹ năng chuyên môn (Technical Skills), Kỹ năng mềm (Soft Skills).
  - Lịch sử kinh nghiệm (Công ty, chức danh, thời gian, mô tả công việc, công nghệ sử dụng).
  - Trình độ học vấn (Trường đại học, chuyên ngành, bằng cấp, niên khóa).
  - Chứng chỉ nghề nghiệp và giải thưởng liên quan.
- **FR-02.4 (Máy trạng thái vòng đời CV - CvStatus):** Quản lý tiến trình xử lý CV theo máy trạng thái xác định:
  $$\text{UPLOADED} \longrightarrow \text{PARSING} \longrightarrow \text{PARSED} \;\big/\; \text{FAILED}$$
  - Hỗ trợ đánh dấu phiên bản CV đang được ưu tiên (`is_primary = true`) hoặc đưa vào trạng thái lưu trữ (`ARCHIVED`).
- **FR-02.5 (Bảo vệ dữ liệu chỉnh sửa thủ công - Onboarding Protection):** Tính năng tự động điền (Auto-fill) thông tin cá nhân từ CV vào bảng `candidate_profiles` chỉ kích hoạt duy nhất một lần khi ứng viên mới tạo tài khoản. Các lần tải CV tiếp theo chỉ tạo bản ghi `cvs` mới, tuyệt đối không bao giờ tự ý ghi đè lên các dữ liệu ứng viên đã chỉnh sửa thủ công trên giao diện.

---

### 3.2.3 FR-M03: Quản lý Tuyển dụng & Vòng đời Tin tuyển dụng (Recruitment & Job Lifecycle)
- **FR-03.1 (Quản lý hồ sơ doanh nghiệp):** Cung cấp các chức năng cập nhật thông tin công ty: Tên pháp nhân, logo thương hiệu, địa chỉ văn phòng, trang web, quy mô nhân sự và giới thiệu môi trường làm việc.
- **FR-03.2 (Biên tập và xuất bản tin tuyển dụng):**
  - Nhập thông tin việc làm: Tiêu đề công việc, cấp bậc (`JobLevel`: INTERN, FRESHER, JUNIOR, MIDDLE, SENIOR, LEAD), hình thức làm việc (`JobType`: FULL_TIME, PART_TIME, CONTRACT, REMOTE, HYBRID), dải lương (tối thiểu, tối đa, đơn vị tiền tệ), hạn nộp hồ sơ.
  - Phân loại kỹ năng: Kỹ năng bắt buộc (Must-have skills) phục vụ tính điểm tiên quyết và kỹ năng ưu tiên (Nice-to-have skills) phục vụ cộng điểm khuyến khích.
- **FR-03.3 (Vector hóa nội dung JD):** Khi tin tuyển dụng được công bố, hệ thống tự động bóc tách và phân chia nội dung JD thành các phân đoạn, sau đó gọi mô hình nhúng để sinh vector ngữ nghĩa 768 chiều lưu vào bảng `job_embeddings`.
- **FR-03.4 (Máy trạng thái tin tuyển dụng - JobStatus):** Quản lý trạng thái tin tuyển dụng nghiêm ngặt:
  - `DRAFT`: Đang trong giai đoạn soạn thảo, chỉ người tạo mới xem được.
  - `PUBLISHED`: Đang công khai nhận hồ sơ, xuất hiện trên trang tìm kiếm và được đưa vào động cơ so khớp AI.
  - `CLOSED`: Tạm dừng nhận hồ sơ, đóng cổng nộp đơn.
  - `ARCHIVED`: Đã kết thúc chu kỳ tuyển dụng, lưu trữ phục vụ thống kê lịch sử.
- **FR-03.5 (Quản lý phiên bản tin tuyển dụng - Job Versioning):** Mỗi khi Nhà tuyển dụng chỉnh sửa các yêu cầu kỹ năng cốt lõi của một tin tuyển dụng đang mở, hệ thống tự động tăng trường `jobs.version` (1, 2, 3...) để bảo lưu tính nhất quán lịch sử cho các hồ sơ đã nộp trước thời điểm thay đổi.

---

### 3.2.4 FR-M04: So khớp Thông minh Đa tầng (Two-Tier Hybrid Matching Engine)
- **FR-04.1 (Tầng 1 - Fast Match bằng Vector Cosine Similarity trên pgvector):**
  - Sử dụng mô hình `text-embedding-004` chuyển đổi độc lập các phân đoạn của CV và JD thành các vector toán học 768 chiều.
  - Áp dụng toán tử khoảng cách Cosine kết hợp chỉ mục đồ thị HNSW trên PostgreSQL để tính điểm tương thích theo trọng số thành phần:
    $$\text{FastMatchScore} = w_{\text{skill}} \cdot \text{Sim}_{\text{skills}} + w_{\text{exp}} \cdot \text{Sim}_{\text{experience}} + w_{\text{edu}} \cdot \text{Sim}_{\text{education}}$$
    *(Trong đó mặc định: $w_{\text{skill}} = 0.5$, $w_{\text{exp}} = 0.3$, $w_{\text{edu}} = 0.2$).*
  - Tốc độ tính toán tức thì ($< 200\text{ ms}$ cho hàng ngàn bản ghi), đáp ứng yêu cầu xếp hạng ứng viên theo thời gian thực.
- **FR-04.2 (Tầng 2 - Deep Match B2C: Career Coach cho Ứng viên):**
  - Áp dụng kỹ thuật cắt tỉa token thông minh (Fast Hint Token Pruning): Chỉ chuyển các sai lệch kỹ năng và điểm yếu phát hiện từ Tầng 1 vào prompt, cắt giảm 70% lượng token đầu vào gửi đến Gemini.
  - AI đóng vai trò Chuyên gia tư vấn nghề nghiệp: Chỉ rõ nguyên nhân đạt điểm, liệt kê danh sách kỹ năng còn thiếu (Skill Gap) và hướng dẫn cải thiện nội dung CV. Dữ liệu được lưu độc lập tại bảng `candidate_job_insights`.
- **FR-04.3 (Tầng 2 - Deep Match B2B: Bar Raiser Vetting cho Doanh nghiệp):**
  - AI đóng vai trò Chuyên gia thẩm định kỹ thuật cấp cao: Nhận diện các "cờ đỏ" (Red Flags) như khoảng trống thời gian làm việc không rõ ràng, sự thiếu cân xứng giữa số năm kinh nghiệm và mức độ phức tạp của dự án.
  - Tự động sinh ra bộ câu hỏi phỏng vấn kỹ thuật chuyên sâu xoáy vào các điểm nghi vấn để hỗ trợ người phỏng vấn. Dữ liệu được lưu độc lập tại bảng `recruiter_application_screenings`.
  - **Nguyên tắc cô lập dữ liệu (Zero Data Leakage):** Đảm bảo ranh giới bảo mật 100%: Ứng viên không bao giờ có thể truy cập dữ liệu bảng `recruiter_application_screenings`; Nhà tuyển dụng không xem các gợi ý học tập cá nhân của ứng viên tại `candidate_job_insights`.

---

### 3.2.5 FR-M05: Gợi ý Việc làm Cá nhân hóa (Hybrid Recommendation System)
- **FR-05.1 (Gợi ý việc làm thời gian thực bằng Vector tương đồng):** Sử dụng vector đại diện năng lực tổng hợp của ứng viên (`candidate_profile_embeddings`) để quét tìm và đề xuất danh sách Top-K công việc có độ tương thích cao nhất đang ở trạng thái `PUBLISHED`.
- **FR-05.2 (Bộ lọc cứng kết hợp - Hard Filtering):** Kết hợp tìm kiếm ngữ nghĩa với các điều kiện lọc thực tế: Địa điểm làm việc, mức lương kỳ vọng, hình thức làm việc (Remote / Hybrid / On-site).
- **FR-05.3 (Tính toán gợi ý theo lô định kỳ - Batch Cron Recommender):** Tiến trình Cron chạy ngầm định kỳ tính toán trước ma trận gợi ý việc làm cho các tài khoản tích cực hoạt động, lưu vào bảng đệm kết quả để đảm bảo thời gian tải trang gợi ý ban đầu đạt mức dưới $300\text{ ms}$.

---

### 3.2.6 FR-M06: Quản lý Đơn ứng tuyển & Khóa trạng thái (Application Lifecycle & Status-Based Locking)
- **FR-06.1 (Nộp đơn ứng tuyển):** Cho phép ứng viên chọn 1 bản CV phù hợp trong danh mục CV của mình để nộp vào tin tuyển dụng đang mở. Khi nộp đơn thành công, hệ thống chụp lại bản sao (Snapshot) điểm Fast Match tại thời điểm nộp và lưu vào bảng `application_matches`.
- **FR-06.2 (Máy trạng thái đơn ứng tuyển - ApplicationStatus):** Kiểm soát chu trình xét duyệt hồ sơ tuân thủ nghiêm ngặt máy trạng thái nghiệp vụ (định nghĩa tại `ApplicationService.java`):
  $$\text{APPLIED} \longrightarrow \text{SCREENING} \longrightarrow \text{SHORTLISTED} \longrightarrow \text{INTERVIEW} \longrightarrow \text{ACCEPTED} \;\big/\; \text{REJECTED}$$
  - Hồ sơ có thể chuyển sang trạng thái `REJECTED` (Từ chối) từ bất kỳ bước nào trong chu trình.
  - Cho phép Nhà tuyển dụng chuyển thẳng từ `APPLIED` sang `SHORTLISTED` đối với các hồ sơ xuất sắc.
- **FR-06.3 (Cơ chế Khóa trạng thái bất biến - Status-Based Locking):**
  - Khi đơn nộp ở trạng thái ban đầu `APPLIED` (`is_locked = false`), ứng viên có quyền cập nhật đổi sang tệp CV khác. Hệ thống ghi nhận và tính toán lại điểm so khớp.
  - Ngay khi Nhà tuyển dụng chuyển trạng thái đơn sang bất kỳ bước tiếp theo nào (`SCREENING`, `SHORTLISTED`, `INTERVIEW`, `ACCEPTED`, `REJECTED`), hệ thống lập tức cập nhật cờ khóa `is_locked = true`.
  - Mọi thao tác gửi yêu cầu chỉnh sửa hoặc thay thế CV khi `is_locked = true` đều bị hệ thống chặn đứng và ném ngoại lệ `ApplicationLockedException` (mã lỗi HTTP 409 Conflict: *"Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV"*), bảo đảm 100% tính toàn vẹn dữ liệu đánh giá của hội đồng tuyển dụng.

---

### 3.2.7 FR-M07: Giả lập Phỏng vấn Tương tác Thích ứng (Adaptive AI Mock Interview)
- **FR-07.1 (Khởi tạo phiên phỏng vấn thông minh):** Thiết lập phiên phỏng vấn ảo dựa trên sự kết hợp của 3 nguồn dữ liệu: CV ứng viên đã chọn + JD mục tiêu + Danh sách lỗ hổng kỹ năng (Skill Gap) từ bước so khớp Tầng 1.
- **FR-07.2 (Dẫn dắt câu hỏi thích ứng theo ngữ cảnh - Adaptive Questioning):**
  - Trợ lý AI đóng vai trò Người phỏng vấn công nghệ (Technical Interviewer), đặt câu hỏi mở đầu dựa trên điểm còn thiếu trong hồ sơ.
  - Dựa trên câu trả lời của ứng viên: Nếu trả lời sơ sài $\to$ AI đặt câu hỏi đào sâu (Drill-down); nếu trả lời tốt $\to$ AI nâng cao độ khó hoặc chuyển sang khía cạnh chuyên môn khác.
- **FR-07.3 (Phản hồi đánh giá theo từng lượt hỏi đáp - Per-turn Instant Feedback):** Sau mỗi lượt trả lời, hệ thống chấm điểm nhanh và cung cấp phản hồi gồm: Điểm đạt, điểm thiếu sót và hướng dẫn cách trả lời chuẩn theo cấu trúc STAR.
- **FR-07.4 (Báo cáo tổng kết phiên phỏng vấn):** Khi kết thúc phiên (từ 5 đến 7 câu hỏi), AI tổng hợp toàn bộ lịch sử đối thoại, xuất báo cáo điểm số tổng quan (0-100), đánh giá năng lực tư duy, kỹ năng chuyên môn, khả năng giao tiếp và đề xuất kế hoạch ôn tập kỹ thuật.

---

### 3.2.8 FR-M08: Quản trị Hệ thống & Sự kiện Bất đồng bộ (Admin & Event-driven Bus)
- **FR-08.1 (Truyền thông sự kiện bất đồng bộ qua Apache Kafka):** Phân tách các tác vụ tính toán nặng khỏi chu trình xử lý HTTP request bằng hàng đợi thông điệp với 3 topic chính:
  - `jobmatch.cv-events`: Tiếp nhận các sự kiện `CV_UPLOADED`, `CV_PARSED`, `CV_DELETED`.
  - `jobmatch.job-events`: Tiếp nhận các sự kiện `JOB_POSTED`, `JOB_UPDATED`, `JOB_CLOSED`.
  - `jobmatch.application-events`: Tiếp nhận các sự kiện `APPLICATION_CREATED`, `APPLICATION_STATUS_CHANGED`, `APPLICATION_CV_UPDATED`.
- **FR-08.2 (Bảng điều khiển quản trị tập trung):** Cung cấp giao diện trực quan cho Admin quản lý người dùng, xem danh mục tin tuyển dụng, khóa tài khoản vi phạm và theo dõi nhật ký hệ thống.
- **FR-08.3 (Quản trị hạn ngạch Token & Rate Limiting):** Cấu hình số lượt gọi Deep Match và Mock Interview tối đa cho từng nhóm người dùng mỗi ngày, ngăn chặn hành vi spam phá hoại và bảo đảm chi phí điện toán không vượt ngân sách.

---

## 3.3 Yêu cầu phi chức năng (Non-Functional Requirements)

Yêu cầu phi chức năng thiết lập các tiêu chuẩn chất lượng định lượng mà hệ thống phải đáp ứng trong quá trình vận hành thực tế:

| Nhóm yêu cầu | Mã NFR | Nội dung yêu cầu chi tiết | Tiêu chí định lượng (Target Metric) |
| :--- | :---: | :--- | :--- |
| **Hiệu năng & Độ trễ<br>(Performance & Latency)** | **NFR-P01** | Thời gian phản hồi của các API nghiệp vụ CRUD thông thường. | $95\text{th percentile} \le 500\text{ ms}$ tại tải bình thường. |
| | **NFR-P02** | Thời gian nhận diện tệp tải lên trùng lặp (Deduplication). | $\le 2\text{ ms}$ qua kiểm tra SHA-256 (0 token LLM). |
| | **NFR-P03** | Thời gian xử lý Pipeline bóc tách PDF và sinh vector CV. | $\le 15 - 20\text{ giây}$ (xử lý bất đồng bộ qua Kafka). |
| | **NFR-P04** | Tốc độ tính toán tương đồng Cosine trên pgvector (Fast Match). | $\le 200\text{ ms}$ cho tập dữ liệu $10.000$ tin tuyển dụng. |
| | **NFR-P05** | Độ trễ phản hồi mỗi lượt hỏi đáp phỏng vấn ảo Mock Interview. | $\le 3 - 5\text{ giây}$ khi giao tiếp với mô hình Gemini. |
| | **NFR-P06** | Mức độ cắt giảm token qua kỹ thuật Fast Hint Token Pruning. | Cắt giảm $60\% - 75\%$ lượng token đầu vào gửi đến LLM. |
| **Bảo mật & Toàn vẹn<br>(Security & Privacy)** | **NFR-S01** | Mã hóa mật khẩu người dùng lưu trữ trong cơ sở dữ liệu. | Thuật toán Argon2id / BCrypt (Cost Factor 12). |
| | **NFR-S02** | Cơ chế quản lý phiên làm việc và xác thực người dùng. | JWT Rotation (Access Token 15-30p, Refresh Token 7d). |
| | **NFR-S03** | Phân lập dữ liệu đánh giá tuyển dụng (Zero Data Leakage). | Cách ly $100\%$ dữ liệu giữa B2C Insights và B2B Vetting. |
| | **NFR-S04** | An toàn tệp tin tải lên và phòng chống tấn công Path Traversal. | Đổi tên tệp thành UUIDv4, kiểm tra chữ ký Magic Bytes. |
| | **NFR-S05** | Mã hóa đường truyền và bảo vệ khóa định danh dịch vụ. | Bắt buộc HTTPS (TLS 1.3), mã hóa biến môi trường `.env`. |
| **Khả năng mở rộng<br>(Scalability)** | **NFR-SC01** | Khả năng chịu tải đồng thời của hệ thống (Concurrency). | Đáp ứng tối thiểu $1.000$ người dùng đồng thời. |
| | **NFR-SC02** | Khả năng hấp thụ đột biến tải nộp hồ sơ (Load Leveling). | Tiếp nhận $\ge 100$ đơn nộp/phút thông qua bộ đệm Kafka. |
| | **NFR-SC03** | Khả năng mở rộng cơ sở dữ liệu không gian vector pgvector. | Duy trì hiệu năng tìm kiếm ổn định với $\ge 500.000$ vector. |
| **Độ tin cậy & Sẵn sàng<br>(Reliability & Uptime)** | **NFR-R01** | Tỷ lệ khả dụng của toàn bộ hệ sinh thái dịch vụ (Uptime). | Đạt mức tối thiểu $99.5\%$ trong điều kiện hoạt động chuẩn. |
| | **NFR-R02** | Tính toàn vẹn của quy tắc khóa trạng thái đơn nộp. | $100\%$ chặn đứng hành vi sửa đổi CV khi đơn $\ge$ `SCREENING`. |
| | **NFR-R03** | Mức độ bao phủ kiểm thử tự động (Automated Test Coverage). | Đạt $\ge 85\%$ độ bao phủ mã kiểm thử cho Service và Controller. |
| **Tính tiện dụng & Tương thích<br>(Usability & Accessibility)** | **NFR-U01** | Khả năng tương thích trên các thiết bị và kích thước màn hình. | Giao diện Responsive đạt chuẩn trên Desktop, Tablet và Mobile. |
| | **NFR-U02** | Tính khả dụng và thời gian tải trang ban đầu (First Paint). | Điểm số Google Lighthouse Performance $\ge 85$, FCP $\le 1.5\text{s}$. |

---

## 3.4 Sơ đồ Use Case và các mô hình UML (Use Case & UML Diagrams)

### 3.4.1 Sơ đồ Use Case tổng thể toàn hệ thống

```mermaid
graph TD
    classDef actor fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    classDef usecase fill:#e8f5e9,stroke:#2e7d32,stroke-width:1.5px;
    classDef sys fill:#fff3e0,stroke:#e65100,stroke-width:2px;

    Candidate["«Candidate»<br>Ứng viên"]:::actor
    Recruiter["«Recruiter»<br>Nhà tuyển dụng"]:::actor
    Admin["«Admin»<br>Quản trị viên"]:::actor
    AISys["«System Agent»<br>Dịch vụ AI"]:::sys

    subgraph "HỆ THỐNG JOBMATCH AI"
        UC01((Đăng ký & Đăng nhập)):::usecase
        UC02((Quản lý Multi-CV PDF)):::usecase
        UC03((Bóc tách CV tự động)):::usecase
        UC04((Xem Match Score & Skill Gap)):::usecase
        UC05((Nộp đơn ứng tuyển)):::usecase
        UC06((Khóa CV theo trạng thái)):::usecase
        UC07((Phỏng vấn thử thích ứng)):::usecase

        UC08((Đăng & Quản lý JD)):::usecase
        UC09((Bóc tách tiêu chí JD)):::usecase
        UC10((Sàng lọc & Xếp hạng UV)):::usecase
        UC11((AI Bar Raiser Vetting)):::usecase
        UC12((Điều phối trạng thái đơn)):::usecase

        UC13((Quản lý tài khoản & RBAC)):::usecase
        UC14((Kiểm duyệt tin tuyển dụng)):::usecase
        UC15((Giám sát Pipeline & Quota)):::usecase
    end

    Candidate --> UC01
    Candidate --> UC02
    Candidate --> UC04
    Candidate --> UC05
    Candidate --> UC07

    Recruiter --> UC01
    Recruiter --> UC08
    Recruiter --> UC10
    Recruiter --> UC11
    Recruiter --> UC12

    Admin --> UC13
    Admin --> UC14
    Admin --> UC15

    UC02 -.->|«include»| UC03
    UC08 -.->|«include»| UC09
    UC05 -.->|«include»| UC06
    UC12 -.->|«triggers»| UC06

    AISys -.-> UC03
    AISys -.-> UC09
    AISys -.-> UC10
    AISys -.-> UC11
    AISys -.-> UC07
```

**Hình 3.2: Sơ đồ Use Case tổng thể toàn hệ thống JobMatch AI**

*Mô tả sơ đồ:* Sơ đồ Hình 3.2 mô tả bức tranh tổng thể các chức năng của hệ thống và sự tương tác của 3 tác nhân con người cùng tác nhân hệ thống AI. Quan hệ `<<include>>` biểu thị các tiến trình phân tích tự động bắt buộc được kích hoạt khi có sự kiện tải CV hoặc đăng tin JD; quan hệ `<<triggers>>` biểu thị hành động chuyển trạng thái của Nhà tuyển dụng sẽ kích hoạt ngay cơ chế khóa hồ sơ của Ứng viên.

---

### 3.4.2 Sơ đồ Use Case chi tiết các phân hệ người dùng

#### A. Phân hệ Ứng viên (Candidate Subsystem)

```mermaid
graph LR
    classDef actor fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    classDef uc fill:#e1f5fe,stroke:#0288d1,stroke-width:1.5px;

    Candidate["«Candidate»<br>Ứng viên"]:::actor

    subgraph "Phân hệ Ứng viên (Candidate Portal)"
        UCC1((Tải lên CV PDF)):::uc
        UCC2((Chống trùng lặp CV)):::uc
        UCC3((Tìm kiếm việc làm)):::uc
        UCC4((Xem điểm Fast Match)):::uc
        UCC5((Xem tư vấn Career Coach)):::uc
        UCC6((Nộp đơn vào công việc)):::uc
        UCC7((Đổi CV khi chưa khóa)):::uc
        UCC8((Theo dõi tiến độ đơn)):::uc
        UCC9((Luyện Mock Interview)):::uc
        UCC10((Xem báo cáo phỏng vấn)):::uc
    end

    Candidate --> UCC1
    Candidate --> UCC3
    Candidate --> UCC4
    Candidate --> UCC5
    Candidate --> UCC6
    Candidate --> UCC7
    Candidate --> UCC8
    Candidate --> UCC9
    Candidate --> UCC10

    UCC1 -.->|«include»| UCC2
```

**Hình 3.3: Sơ đồ Use Case phân hệ Ứng viên**

*Mô tả sơ đồ:* Phân hệ Ứng viên tập trung vào chuỗi giá trị: Chuẩn bị hồ sơ (tải CV với cơ chế chống trùng lặp), đánh giá cơ hội nghề nghiệp (xem Match Score và Career Coach Advice), ứng tuyển minh bạch (quản lý đổi CV và theo dõi trạng thái), và nâng cao kỹ năng (luyện Mock Interview và nhận báo cáo).

---

#### B. Phân hệ Nhà tuyển dụng (Recruiter Subsystem)

```mermaid
graph LR
    classDef actor fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    classDef uc fill:#fff3e0,stroke:#f57c00,stroke-width:1.5px;

    Recruiter["«Recruiter»<br>Nhà tuyển dụng"]:::actor

    subgraph "Phân hệ Nhà tuyển dụng (Recruiter Portal)"
        UCR1((Cập nhật hồ sơ công ty)):::uc
        UCR2((Tạo mới tin tuyển dụng)):::uc
        UCR3((Quản lý phiên bản JD)):::uc
        UCR4((Đóng / Mở tin tuyển dụng)):::uc
        UCR5((Xem bảng ứng viên xếp hạng)):::uc
        UCR6((Lọc ứng viên nâng cao)):::uc
        UCR7((Yêu cầu AI Bar Raiser Vetting)):::uc
        UCR8((Xem câu hỏi phỏng vấn gợi ý)):::uc
        UCR9((Chuyển trạng thái đơn nộp)):::uc
        UCR10((Ghi chú đánh giá nội bộ)):::uc
    end

    Recruiter --> UCR1
    Recruiter --> UCR2
    Recruiter --> UCR3
    Recruiter --> UCR4
    Recruiter --> UCR5
    Recruiter --> UCR6
    Recruiter --> UCR7
    Recruiter --> UCR8
    Recruiter --> UCR9
    Recruiter --> UCR10

    UCR2 -.->|«extend»| UCR3
    UCR7 -.->|«include»| UCR8
```

**Hình 3.4: Sơ đồ Use Case phân hệ Nhà tuyển dụng**

*Mô tả sơ đồ:* Phân hệ Nhà tuyển dụng cung cấp đầy đủ công cụ để quản lý tin tuyển dụng theo phiên bản, tiếp nhận hồ sơ được xếp hạng tự động, sử dụng AI Bar Raiser Vetting để thẩm định ứng viên và điều phối trạng thái quy trình phỏng vấn.

---

#### C. Phân hệ Quản trị viên (Admin Subsystem)

```mermaid
graph LR
    classDef actor fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    classDef uc fill:#fce4ec,stroke:#c2185b,stroke-width:1.5px;

    Admin["«Admin»<br>Quản trị viên"]:::actor

    subgraph "Phân hệ Quản trị (Admin Portal)"
        UCA1((Quản lý danh sách người dùng)):::uc
        UCA2((Khóa / Mở khóa tài khoản)):::uc
        UCA3((Kiểm duyệt tin tuyển dụng)):::uc
        UCA4((Gỡ bỏ tin vi phạm)):::uc
        UCA5((Giám sát trạng thái cụm dịch vụ)):::uc
        UCA6((Theo dõi Kafka Consumer Lag)):::uc
        UCA7((Thiết lập hạn ngạch Token / ngày)):::uc
        UCA8((Xem nhật ký kiểm toán hệ thống)):::uc
    end

    Admin --> UCA1
    Admin --> UCA2
    Admin --> UCA3
    Admin --> UCA4
    Admin --> UCA5
    Admin --> UCA6
    Admin --> UCA7
    Admin --> UCA8
```

**Hình 3.5: Sơ đồ Use Case phân hệ Quản trị viên**

---

### 3.4.3 Bảng đặc tả chi tiết các Use Case cốt lõi (Use Case Specifications)

Để làm cơ sở chuẩn xác cho việc thiết kế kiến trúc và viết mã nguồn, các Use Case quan trọng nhất được đặc tả chi tiết theo biểu mẫu chuẩn công nghệ phần mềm:

#### A. Đặc tả Use Case UC-01: Tải lên và Bóc tách CV Đa phiên bản (Upload & Parse Multi-CV)

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-01** |
| **Tên Use Case** | Tải lên và Bóc tách CV Đa phiên bản (Upload & Parse Multi-CV) |
| **Tác nhân** | Ứng viên (Candidate), Hệ thống hỗ trợ: Python AI Service, Apache Kafka |
| **Mục đích** | Cho phép ứng viên tải lên một tệp CV dạng PDF để hệ thống trích xuất thông tin có cấu trúc và tính toán không gian vector ngữ nghĩa. |
| **Điều kiện tiên quyết** | Ứng viên đã đăng nhập thành công với tài khoản có vai trò `ROLE_CANDIDATE`. |
| **Điều kiện sau** | Tệp PDF được lưu an toàn; bản ghi `cvs` chuyển trạng thái `PARSED`; bảng `cv_embeddings` chứa vector 768 chiều. |
| **Luồng sự kiện chính<br>(Main Flow)** | 1. Ứng viên truy cập trang "Quản lý CV" và bấm nút "Tải lên CV mới".<br>2. Ứng viên chọn tệp PDF từ thiết bị cá nhân và gửi yêu cầu.<br>3. Backend Java tiếp nhận tệp, xác thực chữ ký nhị phân `%PDF-` và kiểm tra dung lượng $\le 10\text{ MB}$.<br>4. Backend tính toán mã băm nhị phân `SHA-256(file_bytes)`.<br>5. Hệ thống kiểm tra mã băm: Tệp chưa từng tồn tại đối với ứng viên này.<br>6. Backend đổi tên tệp thành `UUIDv4.pdf`, lưu trữ vào ổ đĩa bảo mật, tạo bản ghi `cvs` với trạng thái `UPLOADED`.<br>7. Backend phát sự kiện `CV_UPLOADED` vào topic Kafka `jobmatch.cv-events`.<br>8. AI Service tiêu thụ sự kiện, cập nhật trạng thái CV sang `PARSING`.<br>9. AI Service dùng `pypdf` đọc văn bản, gửi cấu trúc yêu cầu tới Gemini Structured Outputs để trích xuất JSON kỹ năng, kinh nghiệm, học vấn.<br>10. AI Service gọi `text-embedding-004` sinh vector 768 chiều và lưu vào bảng `cv_embeddings`.<br>11. AI Service cập nhật trạng thái CV thành `PARSED` và phát sự kiện hoàn tất.<br>12. Màn hình ứng viên tự động làm mới, hiển thị bản xem trước thông tin CV đã bóc tách. |
| **Luồng sự kiện phụ<br>(Alternative Flows)** | **5a. Cơ chế chống trùng lặp tầng 1 (Binary Hash Hit):**<br>- Nếu mã băm nhị phân đã tồn tại đối với ứng viên này, Backend bỏ qua các bước 6-11.<br>- Tái sử dụng ngay dữ liệu bóc tách của bản ghi cũ, trả về kết quả trong vòng $< 2\text{ ms}$, tiết kiệm 100% token AI.<br>**9a. Cơ chế chống trùng lặp tầng 2 (Normalized Text Hash Hit):**<br>- Nếu tệp PDF khác metadata nhưng nội dung giống tệp cũ, AI Service phát hiện mã băm văn bản trùng lặp.<br>- Bỏ qua bước gọi LLM bóc tách, tái sử dụng ngay bộ vector có sẵn trong cơ sở dữ liệu. |
| **Luồng ngoại lệ<br>(Exception Flows)** | **3a. Tệp tin không hợp lệ:** Tệp không đúng định dạng PDF hoặc dung lượng $> 10\text{ MB}$ $\to$ Backend lập tức từ chối và phản hồi lỗi HTTP 400 Bad Request.<br>**9b. Lỗi bóc tách AI:** Tệp PDF dạng ảnh quét không có chữ hoặc Dịch vụ AI gặp sự cố timeout $\to$ Hệ thống đánh dấu trạng thái `FAILED`, thông báo ứng viên thử lại hoặc tải tệp có văn bản rõ ràng. |

---

#### B. Đặc tả Use Case UC-02: So khớp Thông minh Đa tầng (Two-Tier Hybrid Matching)

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-02** |
| **Tên Use Case** | So khớp Thông minh Đa tầng (Two-Tier Hybrid Matching) |
| **Tác nhân** | Ứng viên (Candidate), Nhà tuyển dụng (Recruiter), Dịch vụ AI |
| **Mục đích** | Đo lường độ tương thích giữa CV và JD với tốc độ mili-giây (Fast Match) và cung cấp phân tích sâu sắc theo hai góc nhìn độc lập (Deep Match B2C & B2B). |
| **Điều kiện tiên quyết** | CV đã ở trạng thái `PARSED`; Tin tuyển dụng JD đang ở trạng thái `PUBLISHED`. |
| **Điều kiện sau** | Điểm số và dữ liệu phân tích được lưu trữ an toàn, phân tách hoàn toàn giữa hai góc nhìn B2C và B2B. |
| **Luồng sự kiện chính<br>(Main Flow)** | 1. **Thực thi Fast Match (Tầng 1):**<br>- Khi người dùng mở trang việc làm hoặc danh sách ứng viên, Backend truy vấn bảng `cv_embeddings` và `job_embeddings`.<br>- PostgreSQL thực hiện phép tính khoảng cách Cosine trên chỉ mục HNSW theo trọng số Kỹ năng (50%), Kinh nghiệm (30%), Học vấn (20%).<br>- Trả về điểm số tổng hợp Fast Match (0-100%) trong thời gian $< 200\text{ ms}$.<br>2. **Thực thi Deep Match (Tầng 2):**<br>- **Nếu là Ứng viên:** Bấm xem phân tích "Career Coach". Hệ thống áp dụng Fast Hint Token Pruning, đưa các sai lệch kỹ năng vào Gemini. AI giải thích điểm số, liệt kê danh sách kỹ năng còn thiếu (Skill Gap) và hướng dẫn cải thiện CV. Lưu kết quả vào `candidate_job_insights`.<br>- **Nếu là Nhà tuyển dụng:** Bấm xem "AI Bar Raiser Vetting". Hệ thống gửi prompt thẩm định rủi ro. AI phân tích các điểm bất thường (Red Flags) và sinh bộ câu hỏi phỏng vấn kỹ thuật. Lưu kết quả vào `recruiter_application_screenings`. |
| **Luồng ngoại lệ<br>(Exception Flows)** | **2a. Vi phạm phân quyền truy cập (Data Leakage Attempt):** Ứng viên cố tình gọi API lấy dữ liệu bảng `recruiter_application_screenings` $\to$ Spring Security chặn đứng và trả về lỗi HTTP 403 Forbidden.<br>**2b. Vượt hạn mức sử dụng (Rate Limit Exceeded):** Người dùng yêu cầu Deep Match vượt quá số lượt quy định trong ngày $\to$ Hệ thống từ chối và trả về HTTP 429 Too Many Requests. |

---

#### C. Đặc tả Use Case UC-03: Nộp hồ sơ và Cơ chế Khóa trạng thái (Apply Job & Status-Based Locking)

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-03** |
| **Tên Use Case** | Nộp hồ sơ ứng tuyển và Cơ chế Khóa trạng thái (Status-Based Locking) |
| **Tác nhân** | Ứng viên (Candidate), Nhà tuyển dụng (Recruiter) |
| **Mục đích** | Quản lý quy trình ứng tuyển minh bạch và bảo đảm tính bất biến của hồ sơ khi Nhà tuyển dụng đã bắt đầu xét duyệt. |
| **Điều kiện tiên quyết** | Ứng viên có ít nhất một bản CV hợp lệ (`PARSED`); Tin tuyển dụng đang ở trạng thái `PUBLISHED`. |
| **Điều kiện sau** | Bản ghi `applications` được tạo với trạng thái `APPLIED`; Snapshot Fast Match được lưu; CV bị khóa khi trạng thái thay đổi. |
| **Luồng sự kiện chính<br>(Main Flow)** | 1. Ứng viên mở trang chi tiết việc làm và chọn nút "Ứng tuyển ngay".<br>2. Hệ thống hiển thị danh sách các phiên bản CV của ứng viên kèm điểm Fast Match gợi ý.<br>3. Ứng viên chọn 1 bản CV và bấm xác nhận nộp.<br>4. Backend kiểm tra: Đảm bảo ứng viên chưa từng nộp đơn vào vị trí này và tin tuyển dụng đang mở tiếp nhận.<br>5. Backend tạo bản ghi `applications` với trạng thái `APPLIED`, cờ `is_locked = false`, chụp nhanh Snapshot điểm Fast Match lưu vào `application_matches`.<br>6. Backend phát sự kiện `APPLICATION_CREATED` vào Kafka để gửi thông báo cho Nhà tuyển dụng.<br>7. Nhà tuyển dụng tiếp nhận hồ sơ trên giao diện quản lý, bấm mở hồ sơ và chuyển trạng thái sang `SCREENING`.<br>8. Backend thực thi phương thức `updateApplicationStatus`, ghi nhận lịch sử trạng thái, đồng thời tự động cập nhật cờ khóa `is_locked = true`. |
| **Luồng sự kiện phụ<br>(Alternative Flows)** | **3a. Cập nhật đổi CV khi đơn chưa bị khóa:**<br>- Khi đơn nộp vẫn ở trạng thái `APPLIED` và `is_locked = false`, ứng viên gửi yêu cầu đổi sang bản CV khác $\to$ Backend chấp nhận yêu cầu, cập nhật `cv_id` mới và đánh dấu tính toán lại Snapshot. |
| **Luồng ngoại lệ<br>(Exception Flows)** | **3b. Cố tình sửa đổi CV khi đơn đã bị khóa:**<br>- Khi đơn nộp đã chuyển sang `SCREENING`, `SHORTLISTED`, v.v. (`is_locked = true`), ứng viên gửi yêu cầu đổi CV $\to$ Backend lập tức ngăn chặn và ném ngoại lệ `ApplicationLockedException` (mã HTTP 409 Conflict: *"Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV"*). |

---

#### D. Đặc tả Use Case UC-04: Giả lập Phỏng vấn Tương tác Thích ứng (Adaptive AI Mock Interview)

| Thuộc tính | Nội dung mô tả chi tiết |
| :--- | :--- |
| **Mã Use Case** | **UC-04** |
| **Tên Use Case** | Giả lập Phỏng vấn Tương tác Thích ứng (Adaptive AI Mock Interview) |
| **Tác nhân** | Ứng viên (Candidate), Trợ lý ảo Gemini AI |
| **Mục đích** | Cung cấp môi trường luyện tập phỏng vấn kỹ thuật thực tế với câu hỏi thích ứng theo điểm yếu và phản hồi tức thì. |
| **Điều kiện tiên quyết** | Ứng viên đã đăng nhập và có CV ở trạng thái `PARSED`. |
| **Điều kiện sau** | Phiên phỏng vấn hoàn tất; toàn bộ lịch sử hỏi đáp và báo cáo năng lực tổng hợp được lưu vào hệ thống. |
| **Luồng sự kiện chính<br>(Main Flow)** | 1. Ứng viên chọn 1 bản CV và 1 tin tuyển dụng mục tiêu, bấm "Bắt đầu phỏng vấn".<br>2. Hệ thống tổng hợp ngữ cảnh (CV + JD + Danh sách Skill Gap từ bước so khớp) và khởi tạo phiên hội thoại mới.<br>3. AI đóng vai trò Người phỏng vấn kỹ thuật, đưa ra câu hỏi đầu tiên nhắm vào công nghệ mà ứng viên còn thiếu kinh nghiệm.<br>4. Ứng viên nhập câu trả lời (hoặc trả lời qua giọng nói chuyển thành văn bản) và bấm gửi.<br>5. AI phân tích câu trả lời, phản hồi ngay lập tức gồm: Điểm số lượt trả lời, điểm đạt, điểm thiếu sót và hướng dẫn trả lời theo mô hình STAR.<br>6. AI sinh tiếp câu hỏi tiếp theo thích ứng với chất lượng câu trả lời trước.<br>7. Lặp lại các bước 4-6 cho đến khi đủ số lượng câu hỏi quy định (từ 5 đến 7 câu).<br>8. AI tổng hợp toàn bộ phiên phỏng vấn, xuất báo cáo điểm số tổng quan, biểu đồ kỹ năng và đề xuất kế hoạch ôn tập kỹ thuật. |
| **Luồng ngoại lệ<br>(Exception Flows)** | **4a. Người dùng bỏ dở giữa chừng:** Phiên phỏng vấn bị gián đoạn quá 30 phút $\to$ Hệ thống tự động đóng phiên và lưu lại các câu hỏi đã trả lời dưới dạng bản nháp. |

---

### 3.4.4 Sơ đồ Tuần tự (Sequence Diagram) luồng Tải CV và Bóc tách AI qua Kafka

```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Ứng viên
    participant FE as Frontend (Next.js)
    participant Core as Core Service (Spring Boot)
    participant DB as PostgreSQL (pgvector)
    participant Kafka as Apache Kafka
    participant AI as AI Engine (FastAPI)
    participant Gemini as Google Gemini API

    Candidate->>FE: Chọn tải lên file CV.pdf
    FE->>Core: POST /api/v1/cvs/upload (MultipartFile)
    Note over Core: Kiểm tra Magic Bytes %PDF-<br>Tính SHA-256(file_bytes)
    alt Hash đã tồn tại (Deduplication Hit)
        Core->>DB: Truy vấn dữ liệu cũ theo SHA-256
        DB-->>Core: Trả về kết quả JSON có sẵn
        Core-->>FE: Trả về kết quả ngay (< 2ms)
        FE-->>Candidate: Hiển thị thông tin CV hoàn tất
    else Hash mới (Tệp mới)
        Core->>Core: Đổi tên UUIDv4.pdf & Lưu đĩa
        Core->>DB: INSERT cvs (status = 'UPLOADED')
        Core->>Kafka: Phát sự kiện CV_UPLOADED (cv_id, file_path)
        Core-->>FE: HTTP 202 Accepted (cv_id, status = 'UPLOADED')
        FE-->>Candidate: Hiển thị trạng thái "Đang xử lý..."
        
        Kafka->>AI: Tiêu thụ sự kiện CV_UPLOADED
        AI->>DB: Cập nhật status = 'PARSING'
        AI->>AI: pypdf trích xuất văn bản thô
        AI->>Gemini: Prompt trích xuất có cấu trúc (Structured Outputs)
        Gemini-->>AI: Trả về JSON (Skills, Experience, Education)
        AI->>Gemini: text-embedding-004 (Vector hóa 768 chiều)
        Gemini-->>AI: Trả về ma trận vector
        AI->>DB: UPDATE cvs (status = 'PARSED') & INSERT cv_embeddings
        AI->>Kafka: Phát sự kiện CV_PARSED
        Kafka->>Core: Nhận thông báo CV_PARSED
        Core-->>FE: WebSocket / Polling cập nhật
        FE-->>Candidate: Hiển thị CV đã phân tích thành công
    end
```

**Hình 3.6: Sơ đồ Tuần tự quy trình Tải CV, Chống trùng lặp và Bóc tách AI bất đồng bộ**

*Mô tả sơ đồ:* Sơ đồ Hình 3.6 thể hiện tính ưu việt của kiến trúc phân tán: Tầng Backend Java thực hiện kiểm tra mã băm nhị phân trước tiên; nếu trùng lặp thì phản hồi ngay trong dưới 2ms. Nếu tệp mới, tác vụ nặng được đẩy sang Apache Kafka để Python AI Service xử lý ngầm với Gemini, không gây nghẽn luồng xử lý web của ứng viên.

---

### 3.4.5 Sơ đồ Hoạt động (Activity Diagrams) mô tả luồng nghiệp vụ cốt lõi

#### A. Sơ đồ Hoạt động: Quy trình So khớp Đa tầng (Two-Tier Matching Pipeline)

```mermaid
graph TD
    Start([Bắt đầu yêu cầu So khớp]) --> Input[Tiếp nhận CV_ID và JOB_ID]
    Input --> CheckCache{Kiểm tra mã băm<br>trong bộ đệm?}
    CheckCache -- Đã tồn tại --> ReadCache[Tái sử dụng Vector & Điểm cũ < 2ms]
    CheckCache -- Chưa có --> FastMatch[Tầng 1: Tính Cosine Similarity trên pgvector]
    
    FastMatch --> GenFastScore[Sinh điểm Fast Match 0-100%<br>Xếp hạng ứng viên]
    ReadCache --> GenFastScore

    GenFastScore --> CheckRole{Đối tượng yêu cầu<br>phân tích Tầng 2?}
    
    CheckRole -- Ứng viên B2C --> PruneB2C[Fast Hint Token Pruning:<br>Chỉ lấy Skill Gap & độ lệch điểm]
    PruneB2C --> CallGeminiB2C[Gemini: Đóng vai Career Coach]
    CallGeminiB2C --> SaveB2C[(Lưu vào candidate_job_insights)]
    SaveB2C --> ShowB2C[Hiển thị Skill Gap & Lời khuyên ôn tập]

    CheckRole -- Nhà tuyển dụng B2B --> PruneB2B[Fast Hint Token Pruning:<br>Lấy mâu thuẫn thời gian & kinh nghiệm]
    PruneB2B --> CallGeminiB2B[Gemini: Đóng vai Bar Raiser Vetting]
    CallGeminiB2B --> SaveB2B[(Lưu vào recruiter_application_screenings)]
    SaveB2B --> ShowB2B[Hiển thị Red Flags & Câu hỏi phỏng vấn mật]

    ShowB2C --> End([Kết thúc])
    ShowB2B --> End
```

**Hình 3.7: Sơ đồ Hoạt động quy trình So khớp Đa tầng và Phân lập Dữ liệu B2C/B2B**

*Mô tả sơ đồ:* Sơ đồ Hình 3.7 minh họa rõ nét cơ chế phân tách hai tầng: Tầng 1 (Fast Match) tính toán cực nhanh bằng toán học vector để xếp hạng; Tầng 2 (Deep Match) áp dụng kỹ thuật cắt giảm token và phân nhánh độc lập thành hai luồng dữ liệu riêng biệt nhằm bảo đảm nguyên tắc cô lập dữ liệu (Zero Data Leakage).

---

#### B. Sơ đồ Hoạt động: Luồng Quản lý Đơn ứng tuyển và Cơ chế Khóa trạng thái (Status-Based Locking)

```mermaid
graph TD
    Start([Ứng viên chọn việc làm]) --> CheckApplied{Đã nộp đơn<br>vào vị trí này?}
    CheckApplied -- Đã nộp --> ErrorApplied[Báo lỗi: Đã nộp đơn trước đó]
    CheckApplied -- Chưa nộp --> SelectCV[Chọn phiên bản CV phù hợp]
    SelectCV --> Submit[Xác nhận nộp hồ sơ]
    
    Submit --> CreateApp[Tạo bản ghi đơn nộp: status = 'APPLIED'<br>is_locked = false]
    CreateApp --> Snapshot[Chụp Snapshot Fast Match lưu vào application_matches]
    Snapshot --> NotifyRecruiter[Bắn sự kiện Kafka thông báo cho Nhà tuyển dụng]

    NotifyRecruiter --> CandidateAction{Ứng viên muốn<br>đổi file CV?}
    CandidateAction -- Có --> CheckLock{Đơn đã bị khóa?<br>is_locked == true?}
    CheckLock -- Đúng (Đã khóa) --> ThrowLocked[Ném ApplicationLockedException<br>HTTP 409 Conflict: Từ chối sửa CV]
    CheckLock -- Sai (Chưa khóa) --> UpdateCV[Cập nhật CV mới thành công<br>Đánh dấu tính lại điểm]

    NotifyRecruiter --> RecruiterReview[Nhà tuyển dụng mở xem hồ sơ]
    RecruiterReview --> ChangeStatus[Nhà tuyển dụng chuyển trạng thái:<br>SCREENING, SHORTLISTED, INTERVIEW...]
    ChangeStatus --> LockTrigger[Hệ thống tự động kích hoạt:<br>is_locked = true]
    LockTrigger --> SaveHistory[Ghi nhật ký ApplicationStatusHistory]
    SaveHistory --> Finish([Tiếp tục quy trình tuyển dụng])
    UpdateCV --> Finish
    ThrowLocked --> Finish
    ErrorApplied --> Finish
```

**Hình 3.8: Sơ đồ Hoạt động luồng Nộp hồ sơ và Cơ chế Khóa trạng thái bất biến**

---

### 3.4.6 Sơ đồ Máy trạng thái (State Machine Diagrams)

#### A. Vòng đời Tin tuyển dụng (Job Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Nhà tuyển dụng tạo tin mới
    DRAFT --> PUBLISHED: Bấm "Xuất bản tin" (Kích hoạt AI Vectorize JD)
    DRAFT --> ARCHIVED: Xóa tin nháp
    
    PUBLISHED --> CLOSED: Tạm dừng nhận hồ sơ (Đóng cổng nộp)
    CLOSED --> PUBLISHED: Mở lại tin tuyển dụng
    
    PUBLISHED --> PUBLISHED: Chỉnh sửa tiêu chí cốt lõi (Tự động tăng jobs.version)
    
    PUBLISHED --> ARCHIVED: Kết thúc đợt tuyển dụng
    CLOSED --> ARCHIVED: Lưu trữ lịch sử tuyển dụng
    
    ARCHIVED --> [*]
```

**Hình 3.9: Sơ đồ Máy trạng thái Vòng đời Tin tuyển dụng (Job Lifecycle)**

---

#### B. Vòng đời Đơn ứng tuyển (Application Lifecycle) và Ranh giới Khóa dữ liệu

```mermaid
stateDiagram-v2
    [*] --> APPLIED: Ứng viên nộp đơn (is_locked = false)
    
    note right of APPLIED
        VÙNG MỞ (UNLOCKED ZONE):
        Ứng viên được phép đổi file CV.
    end note

    APPLIED --> SCREENING: Nhà tuyển dụng bắt đầu xét duyệt
    APPLIED --> SHORTLISTED: Tuyển thẳng hồ sơ xuất sắc
    APPLIED --> REJECTED: Loại hồ sơ không đạt

    state "VÙNG KHÓA BẤT BIẾN (LOCKED ZONE: is_locked = true)" as LockedState {
        SCREENING --> SHORTLISTED: Đạt tiêu chuẩn sàng lọc
        SCREENING --> REJECTED: Không đạt yêu cầu
        
        SHORTLISTED --> INTERVIEW: Mời tham gia phỏng vấn
        SHORTLISTED --> REJECTED: Hủy hồ sơ
        
        INTERVIEW --> ACCEPTED: Vượt qua phỏng vấn / Trúng tuyển
        INTERVIEW --> REJECTED: Trượt phỏng vấn
    }

    note right of LockedState
        Mọi hành vi đổi CV của ứng viên
        đều bị ném ngoại lệ HTTP 409 Conflict.
    end note

    ACCEPTED --> [*]
    REJECTED --> [*]
```

**Hình 3.10: Sơ đồ Máy trạng thái Vòng đời Đơn nộp và Ranh giới Khóa bất biến**

---

## 3.5 Các yêu cầu đặc thù của hệ thống Trí tuệ Nhân tạo (AI-Specific Requirements)

### 3.5.1 Tính công bằng và Loại bỏ Định kiến (AI Fairness & Anti-Bias)
1. **Loại bỏ dữ liệu nhân thân nhạy cảm (De-biasing Input Processing):**
   - Trước khi đưa thông tin ứng viên vào mô hình ngôn ngữ lớn để tính điểm hoặc thẩm định, hệ thống tự động lọc bỏ các thuộc tính nhân thân: Ảnh thẻ, giới tính, tôn giáo, dân tộc, quê quán và tình trạng hôn nhân.
   - Điểm số và đánh giá bắt buộc phải thuần túy dựa trên các dữ kiện năng lực thực tế: Kỹ năng chuyên môn, kinh nghiệm dự án, số năm làm việc thực tế và bằng cấp chứng chỉ.
2. **Khả năng giải thích của mô hình (Explainable AI - XAI):**
   - Tuyệt đối không đưa ra kết quả dưới dạng con số "hộp đen" bí ẩn.
   - Mọi kết quả so khớp đều phải đi kèm bảng giải thích minh bạch: Chỉ rõ vì sao đạt điểm cao, vì sao bị trừ điểm, thiếu chứng chỉ hay thiếu công nghệ bắt buộc nào so với JD.

### 3.5.2 Nguyên tắc "Con người giữ quyền quyết định" (Human-in-the-Loop)
- **AI đóng vai trò Tham mưu, không ra quyết định thay:**
   - Hệ thống AI tuyệt đối không tự ý gửi thư từ chối (Auto-Reject) hoặc tự động tuyển dụng ứng viên mà không có sự phê duyệt của con người.
   - Điểm tương thích và danh sách Red Flags chỉ là thông tin hỗ trợ giúp Nhà tuyển dụng tiết kiệm thời gian đọc CV; quyền quyết định chuyển trạng thái đơn nộp hoàn toàn thuộc về chuyên viên nhân sự.

### 3.5.3 Quản trị chi phí Token và Tối ưu hóa hiệu năng LLM (Token Budget & Optimization)
1. **Kỹ thuật cắt tỉa token thông minh (Fast Hint Token Pruning):**
   - Không đưa toàn bộ văn bản thô dài hàng ngàn từ của CV và JD vào mô hình LLM.
   - Tận dụng kết quả từ Tầng 1 (Fast Match Vector Cosine) để khoanh vùng trước các lỗ hổng kỹ năng, chỉ gửi phần tóm tắt sai lệch này vào prompt của Gemini. Nhờ đó, một lượt phân tích Deep Match giảm từ $\sim 4.000\text{ tokens}$ xuống chỉ còn $\sim 800 - 1.000\text{ tokens}$ (tiết kiệm hơn 70% chi phí API).
2. **Kiểm soát lưu lượng và Hạn ngạch (Rate Limiting & Quota Management):**
   - Áp dụng thuật toán giới hạn tần suất tại API Gateway: Mỗi tài khoản ứng viên chỉ được kích hoạt tối đa 5 lượt Deep Match/ngày và 3 lượt Mock Interview/ngày, ngăn chặn hành vi spam làm cạn kiệt ngân sách đám mây.

---

## 3.6 Ma trận truy vết yêu cầu (Requirements Traceability Matrix - RTM)

Bảng ma trận truy vết thể hiện sự liên kết chặt chẽ giữa Nhu cầu người dùng $\to$ Yêu cầu chức năng $\to$ Use Case $\to$ Module kiến trúc $\to$ Phương pháp kiểm thử:

| Nhu cầu Stakeholder | Mã User Story | Mã Yêu cầu chức năng | Mã Use Case | Module kiến trúc đảm nhiệm | Phương pháp kiểm thử |
| :--- | :---: | :---: | :---: | :--- | :--- |
| Đăng ký, đăng nhập và bảo mật tài khoản | **US-01, US-09** | **FR-M01** | **UC-01** | `auth-service`, Spring Security, JWT Filter | Unit Test, Integration Test API Auth |
| Tải CV PDF, chống trùng lặp và bóc tách thông tin | **US-01, US-02** | **FR-M02** | **UC-01** | `candidate-service`, Python AI Service, Kafka | Mock MultipartFile Test, Deduplication Test |
| Soạn thảo, đăng tin tuyển dụng và quản lý phiên bản | **US-06** | **FR-M03** | **UC-08** | `recruitment-service`, PostgreSQL pgvector | CRUD Job Test, Version Increment Test |
| So khớp nhanh bằng Vector Cosine và xếp hạng ứng viên | **US-03, US-07** | **FR-M04** | **UC-02** | PostgreSQL `pgvector`, HNSW Index | Cosine Similarity Math Test, Performance Test |
| Thẩm định chuyên sâu (Career Coach B2C & Vetting B2B) | **US-03, US-08** | **FR-M04** | **UC-02** | Python FastAPI, Gemini API, Pruning Engine | Prompt Output Schema Test, Zero Leakage Test |
| Gợi ý việc làm cá nhân hóa theo thời gian thực | **US-03** | **FR-M05** | **UC-04** | PostgreSQL pgvector, Spring Batch Cron | Recommender Accuracy Test, Latency Test |
| Nộp đơn ứng tuyển và khóa bất biến trạng thái | **US-05** | **FR-M06** | **UC-03** | `application-service`, JPA Status Lock | `ApplicationLockedException` Test, State Test |
| Giả lập phỏng vấn kỹ thuật tương tác thích ứng | **US-04** | **FR-M07** | **UC-04** | Python FastAPI, Gemini Conversational State | Turn-by-turn Dialogue Test, STAR Schema Test |
| Giám sát hàng đợi sự kiện và kiểm soát hạn ngạch | **US-09** | **FR-M08** | **UC-15** | Apache Kafka, Resilience4j RateLimiter | Rate Limiting Test, Kafka Consumer Lag Test |

---

## TỔNG KẾT CHƯƠNG 3

Chương 3 đã hoàn thành toàn diện việc khảo sát, phân tích và mô hình hóa chi tiết các yêu cầu của hệ thống **JobMatch AI**:
1. **Làm rõ các nhóm người dùng:** Phân tích sâu sắc vai trò, nỗi đau thực tế và kỳ vọng nghiệp vụ của 3 nhóm tác nhân chính: Ứng viên (B2C), Nhà tuyển dụng (B2B) và Quản trị viên hệ thống (Admin), cùng tác nhân tự động AI Engine.
2. **Cụ thể hóa 8 phân hệ chức năng (FR-M01 đến FR-M08):** Bám sát 100% mã nguồn thực tế của dự án, bao gồm: Quản lý CV đa phiên bản với cơ chế chống trùng lặp 2 tầng, thuật toán so khớp 2 tầng (Fast Match + Dual Deep Match), cơ chế khóa trạng thái đơn nộp bất biến (Status-Based Locking), và giả lập phỏng vấn thích ứng.
3. **Xác lập hệ thống chỉ tiêu phi chức năng định lượng:** Đặt ra các tiêu chuẩn kỹ thuật khắt khe về thời gian đáp ứng ($< 2\text{ ms}$ cho Deduplication, $< 500\text{ ms}$ cho API, $< 200\text{ ms}$ cho pgvector), bảo mật Zero Data Leakage giữa Ứng viên và Doanh nghiệp, và khả năng mở rộng với Kafka và pgvector.
4. **Mô hình hóa trực quan và mạch lạc bằng hệ thống biểu đồ chuẩn UML:** Xây dựng đầy đủ sơ đồ Stakeholder, sơ đồ Use Case tổng thể và chi tiết từng phân hệ, sơ đồ Tuần tự (Sequence), sơ đồ Hoạt động (Activity) và sơ đồ Máy trạng thái (State Machine) kèm theo văn bản đặc tả chi tiết cho từng sơ đồ.
5. **Đảm bảo các nguyên tắc đạo đức và tối ưu hóa chi phí AI:** Đưa ra các giải pháp cụ thể về khử định kiến nhân thân (De-biasing), nguyên tắc con người giữ quyền quyết định (Human-in-the-loop), giải thích được (XAI), và kỹ thuật cắt tỉa token (Fast Hint Token Pruning) giúp tiết kiệm hơn 70% chi phí API.
6. **Xây dựng Ma trận truy vết yêu cầu (RTM):** Đảm bảo mọi nhu cầu của người dùng đều được hiện thực hóa bằng các module chức năng cụ thể và có phương án kiểm thử nghiệm thu rõ ràng.

Toàn bộ các phân tích yêu cầu trong chương này là cơ sở kỹ thuật trực tiếp để định hình Thiết kế Kiến trúc (Chương 4), Triển khai Cài đặt Kiểm thử (Chương 5) và Đánh giá Nghiệm thu (Chương 6) trong các phần tiếp theo của đề tài.
