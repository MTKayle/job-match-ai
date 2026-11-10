# BÁO CÁO ĐỒ ÁN TỐT NGHIỆP: HỆ THỐNG TUYỂN DỤNG THÔNG MINH JOBMATCH AI
# CHƯƠNG 2: CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ LIÊN QUAN

---

## 2.3. CÁC NGUYÊN LÝ VÀ MÔ HÌNH LÝ THUYẾT (THEORIES & ARCHITECTURAL MODELS)

### 2.3.2. Cơ sở toán học của Không gian Vector và Độ tương đồng Cosine

#### 2.3.2.1. Mô hình không gian vector (Vector Space Model - VSM)
Mô hình Không gian Vector (VSM) biểu diễn các tài liệu văn bản phi cấu trúc dưới dạng các vector tọa độ trong không gian đa chiều $\mathbb{R}^d$. Khắc phục hạn chế của mô hình VSM truyền thống (dựa trên Bag-of-Words/TF-IDF gây bùng nổ chiều thưa và thiếu liên kết ngữ nghĩa), hệ thống **JobMatch AI** ứng dụng **Mô hình Không gian Vector Ngữ nghĩa Dày đặc (Dense Semantic Vector Space)** với số chiều cố định $d = 768$ thông qua mô hình ngôn ngữ nhúng `text-embedding-004`.

Hàm nhúng phi tuyến tính $f_{\text{embed}}: \mathcal{T} \to \mathbb{R}^{768}$ ánh xạ các đoạn văn bản thành vector thực:
$$\vec{v} = \left[ v_1, v_2, \dots, v_{768} \right]^T \in \mathbb{R}^{768}$$

```mermaid
flowchart LR
    subgraph VSM ["KHÔNG GIAN VECTOR R^768 (Biểu diễn Hình học & Độ tương đồng Cosine)"]
        direction LR

        Origin((Gốc O<br/>[0, 0]))

        subgraph BackendDomain ["Miền Ngữ nghĩa Backend (Trục Y)"]
            V_Skills["<b>v_skills</b><br/>(Java, Spring Boot, PostgreSQL)"]
            U_Req["<b>u_requirements</b><br/>(Backend Engineer, Spring Framework)"]
        end

        subgraph OtherDomain ["Miền Ngữ nghĩa Khác (Trục X)"]
            W_Sales["<b>w_sales</b><br/>(Bán hàng, Tư vấn BĐS)"]
        end

        Origin ==>|"Vector CV (v)"| V_Skills
        Origin ==>|"Vector JD (u)"| U_Req
        Origin -.->|"Vector Khác (w)"| W_Sales

        V_Skills <======>|"Góc θ nhỏ | cos(θ) ≈ 0.85<br/>(Rất tương đồng)"| U_Req
        U_Req < - . - >|"Góc θ ≈ 90° | cos(θ) ≈ 0.04<br/>(Trực giao / Không tương đồng)"| W_Sales
    end

    style Origin fill:#18181b,stroke:#09090b,color:#ffffff,stroke-width:2px
    style V_Skills fill:#0284c7,stroke:#0369a1,color:#ffffff,stroke-width:2px
    style U_Req fill:#0d9488,stroke:#0f766e,color:#ffffff,stroke-width:2px
    style W_Sales fill:#e11d48,stroke:#be123c,color:#ffffff,stroke-width:2px
```

Để tránh hiện tượng pha loãng ngữ nghĩa (Semantic Dilution) khi gộp toàn bộ văn bản dài thành một vector duy nhất, hệ thống phân đoạn tài liệu thành các vector chuyên biệt:
* **Hồ sơ ứng viên (CV):** $\mathcal{V}_{\text{candidate}} = \{ \vec{v}_{\text{skills}}, \vec{v}_{\text{experience}}, \vec{v}_{\text{education}}, \vec{v}_{\text{projects}}, \vec{v}_{\text{summary}}, \vec{v}_{\text{full}} \}$
* **Tin tuyển dụng (JD):** $\mathcal{U}_{\text{job}} = \{ \vec{u}_{\text{requirements}}, \vec{u}_{\text{preferred}}, \vec{u}_{\text{responsibilities}}, \vec{u}_{\text{summary}}, \vec{u}_{\text{title}}, \vec{u}_{\text{full}} \}$

---

#### 2.3.2.2. Độ tương đồng Cosine (Cosine Similarity)
Độ tương đồng Cosine đo lường góc lệch $\theta$ giữa hai vector $\vec{a}, \vec{b} \in \mathbb{R}^d$, phản ánh mức độ trùng khớp về mặt ngữ nghĩa độc lập với độ dài văn bản:

$$S_C(\vec{a}, \vec{b}) = \cos(\theta) = \frac{\vec{a} \cdot \vec{b}}{\|\vec{a}\|_2 \|\vec{b}\|_2} = \frac{\sum_{i=1}^d a_i b_i}{\sqrt{\sum_{i=1}^d a_i^2} \sqrt{\sum_{i=1}^d b_i^2}}$$

* **Tính bất biến theo độ dài (Length Invariance):** Với mọi số thực dương $k > 0$, $S_C(k\vec{a}, \vec{b}) = S_C(\vec{a}, \vec{b})$. Tính chất này đảm bảo ứng viên viết mô tả chi tiết, dài dòng không bị thiên lệch điểm số so với ứng viên viết súc tích nhưng cùng chuyên môn.
* **Tối ưu hóa tìm kiếm:** Khi vector được chuẩn hóa đơn vị ($\|\vec{a}\|_2 = 1$), $S_C(\vec{a}, \vec{b}) = \vec{a} \cdot \vec{b}$. Hệ thống sử dụng khoảng cách Cosine $D_C = 1 - S_C$ và chỉ mục đồ thị **HNSW (Hierarchical Navigable Small World)** trên PostgreSQL/pgvector, giảm độ phức tạp tìm kiếm láng giềng gần nhất (ANN) từ $\mathcal{O}(N \cdot d)$ xuống $\mathcal{O}(\log N)$.

---

#### 2.3.2.3. Mô hình tính điểm phù hợp hỗn hợp (Hybrid Match Score Formulation)
Do độ tương đồng vector thuần túy dễ gây ảo giác ngữ nghĩa trong cùng nhóm ngành (ví dụ: cùng ngành CNTT đều có cosine $0.70 - 0.75$) và không kiểm soát được các ràng buộc cứng (số năm kinh nghiệm, kỹ năng bắt buộc), JobMatch AI xây dựng mô hình tính điểm hỗn hợp kết hợp giữa vector ngữ nghĩa và kiểm tra quy tắc:

```mermaid
flowchart LR
    subgraph Inputs ["DỮ LIỆU ĐẦU VÀO"]
        direction TB
        CV["<b>Hồ sơ Ứng viên (CV)</b><br/>• Vector nhúng 6 phân đoạn<br/>• Metadata kỹ năng & kinh nghiệm"]
        JD["<b>Tin Tuyển dụng (JD)</b><br/>• Vector nhúng 6 phân đoạn<br/>• Ràng buộc kỹ năng & kinh nghiệm"]
    end

    subgraph Engine ["ĐỘNG CƠ FAST MATCH (HYBRID ENGINE)"]
        direction TB
        W_Cosine["<b>1. Trọng số Vector Đa phân đoạn</b><br/>Cosine Similarity từng cặp (w_skills=0.35, w_exp=0.25...)"]
        Penalty["<b>2. Kiểm soát Ràng buộc Cứng</b><br/>Phạt mẫu số khi thiếu kỹ năng cốt lõi / Miễn trừ Intern"]
        RoleRel["<b>3. Hiệu chỉnh Thâm niên Vai trò</b><br/>Role Relevance Factor R_k & Tỷ lệ Y_rel / Y_req"]
        Keyword["<b>4. Khử nhiễu & Đối sánh Từ khóa</b><br/>Unicode NFKD + Tech Aliases (C# -> csharp) + Song ngữ"]

        W_Cosine --> Penalty --> RoleRel --> Keyword
    end

    subgraph Output ["KẾT QUẢ ĐÁNH GIÁ"]
        direction TB
        Score["<b>ĐIỂM PHÙ HỢP HỖN HỢP</b><br/>(Hybrid Match Score: 0.0 - 1.0)"]
        Breakdown["<b>Phân tích Chi tiết (Breakdown)</b><br/>• Matched / Missing Skills<br/>• Experience & Education Status<br/>• Lời giải thích có cấu trúc"]
        Score --> Breakdown
    end

    CV ==> W_Cosine
    JD ==> W_Cosine
    Keyword ==> Score

    style CV fill:#eff6ff,stroke:#3b82f6,color:#1e3a8a,stroke-width:1.5px
    style JD fill:#f0fdf4,stroke:#22c55e,color:#14532d,stroke-width:1.5px
    style Engine fill:#fafafa,stroke:#71717a,color:#18181b,stroke-width:1.5px,stroke-dasharray: 4 4
    style W_Cosine fill:#ffffff,stroke:#3b82f6,color:#1e293b,stroke-width:1.5px
    style Penalty fill:#ffffff,stroke:#eab308,color:#1e293b,stroke-width:1.5px
    style RoleRel fill:#ffffff,stroke:#8b5cf6,color:#1e293b,stroke-width:1.5px
    style Keyword fill:#ffffff,stroke:#06b6d4,color:#1e293b,stroke-width:1.5px
    style Score fill:#18181b,stroke:#09090b,color:#ffffff,stroke-width:2px
    style Breakdown fill:#f8fafc,stroke:#94a3b8,color:#334155,stroke-width:1px
```

1. **Điểm trọng số đa phân đoạn:**
   $$S_{\text{raw}} = \frac{\sum_{(c, j)} w_{c, j} \cdot S_C(\vec{v}_c, \vec{u}_j)}{\sum_{(c, j)} w_{c, j}}$$
   *Bảng trọng số chuẩn hóa:*
   * $(\text{skills}, \text{requirements}): w = 0.35$
   * $(\text{experience}, \text{requirements}): w = 0.25$
   * $(\text{skills}, \text{preferred}): w = 0.10$
   * $(\text{education}, \text{requirements}): w = 0.10$
   * $(\text{projects}, \text{requirements}): w = 0.05$
   * $(\text{summary}, \text{summary}), (\text{experience}, \text{preferred}), (\text{full}, \text{full}): w = 0.05/\text{cặp}$.

2. **Cơ chế phạt mẫu số và phân loại điều kiện:**
   * Kỹ năng cốt lõi (`skills`): Bắt buộc, nếu thiếu thì trọng số $0.35$ vẫn nằm ở mẫu số (tử số bằng 0).
   * Kinh nghiệm và học vấn: Chỉ phạt khi JD bắt buộc ($Y_{\text{req}} > 0$). Với vị trí Intern/Fresher ($Y_{\text{req}} = 0$), các phần này chuyển sang `NOT_REQUIRED_NA` và loại khỏi mẫu số để bảo đảm quyền lợi ứng viên mới.

3. **Hàm hiệu chỉnh thâm niên và tương quan vai trò:**
   $$\widetilde{S}_{\text{exp}} = S_{\text{exp}} \times \left( 0.2 + 0.8 \times \min\left(1.0, \frac{Y_{\text{rel}}}{Y_{\text{req}}}\right) \right)$$
   Trong đó $Y_{\text{rel}} = \sum_k Y_k \cdot \mathcal{R}_k$ là số năm kinh nghiệm thực tế đã nhân hệ số tương quan vai trò $\mathcal{R}_k \in [0, 1]$.

4. **Khử nhiễu thực thể và đối sánh từ khóa:**
   * Chuẩn hóa ký hiệu kỹ thuật: `C#` $\to$ `csharp`, `C++` $\to$ `cpp`, `.NET` $\to$ `dotnet`.
   * Khử dấu tiếng Việt chuẩn Unicode NFKD.
   * Ánh xạ từ điển đồng nghĩa song ngữ (`English` $\leftrightarrow$ `Tiếng Anh`, `Aptis/IELTS/TOEIC`, `Agile/Scrum`).
   * Chỉ cho phép khớp chuỗi con khi độ dài từ khóa $\ge 4$ ký tự để loại trừ lỗi khớp giả.

---

### 2.3.3. Quản lý máy trạng thái hội thoại đa lượt và Kỹ thuật điều khiển chỉ thị

#### 2.3.3.1. Bài toán phi trạng thái của LLM và Quản lý phiên hội thoại
* **Bản chất phi trạng thái:** Các API LLM (như Google Gemini) hoạt động theo giao thức Stateless $y_t = f(x_t)$, không lưu ngữ cảnh giữa các lượt gọi. Phía ứng dụng phải tự quản lý và gửi lại lịch sử tương tác.
* **Thách thức:** Hội thoại dài dẫn đến phình to cửa sổ ngữ cảnh, tăng chi phí và độ trễ tính toán theo hàm bậc hai của cơ chế Attention $\mathcal{O}(L^2)$, đồng thời dễ gây trôi dạt ngữ cảnh (Context Drift).
* **Giải pháp Máy Trạng thái Hữu hạn (FSM):** Phiên phỏng vấn AI (`InterviewSession`) được điều khiển qua máy trạng thái nghiêm ngặt:
  $$\mathcal{S} = \{ \text{INITIALIZING} \to \text{WARM\_UP} \to \text{CORE\_TECHNICAL} \to \text{SCENARIO\_SOLVING} \to \text{BEHAVIORAL} \to \text{COMPLETED} \}$$
* **Cắt tỉa ngữ cảnh (Context Pruning):** Sử dụng cửa sổ trượt giữ lại System Prompt + Tóm tắt lũy tích các đánh giá trước đó (Rolling Assessment Summary) + $K$ lượt đối thoại gần nhất ($K = 3$):
  $$\text{Context}_{t+1} = \text{SystemPrompt} + \text{RollingSummary}_t + \sum_{i=t-2}^t (\text{Question}_i + \text{Answer}_i)$$

---

#### 2.3.3.2. Kỹ thuật điều khiển chỉ thị nâng cao (Advanced Prompt Engineering)
1. **Cấu trúc POCC (Persona - Objective - Context - Constraint):** Chuẩn hóa mọi prompt gồm 4 thành phần: Định vị vai trò chuyên gia, Xác định mục tiêu đánh giá, Cung cấp bối cảnh dữ liệu (CV & JD), và Thiết lập giới hạn bắt buộc (không suy diễn ngoài văn bản).
2. **Chuỗi suy luận (Chain-of-Thought - CoT):** Hướng dẫn mô hình tư duy qua 5 bước trung gian trước khi cho kết quả:
   $$\text{Trích xuất bằng chứng} \longrightarrow \text{Đối chiếu tiêu chuẩn JD} \longrightarrow \text{Xác định Skill Gap} \longrightarrow \text{Thẩm định rủi ro} \longrightarrow \text{Khuyến nghị cuối}$$
3. **Cưỡng chế cấu trúc đầu ra (Constrained Structured Outputs):** Định nghĩa schema bằng Pydantic và truyền trực tiếp vào `response_schema` của Gemini API. Mô hình bị ràng buộc ở mức giải mã token (Token-level Logit Masking), cam kết 100% kết quả trả về đúng định dạng JSON và bảo đảm Type-Safety, ngăn ngừa hoàn toàn lỗi phân tích cú pháp.

---

### 2.3.4. Nguyên lý xác thực không trạng thái và Kiểm soát truy cập dựa trên vai trò (RBAC)

#### 2.3.4.1. Xác thực phân quyền không trạng thái bằng JSON Web Token (JWT)
* **Cấu trúc JWT (RFC 7519):** Gồm 3 phần `Header.Payload.Signature`. Chữ ký được sinh bằng thuật toán HMAC-SHA256:
  $$\text{Signature} = \text{HMAC-SHA256}(\text{Base64Url}(\text{Header}) \mathbin{\Vert} \text{"."} \mathbin{\Vert} \text{Base64Url}(\text{Payload}), \, K_{\text{secret}})$$
* **Nguyên lý không trạng thái:** Máy chủ xác thực danh tính và quyền hạn bằng cách kiểm tra chữ ký mã hóa và hạn dùng của token mà không cần lưu trữ session trong cơ sở dữ liệu/RAM. Điều này cho phép hệ thống mở rộng quy mô theo chiều ngang (Horizontal Scalability) dễ dàng giữa các phiên bản Java Core và Python AI.
* **Cơ chế Token kép (Dual-Token Architecture):**
  * `Access Token` ($15\text{ phút}$): Đi kèm HTTP Header `Authorization: Bearer <token>` để thực thi API. Thời gian sống ngắn hạn chế tối đa rủi ro khi bị lộ.
  * `Refresh Token` ($14\text{ ngày}$): Lưu trong `HTTP-Only, Secure Cookie` chống tấn công XSS. Áp dụng kỹ thuật quay vòng token (Token Rotation) để phát hiện và ngăn chặn hành vi sử dụng lại token trái phép.

---

#### 2.3.4.2. Mô hình phân quyền dựa trên vai trò (Role-Based Access Control - RBAC)
Hệ thống tuân thủ khung lý thuyết RBAC chuẩn (NIST), ánh xạ quan hệ:
$$\text{Users} \xrightarrow{\mathcal{UR}} \text{Roles} \xrightarrow{\mathcal{PR}} \text{Permissions} \longrightarrow \text{Resources}$$

1. **Ma trận vai trò người dùng:**
   * `ROLE_CANDIDATE`: Quản lý CV cá nhân, tìm việc, nộp đơn ứng tuyển, xem kết quả so khớp hồ sơ cá nhân.
   * `ROLE_RECRUITER`: Đăng tuyển, quản lý tin tuyển dụng, xem danh sách ứng viên, thẩm định hồ sơ tuyển dụng thuộc doanh nghiệp của mình.
   * `ROLE_ADMIN`: Toàn quyền quản trị tài khoản, danh mục kỹ năng và cấu hình hệ thống.

2. **Kiểm soát bảo mật 3 tầng (Multi-tier Enforcement):**
   * **Tầng 1 (Lọc biên URL):** `SecurityFilterChain` của Spring Security định tuyến và chặn truy cập theo URL pattern (`/api/v1/candidates/**`, `/api/v1/recruitment/**`).
   * **Tầng 2 (Mức phương thức):** Khai báo tiền kiểm soát `@PreAuthorize("hasRole('...')")` tại tầng Service.
   * **Tầng 3 (Sở hữu dữ liệu - Row-Level Ownership):** Kiểm tra quyền sở hữu thực thể (Ứng viên chỉ xem/sửa CV của chính mình; Nhà tuyển dụng chỉ duyệt đơn nộp thuộc về công ty mình đại diện).
   * **Bảo vệ liên dịch vụ nội bộ:** Giao tiếp nội bộ giữa Java Core và Python AI Service được cô lập phía sau tường lửa và bảo vệ bởi mã khóa chia sẻ `X-Internal-Key`.
