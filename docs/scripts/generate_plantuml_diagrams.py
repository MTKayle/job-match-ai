import urllib.request
import os
import sys

sys.stdout.reconfigure(encoding='utf-8')

DIAGRAMS = {
    "hinh_3_1": """@startuml
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam roundcorner 10
skinparam actor {
    BackgroundColor #F3E5F5
    BorderColor #7B1FA2
}
skinparam component {
    BackgroundColor #E8F5E9
    BorderColor #2E7D32
}
skinparam rectangle {
    BackgroundColor #E3F2FD
    BorderColor #1565C0
}

actor "«Candidate»\\n<b>Ứng viên tìm việc</b>\\n(Khách hàng B2C)" as Candidate
actor "«Recruiter»\\n<b>Nhà tuyển dụng</b>\\n(Khách hàng B2B)" as Recruiter
actor "«Admin»\\n<b>Quản trị viên</b>\\n(Vận hành hệ thống)" as Admin

rectangle "HỆ THỐNG JOBMATCH AI" as System {
    component "Phân hệ Ứng viên\\n(Candidate Portal)" as CP
    component "Phân hệ Tuyển dụng\\n(Recruiter Portal)" as RP
    component "Phân hệ Quản trị\\n(Admin Portal)" as AP
    component "Động cơ Xử lý Nghiệp vụ lõi\\n(Spring Boot & PostgreSQL)" as Core
    
    CP --> Core
    RP --> Core
    AP --> Core
}

rectangle "Tác nhân Hệ thống Trí tuệ Nhân tạo" as AISysBlock {
    actor "«System Agent»\\n<b>Dịch vụ AI & LLM</b>\\n(Python FastAPI & Gemini)" as AISys
}

Candidate --> CP : 1. Quản lý Multi-CV PDF\\n2. Đo lường Match Score & Lỗ hổng kỹ năng\\n3. Luyện Mock Interview thích ứng\\n4. Theo dõi vòng đời đơn nộp
Recruiter --> RP : 1. Đăng tin & Quản lý phiên bản JD\\n2. Lọc & Xếp hạng ứng viên tự động\\n3. Xem báo cáo AI Bar Raiser Vetting\\n4. Quản lý quy trình phỏng vấn
Admin --> AP : 1. Quản trị tài khoản & RBAC\\n2. Kiểm duyệt nội dung tin tuyển dụng\\n3. Giám sát hạ tầng & Kafka Lag\\n4. Cấu hình hạn ngạch Token / Rate Limit

Core <--> AISys : Xử lý bóc tách CV/JD (JSON)\\nVector nhúng đa tầng (768 chiều)\\nThẩm định chuyên sâu & Phỏng vấn ảo
@enduml""",

    "hinh_3_2": """@startuml
left to right direction
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam packageStyle rectangle
skinparam actorStyle awesome

skinparam actor {
    BackgroundColor #F3E5F5
    BorderColor #7B1FA2
}
skinparam usecase {
    BackgroundColor #E8F5E9
    BorderColor #2E7D32
    ArrowColor #1565C0
}

actor "Ứng viên\\n(Candidate)" as Candidate
actor "Nhà tuyển dụng\\n(Recruiter)" as Recruiter
actor "Quản trị viên\\n(Admin)" as Admin
actor "Hệ thống AI\\n(AI Agent)" as AIAgent <<System>>

rectangle "HỆ THỐNG JOBMATCH AI" {
    usecase "UC01: Đăng ký & Đăng nhập" as UC01
    
    package "Phân hệ Ứng viên" {
        usecase "UC02: Quản lý Multi-CV PDF" as UC02
        usecase "UC03: Tự động bóc tách CV" as UC03
        usecase "UC04: Xem Match Score & Skill Gap" as UC04
        usecase "UC05: Nộp đơn ứng tuyển" as UC05
        usecase "UC06: Khóa CV theo trạng thái" as UC06
        usecase "UC07: Phỏng vấn thử thích ứng" as UC07
    }

    package "Phân hệ Nhà tuyển dụng" {
        usecase "UC08: Đăng & Quản lý tin JD" as UC08
        usecase "UC09: Bóc tách tiêu chí JD" as UC09
        usecase "UC10: Sàng lọc & Xếp hạng ứng viên" as UC10
        usecase "UC11: AI Bar Raiser Vetting" as UC11
        usecase "UC12: Chuyển trạng thái đơn nộp" as UC12
    }

    package "Phân hệ Quản trị" {
        usecase "UC13: Quản lý người dùng & RBAC" as UC13
        usecase "UC14: Kiểm duyệt tin tuyển dụng" as UC14
        usecase "UC15: Giám sát Pipeline & Quota" as UC15
    }
}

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

UC02 ..> UC03 : <<include>>
UC08 ..> UC09 : <<include>>
UC05 ..> UC06 : <<include>>
UC12 ..> UC06 : <<triggers>>

AIAgent --> UC03
AIAgent --> UC09
AIAgent --> UC10
AIAgent --> UC11
AIAgent --> UC07
@enduml""",

    "hinh_3_3": """@startuml
left to right direction
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam actorStyle awesome

skinparam actor {
    BackgroundColor #F3E5F5
    BorderColor #7B1FA2
}
skinparam usecase {
    BackgroundColor #E1F5FE
    BorderColor #0288D1
    ArrowColor #0D47A1
}

actor "Ứng viên\\n(Candidate)" as Candidate

rectangle "Phân hệ Ứng viên (Candidate Portal)" {
    usecase "UCC01: Tải lên CV định dạng PDF" as UCC01
    usecase "UCC02: Nhận diện chống trùng lặp (Deduplication)" as UCC02
    usecase "UCC03: Quản lý danh mục Multi-CV" as UCC03
    usecase "UCC04: Tìm kiếm & Lọc việc làm phù hợp" as UCC04
    usecase "UCC05: Xem điểm Fast Match Cosine" as UCC05
    usecase "UCC06: Xem tư vấn Career Coach & Lỗ hổng kỹ năng" as UCC06
    usecase "UCC07: Nộp đơn vào vị trí tuyển dụng" as UCC07
    usecase "UCC08: Cập nhật đổi file CV khi chưa bị khóa" as UCC08
    usecase "UCC09: Theo dõi vòng đời đơn nộp thời gian thực" as UCC09
    usecase "UCC10: Tham gia phỏng vấn thử thích ứng (Mock Interview)" as UCC10
    usecase "UCC11: Nhận phản hồi đánh giá & Báo cáo năng lực" as UCC11
}

Candidate --> UCC01
Candidate --> UCC03
Candidate --> UCC04
Candidate --> UCC05
Candidate --> UCC06
Candidate --> UCC07
Candidate --> UCC08
Candidate --> UCC09
Candidate --> UCC10

UCC01 ..> UCC02 : <<include>>
UCC10 ..> UCC11 : <<include>>
@enduml""",

    "hinh_3_4": """@startuml
left to right direction
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam actorStyle awesome

skinparam actor {
    BackgroundColor #F3E5F5
    BorderColor #7B1FA2
}
skinparam usecase {
    BackgroundColor #FFF3E0
    BorderColor #F57C00
    ArrowColor #E65100
}

actor "Nhà tuyển dụng\\n(Recruiter)" as Recruiter

rectangle "Phân hệ Nhà tuyển dụng (Recruiter Portal)" {
    usecase "UCR01: Cập nhật thông tin thương hiệu công ty" as UCR01
    usecase "UCR02: Soạn thảo & Đăng tin tuyển dụng (JD)" as UCR02
    usecase "UCR03: Quản lý phiên bản tin tuyển dụng (Job Versioning)" as UCR03
    usecase "UCR04: Đóng / Mở cổng tiếp nhận hồ sơ" as UCR04
    usecase "UCR05: Xem danh sách ứng viên xếp hạng tự động" as UCR05
    usecase "UCR06: Lọc hồ sơ ứng viên theo điểm số & kỹ năng" as UCR06
    usecase "UCR07: Yêu cầu AI Bar Raiser Vetting" as UCR07
    usecase "UCR08: Xem phân tích cờ đỏ (Red Flags) & Câu hỏi phỏng vấn mật" as UCR08
    usecase "UCR09: Chuyển trạng thái quy trình tuyển dụng (Screening, Interview...)" as UCR09
    usecase "UCR10: Ghi chú đánh giá nội bộ của hội đồng tuyển dụng" as UCR10
}

Recruiter --> UCR01
Recruiter --> UCR02
Recruiter --> UCR04
Recruiter --> UCR05
Recruiter --> UCR06
Recruiter --> UCR07
Recruiter --> UCR09
Recruiter --> UCR10

UCR02 ..> UCR03 : <<extend>>
UCR07 ..> UCR08 : <<include>>
@enduml""",

    "hinh_3_5": """@startuml
left to right direction
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam actorStyle awesome

skinparam actor {
    BackgroundColor #F3E5F5
    BorderColor #7B1FA2
}
skinparam usecase {
    BackgroundColor #FCE4EC
    BorderColor #C2185B
    ArrowColor #880E4F
}

actor "Quản trị viên\\n(Admin)" as Admin

rectangle "Phân hệ Quản trị Hệ thống (Admin Portal)" {
    usecase "UCA01: Quản lý danh sách người dùng toàn hệ thống" as UCA01
    usecase "UCA02: Khóa / Kích hoạt tài khoản theo chính sách" as UCA02
    usecase "UCA03: Kiểm duyệt nội dung tin tuyển dụng công khai" as UCA03
    usecase "UCA04: Gỡ bỏ tin tuyển dụng vi phạm chính sách" as UCA04
    usecase "UCA05: Giám sát trạng thái hoạt động của cụm dịch vụ" as UCA05
    usecase "UCA06: Theo dõi độ trễ tiêu thụ sự kiện (Kafka Consumer Lag)" as UCA06
    usecase "UCA07: Thiết lập hạn ngạch Token LLM & Giới hạn Rate Limit" as UCA07
    usecase "UCA08: Tra cứu nhật ký kiểm toán hệ thống (Audit Logs)" as UCA08
}

Admin --> UCA01
Admin --> UCA02
Admin --> UCA03
Admin --> UCA04
Admin --> UCA05
Admin --> UCA06
Admin --> UCA07
Admin --> UCA08
@enduml""",

    "hinh_3_6": """@startuml
autonumber
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam roundcorner 5

skinparam sequence {
    ArrowColor #1565C0
    ActorBorderColor #7B1FA2
    LifeLineBorderColor #42A5F5
    ParticipantBorderColor #1565C0
    ParticipantBackgroundColor #E3F2FD
}

actor "Ứng viên" as Candidate
participant "Frontend\\n(Next.js 14)" as FE
participant "Core Service\\n(Spring Boot)" as Core
database "PostgreSQL\\n(pgvector)" as DB
queue "Apache Kafka\\n(jobmatch.cv-events)" as Kafka
participant "AI Service\\n(FastAPI)" as AI
participant "Google Gemini\\n(LLM & Embeddings)" as Gemini

Candidate -> FE: Chọn file CV.pdf và bấm Tải lên
FE -> Core: POST /api/v1/cvs/upload (MultipartFile)
activate Core

Note over Core: Kiểm tra Magic Bytes %PDF-\\nTính SHA-256(file_bytes)

alt Hash trùng lặp với file cũ (Deduplication Hit)
    Core -> DB: SELECT dữ liệu CV cũ theo SHA-256
    DB --> Core: Trả về kết quả bóc tách JSON có sẵn
    Core --> FE: Trả về kết quả hoàn tất (< 2ms, 0 Token)
    FE --> Candidate: Hiển thị ngay thông tin hồ sơ
else Hash mới (Tệp tải lên mới hoàn toàn)
    Core -> Core: Đổi tên UUIDv4.pdf và lưu trữ an toàn
    Core -> DB: INSERT cvs (status = 'UPLOADED')
    Core -> Kafka: Phát sự kiện CV_UPLOADED (cv_id, file_path)
    Core --> FE: HTTP 202 Accepted (cv_id, status = 'UPLOADED')
    deactivate Core
    FE --> Candidate: Hiển thị thông báo "Đang bóc tách dữ liệu AI..."
    
    activate AI
    Kafka -> AI: Tiêu thụ sự kiện CV_UPLOADED
    AI -> DB: Cập nhật status = 'PARSING'
    AI -> AI: pypdf trích xuất văn bản thô
    
    AI -> Gemini: Prompt trích xuất Schema JSON (Structured Outputs)
    Gemini --> AI: Trả về JSON Kỹ năng, Kinh nghiệm, Học vấn
    
    AI -> Gemini: Gọi text-embedding-004 (Vector hóa 768 chiều)
    Gemini --> AI: Trả về ma trận vector nhúng đa tầng
    
    AI -> DB: UPDATE cvs (status = 'PARSED') & INSERT cv_embeddings
    AI -> Kafka: Phát sự kiện CV_PARSED
    deactivate AI
    
    Kafka -> Core: Nhận thông báo hoàn tất bóc tách
    Core --> FE: WebSocket / Polling gửi tín hiệu hoàn thành
    FE --> Candidate: Tự động làm mới, hiển thị CV đã bóc tách đầy đủ
end
@enduml""",

    "hinh_3_7": """@startuml
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam activity {
    BackgroundColor #E3F2FD
    BorderColor #1565C0
    DiamondBackgroundColor #FFF9C4
    DiamondBorderColor #FBC02D
    ArrowColor #0D47A1
}

start
:Tiếp nhận yêu cầu So khớp (CV_ID, JOB_ID);

if (Kiểm tra mã băm trong bộ đệm?) then (Đã có sẵn)
    :Tái sử dụng kết quả Vector & Điểm cũ (< 2ms);
else (Chưa có)
    :<b>Tầng 1 (Fast Match):</b>\\nTruy vấn vector phân đoạn từ PostgreSQL;
    :Tính Cosine Similarity trên chỉ mục HNSW:
    Score = 0.5*Skill + 0.3*Exp + 0.2*Edu;
    :Sinh điểm Fast Match (0-100%)\\nphục vụ xếp hạng tức thì;
endif

if (Đối tượng yêu cầu phân tích Tầng 2?) then (Ứng viên B2C)
    :Áp dụng <b>Fast Hint Token Pruning</b>:
    Chỉ lấy độ lệch điểm và danh sách Missing Skills;
    :Gửi prompt tới Gemini với vai trò <b>Career Coach</b>;
    :Lưu kết quả phân tích vào bảng <b>candidate_job_insights</b>;
    :Hiển thị điểm số, Skill Gap và hướng dẫn cải thiện CV;
else (Nhà tuyển dụng B2B)
    :Áp dụng <b>Fast Hint Token Pruning</b>:
    Chỉ lấy điểm nghi vấn kinh nghiệm và dự án;
    :Gửi prompt tới Gemini với vai trò <b>Bar Raiser Vetting</b>;
    :Lưu kết quả thẩm định vào bảng <b>recruiter_application_screenings</b>;
    :Hiển thị phân tích cờ đỏ (Red Flags) & bộ câu hỏi phỏng vấn mật;
endif

stop
@enduml""",

    "hinh_3_8": """@startuml
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam activity {
    BackgroundColor #E8F5E9
    BorderColor #2E7D32
    DiamondBackgroundColor #FFF9C4
    DiamondBorderColor #FBC02D
    ArrowColor #1B5E20
}

start
:Ứng viên chọn việc làm mục tiêu;

if (Kiểm tra đã nộp đơn trước đó?) then (Đã từng nộp)
    :Từ chối: Thông báo ứng viên đã nộp đơn vào vị trí này;
    stop
else (Chưa nộp)
    :Ứng viên chọn bản CV phù hợp trong danh mục Multi-CV;
    :Bấm "Xác nhận nộp hồ sơ";
    :Tạo bản ghi đơn nộp: status = 'APPLIED', <b>is_locked = false</b>;
    :Chụp nhanh Snapshot Fast Match lưu vào application_matches;
    :Bắn sự kiện Kafka thông báo cho Nhà tuyển dụng;
endif

fork
    repeat
        :Ứng viên yêu cầu đổi file CV đã nộp;
        if (Đơn nộp đã bị khóa? (is_locked == true)) then (Đúng - Đã khóa)
            :Ném ngoại lệ <b>ApplicationLockedException</b>\\n(HTTP 409 Conflict: Hồ sơ đã được xét duyệt, không thể sửa);
            detach
        else (Sai - Chưa khóa)
            :Chấp nhận đổi CV mới;
            :Đánh dấu tính toán lại Snapshot điểm;
        endif
    repeat while (Ứng viên muốn sửa tiếp?)
fork again
    :Nhà tuyển dụng mở xem hồ sơ ứng viên;
    :Nhà tuyển dụng chuyển trạng thái đơn sang <b>SCREENING</b>;
    :Hệ thống tự động kích hoạt: <b>is_locked = true</b>;
    :Ghi nhật ký lịch sử vào ApplicationStatusHistory;
    :Tiếp tục điều phối: SHORTLISTED -> INTERVIEW -> ACCEPTED / REJECTED;
end fork

stop
@enduml""",

    "hinh_3_9": """@startuml
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam state {
    BackgroundColor #FFF3E0
    BorderColor #F57C00
    ArrowColor #E65100
}

[*] --> DRAFT : Nhà tuyển dụng tạo tin mới

DRAFT --> PUBLISHED : Bấm "Xuất bản tin"\\n[Kích hoạt AI Vectorize JD lưu vào pgvector]
DRAFT --> ARCHIVED : Xóa tin nháp

PUBLISHED --> CLOSED : Tạm dừng nhận hồ sơ (Đóng cổng ứng tuyển)
CLOSED --> PUBLISHED : Mở lại tin tuyển dụng

PUBLISHED --> PUBLISHED : Chỉnh sửa yêu cầu kỹ năng cốt lõi\\n[Hệ thống tự động tăng jobs.version]

PUBLISHED --> ARCHIVED : Kết thúc chiến dịch tuyển dụng
CLOSED --> ARCHIVED : Lưu trữ dữ liệu lịch sử

ARCHIVED --> [*]
@enduml""",

    "hinh_3_10": """@startuml
skinparam dpi 200
skinparam defaultFontName Arial
skinparam shadowing false
skinparam state {
    BackgroundColor #E1F5FE
    BorderColor #0288D1
    ArrowColor #0D47A1
}

[*] --> APPLIED : Ứng viên nộp hồ sơ (is_locked = false)

state APPLIED {
    note "<b>VÙNG MỞ (UNLOCKED ZONE):</b>\\nỨng viên có quyền cập nhật đổi file CV." as N1
}

APPLIED --> SCREENING : Nhà tuyển dụng mở xét duyệt hồ sơ
APPLIED --> SHORTLISTED : Đặc cách hồ sơ xuất sắc
APPLIED --> REJECTED : Loại hồ sơ không phù hợp

state "<b>VÙNG KHÓA BẤT BIẾN (LOCKED ZONE: is_locked = true)</b>" as LockedState {
    SCREENING --> SHORTLISTED : Đạt tiêu chuẩn sàng lọc
    SCREENING --> REJECTED : Không đạt yêu cầu
    
    SHORTLISTED --> INTERVIEW : Mời phỏng vấn chính thức
    SHORTLISTED --> REJECTED : Hủy hồ sơ
    
    INTERVIEW --> ACCEPTED : Trúng tuyển (Offer tuyển dụng)
    INTERVIEW --> REJECTED : Không vượt qua phỏng vấn
}

note right of LockedState
    Mọi thao tác sửa/đổi CV từ Ứng viên
    đều bị ném ngoại lệ HTTP 409 Conflict:
    <b>ApplicationLockedException</b>
end note

ACCEPTED --> [*]
REJECTED --> [*]
@enduml"""
}

def render_diagrams():
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'Content-Type': 'text/plain; charset=utf-8'
    }
    script_dir = os.path.dirname(os.path.abspath(__file__))
    docs_dir = os.path.dirname(script_dir)
    diagrams_dir = os.path.join(docs_dir, "diagrams")
    os.makedirs(diagrams_dir, exist_ok=True)

    for name, puml in DIAGRAMS.items():
        out_png = os.path.join(diagrams_dir, f"{name}.png")
        print(f"Rendering {name}...")
        req = urllib.request.Request(
            'https://kroki.io/plantuml/png',
            data=puml.encode('utf-8'),
            headers=headers
        )
        try:
            with urllib.request.urlopen(req) as resp:
                data = resp.read()
                with open(out_png, 'wb') as f:
                    f.write(data)
                print(f"  -> Saved {out_png} ({len(data)} bytes)")
        except Exception as e:
            print(f"  -> Error rendering {name}: {e}")

if __name__ == '__main__':
    render_diagrams()
