# BÁO CÁO ĐỒ ÁN TỐT NGHIỆP: HỆ THỐNG TUYỂN DỤNG THÔNG MINH JOBMATCH AI
# CHƯƠNG 4: THIẾT KẾ HỆ THỐNG (SYSTEM DESIGN)

---

## LỜI MỞ ĐẦU CHƯƠNG
Chương "Thiết kế hệ thống" đóng vai trò cốt lõi trong việc chuyển hóa toàn bộ các yêu cầu chức năng và phi chức năng đã được xác định từ giai đoạn phân tích thành các mô hình kỹ thuật chi tiết. Nội dung chương này mô tả kiến trúc tổng thể, cách thức tổ chức và giao tiếp giữa các thành phần phân tán, thiết kế cơ sở dữ liệu quan hệ kết hợp vector, thiết kế giao diện và trải nghiệm người dùng, đặc tả hệ thống giao diện lập trình ứng dụng (API), cùng các chiến lược then chốt về bảo mật, hiệu năng và khả năng mở rộng quy mô của hệ sinh thái **JobMatch AI**.

---

## 4.1. KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE)

### 4.1.1. Kiến trúc tổng quan (High-Level Architecture)
Hệ thống **JobMatch AI** được thiết kế theo mô hình kiến trúc phân tán đa ngôn ngữ (**Polyglot Event-Driven Architecture**), tách bạch rõ ràng giữa tầng xử lý nghiệp vụ giao dịch lõi và tầng trí tuệ nhân tạo chuyên sâu. Kiến trúc tổng thể bao gồm các phân hệ chính sau:

1. **Tầng Cửa ngõ Mạng & Điều phối Tải (Edge & Load Balancing Layer - Nginx):**
   * Đóng vai trò là bức tường phòng thủ và cổng giao tiếp duy nhất đón nhận toàn bộ lưu lượng truy cập từ Internet.
   * Chịu trách nhiệm: Phân phối tải (Reverse Proxy & Load Balancing), thiết lập chứng chỉ bảo mật (SSL/TLS Termination), kiểm soát địa chỉ IP và định tuyến thông minh (Path-based Routing): Các yêu cầu giao diện người dùng chuyển tiếp tới cụm Next.js 14, các yêu cầu API nghiệp vụ chuyển tiếp tới cụm Java Spring Boot Core.

2. **Phân hệ Trình diễn (Frontend Presentation Layer - Next.js 14):**
   * Xây dựng trên nền tảng React 18 / Next.js 14 với App Router, tận dụng sức mạnh của Server-Side Rendering (SSR) cho các trang công khai (SEO Job search) và Client-Side Rendering (CSR) cho các bảng điều khiển động (Dashboard).
   * Cung cấp giao diện trực quan cho hai đối tượng người dùng chính: Ứng viên (Candidate) và Nhà tuyển dụng (Recruiter).
   * Giao tiếp với tầng Backend thông qua giao thức bảo mật HTTPS/RESTful API với định dạng dữ liệu chuẩn JSON.

3. **Phân hệ Nghiệp vụ Cốt lõi (Business Core Service - Java Spring Boot):**
   * Phát triển bằng Java 21 và Spring Boot 3.3.x, chịu trách nhiệm quản lý toàn bộ các quy trình nghiệp vụ: Quản lý người dùng, Xác thực & Phân quyền (Spring Security + JWT), Quản lý hồ sơ ứng viên, Quản lý tin tuyển dụng, và Vòng đời đơn nộp (Application Lifecycle).
   * Đảm bảo tính toàn vẹn dữ liệu giao dịch tuân thủ các thuộc tính ACID thông qua Spring Data JPA / Hibernate.
   * Đóng vai trò là **Event Producer**, chuyển phát các sự kiện nghiệp vụ quan trọng (khi có CV mới tải lên, Job mới đăng, hoặc đơn nộp thay đổi) tới hệ thống Message Broker.
   * Quản lý tiến trình di trú cơ sở dữ liệu quan hệ tự động thông qua công cụ **Flyway Migration**.

4. **Phân hệ Trí tuệ Nhân tạo (AI Processing Engine - Python FastAPI):**
   * Xây dựng trên nền tảng Python 3.11+ và FastAPI, tối ưu hóa cho các tác vụ tính toán bất đồng bộ hiệu năng cao (Asynchronous I/O).
   * Tích hợp trực tiếp với các mô hình ngôn ngữ lớn và mô hình nhúng tiên tiến của Google: **Gemini 3.5 Flash Lite** (cho suy luận, trích xuất cấu trúc văn bản, phỏng vấn ảo) và **Gemini Embedding 1** (cho tính toán vector nhúng 768 chiều).
   * Chịu trách nhiệm thực thi đường ống xử lý tài liệu CV (PDF Extraction & Parsing), cơ chế băm chống trùng lặp (SHA-256 Hashing), tạo lập vector đa tầng (Multi-section Embeddings), và động cơ so khớp hai góc nhìn (Dual-Perspective Deep Match Engine: B2C Career Coach và B2B Recruiter Vetting).
   * Hoạt động đồng thời như một **Kafka Consumer** (xử lý ngầm các tác vụ nặng) và một **Internal REST Service** (cung cấp API so khớp nhanh Fast Match cho Java Core).

5. **Hệ thống Hàng đợi Thông điệp (Message Broker - Apache Kafka):**
   * Sử dụng cụm Apache Kafka phân tán đóng vai trò là "xương sống" liên kết bất đồng bộ giữa Java Backend và Python AI Service.
   * Thiết lập 3 topic sự kiện cốt lõi:
     * `jobmatch.cv-events`: Tiếp nhận các sự kiện tải lên và cập nhật CV của ứng viên.
     * `jobmatch.job-events`: Tiếp nhận các sự kiện xuất bản và chỉnh sửa tin tuyển dụng.
     * `jobmatch.application-events`: Tiếp nhận các sự kiện tạo đơn nộp, cập nhật bản CV ứng tuyển và chuyển đổi trạng thái hồ sơ.
   * Đóng vai trò như bộ đệm giảm áp lực tải (Load Leveling / Shock Absorber), đảm bảo các tác vụ AI kéo dài không gây nghẽn luồng xử lý web của người dùng.

6. **Hệ quản trị Cơ sở Dữ liệu & Lưu trữ (Storage & Database Layer):**
   * **Cơ sở dữ liệu PostgreSQL 16 tích hợp tiện ích mở rộng pgvector:** Hệ thống lưu trữ lai (Hybrid Storage) cho phép quản lý song song dữ liệu quan hệ nghiệp vụ truyền thống (khách hàng, tài khoản, đơn hàng) và dữ liệu vector không gian cao chiều (768 dimensions) với chỉ mục đồ thị HNSW (Hierarchical Navigable Small World).
   * **Dịch vụ Lưu trữ Tệp tin (Object Storage - MinIO & AWS S3):** Phân tách rõ ràng giữa môi trường phát triển thử nghiệm cục bộ (**MinIO S3-compatible Storage**) và môi trường đám mây triển khai thực tế (**AWS S3 Bucket**), lưu trữ an toàn các tệp tin CV PDF tải lên với cơ chế phân quyền bảo mật cao.

7. **Dịch vụ Trí tuệ Nhân tạo Đám mây (External AI Cloud Service):**
   * Tích hợp trực tiếp với nền tảng Google AI Platform thông qua API chuyên dụng:
     * **Google Gemini 3.5 Flash Lite:** Đảm nhận bóc tách cấu trúc tài liệu, suy luận đánh giá hồ sơ và phỏng vấn thích ứng thông minh với độ trễ tối ưu.
     * **Gemini Embedding 1:** Chuyển hóa toàn bộ ngữ nghĩa của CV và JD thành các vector 768 chiều với độ chính xác ngữ nghĩa vượt trội.

---

### 4.1.2. Lựa chọn kiểu kiến trúc (Architectural Pattern Selection)
Trong quá trình thiết kế, nhóm nghiên cứu đã đánh giá ba mô hình kiến trúc phổ biến: **Monolithic (Nguyên khối)**, **Pure Microservices (Vi dịch vụ hoàn chỉnh)**, và **Event-Driven Modular Architecture (Kiến trúc Module hướng sự kiện, Microservices-Ready)**.

| Tiêu chí so sánh | Kiến trúc Nguyên khối (Monolithic) | Vi dịch vụ Hoàn chỉnh (Pure Microservices) | Kiến trúc Lựa chọn: Event-Driven Modular (Microservices-Ready) |
| :--- | :--- | :--- | :--- |
| **Phân tách công nghệ (Polyglot Stack)** | Kém: Khó tích hợp tối ưu cả hệ sinh thái Java (Enterprise Web) và Python (AI/ML) trên cùng một runtime. | Rất cao: Mỗi dịch vụ tự do chọn công nghệ, runtime và framework riêng biệt. | **Rất cao**: Tận dụng triệt để Java 21 cho ACID, Auth & Web API; Python 3.11+ cho AI, LLM & Vector Math. |
| **Độ phức tạp & Chi phí triển khai ban đầu (Time-to-Market)** | Thấp: Một môi trường triển khai duy nhất, phát triển nhanh trong ngắn hạn. | Rất cao & Đắt đỏ: Yêu cầu thiết lập sớm Service Mesh, Distributed Tracing, API Gateway, Distributed Tracing và quản lý nhiều hạ tầng DB. | **Tối ưu & Tốc độ nhanh**: Triển khai nhanh gọn với 1 cụm PostgreSQL lai (pgvector) và 1 cụm Kafka, tập trung 100% nguồn lực giải quyết bài toán nghiệp vụ AI cốt lõi mà không bị sa lầy vào hạ tầng phân tán quá sớm. |
| **Khả năng cách ly sự cố (Fault Isolation)** | Rất kém: Một module AI ngốn CPU/RAM hoặc gặp lỗi crash sẽ kéo sập toàn bộ máy chủ web. | Tuyệt đối: Sự cố ở một service không ảnh hưởng trực tiếp đến tính khả dụng của service khác. | **Rất cao**: Dịch vụ AI gặp sự cố hoặc nghẽn mạng thì người dùng vẫn đăng nhập, nộp đơn, xem tin tức bình thường nhờ hàng đợi đệm Kafka. |
| **Độ trễ phản hồi người dùng (User Latency)** | Dễ bị tắc nghẽn nếu xử lý tác vụ AI nặng trực tiếp trên luồng HTTP. | Phụ thuộc vào Network Hop giữa các Microservice liên quan. | **Cực thấp**: Phân tách luồng Fast Match đồng bộ siêu tốc (< 15ms) và luồng trích xuất CV bất đồng bộ qua Kafka. |
| **Khả năng Scale khi tải lớn (Scalability under Load)** | Kém: Khi tải tăng, bắt buộc phải nhân bản toàn bộ khối ứng dụng (kể cả các module không chịu tải), gây lãng phí nghiêm trọng tài nguyên server. | Rất cao: Scale độc lập từng dịch vụ chính xác theo từng loại tải chuyên biệt. | **Rất cao & Linh hoạt**: Cho phép scale độc lập các thành phần nút thắt cổ chai mà không cần scale toàn bộ hệ thống. |
| **Lợi ích Scale độc lập (Independent Scaling)** | Không thể scale độc lập: Module tính toán vector AI nặng sẽ tranh chấp và chiếm dụng CPU/RAM của module Auth và Tuyển dụng. | Hoàn toàn độc lập ở cả tầng Application, Cache và Database. | **Scale độc lập tầng tính toán**: Java Core scale theo lưu lượng HTTP Web người dùng (CPU/Memory); Python AI scale theo độ dài hàng đợi Kafka Lag (Compute/GPU/RAM). |
| **Hướng mở rộng khi hệ thống tăng trưởng lớn (Evolution Path)** | Khó khăn: Đòi hỏi phải "đập đi xây lại" (System Rewrite) toàn bộ mã nguồn từ đầu, rủi ro gián đoạn kinh doanh cực lớn. | Đã phân tán sẵn: Chi phí vận hành cao ngay cả khi hệ thống chưa đạt tải lớn. | **Mở rộng mượt mà (Zero-Rewrite Evolution)**: Do đã phân định ranh giới nghiệp vụ (Bounded Contexts) và giao tiếp qua Kafka chuẩn hóa từ đầu, khi đạt quy mô lớn chỉ cần tách cụm DB thứ hai (Database-per-Service) và nâng cấp lên gRPC mà không cần sửa logic nghiệp vụ. |

---

### Phân tích Chuyên sâu về Lựa chọn Kiến trúc:

#### 1. Tối ưu hóa Chi phí Triển khai Ban đầu và Tốc độ Đưa Sản Phẩm Ra Thị Trường (Velocity & Time-to-Market):
* Trong giai đoạn khởi đầu dự án (MVP đến giai đoạn mở rộng ban đầu), rủi ro lớn nhất của các nhóm kỹ thuật là sa lầy vào "bẫy vi dịch vụ" (Microservices Overhead) — tiêu tốn tới 60% thời gian cho việc cấu hình hạ tầng phức tạp (Kubernetes, Service Mesh, API Gateway, Saga Pattern phân tán) thay vì tập trung hoàn thiện thuật toán so khớp AI.
* Kiến trúc **Event-Driven Modular** được lựa chọn cho phép toàn bộ hệ sinh thái chạy trên một cụm cơ sở dữ liệu lai **PostgreSQL 16 + pgvector** thống nhất. Điều này loại bỏ hoàn toàn sự cố phân tán dữ liệu hai pha (Two-phase commit) và bài toán đồng bộ dữ liệu giữa SQL truyền thống với Vector DB độc lập, giúp đẩy nhanh tốc độ triển khai gấp 3 lần và tiết kiệm tối đa chi phí hạ tầng máy chủ ban đầu.

#### 2. Lợi ích của Khả năng Scale Độc Lập khi Tải Đột Biến:
Hệ thống tuyển dụng thông minh có sự phân hóa tải cực kỳ rõ rệt giữa hai nhóm tác vụ:

* **Tải giao dịch Web truyền thống (I/O Bound - do Java Spring Boot đảm nhận):**
  * Bao gồm các thao tác: Đăng nhập, duyệt danh sách việc làm, nộp đơn, xem trạng thái hồ sơ.
  * Đặc tính: Tốn chủ yếu RAM cho bộ đệm kết nối cơ sở dữ liệu (HikariCP connection pool) và băng thông mạng I/O nhẹ. Thời gian xử lý mỗi request chỉ mất từ 10ms - 50ms.

* **Tải điện toán Trí tuệ Nhân tạo (Compute & Memory Bound - do Python FastAPI đảm nhận):**
  Hệ thống AI bao gồm hai nhóm tác vụ nặng với đặc tính vận hành khác nhau:
  1. *Tác vụ Nặng Bất đồng bộ (Offline Ingestion & Embedding):* Bóc tách PDF CV, trích xuất cấu trúc văn bản qua Gemini, băm SHA-256 chống trùng lặp, và nhúng vector 768 chiều. Tác vụ này kéo dài từ 3 - 8 giây nhưng được điều phối mượt mà qua hàng đợi **Apache Kafka**.
  2. *Tác vụ Nặng Đồng bộ Thời gian thực (Real-time Synchronous AI - Phỏng vấn ảo & Deep Match):* 
     * **AI Mock Interview Engine:** Quá trình phỏng vấn tương tác 4 giai đoạn (`VERIFY_CV_PROJECTS` $\rightarrow$ `TECHNICAL_DEEP_DIVE` $\rightarrow$ `SKILL_GAP_PROBING` $\rightarrow$ `SUMMARY`). Mỗi phiên phỏng vấn kéo dài từ 15 - 30 phút, đòi hỏi duy trì liên tục ngữ cảnh hội thoại đa lượt (Multi-turn Context Memory), đánh giá câu trả lời của ứng viên, và gọi mô hình Gemini suy luận sinh câu hỏi phản biện tiếp theo theo thời gian thực (Real-time Streaming).
     * **Dual Deep Match:** Động cơ suy luận chuyên sâu sinh báo cáo Career Coach cho ứng viên và Thẩm định rủi ro cho nhà tuyển dụng.

👉 **Điểm Mấu Chốt (Key Takeaway):**  
> *"Chính sự phân cực rõ rệt về bản chất tài nguyên giữa **giao dịch web nhanh (I/O-bound)** và **điện toán AI nặng kéo dài (Compute & Memory-bound)** là lý do cốt lõi đòi hỏi kiến trúc phải **Scale độc lập**: Lợi ích lớn nhất là cho phép hệ thống chỉ cần cấp phát thêm tài nguyên (CPU/RAM/GPU) chính xác vào cụm Worker của Python AI khi nhu cầu tải CV hoặc phỏng vấn tăng vọt, giúp **tối ưu hóa từ 50% đến 70% chi phí hạ tầng đám mây** và triệt tiêu hoàn toàn nguy cơ các tác vụ AI ngốn tài nguyên làm nghẽn luồng đăng nhập, nộp đơn của người dùng trên toàn hệ thống."*

---

#### 💡 Câu hỏi Kiến trúc Cốt lõi: *"AI Interview là tác vụ đồng bộ thời gian thực, vậy khi lượng ứng viên phỏng vấn tăng đột biến thì có thể Scale độc lập riêng Python AI Service được không, hay bắt buộc phải Scale đồng thời cả cụm Java Backend?"*

Câu trả lời về mặt kiến trúc là: **HOÀN TOÀN CÓ THỂ SCALE ĐỘC LẬP PYTHON AI SERVICE MÀ KHÔNG CẦN SCALE CỤM JAVA BACKEND.**

Điều này đạt được nhờ hai cơ chế thiết kế tách bạch sau:

##### A. Sự Bất đối xứng về Nhu cầu Tài nguyên (Asymmetric Workload):
* Khi có **1.000 ứng viên đồng thời tham gia phỏng vấn AI (Mock Interview)**:
  * **Phía Python AI Service:**
    * Bị nghẽn nghiêm trọng ở **năng lực tính toán (Compute-bound)** và **bộ nhớ ngữ cảnh (Memory-bound)**.
    * Hệ thống phải duy trì 1.000 phiên hội thoại mở liên tục, tiêu tốn hàng ngàn token suy luận mỗi giây, liên tục tính điểm kỹ thuật và streaming văn bản phản hồi.
    * $\rightarrow$ **Bắt buộc phải Scale-out mạnh mẽ:** Tăng số lượng Worker Pods của Python từ 2 lên 15 - 20 container, thậm chí cấp phát các node có GPU hoặc CPU xung nhịp cao.
  * **Phía Java Spring Boot Core:**
    * Java **hoàn toàn không tham gia** vào việc nhai prompt, không duy trì context hội thoại, không sinh token và không tính toán vector math.
    * Với cơ chế Non-blocking I/O (NIO) của Java, vai trò của Java Core chỉ dừng lại ở mức: (1) Xác thực tính hợp lệ của JWT Token người dùng khi bắt đầu phiên phỏng vấn (tốn < 1ms), và (2) Lưu bản ghi điểm tổng kết cuối cùng khi buổi phỏng vấn kết thúc.
    * Do tiêu tốn CPU/RAM cực kỳ thấp cho mỗi phiên kết nối, **chỉ cần 1 đến 2 node Java Spring Boot duy nhất là đã đủ sức gánh và điều phối cho toàn bộ 15 - 20 node Python AI đang xử lý phỏng vấn**.
    * $\rightarrow$ **Java Core hoàn toàn không cần scale theo**, giúp loại bỏ hoàn toàn sự lãng phí tài nguyên máy chủ.

##### B. Mô hình Định tuyến Mạng: Từ Bảo vệ Tập trung đến Tối ưu Hóa Streaming:
Trong thực tế kỹ thuật, việc định tuyến các phiên phỏng vấn tương tác thời gian thực được thiết kế theo lộ trình tiến hóa rõ ràng:

1. **Giai đoạn Hiện tại (Mô hình Bảo vệ Tập trung qua Java Core):**
   * Mọi yêu cầu từ Trình duyệt người dùng đều đi qua cổng chính **Java Spring Boot Core (Port 8080)** để kiểm soát tập trung: Xác thực JWT, ghi nhật ký kiểm toán (Audit Logs), và kiểm tra phân quyền (RBAC).
   * **Python AI Service (Port 8001)** được đặt hoàn toàn trong mạng riêng nội bộ (Private Network), được bảo vệ bằng cơ chế `X-Internal-Key` và tuyệt đối không mở cổng trực tiếp ra Internet.
   * Java Core hoạt động như một Reverse Proxy trung chuyển yêu cầu sang Python AI Service thông qua `AiServiceClient`.
   * *Ưu điểm thực tế:* Đơn giản, an toàn tuyệt đối, không phát sinh chi phí vận hành thêm một cụm API Gateway độc lập trong giai đoạn đầu.

2. **Giai đoạn Mở rộng Tải lớn (Mô hình Phân luồng Trực tiếp qua API Gateway - Direct Streaming Bypass):**
   * Khi quy mô hệ thống tăng trưởng với **hàng ngàn ứng viên cùng phỏng vấn trực tiếp đồng thời (Concurrent Long-lived Sessions kéo dài 15 - 30 phút)**, nếu tiếp tục để Java Core làm proxy trung chuyển thì pool luồng mạng của Java (Tomcat Worker Threads) và bộ đệm RAM sẽ bị nghẽn cục bộ chỉ để chuyển tiếp các gói tin streaming.
   * Lúc này, hệ thống kích hoạt cơ chế chuẩn công nghiệp **BFF Token Exchange (Trao đổi Vé phiên)**:
     * **Bước 1:** Ứng viên bấm *"Bắt đầu phỏng vấn AI"*: Trình duyệt gửi request ngắn tới Java Core để kiểm tra quyền và nhận một vé phiên ký điện tử (Signed Session Ticket / Ephemeral JWT) trong **< 5ms**.
     * **Bước 2:** Trình duyệt sử dụng vé phiên này để thiết lập kết nối **WebSocket / Server-Sent Events (SSE)** trực tiếp tới Cụm Python AI Service thông qua **API Gateway / Reverse Proxy (như Nginx, Kong hoặc AWS ALB)**.
     * **Bước 3:** API Gateway xác thực chữ ký của vé phiên ở tầng mạng (Edge Layer) và chuyển thẳng dữ liệu streaming vào các Worker của Python AI Service.
     * **Bước 4:** Suốt 30 phút phỏng vấn, các gói tin âm thanh và văn bản streaming trao đổi trực tiếp giữa Client và Python AI Service. Java Core hoàn toàn đứng ngoài cuộc, được giải phóng 100% khỏi tải kết nối kéo dài.
     * **Bước 5:** Khi phỏng vấn kết thúc, Python AI Service chỉ phát một sự kiện tóm tắt duy nhất (`INTERVIEW_COMPLETED` kèm điểm số và đánh giá) về cho Java Core lưu vào cơ sở dữ liệu.

> **Kết luận & Hiệu quả Kỹ thuật:**
> Việc tách bạch rõ ràng giữa **Tầng Nghiệp vụ Giao dịch (Java Core)** và **Tầng Điện toán AI Thời gian thực (Python AI Engine)** là giải pháp kiến trúc tối ưu: Vừa đảm bảo an toàn dữ liệu tập trung ở giai đoạn hiện tại, vừa sẵn sàng mở rộng quy mô theo chiều ngang độc lập cho các tác vụ phỏng vấn nặng mà không làm nghẽn hạ tầng web cốt lõi.

#### 3. Hướng Mở Rộng Dài Hạn (Evolution Roadmap to Pure Microservices):
* Mặc dù hiện tại sử dụng chung cụm PostgreSQL để tối ưu vận hành, hệ thống được thiết kế theo tư duy **"Sẵn sàng cho Vi dịch vụ" (Microservices-Ready)** ngay từ dòng mã đầu tiên:
  1. **Ranh giới dữ liệu rõ ràng:** Toàn bộ bảng dữ liệu được phân chia theo module nghiệp vụ tách bạch (`auth`, `candidate`, `recruitment`, `application`, `vector_embeddings`).
  2. **Giao tiếp bất đồng bộ chuẩn hóa:** Mọi tác vụ nặng đều đi qua Kafka Topics với cấu trúc Schema sự kiện cố định.
  3. **Lộ trình phân tách không cần đập đi xây lại:** Khi số lượng hồ sơ CV và việc làm vượt ngưỡng **100.000 bản ghi** hoặc khi thuật toán tìm kiếm vector HNSW đòi hỏi dung lượng RAM chuyên biệt, hệ thống có thể chuyển đổi sang mô hình **Pure Microservices (Database-per-Service)** trong vòng 1 tuần làm việc:
     * Tách cụm cơ sở dữ liệu vector riêng biệt cho AI Service (chuyển sang Qdrant hoặc Dedicated pgvector instance do Alembic quản lý 100%).
     * Thay thế khóa ngoại cứng bằng định danh UUID logic kết hợp cơ chế xóa lan truyền qua Kafka Events.
     * Nâng cấp các API nội bộ từ REST JSON sang **gRPC over HTTP/2** với Protobuf để hạ độ trễ xuống dưới 10ms.
     *(Chi tiết chiến lược mở rộng kỹ thuật được lưu trữ tại tài liệu kiến trúc [microservices_scaling_and_decoupling_strategy.md](file:///d:/ITProject/JobMatchAI/docs/microservices_scaling_and_decoupling_strategy.md)).*

---

---

---

### 4.1.3. Sơ đồ kiến trúc hệ thống và cơ chế giao tiếp giữa các thành phần

Dưới đây là sơ đồ kiến trúc tổng quan mô tả toàn diện các thành phần của hệ thống **JobMatch AI** và phương thức giao tiếp chi tiết giữa chúng:

![Hình 4.1: Sơ đồ Kiến trúc Tổng quan và Giao tiếp giữa các Thành phần JobMatch AI](images/jobmatch_comprehensive_architecture.jpg)

*Hình 4.1: Sơ đồ Kiến trúc Tổng quan và Cách thức Giao tiếp giữa các Thành phần Hệ thống JobMatch AI*

---

#### Sơ đồ Luồng Giao Tiếp Kỹ Thuật Giữa Các Thành Phần (Architecture & Communication Flow):

```mermaid
flowchart LR
    subgraph T1 ["1. CLIENT TIER"]
        CAND["Ứng Viên (Candidate)<br/>(Web Portal)"]
        REC["Nhà Tuyển Dụng (Recruiter)<br/>(HR Dashboard)"]
    end

    subgraph T2 ["2. EDGE GATEWAY"]
        NGINX["Nginx Load Balancer<br/>& Reverse Proxy<br/>(Port 80/443 - SSL/TLS, Rate Limit)"]
    end

    subgraph T3 ["3. TRANSACTIONAL TIER"]
        FE["Next.js 14 Frontend<br/>(Port 3000 - SSR & App Router)"]
        CORE["Java Spring Boot 3 Core<br/>(Port 8080 - Business & Flyway)"]
        DB[("PostgreSQL 16 + pgvector<br/>(Port 5432 - ACID & HNSW Index)")]
    end

    subgraph T4 ["4. MIDDLEWARE TIER"]
        KAFKA["Apache Kafka Broker<br/>(Port 9092 - Event Streaming)"]
        STORAGE[("Object Storage Bucket<br/>(MinIO Local / AWS S3 Prod)")]
    end

    subgraph T5 ["5. AI COMPUTATION TIER"]
        AI_SVC["Python FastAPI AI Service<br/>(Port 8001 - Match, Interview & Workers)"]
    end

    subgraph T6 ["6. EXTERNAL AI TIER"]
        GEM_LLM["Google Gemini 3.5 Flash Lite<br/>(Reasoning, Phỏng vấn, Bóc tách JSON)"]
        GEM_EMB["Google Gemini Embedding 1<br/>(Mô hình nhúng vector 768 chiều)"]
    end

    %% Ingress & Edge Routing:
    CAND -->|HTTPS / JWT| NGINX
    REC -->|HTTPS / JWT| NGINX
    NGINX -->|HTTP Reverse Proxy| FE
    NGINX -->|HTTP REST /api/v1/*| CORE
    NGINX -.->|Mock Interview Bypass<br/>Direct WebSocket / SSE| AI_SVC

    FE -.->|REST Calls / Axios| CORE

    %% Core Transactional & ACID:
    CORE -->|Spring Data JPA (Hibernate)<br/>HikariCP Pool & JDBC| DB

    %% Messaging & Storage:
    CORE -->|Publish Events: cv, job, app| KAFKA
    CORE -->|S3 API: Upload PDF| STORAGE

    %% AI Workers & Matching:
    KAFKA -->|Kafka Consumer: Parse & Embed| AI_SVC
    STORAGE -->|S3 API: Read PDF| AI_SVC
    CORE <-->|Sync HTTP REST (X-Internal-Key)<br/>Fast Match < 15ms| AI_SVC
    AI_SVC -->|asyncpg / SQLAlchemy<br/>Vector Cosine HNSW| DB

    %% External Google Cloud AI:
    AI_SVC -->|HTTPS REST / Prompts| GEM_LLM
    AI_SVC -->|Vectorization API (768d)| GEM_EMB
```

---

#### Thuyết Minh Chi Tiết Cơ Chế Giao Tiếp Giữa Các Thành Phần:

1. **Giao tiếp giữa Người dùng và Cửa ngõ Nginx (Client $\rightarrow$ Nginx):**
   * Người dùng (Ứng viên & Nhà tuyển dụng) truy cập hệ thống qua giao thức bảo mật mã hóa **HTTPS / TLS 1.3**.
   * Mọi yêu cầu được gửi kèm thẻ định danh **JWT Bearer Token** tại tiêu đề `Authorization`.
   * **Nginx** thực hiện giải mã SSL (SSL Termination), áp dụng Rate Limiting chống tấn công DoS, và định tuyến thông minh:
     * Lưu lượng trang tĩnh và giao diện web $\rightarrow$ chuyển tiếp tới cụm **Next.js 14 Frontend**.
     * Toàn bộ lưu lượng API nghiệp vụ (`/api/v1/*`) $\rightarrow$ chuyển tiếp tới cụm **Java Spring Boot Core (Port 8080)**.
     * Nginx giấu kín hoàn toàn các cổng nội bộ như Python (8001), Kafka (9092) và PostgreSQL (5432) khỏi mạng Internet công cộng.

2. **Giao tiếp Đồng bộ Tức thì giữa Java Core và Python AI (Java Core $\leftrightarrow$ Python AI Service):**
   * **Giao thức:** HTTP REST nội bộ (Synchronous Internal RPC).
   * **Bảo mật:** Header riêng tư `X-Internal-Key` (chỉ các container trong cùng mạng Docker/VPC nội bộ mới có quyền gọi).
   * **Mục đích:** Phục vụ tính năng **Fast Match** khi ứng viên duyệt danh sách việc làm hoặc khi nhà tuyển dụng mở xem danh sách ứng tuyển.
   * **Nguyên lý:** Java Core gửi yêu cầu `GET /internal/matching/fast-match?candidate_id=...&job_id=...`. Python AI Service thực hiện phép so khớp Cosine Similarity dựa trên vector có sẵn kết hợp đối chiếu từ khóa kỹ năng SQL và phản hồi lại điểm số, kỹ năng trùng khớp, kỹ năng còn thiếu trong thời gian **dưới 15ms**.

3. **Giao tiếp Bất đồng bộ Hướng Sự kiện qua Apache Kafka (Java Core $\rightarrow$ Kafka $\rightarrow$ Python AI Worker):**
   * **Giao thức:** Kafka Binary Protocol (Port 9092) qua cơ chế Publish / Subscribe.
   * **Mục đích:** Phục vụ các tác vụ tính toán AI kéo dài (từ 3 đến 8 giây) mà không làm nghẽn luồng xử lý web của người dùng:
     * *Sự kiện tải CV (`jobmatch.cv-events`):* Khi ứng viên nộp CV PDF, Java Core lưu file, bắn sự kiện `CV_UPLOADED` rồi trả ngay `201 Created` cho người dùng trong < 50ms. Consumer Worker của Python AI đọc thông điệp, băm mã SHA-256 chống trùng lặp, gọi Google Gemini bóc tách dữ liệu và sinh vector.
     * *Sự kiện đăng tin (`jobmatch.job-events`):* Khi NTD đăng tin, Java Core bắn `JOB_POSTED`. Python AI bóc tách yêu cầu JD và pre-warm bảng gợi ý việc làm.
     * *Sự kiện ứng tuyển (`jobmatch.application-events`):* Kích hoạt chụp snapshot điểm số và quản lý cờ khóa hồ sơ (`is_locked = TRUE`).

4. **Giao tiếp với Cụm Cơ sở Dữ liệu Lai (PostgreSQL 16 + pgvector):**
   * **Java Spring Boot Core $\rightarrow$ PostgreSQL:** 
     * **Tầng Trừu tượng hóa Ứng dụng (ORM Tier):** Sử dụng **Spring Data JPA** kết hợp **Hibernate ORM** đóng vai trò JPA Provider để ánh xạ các thực thể (Entity Mapping), quản lý vòng đời đối tượng (Entity Lifecycle) và tự động hóa các giao dịch ACID (`@Transactional`).
     * **Tầng Kết nối & Hồ chứa Mạng (Connection Pool & Driver):** Ở tầng bên dưới, Hibernate thông qua **HikariCP Connection Pool** và **PostgreSQL JDBC Driver (`org.postgresql.Driver`)** để duy trì hồ chứa kết nối mở sẵn, giúp loại bỏ hoàn toàn chi phí bắt tay TCP và tái sử dụng kết nối cực nhanh cho các bảng nghiệp vụ quan hệ (`users`, `jobs`, `applications`, `candidate_skills`).
   * **Python FastAPI AI Service $\rightarrow$ PostgreSQL:** Kết nối qua driver bất đồng bộ **asyncpg** và **SQLAlchemy Async Session**, chuyên trách truy vấn tính toán vector nhúng cao chiều (`cv_embeddings`, `candidate_profile_embeddings`, `job_embeddings`) bằng chỉ mục đồ thị **HNSW (vector_cosine_ops)**.

5. **Giao tiếp với Hệ thống Lưu trữ Tệp tin (Object Storage: MinIO & AWS S3):**
   * **Giao thức:** S3-Compatible REST API.
   * Java Core đóng vai trò tiếp nhận luồng byte tệp tin PDF tải lên từ người dùng và đẩy an toàn vào Bucket lưu trữ:
     * Môi trường phát triển thử nghiệm: Lưu trữ trên cụm **MinIO Container**.
     * Môi trường sản xuất: Lưu trữ trực tiếp trên **AWS S3 Bucket**.
   * Python AI Service nhận đường dẫn đối tượng (`object_key`) từ thông điệp Kafka và đọc luồng byte để phục vụ bóc tách tài liệu.

6. **Giao tiếp với Nền tảng Trí tuệ Nhân tạo Đám mây (Python AI $\leftrightarrow$ Google Cloud AI):**
   * **Google Gemini 3.5 Flash Lite:** Tiếp nhận văn bản thô của CV và JD, thực thi tác vụ suy luận và trích xuất thực thể theo lược đồ cấu trúc (Structured JSON Schema); đồng thời dẫn dắt các phiên phỏng vấn thử nghiệm (Mock Interview Engine).
   * **Google Gemini Embedding 1:** Tiếp nhận các đoạn văn bản cắt lát theo từng section và chuyển đổi thành mảng số thực 768 chiều với độ phân giải ngữ nghĩa cao nhất.

7. **Định tuyến Trực tiếp Phỏng vấn Thử nghiệm AI (Direct Streaming Bypass: Client $\rightarrow$ Nginx $\rightarrow$ Python AI):**
   * **Giao thức:** WebSocket hai chiều / Server-Sent Events (SSE) mã hóa TLS qua Port 8001.
   * **Cơ chế tách tải (Decoupling):** Khi ứng viên bắt đầu phiên phỏng vấn thử nghiệm trực tiếp, Nginx định tuyến luồng stream âm thanh/văn bản trực tiếp đến cụm **Python FastAPI AI Service**.
   * **Lợi ích kiến trúc:** Hoàn toàn giải phóng Java Core khỏi gánh nặng của các kết nối kéo dài hàng chục phút, ngăn ngừa nguy cơ cạn kiệt kết nối (Thread Starvation) trên Web Server, đồng thời hạ độ trễ tương tác hỏi đáp đàm thoại xuống dưới **5ms**.

---

## 4.2. THIẾT KẾ CƠ SỞ DỮ LIỆU (DATABASE DESIGN)

### 4.2.1. Lựa chọn Hệ Quản trị Cơ sở Dữ liệu
Hệ thống sử dụng **PostgreSQL 16 kết hợp tiện ích mở rộng pgvector** làm cơ sở dữ liệu chính.

**Lý do lựa chọn so với các giải pháp khác:**
1. **So với MySQL:** MySQL hỗ trợ quan hệ tốt nhưng thiếu giải pháp tích hợp sẵn cho Vector Similarity Search hiệu năng cao với chỉ mục HNSW đa không gian; đòi hỏi phải tích hợp thêm một Vector DB độc lập, gây phức tạp hạ tầng.
2. **So với MongoDB:** MongoDB linh hoạt về lược đồ (schema-less) nhưng quản lý giao dịch tài chính/ứng tuyển đa bảng kém chặt chẽ hơn, tiềm ẩn rủi ro mâu thuẫn dữ liệu và tính toàn vẹn tham chiếu ngoại.
3. **So với việc tách riêng Vector DB chuyên dụng (Qdrant/Milvus/Pinecone) ngay từ đầu:**
   * Việc kết hợp **PostgreSQL + pgvector** cho phép lưu trữ cả dữ liệu nghiệp vụ ACID (users, jobs, applications) và dữ liệu vector embeddings (768 chiều) trong **cùng một hệ quản trị duy nhất**.
   * Loại bỏ hoàn toàn sự cố phân mảnh giao dịch phân tán (Dual-write problem: lưu DB thành công nhưng lưu Vector DB thất bại hoặc ngược lại).
   * Giúp hệ thống duy trì hiệu năng cực cao ở quy mô dưới 1.000.000 vector với chi phí hạ tầng tối thiểu.

---

### 4.2.2. Các Thực thể Chính và Mối quan hệ (Core Entities)
Cơ sở dữ liệu của **JobMatch AI** được tổ chức khoa học theo **8 cụm thực thể nghiệp vụ logic** (gồm tổng cộng **25 bảng**):

1. **Cụm Xác thực & Phiên làm việc (Auth & Session Cluster):**
   * `users`: Lưu trữ định danh, email đăng nhập, mật khẩu mã hóa BCrypt, và vai trò người dùng (`CANDIDATE`, `RECRUITER`, `ADMIN`).
   * `refresh_tokens`: Lưu trữ mã token làm mới JWT dài hạn hỗ trợ cơ chế thu hồi (Revocation) an toàn.

2. **Cụm Doanh nghiệp & Nhà tuyển dụng (Company & Recruiter Cluster):**
   * `companies`: Lưu trữ thông tin pháp nhân của nhà tuyển dụng, địa chỉ, website, quy mô công ty.
   * `recruiter_profiles`: Liên kết 1-1 giữa tài khoản `users` và `companies`.

3. **Cụm Ứng viên & Hồ sơ Năng lực (Candidate & Profile Cluster):**
   * `candidate_profiles`: Lưu trữ thông tin hồ sơ trực tuyến cốt lõi (`headline`, `summary`, `location`).
   * `skills`: Từ điển kỹ năng kỹ thuật chuẩn hóa toàn hệ thống (Global Normalized Skills Dictionary).
   * `candidate_skills`: Danh sách các kỹ năng kỹ thuật của ứng viên, số năm kinh nghiệm và mức độ thuần thục.
   * `experiences`, `educations`, `certificates`, `languages`: Các bảng quan hệ 1-N lưu chi tiết lịch sử học tập, công tác, chứng chỉ và ngoại ngữ.

4. **Cụm Quản lý Tệp tin CV & Trích xuất (CV Storage & Ingestion Cluster):**
   * `cvs`: Quản lý các tệp tin CV PDF tải lên, đường dẫn lưu trữ S3/MinIO, mã băm kép (`file_hash`, `text_hash`), và dữ liệu trích xuất dạng cấu trúc JSONB.

5. **Cụm Việc làm & Yêu cầu Tuyển dụng (Recruitment & Job Requirements Cluster):**
   * `jobs`: Thông tin tin tuyển dụng (`title`, `description`, `salary_min`, `salary_max`, `job_level`, `job_status`, `version`).
   * `job_requirements`: Chi tiết kỹ năng bắt buộc, số năm kinh nghiệm yêu cầu, ngôn ngữ làm việc đối với từng vị trí.

6. **Cụm Ứng tuyển & Kiểm toán Quy trình (Application & Audit Trail Cluster):**
   * `applications`: Đơn nộp của ứng viên vào vị trí tuyển dụng, liên kết với một bản CV cụ thể (`cv_id`), hỗ trợ cờ khóa dữ liệu `is_locked`.
   * `application_status_history`: Ghi nhận nhật ký thay đổi trạng thái của đơn nộp (`APPLIED` $\rightarrow$ `SCREENING` $\rightarrow$ `SHORTLISTED` $\rightarrow$ `INTERVIEW` $\rightarrow$ `ACCEPTED` / `REJECTED`).

7. **Cụm Thuật toán So khớp & Gợi ý (Matching Weights & Recommendation Cluster):**
   * `matching_weights`: Lưu bảng cấu hình trọng số 5 thành phần thuật toán Fast Match (skills 45%, experience 25%, education 15%, languages 10%, certificates 5%).
   * `match_results`: Lưu kết quả tính điểm Fast Match động giữa ứng viên và việc làm, kèm phân tích chi tiết kỹ năng (`matched_skills`, `missing_skills`).
   * `application_matches`: Lưu điểm số khớp cố định (Snapshot score) tại thời điểm ứng tuyển gắn với phiên bản CV cụ thể.
   * `recommendation_results`: Bộ đệm lưu danh sách việc làm gợi ý tính sẵn cho ứng viên phục vụ hiển thị tức thì.

8. **Cụm Vector Nhúng & Trí tuệ Nhân tạo Đa tầng (pgvector & Deep Match Cache Cluster):**
   * `candidate_profile_embeddings`: Lưu các vector nhúng (768 chiều) đại diện cho Profile tổng thể của ứng viên, phục vụ tìm kiếm/lướt việc làm (Job Browsing).
   * `cv_embeddings`: Lưu các vector nhúng (768 chiều) chi tiết 7 section của từng tệp tin CV PDF được tải lên, phục vụ so khớp trực tiếp cho đơn nộp.
   * `job_embeddings`: Lưu các vector nhúng 768 chiều của tin tuyển dụng theo từng section.
   * `candidate_job_insights`: Lưu kết quả phân tích AI đóng vai trò **Career Coach** dành riêng cho Ứng viên (B2C Deep Match: Điểm mạnh, lỗ hổng kỹ năng, mẹo sửa CV, câu hỏi phỏng vấn chuẩn bị trước).
   * `recruiter_application_screenings`: Lưu kết quả thẩm định AI đóng vai trò **Risk Vetting** dành riêng cho Nhà tuyển dụng (B2B Deep Match: Cảnh báo rủi ro nhảy việc, phân tích độ phù hợp kỹ thuật, ngân hàng câu hỏi phỏng vấn đào sâu năng lực).

---

### 4.2.3. Chi tiết các bảng dữ liệu (Data Dictionary)

Hệ thống cơ sở dữ liệu của **JobMatch AI** bao gồm **25 bảng** được chuẩn hóa theo dạng chuẩn 3NF (cho các bảng quan hệ) kết hợp với các trường cấu trúc linh hoạt JSONB và kiểu dữ liệu `vector(768)` của pgvector. Nhằm phục vụ công tác tra cứu và phát triển, danh mục từ điển dữ liệu được phân chia thành 8 nhóm nghiệp vụ logic sau:

---

#### NHÓM I: XÁC THỰC VÀ NGƯỜI DÙNG (AUTH & USERS)

##### Bảng 1: `users` (Tài khoản người dùng)
*Mục đích:* Quản lý thông tin tài khoản đăng nhập, định danh và vai trò truy cập hệ thống.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh duy nhất của người dùng |
| `email` | VARCHAR(320) | UNIQUE, NOT NULL | Email đăng nhập hệ thống (chỉ mục `ix_users_email`) |
| `password_hash` | VARCHAR(255) | NOT NULL | Mật khẩu được mã hóa an toàn bằng BCrypt (cost factor 10) |
| `full_name` | VARCHAR(255) | NOT NULL | Họ và tên đầy đủ |
| `role` | user_role | NOT NULL, DEFAULT 'CANDIDATE' | Vai trò người dùng (ENUM: `CANDIDATE`, `RECRUITER`, `ADMIN`) |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Trạng thái kích hoạt tài khoản |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm khởi tạo tài khoản |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật thông tin tài khoản |

##### Bảng 2: `refresh_tokens` (Mã làm mới phiên xác thực JWT)
*Mục đích:* Duy trì phiên đăng nhập dài hạn và hỗ trợ cơ chế thu hồi token (Token Revocation / Blacklist).

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi token |
| `user_id` | UUID | NOT NULL, FK $\rightarrow$ users(id) ON DELETE CASCADE | Người dùng sở hữu phiên đăng nhập |
| `jti` | VARCHAR(36) | UNIQUE, NOT NULL | JWT Token ID duy nhất chống Replay Attack |
| `token_hash` | VARCHAR(64) | UNIQUE, NOT NULL | Mã băm SHA-256 của Refresh Token bảo mật |
| `expires_at` | TIMESTAMPTZ | NOT NULL | Thời điểm hết hạn của Refresh Token (thường là 7 ngày) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cấp phát |
| `revoked_at` | TIMESTAMPTZ | NULL | Thời điểm bị thu hồi (khi người dùng chủ động Logout) |

---

#### NHÓM II: DOANH NGHIỆP VÀ NHÀ TUYỂN DỤNG (COMPANIES & RECRUITERS)

##### Bảng 3: `companies` (Hồ sơ Doanh nghiệp)
*Mục đích:* Quản lý thông tin pháp nhân doanh nghiệp đăng tin tuyển dụng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh duy nhất của doanh nghiệp |
| `name` | VARCHAR(255) | UNIQUE, NOT NULL | Tên thương hiệu / pháp nhân công ty |
| `website` | VARCHAR(1024) | NULL | Đường dẫn website chính thức |
| `description` | TEXT | NULL | Giới thiệu quy mô, văn hóa, lĩnh vực hoạt động |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm doanh nghiệp tham gia hệ thống |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật thông tin gần nhất |

##### Bảng 4: `recruiter_profiles` (Hồ sơ Nhà tuyển dụng)
*Mục đích:* Gắn kết tài khoản người dùng (`users` có role `RECRUITER`) với một doanh nghiệp cụ thể.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh hồ sơ chuyên viên tuyển dụng |
| `user_id` | UUID | UNIQUE, NOT NULL, FK $\rightarrow$ users(id) ON DELETE CASCADE | Khóa ngoại 1-1 tới bảng người dùng |
| `company_id` | UUID | NOT NULL, FK $\rightarrow$ companies(id) ON DELETE RESTRICT | Doanh nghiệp mà NTD đại diện pháp lý |
| `title` | VARCHAR(255) | NULL | Chức danh công việc (VD: Talent Acquisition Lead) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tạo hồ sơ tuyển dụng |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật thông tin |

---

#### NHÓM III: HỒ SƠ ỨNG VIÊN VÀ KỸ NĂNG (CANDIDATE PROFILES & SKILLS)

##### Bảng 5: `candidate_profiles` (Hồ sơ Ứng viên cốt lõi)
*Mục đích:* Lưu trữ thông tin cá nhân và định vị nghề nghiệp cơ bản của ứng viên.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh duy nhất của hồ sơ ứng viên |
| `user_id` | UUID | UNIQUE, NOT NULL, FK $\rightarrow$ users(id) ON DELETE CASCADE | Khóa ngoại 1-1 tới tài khoản người dùng |
| `headline` | VARCHAR(255) | NULL | Tiêu đề chức danh chuyên môn (VD: Senior Java Backend) |
| `location` | VARCHAR(255) | NULL | Địa điểm sinh sống làm việc (VD: Hà Nội, TP.HCM, Remote) |
| `summary` | TEXT | NULL | Tóm tắt tổng quan năng lực và định hướng sự nghiệp |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm khởi tạo hồ sơ |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật hồ sơ gần nhất |

##### Bảng 6: `experiences` (Kinh nghiệm làm việc)
*Mục đích:* Lưu trữ lịch sử công tác chi tiết phục vụ tính điểm thâm niên và đối sánh năng lực.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi kinh nghiệm |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Khóa ngoại liên kết hồ sơ ứng viên |
| `company_name` | VARCHAR(255) | NOT NULL | Tên đơn vị / tổ chức từng công tác |
| `title` | VARCHAR(255) | NOT NULL | Vị trí / chức danh đảm nhiệm |
| `started_on` | DATE | NOT NULL | Ngày bắt đầu làm việc |
| `ended_on` | DATE | NULL | Ngày kết thúc (NULL nếu đang làm việc tại đây) |
| `description` | TEXT | NULL | Mô tả trách nhiệm, dự án và thành tựu nổi bật |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm thêm bản ghi |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |

##### Bảng 7: `educations` (Học vấn và Bằng cấp)
*Mục đích:* Quản lý trình độ học vấn, cơ sở đào tạo và chuyên ngành của ứng viên.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi học vấn |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Khóa ngoại liên kết hồ sơ ứng viên |
| `institution` | VARCHAR(255) | NOT NULL | Tên trường đại học / học viện đào tạo |
| `degree` | VARCHAR(255) | NOT NULL | Trình độ bằng cấp (Cử nhân, Kỹ sư, Thạc sĩ...) |
| `field_of_study`| VARCHAR(255) | NULL | Chuyên ngành học (VD: Khoa học Máy tính, CNTT) |
| `started_on` | DATE | NULL | Thời điểm bắt đầu nhập học |
| `ended_on` | DATE | NULL | Thời điểm tốt nghiệp |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm khởi tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |

##### Bảng 8: `skills` (Từ điển Kỹ năng Chuẩn hóa Toàn cục)
*Mục đích:* Danh mục từ khóa kỹ năng chuẩn hóa nhằm liên kết giữa kỹ năng ứng viên và tiêu chí tuyển dụng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh kỹ năng chuẩn hóa |
| `name` | VARCHAR(100) | UNIQUE, NOT NULL | Tên kỹ năng chuẩn (VD: Java, Spring Boot, PostgreSQL) |
| `category` | VARCHAR(50) | NULL | Phân loại kỹ năng (Backend, Frontend, Database, DevOps...) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |

##### Bảng 9: `candidate_skills` (Kỹ năng của Ứng viên)
*Mục đích:* Lưu trữ kỹ năng cụ thể của từng ứng viên kèm số năm kinh nghiệm và mức độ thuần thục.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi kỹ năng ứng viên |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Khóa ngoại tới hồ sơ ứng viên |
| `skill_id` | UUID | NULL, FK $\rightarrow$ skills(id) ON DELETE RESTRICT | Khóa ngoại tới từ điển kỹ năng chuẩn hóa |
| `name` | VARCHAR(100) | NOT NULL | Tên kỹ năng cụ thể |
| `proficiency` | VARCHAR(50) | NULL | Mức độ thành thạo (`BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `EXPERT`) |
| `years_experience`| INTEGER | NULL, DEFAULT 0 | Số năm kinh nghiệm thực tế với kỹ năng |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm khai báo kỹ năng |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |
| *Ràng buộc* | UNIQUE | (candidate_id, name) | Chống khai báo trùng lặp kỹ năng cho cùng 1 ứng viên |

##### Bảng 10: `certificates` (Chứng chỉ chuyên môn)
*Mục đích:* Quản lý chứng chỉ nghề nghiệp quốc tế (AWS, OCP, PMP, IELTS...).

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi chứng chỉ |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Khóa ngoại tới hồ sơ ứng viên |
| `name` | VARCHAR(255) | NOT NULL | Tên chứng chỉ chuyên môn |
| `issuer` | VARCHAR(255) | NULL | Tổ chức / cơ quan cấp chứng chỉ (VD: Amazon Web Services) |
| `issued_on` | DATE | NULL | Ngày cấp chứng chỉ |
| `expiry_date` | DATE | NULL | Ngày hết hạn hiệu lực (nếu có) |
| `credential_id` | VARCHAR(255) | NULL | Mã định danh văn bằng chứng chỉ |
| `credential_url`| VARCHAR(1024) | NULL | Đường dẫn xác thực chứng chỉ trực tuyến |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |

##### Bảng 11: `languages` (Ngoại ngữ của Ứng viên)
*Mục đích:* Quản lý trình độ ngoại ngữ phục vụ tính điểm tiêu chí ngôn ngữ của thuật toán Fast Match.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi ngoại ngữ |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Khóa ngoại tới hồ sơ ứng viên |
| `name` | VARCHAR(100) | NOT NULL | Tên ngôn ngữ (VD: English, Japanese, French) |
| `proficiency` | VARCHAR(50) | NOT NULL | Trình độ thành thạo (VD: Fluent, Professional, Native) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |
| *Ràng buộc* | UNIQUE | (candidate_id, name) | Chống nhập trùng cùng một ngoại ngữ |

---

#### NHÓM IV: QUẢN LÝ TỆP TIN CV VÀ TRÍCH XUẤT (CV MANAGEMENT & INGESTION)

##### Bảng 12: `cvs` (Tệp tin CV PDF)
*Mục đích:* Quản lý bản CV tải lên, mã băm chống trùng lặp kép, đường dẫn S3 và siêu dữ liệu trích xuất cấu trúc.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi CV |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Khóa ngoại tới ứng viên sở hữu |
| `file_hash` | VARCHAR(64) | NULL, INDEX | Mã băm SHA-256 nhị phân (chống upload trùng tệp tin vật lý) |
| `text_hash` | VARCHAR(64) | NULL, INDEX | Mã băm SHA-256 văn bản chuẩn hóa (chống spam trùng nội dung) |
| `object_key` | VARCHAR(1024) | UNIQUE, NOT NULL | Khóa định danh đường dẫn lưu tệp PDF trong MinIO / AWS S3 |
| `original_filename`| VARCHAR(512) | NOT NULL | Tên tệp gốc khi ứng viên tải lên |
| `content_type` | VARCHAR(100) | NOT NULL | Định dạng MIME (VD: `application/pdf`) |
| `metadata` | JSONB | NOT NULL, DEFAULT '{}'::jsonb | Dữ liệu cấu trúc trích xuất bởi Gemini (kỹ năng, học vấn, kinh nghiệm) |
| `version` | INTEGER | NOT NULL, DEFAULT 1 | Số phiên bản của CV |
| `status` | cv_status | NOT NULL, DEFAULT 'UPLOADED' | Trạng thái vòng đời (`UPLOADED`, `ACTIVE`, `ARCHIVED`, `PARSING`, `PARSED`, `FAILED`) |
| `ai_processing_status`| VARCHAR(30) | NOT NULL, DEFAULT 'PENDING' | Tiến trình xử lý AI (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tải lên |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật trạng thái |

---

#### NHÓM V: TIN TUYỂN DỤNG VÀ TIÊU CHÍ (JOBS & REQUIREMENTS)

##### Bảng 13: `jobs` (Tin tuyển dụng)
*Mục đích:* Quản lý bài đăng tuyển dụng, mô tả JD, ngân sách lương và cờ phiên bản JD.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh duy nhất của tin tuyển dụng |
| `company_id` | UUID | NOT NULL, FK $\rightarrow$ companies(id) ON DELETE CASCADE | Doanh nghiệp đăng tuyển |
| `created_by` | UUID | NOT NULL, FK $\rightarrow$ users(id) ON DELETE RESTRICT | Nhà tuyển dụng khởi tạo tin tuyển dụng |
| `title` | VARCHAR(255) | NOT NULL | Tiêu đề vị trí công việc tuyển mộ |
| `description` | TEXT | NOT NULL | Toàn văn bản mô tả công việc (Job Description) chi tiết |
| `location` | VARCHAR(255) | NULL | Địa điểm làm việc (Hà Nội, TP.HCM, Remote, Hybrid) |
| `job_status` | job_status | NOT NULL, DEFAULT 'DRAFT' | Trạng thái tuyển dụng (ENUM: `DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`) |
| `job_type` | VARCHAR(30) | NULL | Hình thức làm việc (`FULL_TIME`, `PART_TIME`, `CONTRACT`, `INTERNSHIP`) |
| `job_level` | VARCHAR(30) | NULL | Cấp bậc chuyên môn (`INTERN`, `JUNIOR`, `MIDDLE`, `SENIOR`, `LEAD`) |
| `salary_min` | INTEGER | NULL | Mức lương khởi điểm tối thiểu (VNĐ / USD) |
| `salary_max` | INTEGER | NULL | Mức lương tối đa |
| `salary_currency`| VARCHAR(10) | NULL | Đơn vị tiền tệ (VND, USD) |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Trạng thái hiển thị công khai |
| `closes_on` | DATE | NULL | Thời hạn hết hạn nộp hồ sơ |
| `version` | INTEGER | NOT NULL, DEFAULT 1 | Số phiên bản JD (tự động tăng khi NTD cập nhật nội dung JD) |
| `ai_processing_status`| VARCHAR(30) | NOT NULL, DEFAULT 'PENDING' | Trạng thái AI phân tích và vector hóa tin tuyển dụng |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm đăng tin |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm chỉnh sửa gần nhất |

##### Bảng 14: `job_requirements` (Tiêu chí Yêu cầu Tuyển dụng)
*Mục đích:* Bóc tách các tiêu chí kỹ năng bắt buộc/tùy chọn của công việc phục vụ thuật toán so khớp.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi yêu cầu công việc |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Vị trí việc làm tương ứng |
| `skill_id` | UUID | NULL, FK $\rightarrow$ skills(id) ON DELETE RESTRICT | Khóa ngoại tới từ điển kỹ năng chuẩn hóa |
| `category` | VARCHAR(50) | NOT NULL | Nhóm yêu cầu (SKILL, EXPERIENCE, EDUCATION, CERTIFICATE, LANGUAGE) |
| `name` | VARCHAR(255) | NOT NULL | Tên tiêu chí chi tiết (VD: Java, Microservices) |
| `minimum_years` | INTEGER | NULL | Số năm kinh nghiệm tối thiểu yêu cầu |
| `minimum_proficiency`| VARCHAR(50)| NULL | Mức độ thành thạo tối thiểu mong muốn |
| `is_required` | BOOLEAN | NOT NULL, DEFAULT TRUE | Tiêu chí bắt buộc (`true`) hay điểm cộng (`false`) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm thiết lập |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |
| *Ràng buộc* | UNIQUE | (job_id, category, name) | Chống tạo trùng lặp tiêu chí trong cùng 1 job |

---

#### NHÓM VI: QUY TRÌNH ỨNG TUYỂN VÀ KIỂM TOÁN (APPLICATIONS & AUDIT)

##### Bảng 15: `applications` (Đơn ứng tuyển)
*Mục đích:* Quản lý hồ sơ nộp vào từng công việc, bản CV cụ thể và cờ khóa dữ liệu `is_locked`.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh duy nhất của đơn nộp |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Vị trí việc làm ứng tuyển |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Ứng viên nộp đơn |
| `cv_id` | UUID | NULL, FK $\rightarrow$ cvs(id) ON DELETE RESTRICT | Phiên bản CV cụ thể được đính kèm khi nộp |
| `status` | application_status | NOT NULL, DEFAULT 'APPLIED' | Trạng thái đơn (ENUM: `APPLIED`, `SCREENING`, `SHORTLISTED`, `INTERVIEW`, `ACCEPTED`, `REJECTED`) |
| `is_locked` | BOOLEAN | NOT NULL, DEFAULT FALSE | Khóa chỉnh sửa CV khi đơn đã bước vào vòng đánh giá |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm ứng viên nhấn nộp đơn |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm trạng thái đơn thay đổi |
| *Ràng buộc* | UNIQUE | (candidate_id, job_id) | Mỗi ứng viên chỉ được nộp duy nhất 1 đơn vào 1 vị trí |

##### Bảng 16: `application_status_history` (Nhật ký Thay đổi Trạng thái Đơn)
*Mục đích:* Ghi lại toàn bộ vết lịch sử chuyển đổi trạng thái hồ sơ ứng tuyển phục vụ báo cáo và kiểm toán quy trình.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi lịch sử |
| `application_id` | UUID | NOT NULL, FK $\rightarrow$ applications(id) ON DELETE CASCADE | Đơn ứng tuyển được theo dõi |
| `from_status` | application_status | NULL | Trạng thái trước khi chuyển đổi |
| `to_status` | application_status | NOT NULL | Trạng thái mới sau chuyển đổi |
| `changed_by` | UUID | NULL, FK $\rightarrow$ users(id) ON DELETE SET NULL | Người thực hiện thao tác duyệt/chuyển trạng thái |
| `note` | TEXT | NULL | Ghi chú hoặc lý do chuyển trạng thái |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm diễn ra thao tác |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật bản ghi |

---

#### NHÓM VII: SO KHỚP FAST MATCH VÀ GỢI Ý (MATCHING & RECOMMENDATIONS)

##### Bảng 17: `matching_weights` (Cấu hình Trọng số Thuật toán Fast Match)
*Mục đích:* Thiết lập trọng số linh hoạt cho công thức chấm điểm 5 thành phần của Fast Match.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi trọng số |
| `key` | VARCHAR(50) | UNIQUE, NOT NULL | Khóa thành phần (`skills`, `experience`, `education`, `languages`, `certificates`) |
| `weight` | NUMERIC(4,3) | NOT NULL, CHECK (weight $\ge$ 0 AND weight $\le$ 1) | Giá trị trọng số (mặc định: 0.45, 0.25, 0.15, 0.10, 0.05) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm khởi tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật gần nhất |

##### Bảng 18: `match_results` (Kết quả So khớp Năng động Fast Match)
*Mục đích:* Lưu trữ điểm số so khớp tính sẵn giữa ứng viên và việc làm, kèm phân tích chi tiết kỹ năng.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh kết quả tính điểm |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Ứng viên được tính điểm |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Vị trí việc làm đối sánh |
| `overall_score` | NUMERIC(5,4) | NOT NULL | Điểm tổng hợp so khớp (thang đo 0.0000 - 1.0000) |
| `skill_score` | NUMERIC(5,4) | NOT NULL | Điểm tương thích về kỹ năng chuyên môn (0.0000 nếu bỏ trống) |
| `experience_score`| NUMERIC(5,4) | NOT NULL | Điểm tương thích về kinh nghiệm thâm niên (0.0000 nếu bỏ trống) |
| `education_score` | NUMERIC(5,4) | NULL | Điểm tương thích học vấn (NULL nếu JD không yêu cầu bằng cấp và ứng viên chưa điền - N/A) |
| `education_status`| VARCHAR(30) | NOT NULL, DEFAULT 'SCORED' | Trạng thái tiêu chí học vấn (`SCORED`, `NOT_REQUIRED_NA`, `MISSING_MANDATORY`) |
| `explanation` | TEXT | NULL | Tóm tắt giải thích lý do tính điểm |
| `matched_skills` | JSONB | NOT NULL, DEFAULT '[]'::jsonb | Danh sách kỹ năng ứng viên đáp ứng được |
| `missing_skills` | JSONB | NOT NULL, DEFAULT '[]'::jsonb | Danh sách kỹ năng còn thiếu so với yêu cầu tuyển dụng |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tính điểm |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật lại điểm |
| *Ràng buộc* | UNIQUE | (candidate_id, job_id) | Khóa duy nhất cho 1 cặp ứng viên - việc làm |

##### Bảng 19: `application_matches` (Ảnh chụp Điểm số khi Nộp đơn)
*Mục đích:* Lưu trữ snapshot điểm số bất biến tại thời điểm nộp đơn, gắn liền với bản CV cụ thể.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi snapshot |
| `application_id` | UUID | UNIQUE, NOT NULL, FK $\rightarrow$ applications(id) ON DELETE CASCADE | Khóa ngoại 1-1 tới đơn ứng tuyển |
| `cv_id` | UUID | NOT NULL, FK $\rightarrow$ cvs(id) ON DELETE RESTRICT | Phiên bản CV cụ thể gắn liền với đơn nộp |
| `overall_score` | NUMERIC(5,4) | NOT NULL | Điểm tổng hợp so khớp cố định tại thời điểm nộp |
| `skill_score` | NUMERIC(5,4) | NOT NULL | Điểm tương thích kỹ năng snapshot |
| `experience_score`| NUMERIC(5,4) | NOT NULL | Điểm tương thích kinh nghiệm snapshot |
| `education_score` | NUMERIC(5,4) | NULL | Điểm tương thích học vấn snapshot (hoặc NULL nếu N/A) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm ghi nhận nộp đơn |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |

##### Bảng 20: `recommendation_results` (Bộ đệm Gợi ý Việc làm / Ứng viên tính sẵn)
*Mục đích:* Lưu trữ danh sách gợi ý việc làm phù hợp cho ứng viên tính toán sẵn qua Worker nền định kỳ.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi gợi ý |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Ứng viên nhận gợi ý |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Công việc được khuyến nghị |
| `score` | NUMERIC(5,4) | NOT NULL | Điểm mức độ phù hợp gợi ý |
| `match_type` | VARCHAR(50) | NOT NULL, DEFAULT 'FAST_MATCH' | Cơ chế gợi ý (`FAST_MATCH`, `HYBRID_VECTOR`) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm tính toán gợi ý |
| *Ràng buộc* | UNIQUE | (candidate_id, job_id) | Chống gợi ý trùng lặp cặp ứng viên - công việc |

---

#### NHÓM VIII: KHO VECTOR PGVECTOR VÀ BỘ ĐỆM DEEP MATCH AI

##### Bảng 21: `candidate_profile_embeddings` (Bảng Vector Profile Ứng viên)
*Mục đích:* Lưu trữ các vector 768 chiều nhúng trực tiếp từ thông tin Profile của ứng viên, phục vụ tính năng tìm kiếm lướt việc làm (Job Browsing) và gợi ý chủ động.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi vector nhúng |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Ứng viên sở hữu vector |
| `section` | VARCHAR(50) | NOT NULL | Phân đoạn cắt lát (`summary`, `skills`, `experience`, `education`) |
| `source_text` | TEXT | NOT NULL | Nội dung văn bản gốc trước khi nhúng vector |
| `embedding` | vector(768) | NOT NULL, INDEX HNSW (vector_cosine_ops) | Mảng vector 768 chiều sinh bởi Gemini Embedding |
| `model_name` | VARCHAR(100) | NOT NULL, DEFAULT 'models/gemini-embedding-001' | Tên mô hình AI nhúng vector |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm sinh vector nhúng |

##### Bảng 22: `cv_embeddings` (Bảng Vector Chi tiết Phân đoạn CV)
*Mục đích:* Lưu trữ các vector 768 chiều cắt lát theo 7 phân đoạn chuẩn của từng tệp tin CV PDF tải lên, phục vụ so khớp chuyên sâu khi nộp đơn và chạy Deep Match.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi vector nhúng của CV |
| `cv_id` | UUID | NOT NULL, FK $\rightarrow$ cvs(id) ON DELETE CASCADE | Tệp CV PDF cụ thể |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Ứng viên sở hữu tệp CV |
| `section` | VARCHAR(50) | NOT NULL | Phân đoạn nội dung (`summary`, `skills`, `work_experience`, `education`, `projects`, `certifications`, `languages`) |
| `source_text` | TEXT | NOT NULL | Đoạn văn bản gốc tương ứng của phân đoạn |
| `embedding` | vector(768) | NOT NULL, INDEX HNSW (vector_cosine_ops) | Mảng vector 768 chiều phục vụ tìm kiếm tương đồng cosine |
| `model_name` | VARCHAR(100) | NOT NULL, DEFAULT 'models/gemini-embedding-001' | Tên mô hình AI sinh vector |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm sinh vector |

##### Bảng 23: `job_embeddings` (Bảng Vector Phân đoạn Tin Tuyển dụng)
*Mục đích:* Lưu trữ các vector 768 chiều đại diện cho từng phân đoạn của bài đăng JD phục vụ tìm kiếm ngữ nghĩa đa chiều.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi vector nhúng tin tuyển dụng |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Tin tuyển dụng tương ứng |
| `section` | VARCHAR(50) | NOT NULL | Phân đoạn JD (`title`, `description`, `responsibilities`, `requirements`, `benefits`) |
| `source_text` | TEXT | NOT NULL | Đoạn văn bản gốc của phân đoạn JD |
| `embedding` | vector(768) | NOT NULL, INDEX HNSW (vector_cosine_ops) | Mảng vector 768 chiều lập chỉ mục HNSW |
| `model_name` | VARCHAR(100) | NOT NULL, DEFAULT 'models/gemini-embedding-001' | Tên mô hình AI sinh vector |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm sinh vector |

##### Bảng 24: `candidate_job_insights` (B2C Career Coach Cache)
*Mục đích:* Bộ đệm lưu kết quả phân tích AI chuyên sâu phục vụ ứng viên (đóng vai trò Huấn luyện viên Sự nghiệp - Career Coach), tránh gọi lặp lại tốn chi phí External LLM.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản ghi tư vấn hướng nghiệp |
| `candidate_id` | UUID | NOT NULL, FK $\rightarrow$ candidate_profiles(id) ON DELETE CASCADE | Ứng viên yêu cầu tư vấn |
| `cv_id` | UUID | NOT NULL, FK $\rightarrow$ cvs(id) ON DELETE CASCADE | Phiên bản CV cụ thể được phân tích |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Vị trí công việc đang quan tâm |
| `jd_version` | INTEGER | NOT NULL, DEFAULT 1 | Phiên bản JD tại thời điểm phân tích |
| `match_score` | NUMERIC(5,4) | NOT NULL | Điểm so khớp chuyên sâu do Gemini 3.5 Flash Lite đánh giá |
| `strengths` | JSONB | NOT NULL, DEFAULT '[]'::jsonb | Danh sách điểm mạnh nổi bật của ứng viên đối chiếu với JD |
| `skill_gaps` | JSONB | NOT NULL, DEFAULT '[]'::jsonb | Lỗ hổng kỹ năng cần bổ sung và lộ trình trau dồi |
| `cv_customization_tips` | JSONB | NOT NULL, DEFAULT '[]'::jsonb | Mẹo sửa đổi hồ sơ CV để tối ưu hóa tỷ lệ qua vòng hồ sơ |
| `interview_talking_points`| JSONB | NOT NULL, DEFAULT '[]'::jsonb | Các chủ đề và câu hỏi gợi ý cần chuẩn bị trước khi phỏng vấn |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm thực hiện phân tích |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật kết quả |
| *Ràng buộc* | UNIQUE | (candidate_id, cv_id, job_id, jd_version) | Khóa duy nhất chống gọi trùng lặp tốn chi phí LLM Token |

##### Bảng 25: `recruiter_application_screenings` (B2B Recruiter Risk Vetting Cache)
*Mục đích:* Bộ đệm lưu kết quả thẩm định rủi ro và lọc ứng viên chuyên sâu dành riêng cho Nhà tuyển dụng, hỗ trợ ra quyết định tuyển dụng chính xác.

| Tên cột | Kiểu dữ liệu | Ràng buộc | Diễn giải |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY, DEFAULT gen_random_uuid() | Định danh bản thẩm định hồ sơ tuyển dụng |
| `recruiter_id` | UUID | NOT NULL, FK $\rightarrow$ users(id) ON DELETE CASCADE | Nhà tuyển dụng yêu cầu thẩm định |
| `application_id` | UUID | NOT NULL, FK $\rightarrow$ applications(id) ON DELETE CASCADE | Đơn ứng tuyển được rà soát |
| `job_id` | UUID | NOT NULL, FK $\rightarrow$ jobs(id) ON DELETE CASCADE | Vị trí công việc đang tuyển |
| `cv_id` | UUID | NULL, FK $\rightarrow$ cvs(id) ON DELETE SET NULL | Phiên bản CV được thẩm định |
| `jd_version` | INTEGER | NOT NULL, DEFAULT 1 | Phiên bản JD tại thời điểm thẩm định |
| `hiring_recommendation` | VARCHAR(50) | NOT NULL | Khuyến nghị tuyển dụng (`STRONG_HIRE`, `CONSIDER`, `REJECT`) |
| `risk_analysis` | JSONB | NOT NULL, DEFAULT '{}'::jsonb | Phân tích rủi ro (tần suất nhảy việc, khoảng trống thời gian, thiếu hụt công nghệ cốt lõi) |
| `technical_fit_summary` | TEXT | NOT NULL | Đánh giá tổng quan độ phù hợp về năng lực kỹ thuật |
| `suggested_interview_questions` | JSONB | NOT NULL, DEFAULT '[]'::jsonb | Bộ câu hỏi phỏng vấn đào sâu năng lực thiết kế riêng cho ứng viên |
| `is_stale` | BOOLEAN | NOT NULL, DEFAULT FALSE | Cờ đánh dấu bản thẩm định đã cũ (nếu ứng viên nộp lại bản CV mới hoặc JD cập nhật) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm thẩm định |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT timezone('utc', now()) | Thời điểm cập nhật |
| *Ràng buộc* | UNIQUE | (application_id, jd_version) | Khóa duy nhất đảm bảo tính nhất quán trên mỗi phiên bản JD |

---

### 4.2.4. Sơ đồ Thực thể Quan hệ (Entity Relationship Diagram - ERD)

Nhằm đảm bảo tính thẩm mỹ, rõ ràng và khả năng đọc hiểu trực quan trong tài liệu in ấn, sơ đồ ERD dưới đây được mô hình hóa theo các mối liên kết nghiệp vụ chính:

```mermaid
erDiagram
    USERS ||--o| CANDIDATE_PROFILES : "1-1 (owns)"
    USERS ||--o| RECRUITER_PROFILES : "1-1 (manages)"
    COMPANIES ||--o{ RECRUITER_PROFILES : "1-N (employs)"
    COMPANIES ||--o{ JOBS : "1-N (publishes)"
    
    CANDIDATE_PROFILES ||--o{ CANDIDATE_SKILLS : "1-N (has)"
    CANDIDATE_PROFILES ||--o{ EXPERIENCES : "1-N (has)"
    CANDIDATE_PROFILES ||--o{ CVS : "1-N (uploads)"
    CANDIDATE_PROFILES ||--o{ CANDIDATE_PROFILE_EMBEDDINGS : "1-N (vectorized)"
    
    CVS ||--o{ CV_EMBEDDINGS : "1-N (7-sections vector)"
    JOBS ||--o{ JOB_REQUIREMENTS : "1-N (specifies)"
    JOBS ||--o{ JOB_EMBEDDINGS : "1-N (vectorized)"
    
    CANDIDATE_PROFILES ||--o{ APPLICATIONS : "1-N (submits)"
    JOBS ||--o{ APPLICATIONS : "1-N (receives)"
    CVS ||--o{ APPLICATIONS : "1-N (attached to)"
    
    APPLICATIONS ||--|| APPLICATION_MATCHES : "1-1 (scores)"
    APPLICATIONS ||--o{ APPLICATION_STATUS_HISTORIES : "1-N (audits)"
    APPLICATIONS ||--o| RECRUITER_APPLICATION_SCREENINGS : "1-1 (vetting)"
    
    CANDIDATE_PROFILES ||--o{ CANDIDATE_JOB_INSIGHTS : "1-N (coaching)"
    JOBS ||--o{ CANDIDATE_JOB_INSIGHTS : "1-N (targeted)"

    CANDIDATE_PROFILES ||--o{ MATCH_RESULTS : "1-N (evaluates)"
    JOBS ||--o{ MATCH_RESULTS : "1-N (matched with)"

    CANDIDATE_PROFILES ||--o{ RECOMMENDATION_RESULTS : "1-N (receives)"
    JOBS ||--o{ RECOMMENDATION_RESULTS : "1-N (recommended)"

    USERS {
        uuid id PK
        varchar email
        varchar password_hash
        varchar full_name
        varchar role
    }

    COMPANIES {
        uuid id PK
        varchar name
        varchar website
        text description
    }

    RECRUITER_PROFILES {
        uuid id PK
        uuid user_id FK
        uuid company_id FK
        varchar title
    }

    CANDIDATE_PROFILES {
        uuid id PK
        uuid user_id FK
        varchar headline
        varchar location
        text summary
    }

    CVS {
        uuid id PK
        uuid candidate_id FK
        varchar file_hash
        varchar text_hash
        varchar object_key
        varchar ai_processing_status
        jsonb metadata
    }

    JOBS {
        uuid id PK
        uuid company_id FK
        varchar title
        text description
        varchar job_status
        int version
    }

    APPLICATIONS {
        uuid id PK
        uuid job_id FK
        uuid candidate_id FK
        uuid cv_id FK
        varchar status
        boolean is_locked
    }

    APPLICATION_MATCHES {
        uuid id PK
        uuid application_id FK
        numeric overall_score
        numeric skill_score
        jsonb matched_skills
        jsonb missing_skills
    }

    MATCH_RESULTS {
        uuid id PK
        uuid candidate_id FK
        uuid job_id FK
        numeric overall_score
        numeric skill_score
        numeric experience_score
        numeric education_score
        jsonb matched_skills
        jsonb missing_skills
    }

    RECOMMENDATION_RESULTS {
        uuid id PK
        uuid candidate_id FK
        uuid job_id FK
        numeric score
        varchar match_type
    }

    CV_EMBEDDINGS {
        uuid id PK
        uuid cv_id FK
        uuid candidate_id FK
        varchar section
        vector embedding
    }

    CANDIDATE_JOB_INSIGHTS {
        uuid id PK
        uuid candidate_id FK
        uuid job_id FK
        numeric match_score
        jsonb cv_customization_tips
        jsonb interview_talking_points
    }

    RECRUITER_APPLICATION_SCREENINGS {
        uuid id PK
        uuid application_id FK
        varchar hiring_recommendation
        jsonb risk_analysis
        jsonb suggested_interview_questions
    }
```

---

## 4.3. THIẾT KẾ GIAO DIỆN NGƯỜI DÙNG (USER INTERFACE DESIGN)

### 4.3.1. Bố cục và cấu trúc màn hình chính
Giao diện người dùng của **JobMatch AI** được thiết kế hiện đại trên nền tảng Next.js 14, áp dụng triết lý thiết kế tối giản, trực quan và đặt tính năng so khớp thông minh làm trọng tâm trải nghiệm.

#### 1. Màn hình Khám phá Việc làm & Tìm kiếm (Job Exploration & Smart Filtering)
* **Vị trí thanh công cụ:** Đặt tại đầu trang với bộ lọc thông minh (Từ khóa, Địa điểm, Mức lương, Cấp bậc kinh nghiệm).
* **Thẻ công việc thông minh (Smart Job Card):** Mỗi thẻ công việc không chỉ hiển thị tên công ty và mức lương, mà còn tích hợp **Huy hiệu Fast Match trực quan**:
  * Điểm số phần trăm phù hợp (VD: `88% Match`).
  * Danh sách kỹ năng trùng khớp hiển thị màu xanh lá: `[Java, Spring Boot, Docker]`.
  * Danh sách kỹ năng còn thiếu hiển thị màu vàng cam cảnh báo: `[Thiếu: Kafka]`.
  * Giúp ứng viên ra quyết định nộp đơn chính xác trong vòng 3 giây mà không cần đọc hết 3 trang mô tả công việc dài dòng.

#### 2. Màn hình Chi tiết Công việc & B2C Career Coach (Job Detail & AI Advisory)
* Cột bên trái: Toàn văn bản mô tả công việc (Trách nhiệm, Yêu cầu, Phúc lợi).
* Cột bên phải: **Widget Trợ lý AI Hướng nghiệp (AI Career Coach)**. Khi ứng viên nhấn nút *"Xem phân tích phù hợp & Mẹo phỏng vấn"*, hệ thống mở ngăn kéo thông minh hiển thị:
  * Đánh giá chi tiết điểm mạnh cốt lõi của hồ sơ so với JD này.
  * Mẹo tinh chỉnh CV trước khi nộp để vượt qua bộ lọc tự động.
  * Bộ 5 câu hỏi phỏng vấn nhà tuyển dụng có khả năng cao sẽ hỏi xoay quanh khoảng trống kỹ năng của ứng viên kèm theo định hướng câu trả lời.

#### 3. Màn hình Quản lý Hồ sơ & Tải lên CV (Profile & Multi-CV Management)
* Cho phép ứng viên kéo-thả tệp tin CV PDF.
* Hiển thị trạng thái phân tích tức thời (Upload $\rightarrow$ AI Extraction $\rightarrow$ Vector Processing).
* Cơ chế Onboarding tự động: Sau khi tải CV đầu tiên, AI tự động điền danh sách kỹ năng, tóm tắt và kinh nghiệm vào hồ sơ trực tuyến, cho phép ứng viên chỉnh sửa linh hoạt.

#### 4. Màn hình Quản lý Tuyển dụng & B2B Vetting Screening (Recruiter Dashboard)
* Dành cho Nhà tuyển dụng quản lý hồ sơ ứng viên nộp theo từng tin đăng.
* Bảng danh sách ứng viên tự động sắp xếp theo thứ tự điểm phù hợp giảm dần (Overall Match Score).
* **Bảng điều khiển Thẩm định Rủi ro (AI Risk Screening Panel):** Khi mở xem một hồ sơ, AI hiển thị:
  * Khuyến nghị tuyển dụng tổng quát: `TIỀM NĂNG CAO (STRONG HIRE)`.
  * Thẻ cảnh báo rủi ro: Nhận diện khoảng trống thời gian làm việc (Employment gap) hoặc thiếu hụt kinh nghiệm kiến trúc microservices.
  * Bộ câu hỏi phỏng vấn sâu độc quyền để kiểm tra thực tế năng lực ứng viên trong buổi phỏng vấn trực tiếp.

---

### 4.3.2. Sơ đồ Luồng Người dùng (User Flow)

Dưới đây là sơ đồ luồng trải nghiệm người dùng kép (Dual-Perspective Flow) của Ứng viên và Nhà tuyển dụng:

```mermaid
sequenceDiagram
    autonumber
    actor C as Ứng Viên (Candidate)
    participant UI as Next.js Web App
    participant Core as Java Spring Boot
    participant Kafka as Apache Kafka Broker
    participant AI as Python AI Service
    actor R as Nhà Tuyển Dụng (Recruiter)

    %% Luồng Ứng viên Upload CV
    rect rgb(240, 248, 255)
    note over C, AI: LUỒNG 1: TẢI CV & TẠO LẬP HỒ SƠ TỰ ĐỘNG
    C->>UI: Tải lên tệp CV (sample_cv.pdf)
    UI->>Core: POST /api/v1/candidates/cv
    Core->>Core: Lưu PDF, Băm SHA-256, Ghi DB (PENDING)
    Core->>Kafka: Phát sự kiện CV_UPLOADED
    Core-->>UI: 201 Created (Upload thành công, AI đang xử lý)
    Kafka->>AI: Tiêu thụ sự kiện CV_UPLOADED
    AI->>AI: Trích xuất Gemini, Bổ sung Skills, Embed 7-sections
    AI->>Core: Cập nhật candidate_skills, profile & cv_embeddings
    end

    %% Luồng Ứng viên Xem Job & Fast Match
    rect rgb(255, 250, 240)
    note over C, AI: LUỒNG 2: DUYỆT VIỆC & SO KHỚP NHANH (FAST MATCH)
    C->>UI: Lướt xem danh sách việc làm
    UI->>Core: GET /api/v1/jobs/{id}/match
    Core->>AI: GET /internal/matching/fast-match (Sync HTTP)
    AI->>AI: Cosine Similarity + Đối chiếu bảng Kỹ năng (< 15ms)
    AI-->>Core: { score: 0.88, matched_skills: [...], missing_skills: [...] }
    Core-->>UI: Hiển thị Thẻ Job kèm Huy hiệu % và Kỹ năng trùng khớp
    end

    %% Luồng Ứng viên Nộp đơn & Khóa Đơn
    rect rgb(245, 255, 245)
    note over C, R: LUỒNG 3: NỘP ĐƠN ỨNG TUYỂN & KHÓA DỮ LIỆU
    C->>UI: Bấm "Nộp Hồ Sơ Ứng Tuyển"
    UI->>Core: POST /api/v1/applications { job_id, cv_id }
    Core->>Core: Tạo đơn nộp, Snapshot điểm vào application_matches
    Core->>Kafka: Phát sự kiện APPLICATION_CREATED
    Core-->>UI: 201 Created (Nộp đơn thành công)
    end

    %% Luồng Nhà tuyển dụng Thẩm định B2B
    rect rgb(255, 240, 245)
    note over R, AI: LUỒNG 4: THẨM ĐỊNH RỦI RO & PHỎNG VẤN (B2B DEEP MATCH)
    R->>UI: Mở xem chi tiết đơn nộp của ứng viên
    UI->>Core: GET /api/v1/applications/{id}/screening
    Core->>AI: POST /internal/matching/deep-match/recruiter
    AI->>AI: Gemini phân tích Rủi ro, Lỗ hổng, Đề xuất câu hỏi
    AI-->>Core: Lưu cache recruiter_application_screenings
    Core-->>UI: Hiển thị Báo cáo Thẩm định & Bộ câu hỏi phỏng vấn
    R->>UI: Chuyển trạng thái đơn sang "REVIEWING"
    UI->>Core: PATCH /api/v1/applications/{id}/status { status: 'REVIEWING' }
    Core->>Core: Đặt cờ is_locked = TRUE (Khóa chỉnh sửa CV của đơn này)
    end
```

---

### 4.3.3. Bản Phác Thảo Giao Diện (Wireframe / Mockups)

Dưới đây là mô phỏng khung giao diện trực quan của hai màn hình quan trọng nhất trong hệ thống:

#### 1. Wireframe: Thẻ Tìm Việc Nhanh với Huy Hiệu Minh Bạch Kỹ Năng (Candidate Portal)
```
+---------------------------------------------------------------------------------------+
|  JOBMATCH AI - CƠ HỘI NGHỀ NGHIỆP                                 [Tài khoản: Minh Tân] |
+---------------------------------------------------------------------------------------+
| [ Tìm kiếm vị trí, kỹ năng...           ] [ Hồ Chí Minh ▼ ] [ Mức lương ▼ ] [ TÌM KIẾM ] |
+---------------------------------------------------------------------------------------+
|                                                                                       |
|  +---------------------------------------------------------------------------------+  |
|  | Senior Java Backend Engineer                                 [ 2.000$ - 3.500$ ]|  |
|  | FPT Software Solutions - Ho Chi Minh City (Hybrid)                              |  |
|  |                                                                                 |  |
|  | [ FAST MATCH: 88% TUYỆT VỜI ]                                                   |  |
|  | V Kỹ năng đáp ứng: [Java] [Spring Boot] [Docker] [PostgreSQL]                    |  |
|  | ! Kỹ năng còn thiếu: [Kafka] (Cần bổ sung kiến thức về Event Streaming)         |  |
|  |                                                                                 |  |
|  | Mô tả ngắn: Tìm kiếm kỹ sư Java cấp cao thiết kế hệ thống Microservices...     |  |
|  | [ Xem Chi Tiết ]        [ Mẹo Phỏng Vấn (Career Coach) ]         [ NỘP ĐƠN NGAY ]|  |
|  +---------------------------------------------------------------------------------+  |
|                                                                                       |
|  +---------------------------------------------------------------------------------+  |
|  | Fullstack AI Engineer (Python + Next.js)                     [ 1.800$ - 2.800$ ]|  |
|  | VNG Corporation - Ho Chi Minh City                                              |  |
|  | [ FAST MATCH: 65% PHÙ HỢP ]                                                    |  |
|  | V Kỹ năng đáp ứng: [Python] [PostgreSQL] [Docker] [React]                       |  |
|  | ! Kỹ năng còn thiếu: [PyTorch] [Next.js]                                        |  |
|  | [ Xem Chi Tiết ]        [ Mẹo Phỏng Vấn (Career Coach) ]         [ NỘP ĐƠN NGAY ]|  |
|  +---------------------------------------------------------------------------------+  |
+---------------------------------------------------------------------------------------+
```

#### 2. Wireframe: Bảng Điều Khiển Thẩm Định Tuyển Dụng B2B (Recruiter Reviewing Panel)
```
+---------------------------------------------------------------------------------------+
|  QUẢN LÝ ỨNG VIÊN > Senior Java Backend Engineer > Đơn nộp: Lương Minh Tân            |
+---------------------------------------------------------------------------------------+
| THÔNG TIN ỨNG VIÊN                  | BÁO CÁO THẨM ĐỊNH AI (B2B RISK SCREENING)       |
|                                     |                                                 |
| Họ tên: Lương Minh Tân              | Khuyến nghị: [ TIỀM NĂNG CAO (STRONG HIRE) ]    |
| Kinh nghiệm: 4 năm                  | Độ phù hợp kỹ thuật: 8.8 / 10                    |
| File nộp: LuongMinhTan_CV.pdf       | Điểm mạnh: Nền tảng Spring Boot & pgvector sâu   |
| Điểm Fast Match: 88%                +-------------------------------------------------+
| Trạng thái đơn: [ REVIEWING ▼ ]     | PHÂN TÍCH RỦI RO & LỖ HỔNG (RISK FLAGS):         |
| [X] Đơn đã khóa sửa đổi (Locked)    | - Chưa có kinh nghiệm thực chiến với Apache     |
|                                     |   Kafka ở quy mô triệu bản ghi/ngày.            |
+-------------------------------------+-------------------------------------------------+
| TÓM TẮT CV ỨNG VIÊN:                | BỘ CÂU HỎI PHỎNG VẤN ĐỀ XUẤT CHO NTD:           |
| - Kỹ sư Backend chuyên sâu về Java, | 1. Ứng viên xử lý bài toán mất thông điệp trong |
|   Spring Boot và kiến trúc hướng sự |    Kafka Consumer như thế nào (Commit Offset)?   |
|   kiện.                             | 2. Trong dự án gần nhất, bạn đã thiết kế chỉ mục |
| - Thành thạo Docker, Microservices, |    HNSW trên PostgreSQL để tối ưu RAM ra sao?   |
|   PostgreSQL pgvector.              |                                                 |
|                                     | [ Tải Báo Cáo PDF ]      [ MỜI PHỎNG VẤN NGAY ] |
+---------------------------------------------------------------------------------------+
```

---

## 4.4. THIẾT KẾ CÁC API VÀ DỊCH VỤ (API AND SERVICE DESIGN)

### 4.4.1. Nguyên tắc thiết kế API
Hệ thống tuân thủ nghiêm ngặt các tiêu chuẩn thiết kế kiến trúc **RESTful API**:
* **Quy chuẩn Định danh Tài nguyên (Resource-oriented URLs):** Sử dụng danh từ số nhiều, phân cấp rõ ràng (VD: `/api/v1/jobs`, `/api/v1/applications/{id}`).
* **Sử dụng đúng Động từ HTTP (HTTP Verbs):**
  * `GET`: Truy vấn dữ liệu (Idempotent, Safe).
  * `POST`: Tạo mới tài nguyên hoặc kích hoạt tác vụ tính toán phức tạp.
  * `PUT`: Cập nhật toàn bộ tài nguyên.
  * `PATCH`: Cập nhật cục bộ một phần tài nguyên (VD: cập nhật trạng thái đơn nộp).
  * `DELETE`: Xóa tài nguyên.
* **Mã trạng thái HTTP chuẩn mực (HTTP Status Codes):** `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `500 Internal Server Error`.

---

### 4.4.2. Mô hình Truyền tải Dữ liệu (Data Transfer Model & Error Envelope)

#### 1. Định dạng Phản hồi Thành công Chuẩn (Success Envelope):
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation completed successfully",
  "timestamp": "2026-10-23T02:05:02.966Z"
}
```

#### 2. Định dạng Phản hồi Lỗi Chuẩn (RFC 7807 Problem Details):
```json
{
  "status": 409,
  "error": "CONFLICT",
  "message": "Application is locked and cannot be modified after entering REVIEWING stage.",
  "path": "/api/v1/applications/8dd0ff09-0dec-4d9a-980c-5c91f7c0fa2f/cv",
  "timestamp": "2026-10-23T02:10:15.112Z"
}
```

#### 3. Tiêu đề Giao tiếp (Headers):
* Khách hàng gửi lên: `Authorization: Bearer <JWT_ACCESS_TOKEN>`, `Content-Type: application/json`.
* Giao tiếp nội bộ giữa Java Core và Python AI: `X-Internal-Key: <SECRET_INTERNAL_KEY>` nhằm ngăn chặn truy cập trái phép từ bên ngoài mạng riêng.

---

### 4.4.3. Đặc tả Danh mục API Cốt lõi của Hệ thống (Core API Specifications)

#### Phân hệ 1: Xác thực & Người dùng (`/api/v1/auth`)
| Phương thức | Đường dẫn URL | Quyền truy cập | Mô tả chức năng |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Đăng ký tài khoản mới (Ứng viên hoặc Nhà tuyển dụng) |
| `POST` | `/api/v1/auth/login` | Public | Đăng nhập hệ thống, nhận cặp Access Token và Refresh Token |
| `POST` | `/api/v1/auth/refresh` | Public | Cấp lại Access Token mới từ Refresh Token hợp lệ |
| `GET` | `/api/v1/auth/me` | Authenticated | Lấy thông tin cá nhân của tài khoản đang đăng nhập |

#### Phân hệ 2: Hồ sơ Ứng viên & Quản lý CV (`/api/v1/candidates`)
| Phương thức | Đường dẫn URL | Quyền truy cập | Mô tả chức năng |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/candidates/profile` | CANDIDATE | Lấy thông tin hồ sơ trực tuyến, danh sách kỹ năng, kinh nghiệm |
| `PUT` | `/api/v1/candidates/profile` | CANDIDATE | Cập nhật hồ sơ (Kích hoạt Kafka event để re-embed) |
| `POST` | `/api/v1/candidates/cv` | CANDIDATE | Tải lên tệp CV PDF (`multipart/form-data`) |
| `GET` | `/api/v1/candidates/cvs` | CANDIDATE | Lấy danh sách các bản CV đã tải lên kèm trạng thái AI xử lý |
| `DELETE` | `/api/v1/candidates/cvs/{id}` | CANDIDATE | Xóa tệp CV (kích hoạt xóa cascade vector tương ứng) |

#### Phân hệ 3: Việc làm & Tuyển dụng (`/api/v1/jobs`)
| Phương thức | Đường dẫn URL | Quyền truy cập | Mô tả chức năng |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/jobs` | Public | Tìm kiếm danh sách việc làm công khai (hỗ trợ phân trang, lọc) |
| `GET` | `/api/v1/jobs/{id}` | Public | Lấy chi tiết thông tin công việc |
| `POST` | `/api/v1/jobs` | RECRUITER | Tạo mới tin tuyển dụng (Kích hoạt Kafka `JOB_POSTED`) |
| `PUT` | `/api/v1/jobs/{id}` | RECRUITER | Sửa tin tuyển dụng (Tăng `version`, kích hoạt re-embedding) |
| `GET` | `/api/v1/jobs/{id}/match` | CANDIDATE | Lấy điểm Fast Match và phân tích kỹ năng trùng/thiếu với công việc |

#### Phân hệ 4: Ứng tuyển & Thẩm định AI (`/api/v1/applications`)
| Phương thức | Đường dẫn URL | Quyền truy cập | Mô tả chức năng |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/applications` | CANDIDATE | Nộp đơn ứng tuyển vào công việc (gửi kèm `job_id`, `cv_id`) |
| `GET` | `/api/v1/applications/my-applications`| CANDIDATE | Lấy danh sách việc làm đã nộp và trạng thái xét duyệt |
| `GET` | `/api/v1/applications/{id}/insight` | CANDIDATE | Lấy phân tích Career Coach (Mẹo sửa CV, câu hỏi phỏng vấn) |
| `GET` | `/api/v1/applications/job/{jobId}` | RECRUITER | NTD xem danh sách đơn nộp của tin tuyển dụng (xếp theo điểm match) |
| `GET` | `/api/v1/applications/{id}/screening` | RECRUITER | NTD xem báo cáo Thẩm định Rủi ro AI (Risk Flags, Vetting) |
| `PATCH` | `/api/v1/applications/{id}/status` | RECRUITER | Cập nhật trạng thái đơn (`REVIEWING`, `INTERVIEW`... khóa đơn) |

#### Phân hệ 5: API Nội bộ AI Service (`/internal/matching` - Port 8001)
| Phương thức | Đường dẫn URL | Bảo mật | Mô tả kỹ thuật |
| :--- | :--- | :--- | :--- |
| `GET` | `/internal/matching/fast-match` | X-Internal-Key | Tính toán Cosine Vector + Jaccard Skills trong < 15ms |
| `POST` | `/internal/matching/deep-match/candidate` | X-Internal-Key | Gemini Career Coach cho ứng viên (kèm Content Caching) |
| `POST` | `/internal/matching/deep-match/recruiter` | X-Internal-Key | Gemini Risk Vetting cho nhà tuyển dụng (kèm Content Caching) |

---

## 4.5. THIẾT KẾ BẢO MẬT (SECURITY DESIGN)

### 4.5.1. Xác thực và Phân quyền (Authentication and Authorization)
Hệ thống triển khai cơ chế xác thực không trạng thái (**Stateless Authentication**) dựa trên tiêu chuẩn mã hóa JSON Web Token (JWT) kết hợp bộ lọc bảo mật chặt chẽ của Spring Security:

1. **Chu trình Cấp phát và Làm mới Token (Access & Refresh Token Cycle):**
   * **Access Token:** Ký bằng thuật toán bất đối xứng `HMAC-SHA256` với khóa bí mật quân sự. Thời gian sống ngắn (15 - 60 phút) nhằm giảm thiểu rủi ro khi bị lộ lọt. Chứa các Claims tối giản: `userId`, `email`, `roles`.
   * **Refresh Token:** Thời gian sống dài hơn (7 - 30 ngày), được lưu trữ có bảo vệ trong cơ sở dữ liệu (Bảng `refresh_tokens`). Khi người dùng đăng xuất, Refresh Token bị hủy bỏ (Revoke) ngay lập tức.
2. **Kiểm soát Truy cập Dựa trên Vai trò (Role-Based Access Control - RBAC):**
   * Phân cấp 3 vai trò rõ rệt: `ROLE_CANDIDATE`, `ROLE_RECRUITER`, `ROLE_ADMIN`.
   * Khai báo quyền hạn ở cấp độ phương thức bằng tiền tố `@PreAuthorize("hasRole('RECRUITER')")` trên các Controller của Java Spring Boot.
3. **Phân quyền Sở hữu Dữ liệu Cấp Đối tượng (Object-Level Ownership Verification):**
   * Đảm bảo nguyên tắc bảo mật tối thượng: Người dùng chỉ được thao tác trên dữ liệu thuộc về chính mình.
   * Ví dụ: Một ứng viên không thể xem mẹo Career Coach của đơn nộp thuộc về ứng viên khác; một nhà tuyển dụng của Công ty A không thể xem danh sách ứng viên nộp vào tin tuyển dụng của Công ty B.
4. **Phân tách Bảo mật Tuyệt đối Hai Chiều (Zero Data Leakage between B2C & B2B):**
   * Kết quả phân tích Career Coach của ứng viên (những điểm yếu, câu hỏi chuẩn bị trước) được lưu riêng trong bảng `candidate_job_insights` và **tuyệt đối không bao giờ hiển thị cho Nhà tuyển dụng**.
   * Báo cáo thẩm định rủi ro nội bộ của nhà tuyển dụng được lưu trong bảng `recruiter_application_screenings` và **tuyệt đối không bao giờ để lộ cho ứng viên**.

---

### 4.5.2. Mã hóa Dữ liệu (Data Encryption & Hashing)
1. **Mã hóa Mật khẩu:** Áp dụng thuật toán băm chậm thích ứng **BCrypt** với hệ số chi phí (Cost factor = 12). Thuật toán tự động sinh muối ngẫu nhiên (Cryptographic Salt) cho từng mật khẩu, chống lại hoàn toàn các cuộc tấn công dạng Rainbow Table và Brute-force.
2. **Bảo vệ Tính Toàn vẹn Tệp tin (Content Hashing):** File CV được băm nhị phân SHA-256 (`file_hash`) ngay khi tiếp nhận để chống trùng lặp dữ liệu và bảo đảm tệp tin không bị can thiệp trái phép trên đường truyền.
3. **Mã hóa Dữ liệu Truyền thông (Data-in-Transit):** Toàn bộ giao tiếp giữa Trình duyệt và Máy chủ, cũng như giao tiếp giữa các vi dịch vụ đều bắt buộc thực thi qua giao thức bảo mật **TLS 1.3 / HTTPS**.
4. **Làm sạch Dữ liệu Nhị phân (Null-byte Sanitization):** Triển khai hàm lọc ký tự nguy hiểm `\x00` (ASCII NUL) trên toàn bộ văn bản bóc tách từ file PDF trước khi đưa vào cơ sở dữ liệu PostgreSQL nhằm ngăn chặn các lỗi tràn bộ đệm hoặc tấn công đầu độc mã hóa UTF-8.

---

### 4.5.3. Biện pháp Phòng ngừa Các Lỗ hổng Tấn công Mạng Phổ biến
Hệ thống tuân thủ nghiêm ngặt danh mục bảo mật **OWASP Top 10**:

| Lỗ hổng / Hình thức tấn công | Cơ chế phòng thủ trong JobMatch AI |
| :--- | :--- |
| **SQL Injection (SQLi)** | 100% các câu truy vấn cơ sở dữ liệu được thực hiện qua cơ chế Parameterized Queries của **Spring Data JPA / Hibernate** và **SQLAlchemy Text Binding**. Tuyệt đối không cộng chuỗi SQL thủ công. |
| **Cross-Site Scripting (XSS)** | Tầng Frontend (Next.js 14) mặc định tự động mã hóa (Escape) các ký tự đặc biệt trong React JSX. Đối với các nội dung định dạng phong phú (Rich Text) như bản mô tả công việc, áp dụng thư viện **DOMPurify** để lọc sạch mã JavaScript độc hại trước khi render. |
| **Cross-Site Request Forgery (CSRF)** | Do hệ thống sử dụng cơ chế xác thực **Stateless Bearer JWT** lưu tại Authorization Header (không dùng Cookie lưu phiên trình duyệt truyền thống), hệ thống được miễn nhiễm tự nhiên trước các cuộc tấn công CSRF. |
| **DDoS & Brute Force** | Áp dụng cơ chế **Rate Limiting** (Ví dụ giới hạn 60 requests/phút đối với các endpoint đăng nhập và tải file) kết hợp tường lửa ứng dụng web. |
| **Mass Assignment & Data Tampering** | Sử dụng các đối tượng truyền dữ liệu chuyên biệt (**DTO**) kết hợp thư viện Bean Validation (`@Valid`, `@NotNull`, `@Size`) ở Java và Pydantic Schemas ở Python để lọc bỏ triệt để các trường dữ liệu trái phép gửi lên. |

---

## 4.6. THIẾT KẾ HIỆU NĂNG VÀ KHẢ NĂNG MỞ RỘNG (PERFORMANCE AND SCALABILITY DESIGN)

### 4.6.1. Tối ưu hóa Hiệu năng (Performance Optimization)

```
                              YÊU CẦU SO KHỚP CÔNG VIỆC
                                          │
                   ┌──────────────────────┴──────────────────────┐
                   ▼                                             ▼
       [TẦNG 1: FAST MATCH]                            [TẦNG 2: DEEP MATCH]
   - Vector Cosine Similarity                      - Kích hoạt khi có tương tác sâu
   - Đối chiếu từ khóa kỹ năng SQL                 - Gemini 2.5 Flash LLM Reasoning
   - Tốc độ: < 15ms                                - Token Pruning (Giảm 70% token)
   - Chi phí: 0$ LLM                               - Caching: Tái sử dụng kết quả
```

1. **Chiến lược So Khớp Hai Tầng (Two-Tier Matching Pipeline):**
   * **Tầng 1 - Fast Match (< 15ms, Chi phí 0$ LLM):** Được thiết kế để chạy hàng triệu lần mỗi ngày khi ứng viên lướt tin tuyển dụng hoặc nhà tuyển dụng xem danh sách ứng viên. Phép so khớp kết hợp trực tiếp giữa khoảng cách Cosine trên chỉ mục vector HNSW của 7 phân đoạn hồ sơ và đối chiếu từ khóa kỹ năng SQL. Toàn bộ xử lý chỉ diễn ra ở tầng cơ sở dữ liệu và phép toán ma trận cục bộ, không tốn chi phí gọi LLM.
   * **Giải pháp Kiến trúc Tối ưu và Chống Gian lận Điểm số (Anti-Gaming & Fair Scoring Architecture):**
     Nhằm giải quyết triệt để vấn đề: *vừa không phạt oan ứng viên mới/tự học, vừa ngăn chặn hành vi khai báo khuyết thông tin để trục lợi điểm số cao ảo*:
     * **Tiêu chí Bắt buộc (Core Criteria - Kỹ năng & Kinh nghiệm):**
       * Kỹ năng (`skills` - trọng số 45%) và Kinh nghiệm (`experience` - trọng số 30%) là điều kiện tiên quyết cho mọi vị trí việc làm.
       * Nếu hồ sơ ứng viên bỏ trống $\implies$ Điểm thành phần mặc định = 0.0 (0%), và trọng số tương ứng **bắt buộc phải được giữ lại trong mẫu số** ($\text{weight\_total}$).
       * Cơ chế này đảm bảo: một ứng viên mới tạo tài khoản chỉ ghi 1 dòng kinh nghiệm chung chung mà bỏ trống hoàn toàn kỹ năng sẽ bị kéo tụt điểm tổng thể về mức chính xác ($\approx 10\% - 15\%$), loại bỏ hiện tượng điểm số đạt ngưỡng cao vô căn cứ (28% - 100%).
     * **Tiêu chí Bổ trợ (Supplementary Optional Criteria - Học vấn, Chứng chỉ, Ngoại ngữ):**
       * *Trường hợp 1 (JD không bắt buộc bằng cấp & Ứng viên chưa điền):* Hệ thống đánh dấu trạng thái `NOT_REQUIRED_NA` (N/A). Trọng số học vấn (10%) được **loại bỏ khỏi mẫu số**, không trừ điểm oan cho ứng viên tự học hay chuyển ngành.
       * *Trường hợp 2 (JD có yêu cầu bằng cấp bắt buộc & Ứng viên bỏ trống):* Hệ thống phát hiện qua từ khóa bắt buộc (`bachelor`, `đại học`, `bằng cấp`) $\implies$ Đánh dấu `MISSING_MANDATORY`, điểm học vấn = 0.0 và trọng số được tính vào mẫu số để phạt điểm.
       * *Trường hợp 3 (Ứng viên có điền thông tin học vấn):* Hệ thống tính toán điểm tương đồng ngữ nghĩa giữa trường học/chuyên ngành và yêu cầu công việc (`SCORED`).
     * **Công thức Toán học Chuẩn mực:**
       $$\text{Overall Score} = \frac{\sum_{i \in \text{Scored}} w_i \cdot s_i}{\sum_{i \in \text{Scored}} w_i + \sum_{j \in \text{Missing Core}} w_j + \sum_{k \in \text{Missing Mandatory}} w_k}$$
   * **Tầng 2 - Deep Match (Chuyên sâu có kiểm soát):** Chỉ được kích hoạt khi Ứng viên hoặc Nhà tuyển dụng chủ động bấm nút yêu cầu phân tích sâu. Kết quả được lưu bộ đệm (Caching) vĩnh viễn trong bảng `candidate_job_insights` và `recruiter_application_screenings` gắn liền với phiên bản của JD (`jd_version`). Khi xem lại, hệ thống truy xuất từ cache trong **< 5ms**.
2. **Thuật toán Cắt giảm Input Token (Token Pruning Engine):**
   * Khi kích hoạt Deep Match, thay vì gửi toàn bộ 5 trang CV và 3 trang JD thô lên Gemini LLM, hệ thống lấy kết quả từ tầng Fast Match (danh sách kỹ năng đã lọc, tóm tắt kinh nghiệm) làm bản tóm tắt rút gọn (Hint).
   * Giải pháp này giúp cắt giảm tới **70% số lượng token đầu vào**, giảm độ trễ phản hồi từ 12 giây xuống còn **3 - 4 giây** và tiết kiệm hàng ngàn USD chi phí API.
3. **Tối ưu hóa Chỉ mục Vector HNSW (Hierarchical Navigable Small World Indexing):**
   * Khởi tạo chỉ mục vector trên các cột `embedding` với thông số:
     ```sql
     CREATE INDEX ix_cv_embeddings_hnsw ON cv_embeddings 
     USING hnsw (embedding vector_cosine_ops) 
     WITH (m = 16, ef_construction = 64);
     ```
   * Tham số $m=16$ (số liên kết tối đa trên mỗi đỉnh đồ thị) và $ef=64$ (kích thước danh sách ứng viên khi xây dựng cây) cân bằng hoàn hảo giữa độ chính xác của phép tìm kiếm láng giềng gần nhất (Recall rate > 98%) và tốc độ truy vấn đa chiều cực nhanh.
4. **Quản lý Hồ bơi Kết nối (Connection Pooling Optimization):**
   * Phía Java Core sử dụng thư viện **HikariCP** với cấu hình pool tối ưu (`maximum-pool-size: 20`, `minimum-idle: 10`).
   * Phía Python AI Service sử dụng driver bất đồng bộ **asyncpg** kết hợp SQLAlchemy Async SessionPool, cho phép một worker duy nhất xử lý đồng thời hàng trăm truy vấn I/O mà không bị nghẽn luồng.

---

### 4.6.2. Khả năng Mở rộng (Scalability Strategy)

1. **Mở rộng theo Chiều ngang (Horizontal Scaling / Scale-Out):**
   * Cả Java Backend và Python AI Service đều được đóng gói theo mô hình ứng dụng **Stateless (Không lưu trạng thái phiên trên bộ nhớ cục bộ)**.
   * Khi lưu lượng truy cập tăng vọt, hệ thống có thể dễ dàng tăng số lượng bản sao (Replicas / Pods) thông qua Kubernetes hoặc Docker Swarm:
     * **Java Core Pods:** Tự động mở rộng dựa trên ngưỡng sử dụng CPU/Memory để tiếp nhận lưu lượng truy cập web của người dùng.
     * **Python AI Worker Pods:** Tự động mở rộng dựa trên độ dài hàng đợi (Kafka Consumer Lag) để đẩy nhanh tiến độ xử lý CV nền.
2. **Khả năng Mở rộng theo Chiều dọc (Vertical Scaling / Scale-Up):**
   * Máy chủ Cơ sở dữ liệu PostgreSQL có thể nâng cấp linh hoạt về dung lượng RAM và lõi CPU. Do thuật toán HNSW tải toàn bộ đồ thị vector vào bộ nhớ để tìm kiếm, việc mở rộng RAM từ 8GB lên 32GB/64GB cho phép hệ thống đáp ứng mượt mà hàng triệu vector nhúng mà không suy giảm tốc độ.
3. **Phân vùng Dữ liệu Hướng sự kiện (Kafka Partitioning):**
   * Các topic trong Apache Kafka được chia thành nhiều partition dựa trên khóa thông điệp (`candidateId` hoặc `jobId`).
   * Cho phép nhiều Consumer Worker trong cùng một Consumer Group (`jobmatch-cv-consumer-group`) đọc dữ liệu song song từ các partition khác nhau, đảm bảo thông lượng xử lý hàng ngàn tệp CV mỗi giờ.

---

### 4.6.3. Thiết kế Chịu tải cao và Chống chịu Lỗi (High Availability & Fault Tolerance)

1. **Apache Kafka đóng vai trò là "Bộ đệm Giảm áp lực" (Shock Absorber):**
   * Trong kịch bản giờ cao điểm (ví dụ: ngày hội việc làm với hàng chục ngàn lượt tải CV cùng lúc), nếu gọi trực tiếp qua HTTP, toàn bộ máy chủ backend sẽ bị cạn kiệt luồng (Thread Starvation) và sập hệ thống.
   * Với Kafka, các tệp CV được đẩy an toàn vào hàng đợi lưu trên ổ đĩa. Các worker của AI Service tiêu thụ sự kiện theo tốc độ ổn định cho phép (Backpressure control), bảo vệ hoàn toàn sự ổn định của hệ thống web cốt lõi.
2. **Cơ chế Dự phòng Suy thoái Dần (Graceful Degradation):**
   * Nếu Phân hệ AI Service hoặc kết nối tới Google Gemini gặp sự cố gián đoạn tạm thời, người dùng **vẫn nộp hồ sơ, duyệt việc và đăng tin bình thường**.
   * Hệ thống ghi nhận trạng thái `ai_processing_status = 'PENDING'`. Khi dịch vụ AI phục hồi, các sự kiện trong Kafka sẽ tự động được xử lý tiếp nối mà không làm mất mát bất kỳ dữ liệu nào của khách hàng.
3. **Tính Bất biến trong Xử lý Sự kiện (Idempotency):**
   * Mọi trình xử lý sự kiện trong Python AI Service đều được thiết kế tuân thủ nguyên tắc **Idempotent**.
   * Các câu lệnh ghi vector đều dùng cơ chế thay thế ghi đè an toàn (`replace=True`) kết hợp với kiểm tra mã băm nội dung SHA-256. Nếu một sự kiện Kafka bị gửi lặp lại nhiều lần do sự cố mạng (At-least-once Delivery), hệ thống tự động nhận diện và bỏ qua, đảm bảo cơ sở dữ liệu không bị nhân bản dữ liệu rác.

---

## KẾT LUẬN CHƯƠNG 4
Chương 4 đã trình bày toàn diện và chi tiết bức tranh thiết kế kỹ thuật của hệ thống **JobMatch AI**:
* Từ kiến trúc phân tán đa ngôn ngữ hướng sự kiện vững chắc, kết hợp nhịp nhàng giữa **Java Spring Boot**, **Python FastAPI** và **Apache Kafka**;
* Đến mô hình cơ sở dữ liệu lai đột phá giữa dữ liệu quan hệ ACID truyền thống và vector nhúng không gian 768 chiều trên nền tảng **PostgreSQL 16 + pgvector**;
* Thiết kế giao diện và luồng người dùng kép trực quan với tính năng Fast Match minh bạch kỹ năng;
* Hệ thống RESTful API chuẩn mực;
* Chiến lược bảo mật đa tầng tuân thủ OWASP Top 10 và nguyên tắc Zero Data Leakage;
* Cùng các giải pháp tối ưu hóa hiệu năng vượt trội (Two-Tier Matching, Token Pruning, HNSW indexing).

Toàn bộ các mô hình thiết kế này là nền tảng kỹ thuật vững chắc để bước vào **Chương 5: Hiện thực hóa và Đánh giá Thực nghiệm Hệ thống**.
