# JobMatch AI — Nền Tảng So Khớp Việc Làm & Giả Lập Phỏng Vấn AI

Hệ thống thông minh kết nối ứng viên và nhà tuyển dụng với công nghệ AI Semantic Matching, phân tích Skill Gap và luyện tập phỏng vấn tương tác.

---

## 🏗️ Kiến Trúc Hệ Thống (Polyglot Architecture)

```
Next.js 16 (Frontend - Port 3000)
      │
      ▼
Java Spring Boot Core (Backend - Port 8080)  ← Auth, CRUD, Business Logic
      │
      ├── PostgreSQL 16 + pgvector (Database - Port 5433)
      │
      └── Python FastAPI AI (AI Service - Port 8001)  ← Gemini API, Semantic Matching
```

---

## 🚀 Hướng Dẫn Khởi Chạy (Quick Start)

### 1. Khởi chạy Giao diện (Frontend)

Tại thư mục gốc dự án:

```bash
# 1. Cài đặt dependencies (tự động cài đặt cả thư mục frontend)
npm install

# 2. Khởi chạy máy chủ phát triển
npm run dev
```

Mở trình duyệt truy cập: **[http://localhost:3000](http://localhost:3000)**

> *Giao diện đã tích hợp sẵn cơ chế Hybrid & Mock Fallback: Có thể chạy và trải nghiệm đầy đủ các tính năng ngay cả khi chưa bật backend.*

---

### 2. Khởi chạy Cơ sở dữ liệu (PostgreSQL + pgvector)

Yêu cầu đã cài đặt **Docker Desktop**:

```bash
# Khởi động PostgreSQL 16 với pgvector
docker compose up -d postgres
```

- **Host**: `localhost`
- **Port**: `5433` *(tránh xung đột với postgres mặc định trên máy)*
- **Database**: `jobmatch`
- **Username / Password**: `jobmatch` / `jobmatch`

---

### 3. Khởi chạy Backend (Spring Boot Core)

Yêu cầu **Java JDK 21** và **Maven**:

```bash
# Vào thư mục backend và khởi chạy
cd backend
mvn spring-boot:run
```

- **API Base URL**: `http://localhost:8080`
- **Swagger API Docs**: `http://localhost:8080/swagger-ui.html`

---

## 📁 Cấu Trúc Thư Mục

```
JobMatch-AI/
├── frontend/             # Giao diện Next.js 16 App Router, Tailwind CSS, Zustand
├── backend/              # Spring Boot 3.3.3 Core (Java 21, Flyway, JWT, JPA)
├── ai-service/           # Python FastAPI AI Service (pgvector, Gemini LLM)
├── docs/                 # Tài liệu thiết kế kiến trúc, lộ trình task và báo cáo
├── docker-compose.yml    # Docker Compose điều phối cụm dịch vụ
├── package.json          # Quản lý script khởi chạy frontend từ thư mục gốc
└── .env.example          # Mẫu cấu hình biến môi trường
```

---

## 📖 Tài Liệu Dự Án

Toàn bộ tài liệu chi tiết được lưu trong thư mục `docs/`:
- [docs/task.md](docs/task.md) — Danh sách task & tiến độ các Phase
- [docs/week2_guide.md](docs/week2_guide.md) — Nghiên cứu công nghệ & thiết kế kiến trúc
- [docs/week1_report.md](docs/week1_report.md) — Báo cáo nghiên cứu tuần 1
