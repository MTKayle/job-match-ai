# JobMatch AI --- Báo cáo trạng thái hệ thống

> **Mục đích:** Tổng hợp hiện trạng phát triển, các nghiệp vụ đã hoàn
> thiện và những hạng mục còn lại để hoàn tất luồng hoạt động xuyên suốt
> của JobMatch AI.

## 1. Tổng quan trạng thái hệ thống

  --------------------------------------------------------------------------
  Tầng / Module    Trạng thái                     Tiến độ Ghi chú
  ---------------- ---------------- --------------------- ------------------
  Hạ tầng (Docker, ✅ Hoàn thành                     100% PostgreSQL 16 +
  DB, Kafka)                                              pgvector, Kafka
                                                          (KRaft), Docker
                                                          Compose

  Java Core ---    ✅ Hoàn thành                     100% JWT rotation
  Auth Module                                             (SHA-256),
                                                          Argon2id, phân
                                                          quyền theo vai trò

  Java Core ---    ✅ Hoàn thành                     100% Hồ sơ ứng viên,
  Candidate Module                                        CRUD thông tin,
                                                          tải lên và lưu trữ
                                                          CV

  Clean Boundary   ✅ Hoàn thành                     100% Java quản lý dữ
  Architecture                                            liệu nghiệp vụ;
                                                          Python giao tiếp
                                                          qua
                                                          `X-Internal-Key`

  Java Core ---    ✅ Hoàn thành                     100% Company, vòng đời
  Recruitment                                             tin tuyển dụng,
  Module                                                  requirements

  Java Core ---    🟡 Gần hoàn                        85% Nộp đơn và state
  Application      thành                                  machine duyệt CV;
  Module                                                  còn chờ tích hợp
                                                          API điểm AI

  Java Core ---    ✅ Hoàn thành                     100% `EventPublisher`
  Kafka Events &                                          phát sự kiện;
  AI Client                                               `RestClient` kết
                                                          nối Python AI

  Python AI ---    🟢 Đang triển                    \~40% HNSW Vector DB,
  Vector DB &      khai                                   Gemini AI
  Providers                                               Provider,
                                                          Embedding Service

  Java Core ---    ⏳ Chưa triển                       0% Chờ hoàn thiện
  Interview &      khai                                   logic AI và tích
  Notification                                            hợp

  Frontend ---     🟡 Khung cơ bản                  \~30% Đã dựng App Router
  Next.js 14                                              và các màn hình
                                                          Auth/Home cơ bản
  --------------------------------------------------------------------------

## 2. Các nghiệp vụ đã hoàn thiện

### 2.1. Xác thực và phân quyền (Authentication & Authorization)

-   Đăng ký tài khoản với các vai trò `CANDIDATE` và `RECRUITER`; không
    cho phép người dùng tự gán vai trò `ADMIN`.
-   Đăng nhập và cấp cặp token:
    -   **Access Token:** thời hạn 15 phút.
    -   **Refresh Token:** thời hạn 14 ngày.
-   Token Rotation: băm Refresh Token bằng SHA-256, hỗ trợ thu hồi token
    khi đăng xuất.
-   Mã hóa mật khẩu bằng Argon2id.
-   Phân quyền truy cập theo vai trò.

### 2.2. Hồ sơ ứng viên và quản lý CV (Candidate Profile & CV Management)

-   CRUD hồ sơ ứng viên, bao gồm:
    -   Thông tin cá nhân.
    -   Kinh nghiệm làm việc.
    -   Học vấn.
    -   Kỹ năng.
    -   Chứng chỉ.
    -   Ngoại ngữ.
-   Hỗ trợ tải CV định dạng PDF.
-   Kiểm tra MIME type, giới hạn dung lượng tối đa 10 MB và phòng chống
    Path Traversal.
-   Lưu file cục bộ theo cơ chế an toàn và quản lý trạng thái kích hoạt
    CV.
-   **Ràng buộc nghiệp vụ:** Không cho phép xóa CV đã được sử dụng để
    nộp đơn ứng tuyển; trả về `409 Conflict`.

### 2.3. Nhà tuyển dụng và tin tuyển dụng (Recruitment & Job Posting)

-   Khởi tạo và quản lý hồ sơ công ty (`Company`) và nhà tuyển dụng
    (`Recruiter`).

-   Quản lý vòng đời tin tuyển dụng:

    `DRAFT → PUBLISHED → CLOSED → ARCHIVED`

-   Kiểm tra quyền sở hữu: nhà tuyển dụng chỉ được chỉnh sửa tin tuyển
    dụng thuộc công ty mình quản lý.

-   Quản lý tiêu chí tuyển dụng (`Job Requirements`), gồm:

    -   Kỹ năng bắt buộc và kỹ năng tùy chọn.
    -   Số năm kinh nghiệm tối thiểu.
    -   Mức độ thành thạo kỹ năng.

### 2.4. Nộp đơn ứng tuyển (Job Application Flow)

-   Ứng viên chỉ được nộp đơn vào tin tuyển dụng ở trạng thái
    `PUBLISHED`.

-   Ngăn ứng viên nộp nhiều đơn cho cùng một công việc; trường hợp trùng
    trả về `409 Conflict`.

-   Quản lý trạng thái ứng tuyển bằng state machine:

    `APPLIED → SCREENING → SHORTLISTED → INTERVIEW → ACCEPTED / REJECTED`

-   Ghi nhật ký thay đổi trạng thái vào `application_status_histories`
    trong cùng transaction.

### 2.5. Kiến trúc hướng sự kiện (Kafka Event-Driven Backbone)

Java backend đã cấu hình Kafka Producer với các thiết lập:

-   Idempotent Producer.
-   `acks=all`.
-   Cơ chế graceful fallback: khi Kafka chưa được bật trong môi trường
    phát triển, hệ thống ghi warning log và tiếp tục xử lý để không làm
    gián đoạn trải nghiệm người dùng.

Các sự kiện nghiệp vụ hiện được phát gồm:

-   `CvUploadedEvent` --- khi ứng viên tải CV lên.
-   `CandidateProfileUpdatedEvent` --- khi hồ sơ hoặc kỹ năng ứng viên
    thay đổi.
-   `JobPublishedEvent` --- khi tin tuyển dụng được đăng.
-   `JobUpdatedEvent` --- khi tin tuyển dụng được cập nhật.
-   `ApplicationCreatedEvent` --- khi có đơn ứng tuyển mới.
-   `ApplicationStatusChangedEvent` --- khi trạng thái đơn ứng tuyển
    thay đổi.

## 3. Tình trạng tầng AI --- Phase 8

### 3.1. P2-1 --- Vector Database và HNSW Indexes

**Trạng thái:** Đã hoàn thành.

-   Alembic migration `0004_embeddings.py` tạo ba bảng vector:
    -   `candidate_embeddings`
    -   `job_embeddings`
    -   `recommendation_results`
-   Cấu hình HNSW sử dụng Cosine Distance (`vector_cosine_ops`) với:
    -   `m = 16`
    -   `ef_construction = 64`
-   Cách ly Alembic khỏi các bảng do Flyway (Java Core) quản lý, tránh
    xung đột migration.

### 3.2. P3-1 --- Gemini AI Provider

**Trạng thái:** Đã hoàn thành.

-   Tích hợp SDK chính thức `google-genai`.
-   Sử dụng `gemini-2.5-flash` để sinh văn bản và trích xuất JSON có cấu
    trúc theo schema Pydantic.
-   Sử dụng `text-embedding-004` để tạo embedding 768 chiều.
-   Có chế độ Mock fallback khi chưa cấu hình API key.

### 3.3. P3-3 --- Embedding Service

**Trạng thái:** Đã hoàn thành.

-   Chia CV và JD thành các section, ví dụ:
    -   Summary
    -   Skills
    -   Experience
    -   Education
    -   Projects
    -   Requirements
-   Tạo vector song song bằng `asyncio.gather`.
-   Lưu trữ theo cơ chế idempotent upsert, cho phép xử lý lại CV/JD mà
    không tạo dữ liệu trùng lặp.
-   **Kiểm thử:** 27/27 unit tests đã vượt qua.

## 4. Các hạng mục còn lại

### 4.1. Phase 8 --- Hoàn thiện bộ máy AI Matching

  -----------------------------------------------------------------------------
  Mã công việc            Hạng mục                     Mục tiêu
  ----------------------- ---------------------------- ------------------------
  P3-2                    `cv_extractor.py`            Đọc văn bản từ file PDF
                                                       CV và dùng Gemini phân
                                                       tích thành JSON có cấu
                                                       trúc

  P3-4                    `jd_extractor.py`            Dùng Gemini phân tích
                                                       nội dung JD thô thành
                                                       JSON có cấu trúc

  P3-5                    `match_calculator.py`        Xây dựng Fast Match bằng
                                                       cosine similarity trên
                                                       pgvector (mục tiêu dưới
                                                       100 ms) và Deep Match
                                                       dùng Gemini phân tích
                                                       điểm mạnh, điểm yếu

  P3-6                    `explanation_generator.py`   Sinh giải thích về mức
                                                       độ phù hợp và đề xuất
                                                       cách thu hẹp skill gap

  P1-1                    Internal Matching API        Mở các endpoint
                                                       `/internal/matching/*`
                                                       để Java Core gọi sang
                                                       Python AI
  -----------------------------------------------------------------------------

### 4.2. P4-1 đến P4-3 --- Kafka Consumer phía Python

-   Xây dựng Kafka Consumer trong Python AI Service.
-   Tiếp nhận và xử lý sự kiện do Java Core phát ra.
-   Tự động kích hoạt quá trình trích xuất và xử lý CV/JD khi nhận sự
    kiện tương ứng.
-   Đảm bảo xử lý lỗi và khả năng retry phù hợp để tránh làm mất hoặc xử
    lý sai sự kiện.

### 4.3. Phase 6 --- Phỏng vấn thử và thông báo

-   Xây dựng module Mock Interview trong Java Core.
-   Tích hợp với logic AI sau khi các API và nghiệp vụ AI cần thiết đã
    ổn định.
-   Triển khai module Notification và các luồng thông báo liên quan.

### 4.4. Phase 9 --- Hoàn thiện Frontend

-   Phát triển các màn hình nghiệp vụ trên Next.js 14.
-   Kết nối frontend với các API Java Core đã sẵn sàng.
-   Hoàn thiện luồng ứng viên, nhà tuyển dụng, ứng tuyển, matching và
    phỏng vấn thử.
-   Xử lý trạng thái tải dữ liệu, lỗi API, xác thực và phân quyền trên
    giao diện.

## 5. Luồng End-to-End mục tiêu

Luồng tổng thể cần hoàn thiện để kết nối các module:

1.  Ứng viên tải CV lên Java Core.
2.  Java Core lưu CV, phát `CvUploadedEvent` qua Kafka.
3.  Python AI Consumer nhận sự kiện và kích hoạt trích xuất nội dung CV.
4.  AI Service phân tích CV, tạo embedding và lưu vector vào
    PostgreSQL/pgvector.
5.  Nhà tuyển dụng đăng hoặc cập nhật JD; Java Core phát sự kiện tương
    ứng.
6.  Python AI xử lý JD và tạo embedding.
7.  Khi cần đánh giá độ phù hợp, Java Core gọi Internal Matching API của
    Python.
8.  AI Service thực hiện Fast Match, Deep Match và tạo giải thích về
    điểm phù hợp/skill gap.
9.  Java Core sử dụng kết quả AI trong luồng ứng tuyển và hỗ trợ quyết
    định tuyển dụng.
10. Frontend hiển thị kết quả matching và các chức năng liên quan cho
    đúng vai trò người dùng.
11. Các luồng phỏng vấn thử và thông báo được tích hợp sau khi module
    tương ứng hoàn thiện.

## 6. Tóm tắt hiện trạng

**Nền tảng nghiệp vụ Java Core và hạ tầng cơ bản đã được xây dựng**, gồm
xác thực, hồ sơ ứng viên, tuyển dụng, ứng tuyển, Kafka Producer và ranh
giới giao tiếp Java--Python. Ở tầng AI, Vector Database, Gemini Provider
và Embedding Service đã hoàn thành, với 27/27 unit tests đạt.

Các ưu tiên tiếp theo là hoàn thiện trích xuất CV/JD, thuật toán
matching và giải thích kết quả; mở Internal Matching API; xây dựng Kafka
Consumer phía Python; sau đó tích hợp phỏng vấn thử, thông báo và hoàn
thiện frontend để kiểm chứng toàn bộ luồng End-to-End.

> **Lưu ý:** Các tỷ lệ tiến độ và trạng thái trong tài liệu phản ánh
> thông tin được cung cấp tại thời điểm lập báo cáo. Mục tiêu hiệu năng
> Fast Match dưới 100 ms là mục tiêu thiết kế, cần được xác minh bằng
> benchmark trong môi trường phù hợp.
