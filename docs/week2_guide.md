# HƯỚNG DẪN TUẦN 2 – JobMatch AI
## Nghiên cứu công nghệ & Thiết kế kiến trúc

**Thời gian:** 15/08/2026 – 21/08/2026  
**Ngày tài liệu:** 20/08/2026

---

## Tổng quan mục tiêu tuần 2

> [!IMPORTANT]
> Tuần 2 là tuần **nghiên cứu và thiết kế** — KHÔNG code, KHÔNG setup project. Kết quả tuần này là các tài liệu thiết kế phục vụ cho toàn bộ dự án.

Mục tiêu cụ thể:
- [ ] Nghiên cứu các hệ thống tuyển dụng (ATS) hiện có
- [ ] Nghiên cứu Google Gemini API (tính năng, giới hạn, pricing)
- [ ] Nghiên cứu Vector Embedding và Semantic Matching
- [ ] Nghiên cứu pgvector và cách tích hợp với PostgreSQL
- [ ] Lựa chọn và ra quyết định về technology stack
- [ ] Thiết kế kiến trúc tổng thể hệ thống
- [ ] Thiết kế AI Pipeline
- [ ] Viết tài liệu Technology Research

---

## Phần 1: Nghiên cứu hệ thống ATS hiện có

### 1.1 Mục đích nghiên cứu

Nghiên cứu ATS (Applicant Tracking System) hiện có giúp nhóm:
- Hiểu rõ các tính năng tiêu chuẩn trong ngành tuyển dụng.
- Xác định điểm khác biệt của JobMatch AI so với các sản phẩm hiện tại.
- Học cách tổ chức luồng dữ liệu trong hệ thống tuyển dụng.

### 1.2 Các hệ thống cần tham khảo

| Hệ thống | Loại | Điểm cần nghiên cứu |
|---|---|---|
| **LinkedIn** | Job Board + Matching | Cách gợi ý Job, Skills matching |
| **Greenhouse** | ATS | Luồng tuyển dụng, Application lifecycle |
| **Workday Recruiting** | Enterprise ATS | Candidate ranking, pipeline stages |
| **Indeed** | Job Board | Resume parsing, keyword matching |
| **HireVue** | AI Interview | Video interview, AI evaluation |
| **Pymetrics** | AI Assessment | Bias-free assessment, AI screening |
| **TopCV** | CV Platform (VN) | CV management, Job matching |
| **Topcv.vn, Vietnamworks** | Job Board (VN) | Local market reference |

### 1.3 Bảng so sánh cần xây dựng

Nhóm cần tạo bảng so sánh theo các tiêu chí:

| Tiêu chí | LinkedIn | Indeed | HireVue | JobMatch AI (đề xuất) |
|---|---|---|---|---|
| CV Matching | Keyword-based | Keyword-based | AI-based | **Semantic Matching** |
| Explanation | ❌ | ❌ | Hạn chế | **✅ Chi tiết** |
| Skill Gap | ❌ | ❌ | ❌ | **✅** |
| Mock Interview | ❌ | ❌ | ✅ (Video) | **✅ Adaptive Chat** |
| Personalization | Thấp | Thấp | Trung bình | **Cao** |
| Open Source | ❌ | ❌ | ❌ | ✅ (Academic) |

---

## Phần 2: Nghiên cứu Google Gemini API

### 2.1 Các tính năng cần nghiên cứu

#### A. Gemini cho Text Generation

**Mục đích trong JobMatch AI:**
- Phân tích CV và JD → sinh JSON có cấu trúc.
- Sinh Explanation cho kết quả Matching.
- Phân tích Skill Gap.
- Sinh câu hỏi phỏng vấn.
- Đánh giá câu trả lời phỏng vấn.

**Nội dung cần nghiên cứu:**
```
1. Structured Output (JSON mode)
   - Cách dùng response_schema để enforce JSON output
   - Tránh LLM tự ý thêm text ngoài JSON
   
2. System Instruction
   - Cách set system prompt cho từng use case
   - Giữ nhất quán giữa các lần gọi
   
3. Multi-turn Chat
   - Dùng cho Mock Interview session
   - Quản lý chat history
   
4. Token limit và context window
   - Gemini 1.5 Flash: 1M token context
   - Tính toán chi phí cho CV (trung bình ~2000 tokens)
```

**Tài liệu tham khảo:**
- https://ai.google.dev/gemini-api/docs
- https://ai.google.dev/gemini-api/docs/structured-output

#### B. Gemini Embedding

**Mục đích trong JobMatch AI:**
- Chuyển Skills, Experience, Education thành vector.
- Phục vụ Semantic Matching và Job Recommendation.

**Nội dung cần nghiên cứu:**
```
1. text-embedding-004 model
   - Output dimension: 768
   - Input: text string
   - Task types: SEMANTIC_SIMILARITY, RETRIEVAL_QUERY, RETRIEVAL_DOCUMENT
   
2. Batch Embedding
   - Tối ưu chi phí khi embed nhiều CV/JD
   
3. Task Type Selection
   - Dùng RETRIEVAL_DOCUMENT khi embed CV/JD để lưu trữ
   - Dùng RETRIEVAL_QUERY khi embed query tìm kiếm
```

**Tài liệu tham khảo:**
- https://ai.google.dev/gemini-api/docs/embeddings

#### C. Gemini API Pricing và Rate Limits

**Cần xác định:**

| Model | Free Tier | Paid Tier | Rate Limit |
|---|---|---|---|
| gemini-1.5-flash | 15 RPM, 1M TPM | $0.075/1M input tokens | 1500 RPD (free) |
| gemini-1.5-pro | 2 RPM, 32K TPM | $3.5/1M input tokens | 50 RPD (free) |
| text-embedding-004 | 1500 RPM | Free hiện tại | - |

> [!TIP]
> Dùng **gemini-1.5-flash** làm model chính để tối ưu chi phí. Chỉ dùng gemini-1.5-pro cho các task cần độ chính xác cao như Explanation phức tạp.

---

## Phần 3: Nghiên cứu Semantic Matching và Vector Embedding

### 3.1 Kiến thức nền cần nắm

#### A. Word Embedding vs Sentence Embedding

```
Word Embedding (Word2Vec, GloVe):
  - Mỗi từ → 1 vector
  - "Python" → [0.2, 0.8, ...]
  - Vấn đề: không hiểu ngữ cảnh

Sentence/Document Embedding (BERT, text-embedding-004):
  - Cả đoạn văn → 1 vector
  - "5 years of Python development" → [0.1, 0.3, ...]
  - Hiểu ngữ cảnh, đồng nghĩa
```

#### B. Cosine Similarity

Công thức:
$$\text{similarity}(A, B) = \frac{A \cdot B}{|A| \times |B|}$$

```python
# Ví dụ đơn giản
import numpy as np

def cosine_similarity(vec_a, vec_b):
    dot = np.dot(vec_a, vec_b)
    norm_a = np.linalg.norm(vec_a)
    norm_b = np.linalg.norm(vec_b)
    return dot / (norm_a * norm_b)

# Score từ 0 đến 1
# 0.9-1.0: rất tương đồng
# 0.7-0.9: khá tương đồng
# < 0.5: ít liên quan
```

#### C. Semantic Matching trong JobMatch AI

**Chiến lược matching theo tiêu chí:**

```
CV Skills: ["Python", "Machine Learning", "TensorFlow", "Data Analysis"]
JD Skills: ["Python programming", "ML frameworks", "Deep Learning", "Data Science"]

→ Embedding từng skill
→ Tính cosine similarity pairwise
→ Hungarian algorithm hoặc greedy matching để ghép cặp tốt nhất
→ Skill Match Score = (số skill được matched) / (tổng skill JD yêu cầu)
```

**Chiến lược cho từng tiêu chí:**

| Tiêu chí | Cách Embed | Cách Match |
|---|---|---|
| Skills | Embed từng skill riêng lẻ | Pairwise cosine + threshold |
| Experience | Embed "X years in Y domain" | Cosine với JD experience requirement |
| Education | Embed "Degree in Field" | Cosine + rule-based (degree level) |
| Certificates | Embed certificate name + issuer | Cosine similarity |
| Languages | Rule-based | Direct comparison |

### 3.2 Match Score Formula (đề xuất)

```
Match Score (tổng) = Σ (weight_i × score_i)

Trong đó:
  - Skills:        weight = 0.40
  - Experience:    weight = 0.25
  - Education:     weight = 0.20
  - Certificates:  weight = 0.10
  - Languages:     weight = 0.05

Score theo từng tiêu chí: 0.0 – 1.0 (từ Semantic Matching)
Match Score tổng: 0 – 100 (scale lên 100)
```

> [!IMPORTANT]
> Match Score **KHÔNG được tính bởi LLM trực tiếp**. LLM chỉ được dùng để:
> - Trích xuất và chuẩn hóa dữ liệu (input cho scoring)
> - Sinh Explanation sau khi score đã được tính

---

## Phần 4: Nghiên cứu pgvector

### 4.1 pgvector là gì

pgvector là extension của PostgreSQL cho phép:
- Lưu trữ vector trong database (cột kiểu `vector(768)`).
- Tìm kiếm nearest neighbor trực tiếp bằng SQL.
- Sử dụng index IVFFLAT hoặc HNSW để tối ưu hiệu năng.

### 4.2 Cách tích hợp trong JobMatch AI

```sql
-- 1. Cài đặt extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Bảng lưu CV Skills với embedding
CREATE TABLE cv_skills (
    id UUID PRIMARY KEY,
    cv_id UUID REFERENCES cvs(id),
    skill_name TEXT,
    embedding vector(768),
    created_at TIMESTAMP DEFAULT NOW()
);

-- 3. Bảng lưu JD Requirements với embedding  
CREATE TABLE jd_requirements (
    id UUID PRIMARY KEY,
    job_id UUID REFERENCES jobs(id),
    requirement_text TEXT,
    category TEXT, -- 'skill', 'experience', 'education', 'certificate', 'language'
    embedding vector(768),
    created_at TIMESTAMP DEFAULT NOW()
);

-- 4. Index để tối ưu tìm kiếm
CREATE INDEX ON cv_skills USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

-- 5. Truy vấn tìm skill tương tự
SELECT skill_name, 1 - (embedding <=> '[0.1, 0.2, ...]'::vector) AS similarity
FROM cv_skills
WHERE cv_id = 'some-uuid'
ORDER BY similarity DESC
LIMIT 10;
```

### 4.3 Supabase + pgvector

Supabase hỗ trợ pgvector sẵn:
- Không cần cài đặt thủ công.
- Hỗ trợ qua dashboard hoặc SQL editor.
- Free tier: 500MB database, đủ cho project học thuật.

```sql
-- Bật pgvector trên Supabase
-- Vào SQL Editor → chạy:
CREATE EXTENSION IF NOT EXISTS vector;
```

---

## Phần 5: Lựa chọn Technology Stack

### 5.1 Bảng so sánh và quyết định

#### Frontend

| Option | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|
| **Next.js 14** | SSR/SSG, App Router, SEO tốt, TypeScript | Phức tạp hơn CRA | ✅ **Chọn** |
| React + Vite | Đơn giản, nhanh setup | Không có SSR | ⚠️ Dự phòng |

**Lý do chọn Next.js 14:**
- App Router tổ chức code theo feature tốt hơn.
- Server Components giảm bundle size.
- API Routes có thể dùng làm BFF (Backend for Frontend).
- Phổ biến trong industry, có nhiều tài liệu.

#### Backend

| Option | Ưu điểm | Nhược điểm | Khuyến nghị |
|---|---|---|---|
| **FastAPI (Python)** | Async native, Pydantic, tích hợp AI dễ | Team cần biết Python | ✅ **Chọn** |
| Node.js + Express | Cùng ngôn ngữ với Frontend | AI libraries Python mạnh hơn | ⚠️ Dự phòng |
| Node.js + NestJS | Structured, TypeScript | Overhead cho project này | ❌ |

**Lý do chọn FastAPI:**
- Python là ngôn ngữ chính của AI/ML ecosystem.
- Tích hợp Google Gemini SDK (Python) dễ dàng hơn.
- Pydantic validation mạnh, tự sinh OpenAPI/Swagger docs.
- Async performance tốt với `asyncio`.

#### Database

| Option | Khuyến nghị | Lý do |
|---|---|---|
| **PostgreSQL + pgvector** | ✅ **Chọn** | Vector storage, mature, reliable |
| **Supabase** | ✅ **Hosting** | PostgreSQL managed, free tier, Auth, Storage |
| MongoDB | ❌ | Không có native vector support tốt |
| Pinecone | ⚠️ Option | Vector-only, cần DB riêng cho data |

**Quyết định:** Supabase (PostgreSQL + pgvector) là lựa chọn tối ưu cho project học thuật.

#### AI & LLM

| Component | Lựa chọn | Lý do |
|---|---|---|
| LLM | **Google Gemini 1.5 Flash** | Free tier, 1M context, nhanh |
| Embedding | **text-embedding-004** | Google, 768 dims, free, tốt |
| PDF Parsing | **PyMuPDF (fitz)** | Chính xác, nhanh, free |
| Vector Search | **pgvector** | Tích hợp trong PostgreSQL |

#### DevOps & Tools

| Component | Lựa chọn |
|---|---|
| Version Control | Git + GitHub |
| API Documentation | FastAPI Swagger (tự động) |
| File Storage | Supabase Storage |
| Email | Resend hoặc SendGrid (free tier) |
| Deployment | Vercel (Frontend) + Railway/Render (Backend) |
| Environment | Docker (local dev) |

---

## Phần 6: Thiết kế kiến trúc tổng thể

### 6.1 High-level Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      CLIENT LAYER                         │
│                                                           │
│    ┌─────────────────────┐   ┌──────────────────────┐   │
│    │   Candidate Portal   │   │   Recruiter Portal    │   │
│    │   (Next.js 14)       │   │   (Next.js 14)        │   │
│    └──────────┬──────────┘   └──────────┬───────────┘   │
└───────────────┼─────────────────────────┼───────────────┘
                │           HTTPS          │
┌───────────────▼─────────────────────────▼───────────────┐
│                     API GATEWAY LAYER                     │
│              FastAPI (Python) – REST API                  │
│         JWT Auth │ RBAC Middleware │ Rate Limiting         │
└──────┬───────────┬──────────────────────┬────────────────┘
       │           │                      │
┌──────▼──┐  ┌─────▼──────┐   ┌──────────▼────────────┐
│  Auth   │  │  Business   │   │      AI Pipeline       │
│ Service │  │  Services   │   │      Service           │
│         │  │             │   │                        │
│ Register│  │ Job CRUD    │   │ CV Extraction          │
│ Login   │  │ CV Mgmt     │   │ JD Extraction          │
│ JWT     │  │ Application │   │ Embedding Generation   │
│ RBAC    │  │ Notification│   │ Match Score Calculator │
└──────┬──┘  └─────┬──────┘   │ Explanation Generator  │
       │           │           │ Interview Engine        │
       └─────┬─────┘           └──────────┬─────────────┘
             │                            │
┌────────────▼──────────┐    ┌────────────▼──────────────┐
│     DATA LAYER         │    │      EXTERNAL SERVICES     │
│                        │    │                            │
│  PostgreSQL (Supabase) │    │  Google Gemini API         │
│  ├── Users              │    │  ├── gemini-1.5-flash      │
│  ├── CVs                │    │  └── text-embedding-004    │
│  ├── Jobs               │    │                            │
│  ├── Applications       │    │  Supabase Storage          │
│  ├── cv_skills          │    │  (CV PDF files)            │
│  │   └── embedding[]    │    │                            │
│  ├── jd_requirements    │    │  Email Service             │
│  │   └── embedding[]    │    │  (Resend/SendGrid)         │
│  └── interview_sessions │    │                            │
└────────────────────────┘    └────────────────────────────┘
```

### 6.2 Component Architecture (Backend)

```
backend/
├── app/
│   ├── main.py                  # FastAPI app initialization
│   ├── core/
│   │   ├── config.py            # Environment variables
│   │   ├── security.py          # JWT, password hashing
│   │   └── database.py          # DB connection (asyncpg)
│   │
│   ├── api/
│   │   ├── v1/
│   │   │   ├── auth.py          # Register, Login endpoints
│   │   │   ├── candidates.py    # Candidate profile endpoints
│   │   │   ├── recruiters.py    # Recruiter profile endpoints
│   │   │   ├── jobs.py          # Job CRUD endpoints
│   │   │   ├── cvs.py           # CV upload/management endpoints
│   │   │   ├── applications.py  # Apply job, track status
│   │   │   ├── matching.py      # Match Score, Skill Gap endpoints
│   │   │   └── interviews.py    # Mock Interview endpoints
│   │
│   ├── models/                  # SQLAlchemy / database models
│   ├── schemas/                 # Pydantic schemas (request/response)
│   ├── services/
│   │   ├── auth_service.py
│   │   ├── job_service.py
│   │   ├── cv_service.py
│   │   ├── matching_service.py
│   │   └── interview_service.py
│   │
│   └── ai/
│       ├── gemini_client.py     # Gemini API wrapper
│       ├── cv_extractor.py      # CV PDF → JSON
│       ├── jd_extractor.py      # JD text → JSON
│       ├── embedding_service.py # Generate & store vectors
│       ├── match_calculator.py  # Cosine similarity + scoring
│       ├── explanation_gen.py   # LLM Explanation
│       └── interview_engine.py  # Question gen, evaluation
```

---

## Phần 7: AI Pipeline Design

### 7.1 CV Processing Pipeline

```
[Candidate Upload PDF]
         │
         ▼
[PDF Text Extraction]      ← PyMuPDF
         │
         ▼
[LLM: CV Parsing]          ← Gemini Flash + JSON mode
         │
    Output JSON:
    {
      "name": "...",
      "email": "...",
      "skills": ["Python", "FastAPI", ...],
      "experience": [
        { "title": "...", "company": "...", "years": 2, "domain": "..." }
      ],
      "education": [
        { "degree": "Bachelor", "field": "Computer Science", "gpa": 3.5 }
      ],
      "certificates": ["AWS Certified Developer"],
      "languages": [{ "language": "English", "level": "B2" }]
    }
         │
         ▼
[Embedding Generation]     ← text-embedding-004
│  ├── Skills: embed từng skill
│  ├── Experience: embed "2 years backend development"
│  ├── Education: embed "Bachelor Computer Science"
│  └── Certificates: embed từng certificate
         │
         ▼
[pgvector Storage]         ← Lưu vector vào PostgreSQL
         │
         ▼
[Done: CV Ready for Matching]
```

### 7.2 JD Processing Pipeline

```
[Recruiter Creates JD]
         │
         ▼
[LLM: JD Parsing]          ← Gemini Flash + JSON mode
         │
    Output JSON:
    {
      "title": "...",
      "required_skills": ["Python", "REST API", ...],
      "preferred_skills": ["Docker", "Kubernetes"],
      "experience_required": { "min_years": 2, "domain": "backend" },
      "education_required": { "min_degree": "Bachelor", "field": "CS or related" },
      "certificates": [],
      "languages": [{ "language": "English", "min_level": "B1" }]
    }
         │
         ▼
[Embedding Generation]     ← text-embedding-004
         │
         ▼
[pgvector Storage]
         │
         ▼
[Done: JD Ready for Matching]
```

### 7.3 Matching Pipeline

```
[Trigger: Candidate views Job / Candidate applies]
         │
         ▼
[Load CV vectors + JD vectors from pgvector]
         │
         ▼
[Compute Cosine Similarity per category]
│  ├── Skills: pairwise match (CV skills vs JD required/preferred skills)
│  ├── Experience: similarity + years comparison
│  ├── Education: similarity + degree level comparison
│  ├── Certificates: similarity matching
│  └── Languages: rule-based matching
         │
         ▼
[Calculate Weighted Match Score]
│  Score = 0.40×skills + 0.25×exp + 0.20×edu + 0.10×cert + 0.05×lang
│  Normalize: 0 – 100
         │
         ▼
[Identify Skill Gap]
│  Missing Skills = JD required skills not matched in CV
│  Gap Level = Low/Medium/High
         │
         ▼
[LLM: Generate Explanation]   ← Gemini Flash
│  Input: CV data + JD data + Match Score breakdown + Skill Gap
│  Output: Natural language explanation (200-400 words)
         │
         ▼
[Store Match Result in Database]
         │
         ▼
[Return to Frontend]
```

### 7.4 Adaptive Mock Interview Pipeline

```
[Candidate starts Interview Session]
│  Context: CV JSON + JD JSON + Skill Gap list
         │
         ▼
[Generate Opening Question]    ← Gemini Flash
│  Prompt: "Dựa vào CV [X] và JD [Y], tạo câu hỏi mở đầu phỏng vấn..."
         │
         ▼
[Display Question → Candidate Answers]
         │
         ▼
[Evaluate Answer]              ← Gemini Flash
│  Input: Question + Answer + Context
│  Output: { "quality": "good/fair/poor", "missing_points": [...], "feedback": "..." }
         │
         ▼
[Generate Next Question (Adaptive)]  ← Gemini Flash
│  Input: CV + JD + Skill Gap + Chat History + Last Answer Quality
│  Logic:
│    - Nếu answer quality = "poor" → đào sâu hơn vào topic đó
│    - Nếu answer quality = "good" → chuyển sang topic mới
│    - Ưu tiên hỏi về Skill Gap
│    - Luân phiên: Technical → Behavioral → Situational
         │
         ▼
[Repeat until N questions or time limit]
         │
         ▼
[Generate Interview Summary]   ← Gemini Flash
│  Output: { "overall_score": ..., "strengths": [...], "improvements": [...] }
         │
         ▼
[Save Session History]
```

---

## Phần 8: Checklist công việc tuần 2

### Ngày 15/08 (Thứ Bảy)
- [ ] Đọc tài liệu Gemini API (https://ai.google.dev/gemini-api/docs)
- [ ] Tìm hiểu Structured Output / JSON mode
- [ ] Tìm hiểu text-embedding-004 và task types
- [ ] Ghi note về pricing và rate limits

### Ngày 16/08 (Chủ Nhật)
- [ ] Nghiên cứu pgvector: README, SQL syntax, index types
- [ ] Xem Supabase pgvector quickstart
- [ ] Nghiên cứu Cosine Similarity và Semantic Matching
- [ ] Đọc 1-2 bài báo về CV-JD matching với LLM (arXiv)

### Ngày 17/08 (Thứ Hai)
- [ ] Nghiên cứu ATS hiện có (LinkedIn, HireVue, Greenhouse)
- [ ] Tạo bảng so sánh các hệ thống tuyển dụng
- [ ] Xác định điểm khác biệt của JobMatch AI

### Ngày 18/08 (Thứ Ba)
- [ ] Ra quyết định final về technology stack
- [ ] Vẽ High-level Architecture (dùng draw.io hoặc Lucidchart)
- [ ] Phác thảo AI Pipeline (text + diagram)

### Ngày 19/08 (Thứ Tư)
- [ ] Thiết kế sơ bộ Module breakdown
- [ ] Xác định các API endpoint chính (chưa cần chi tiết)
- [ ] Lập kế hoạch cho tuần 3 (Database Design)

### Ngày 20/08 (Thứ Năm)
- [ ] Viết tài liệu Technology Research
- [ ] Review toàn bộ kiến trúc với nhóm
- [ ] Chuẩn bị nội dung báo cáo Chương 2

### Ngày 21/08 (Thứ Sáu)
- [ ] Hoàn thiện tài liệu tuần 2
- [ ] Chuẩn bị báo cáo tiến độ tuần 2
- [ ] Preview và chuẩn bị cho tuần 3

---

## Phần 9: Tài liệu tham khảo quan trọng tuần 2

### Google Gemini API
- 📖 [Gemini API Quickstart](https://ai.google.dev/gemini-api/docs/quickstart)
- 📖 [Structured Output](https://ai.google.dev/gemini-api/docs/structured-output)
- 📖 [Text Embeddings](https://ai.google.dev/gemini-api/docs/embeddings)
- 📖 [Multi-turn Chat](https://ai.google.dev/gemini-api/docs/chat)
- 📖 [System Instructions](https://ai.google.dev/gemini-api/docs/system-instructions)

### pgvector
- 📖 [pgvector GitHub](https://github.com/pgvector/pgvector)
- 📖 [Supabase Vector & AI](https://supabase.com/docs/guides/ai)
- 📖 [pgvector indexing](https://github.com/pgvector/pgvector#indexing)

### Semantic Matching
- 📖 [Sentence Transformers Docs](https://www.sbert.net/)
- 📄 [arXiv: Resume Screening with LLM](https://arxiv.org/search/?searchtype=all&query=resume+screening+LLM)

### FastAPI
- 📖 [FastAPI Docs](https://fastapi.tiangolo.com/)
- 📖 [FastAPI + Async SQLAlchemy](https://fastapi.tiangolo.com/tutorial/sql-databases/)

### Next.js
- 📖 [Next.js 14 App Router](https://nextjs.org/docs/app)

---

## Phần 10: Đầu ra (Deliverables) cuối tuần 2

| Deliverable | Mô tả | Ưu tiên |
|---|---|---|
| Technology Research Document | So sánh và lý giải lựa chọn công nghệ | Must Have |
| System Architecture Diagram | High-level architecture (PNG/PDF) | Must Have |
| AI Pipeline Diagram | Flow từ PDF → Matching → Interview | Must Have |
| Technology Stack Decision | Danh sách chính thức các công nghệ | Must Have |
| Nội dung Chương 2 (draft) | Công nghệ & Kiến trúc cho báo cáo | Should Have |

---

> [!TIP]
> **Gợi ý thực tế:** Trong tuần 2, nhóm có thể tạo 1-2 file Python thử nghiệm nhỏ (prototype) để:
> - Thử gọi Gemini API với JSON mode → parse CV sample
> - Thử sinh embedding và tính cosine similarity
> 
> Điều này giúp **xác nhận kiến trúc khả thi** trước khi bước vào tuần 3 (Design).
> **Không** cần hoàn chỉnh, chỉ là proof-of-concept.

---

*Tài liệu chuẩn bị ngày 20/08/2026 – Tuần 2: 15/08 – 21/08/2026*
