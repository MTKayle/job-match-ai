import { Job, MatchBreakdown, Application, InterviewSession } from "@/types";

export const MOCK_JOBS: Job[] = [
  {
    id: "job-1",
    title: "Senior / Middle Frontend Engineer (React, Next.js)",
    company: "TechNova Solutions",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%230F172A'/><path d='M22 28L40 18L58 28V52L40 62L22 52Z' stroke='%23009951' stroke-width='4' fill='none'/><path d='M30 35H50M40 35V52' stroke='%2334D399' stroke-width='4' stroke-linecap='round'/><circle cx='40' cy='26' r='3' fill='%2310B981'/></svg>",
    companyTagline: "Nền tảng công nghệ tài chính thế hệ mới",
    location: "TP. Hồ Chí Minh",
    workplaceType: "Hybrid",
    employmentType: "Full-time",
    experienceLevel: "Middle (2-4 năm)",
    minSalary: 25000000,
    maxSalary: 42000000,
    currency: "VND",
    description: "Chúng tôi đang tìm kiếm kỹ sư Frontend đam mê công nghệ để cùng xây dựng nền tảng SaaS phục vụ hơn 500,000 người dùng doanh nghiệp. Bạn sẽ làm việc chặt chẽ với team Product và AI để mang lại trải nghiệm mượt mà, tối ưu hiệu năng.",
    responsibilities: [
      "Phát triển giao diện ứng dụng web Next.js (App Router), TypeScript và Tailwind CSS.",
      "Tối ưu Core Web Vitals, SSR caching và kiến trúc Micro-frontend.",
      "Cộng tác với AI team để nhúng các widget gợi ý thông minh và streaming chatbot.",
      "Viết unit test, e2e test đảm bảo độ tin cậy của mã nguồn.",
      "Tham gia code review và cố vấn kỹ thuật cho các thành viên junior."
    ],
    requirements: [
      "Có từ 2+ năm kinh nghiệm lập trình Frontend với React / Next.js và TypeScript.",
      "Nắm vững các khái niệm State Management (Zustand, TanStack Query, Context API).",
      "Thành thạo tối ưu giao diện Responsive, CSS Modules hoặc Tailwind CSS.",
      "Hiểu biết tốt về RESTful API, WebSocket và Web Performance.",
      "Kỹ năng giải quyết vấn đề tốt, chủ động và giao tiếp cởi mở."
    ],
    skillsRequired: ["React", "Next.js", "TypeScript", "Tailwind CSS", "RESTful API", "Git"],
    skillsPreferred: ["TanStack Query", "Zustand", "Docker", "CI/CD", "Prompt Engineering"],
    benefits: [
      "Mức lương hấp dẫn lên tới 42 triệu VND + thưởng quý và tháng 13.",
      "Chế độ làm việc linh hoạt Hybrid (2 ngày remote/tuần).",
      "Bảo hiểm sức khỏe cao cấp Bảo Việt / PTI cho nhân viên và người thân.",
      "Cấp MacBook Pro M3 Pro & màn hình 4K công nghệ cao.",
      "Trợ cấp đào tạo & thi chứng chỉ quốc tế 15,000,000 VND/năm."
    ],
    postedDate: "2026-09-05",
    deadline: "2026-10-15",
    recruiterId: "rec-1",
    applicantsCount: 24,
    isFeatured: true,
  },
  {
    id: "job-2",
    title: "AI Web Application Engineer (GenAI & LLM Integration)",
    company: "FPT Software & AI Hub",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%23FFFFFF' stroke='%23E2E8F0' stroke-width='2'/><path d='M16 46L28 24H38L26 46H16Z' fill='%23F37021'/><path d='M32 46L44 24H54L42 46H32Z' fill='%230054A6'/><path d='M48 46L60 24H70L58 46H48Z' fill='%23009951'/><text x='40' y='64' font-family='system-ui,sans-serif' font-size='12' font-weight='900' text-anchor='middle' fill='%230054A6'>FPT</text></svg>",
    companyTagline: "Tập đoàn công nghệ hàng đầu Việt Nam",
    location: "TP. Hồ Chí Minh",
    workplaceType: "Hybrid",
    employmentType: "Full-time",
    experienceLevel: "Junior (1-2 năm)",
    minSalary: 20000000,
    maxSalary: 35000000,
    currency: "VND",
    description: "Cơ hội tham gia trung tâm phát triển giải pháp AI thế hệ mới tại FPT Software. Bạn sẽ là cầu nối quan trọng giữa các mô hình AI/LLM tiên tiến (Gemini, Claude, GPT) và sản phẩm người dùng cuối.",
    responsibilities: [
      "Xây dựng giao diện tương tác AI thông minh, hỗ trợ streaming response, Markdown rendering và multi-modal input.",
      "Tích hợp API Large Language Models (Google Gemini API, OpenAI) và Vector Databases (pgvector, Pinecone).",
      "Tối ưu độ trễ hiển thị và trải nghiệm phỏng vấn/tương tác AI thời gian thực.",
      "Phối hợp cùng Data Scientists để đánh giá chất lượng prompt và phản hồi của mô hình."
    ],
    requirements: [
      "Có từ 1+ năm kinh nghiệm phát triển ứng dụng web hiện đại (React/Next.js hoặc Vue).",
      "Hiểu biết cơ bản về Large Language Models (LLM), Prompt Engineering và Vector Search.",
      "Thành thạo TypeScript, Node.js hoặc Python FastAPI.",
      "Đam mê ứng dụng trí tuệ nhân tạo vào sản phẩm thực tế."
    ],
    skillsRequired: ["React", "Next.js", "TypeScript", "Node.js", "Large Language Models"],
    skillsPreferred: ["Python", "FastAPI", "PostgreSQL", "pgvector", "Prompt Engineering"],
    benefits: [
      "Lương từ 20 - 35 triệu VND/tháng theo năng lực.",
      "Tham gia các dự án cấp tập đoàn ứng dụng AI tiên tiến nhất.",
      "Cơ hội công tác ngắn hạn tại Nhật Bản, Mỹ, Singapore.",
      "Gói bảo hiểm FPT Care toàn diện."
    ],
    postedDate: "2026-09-07",
    deadline: "2026-10-30",
    recruiterId: "rec-1",
    applicantsCount: 38,
    isFeatured: true,
  },
  {
    id: "job-3",
    title: "Fullstack Web Developer (Node.js & React)",
    company: "VNG Corporation",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%23FA541C'/><path d='M40 18C40 18 30 28 30 40C30 47 34 52 40 52C46 52 50 47 50 40C50 34 47 30 47 30C47 30 45 35 43 37C41 39 38 38 38 35C38 32 40 26 40 18Z' fill='%23FFFFFF'/><text x='40' y='68' font-family='system-ui,sans-serif' font-size='12' font-weight='900' text-anchor='middle' fill='%23FFFFFF' letter-spacing='1'>VNG</text></svg>",
    companyTagline: "Doanh nghiệp Kỳ lân công nghệ đầu tiên tại Việt Nam",
    location: "Quận 7, TP. Hồ Chí Minh",
    workplaceType: "On-site",
    employmentType: "Full-time",
    experienceLevel: "Middle (2-4 năm)",
    minSalary: 28000000,
    maxSalary: 45000000,
    currency: "VND",
    description: "Gia nhập đội ngũ phát triển nền tảng dịch vụ số tại VNG Campus. Chúng tôi tìm kiếm Fullstack Developer chịu trách nhiệm từ thiết kế database đến xây dựng giao diện tương tác cao.",
    responsibilities: [
      "Thiết kế và phát triển RESTful/GraphQL APIs chịu tải cao với Node.js và PostgreSQL.",
      "Xây dựng Web Client hiện đại với React, TypeScript và Next.js.",
      "Thiết kế cơ sở dữ liệu quan hệ, đánh chỉ mục và tối ưu hóa truy vấn.",
      "Áp dụng quy trình CI/CD và kiến trúc Container hóa (Docker, Kubernetes)."
    ],
    requirements: [
      "Tốt nghiệp Đại học chuyên ngành CNTT, Kỹ thuật Phần mềm hoặc tương đương.",
      "Có ít nhất 2 năm kinh nghiệm thực chiến với React và Node.js / Express.",
      "Hiểu sâu về cơ sở dữ liệu quan hệ PostgreSQL / MySQL và thiết kế API.",
      "Kỹ năng làm việc nhóm, tư duy phân tích hệ thống chặt chẽ."
    ],
    skillsRequired: ["React", "Node.js", "Express", "TypeScript", "PostgreSQL", "RESTful API"],
    skillsPreferred: ["Redis", "Docker", "GraphQL", "AWS"],
    benefits: [
      "Lương cạnh tranh 28 - 45 triệu VND + thưởng hiệu quả kinh doanh.",
      "Ăn trưa miễn phí tại VNG Campus, phòng Gym & hồ bơi chuẩn quốc tế.",
      "Môi trường văn hóa cởi mở, sáng tạo, khuyến khích thử nghiệm cái mới."
    ],
    postedDate: "2026-09-02",
    deadline: "2026-10-05",
    recruiterId: "rec-2",
    applicantsCount: 52,
    isFeatured: false,
  },
  {
    id: "job-4",
    title: "Machine Learning / Data Engineer (Vector DB & MLOps)",
    company: "VinAI Research",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%23B91C1C'/><path d='M22 28L40 52L58 28H48L40 40L32 28H22Z' fill='%23FFFFFF'/><path d='M28 28L40 45L52 28H46L40 37L34 28H28Z' fill='%23FEF08A'/><text x='40' y='68' font-family='system-ui,sans-serif' font-size='10' font-weight='900' text-anchor='middle' fill='%23FFFFFF' letter-spacing='1'>VinAI</text></svg>",
    companyTagline: "Viện nghiên cứu Trí tuệ Nhân tạo hàng đầu khu vực",
    location: "Hà Nội / Remote",
    workplaceType: "Remote",
    employmentType: "Full-time",
    experienceLevel: "Senior (5+ năm)",
    minSalary: 40000000,
    maxSalary: 70000000,
    currency: "VND",
    description: "VinAI Research tìm kiếm Kỹ sư Dữ liệu & Học máy giàu kinh nghiệm để phát triển pipeline dữ liệu lớn phục vụ huấn luyện và triển khai các mô hình Foundation Models.",
    responsibilities: [
      "Xây dựng hạ tầng xử lý dữ liệu và đánh chỉ mục Vector (pgvector, Qdrant, Milvus).",
      "Triển khai quy trình MLOps tự động hóa việc finetuning và phục vụ mô hình.",
      "Nghiên cứu tối ưu hóa Semantic Search và RAG (Retrieval-Augmented Generation)."
    ],
    requirements: [
      "Có từ 4+ năm kinh nghiệm làm việc với Python, PyTorch hoặc TensorFlow.",
      "Kinh nghiệm chuyên sâu về Vector Databases, Embeddings và Semantic Retrieval.",
      "Thành thạo Docker, Kubernetes và triển khai trên Cloud (AWS/GCP).",
      "Có các bài báo khoa học hoặc dự án Open Source là điểm cộng lớn."
    ],
    skillsRequired: ["Python", "PyTorch", "Vector Search", "Docker", "MLOps", "Kubernetes"],
    skillsPreferred: ["C++", "CUDA", "pgvector", "RAG Pipeline"],
    benefits: [
      "Thu nhập hấp dẫn tới 70 triệu VND + ESOP.",
      "Làm việc cùng các nhà khoa học AI hàng đầu thế giới.",
      "Được tài trợ tham dự các hội nghị AI danh giá (NeurIPS, CVPR, ACL)."
    ],
    postedDate: "2026-08-28",
    deadline: "2026-09-30",
    recruiterId: "rec-3",
    applicantsCount: 16,
    isFeatured: false,
  },
  {
    id: "job-5",
    title: "Product UI/UX Designer (Design System & Web App)",
    company: "MoMo (M_Service)",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%23A50064'/><circle cx='40' cy='38' r='20' fill='%23FFFFFF'/><text x='40' y='43' font-family='system-ui,sans-serif' font-size='11' font-weight='900' text-anchor='middle' fill='%23A50064'>momo</text><text x='40' y='68' font-family='system-ui,sans-serif' font-size='9' font-weight='700' text-anchor='middle' fill='%23FFFFFF'>FINTECH</text></svg>",
    companyTagline: "Siêu ứng dụng thanh toán và tài chính số 1 Việt Nam",
    location: "TP. Hồ Chí Minh",
    workplaceType: "Hybrid",
    employmentType: "Full-time",
    experienceLevel: "Middle (2-4 năm)",
    minSalary: 22000000,
    maxSalary: 38000000,
    currency: "VND",
    description: "Tham gia thiết kế các hành trình tài chính số trực quan, dễ tiếp cận cho hàng triệu người tiêu dùng Việt Nam.",
    responsibilities: [
      "Nghiên cứu hành vi người dùng, phỏng vấn ứng viên và xây dựng User Journey Map.",
      "Thiết kế UI wireframe, prototype tương tác cao trên Figma.",
      "Quản lý và mở rộng hệ thống MoMo Design System.",
      "Phối hợp cùng Front-end Engineers để kiểm thử UI/UX sau khi build."
    ],
    requirements: [
      "2+ năm kinh nghiệm thiết kế UI/UX cho ứng dụng Web / Mobile.",
      "Thành thạo Figma, Auto-layout, Variants, Component Sets.",
      "Hiểu biết về HTML/CSS để giao tiếp hiệu quả với lập trình viên.",
      "Có portfolio thể hiện tư duy thiết kế bài bản."
    ],
    skillsRequired: ["Figma", "UI/UX Design", "Wireframing", "Prototyping", "Design Systems"],
    skillsPreferred: ["User Research", "Animation", "HTML/CSS basics"],
    benefits: [
      "Lương 22 - 38 triệu VND + thưởng định kỳ.",
      "Môi trường Fintech tốc độ cao, quy mô triệu người dùng.",
      "Gói bảo hiểm sức khỏe VIP."
    ],
    postedDate: "2026-09-01",
    deadline: "2026-10-10",
    recruiterId: "rec-4",
    applicantsCount: 31,
    isFeatured: false,
  }
];

export const MOCK_MATCH_ANALYSIS: Record<string, MatchBreakdown> = {
  "job-1": {
    overallScore: 94,
    categoryScores: {
      skills: 96,
      experience: 90,
      education: 95,
      certifications: 92,
      language: 95,
    },
    matchedSkills: [
      "React",
      "Next.js",
      "TypeScript",
      "Tailwind CSS",
      "RESTful API",
      "Git",
      "TanStack Query",
      "Zustand"
    ],
    missingSkills: ["Docker", "CI/CD"],
    relevantExperienceSummary: "Ứng viên có 2+ năm kinh nghiệm phát triển ứng dụng Web bằng Next.js 14 và React. Dự án gần nhất tại TechNova đã chứng minh khả năng tối ưu Core Web Vitals và tích hợp RESTful API tương đồng với yêu cầu JD.",
    explanation: "Hồ sơ của ứng viên Lê Quang Thành đạt độ tương thích rất cao (94%) với vị trí Senior / Middle Frontend Engineer. Các kỹ năng cốt lõi bắt buộc (React, Next.js, TypeScript, Tailwind) hoàn toàn trùng khớp và có minh chứng rõ ràng trong quá trình làm việc. Bằng Cử nhân Kỹ thuật Phần mềm (GPA 8.4) và chứng chỉ Meta Front-End củng cố vững chắc nền tảng học vấn.",
    skillGapAnalysis: [
      {
        missingSkill: "Docker",
        importance: "Medium",
        recommendation: "Vị trí này mong muốn ứng viên biết đóng gói ứng dụng Next.js thành Docker container để deploy lên production. Bạn nên bổ sung kiến thức về Dockerfile đa giai đoạn (multi-stage build) cho Next.js."
      },
      {
        missingSkill: "CI/CD Pipeline",
        importance: "Low",
        recommendation: "Tìm hiểu thêm cấu hình GitHub Actions cơ bản để tự động chạy lint và test khi tạo Pull Request."
      }
    ],
    interviewPreparationTips: [
      "Chuẩn bị giải thích cách bạn đã tối ưu FCP từ 2.4s xuống 1.1s tại TechNova Innovation.",
      "Ôn tập kiến trúc Server Components (RSC) vs Client Components trong Next.js App Router.",
      "Chuẩn bị câu trả lời về sự khác nhau giữa Zustand và Redux Toolkit trong quản lý trạng thái."
    ]
  },
  "job-2": {
    overallScore: 89,
    categoryScores: {
      skills: 90,
      experience: 85,
      education: 95,
      certifications: 92,
      language: 90,
    },
    matchedSkills: [
      "React",
      "Next.js",
      "TypeScript",
      "Node.js",
      "Large Language Models",
      "Prompt Engineering",
      "PostgreSQL"
    ],
    missingSkills: ["Python", "FastAPI", "pgvector"],
    relevantExperienceSummary: "Ứng viên sở hữu thế mạnh về giao diện web hiện đại kết hợp kiến thức ứng dụng LLM và Prompt Engineering. Đã có kinh nghiệm xây dựng hệ thống JobMatch AI với luồng xử lý AI tương tự định hướng của FPT Software AI Hub.",
    explanation: "Độ phù hợp đạt mức 89%. Ứng viên đáp ứng xuất sắc phần Web Interface và tích hợp mô hình ngôn ngữ lớn (Gemini API). Khoảng cách kỹ năng chủ yếu nằm ở Backend Python/FastAPI và Vector Database chuyên dụng (pgvector), tuy nhiên nền tảng Node.js và PostgreSQL sẵn có sẽ giúp ứng viên thích ứng rất nhanh.",
    skillGapAnalysis: [
      {
        missingSkill: "FastAPI / Python",
        importance: "High",
        recommendation: "FPT Software AI Hub sử dụng Python để làm việc với các thư viện AI. Nên nắm vững cú pháp Python 3 và cách dựng API bất đồng bộ với FastAPI."
      },
      {
        missingSkill: "pgvector & Vector Search",
        importance: "Medium",
        recommendation: "Tìm hiểu cách tạo extension vector trong PostgreSQL, lưu trữ embeddings và truy vấn khoảng cách Cosine Similarity."
      }
    ],
    interviewPreparationTips: [
      "Trình bày chi tiết luồng tích hợp Gemini API để phân tích CV và so khớp ngữ nghĩa (Semantic Matching).",
      "Cách xử lý streaming response từ LLM về giao diện người dùng mà không gây giật lag.",
      "Giải thích cách hạn chế hiện tượng ảo giác (hallucination) khi trích xuất thông tin từ CV ứng viên."
    ]
  },
  "job-3": {
    overallScore: 88,
    categoryScores: {
      skills: 90,
      experience: 85,
      education: 95,
      certifications: 85,
      language: 88,
    },
    matchedSkills: ["React", "Node.js", "Express", "TypeScript", "PostgreSQL", "RESTful API"],
    missingSkills: ["Redis", "Docker", "GraphQL", "AWS"],
    relevantExperienceSummary: "Ứng viên có kiến thức đồng đều cả Frontend (React/TS) và Backend (Node/Express/PostgreSQL), phù hợp cho vị trí Fullstack.",
    explanation: "Độ tương thích 88%. Ứng viên có kỹ năng nền tảng vững chắc, nắm rõ cách giao tiếp Client-Server và thiết kế schema dữ liệu quan hệ.",
    skillGapAnalysis: [
      {
        missingSkill: "Redis Caching",
        importance: "Medium",
        recommendation: "Tìm hiểu cơ chế cache dữ liệu phiên làm việc và caching query trong hệ thống chịu tải cao tại VNG."
      }
    ],
    interviewPreparationTips: [
      "Chuẩn bị trả lời các câu hỏi về Transaction, Indexing và tối ưu truy vấn trong PostgreSQL."
    ]
  },
  "job-4": {
    overallScore: 58,
    categoryScores: {
      skills: 45,
      experience: 40,
      education: 85,
      certifications: 60,
      language: 85,
    },
    matchedSkills: ["Vector Search (Cơ bản)"],
    missingSkills: ["Python", "PyTorch", "Docker", "MLOps", "Kubernetes", "CUDA"],
    relevantExperienceSummary: "Kinh nghiệm của ứng viên thiên về Web Development ứng dụng AI hơn là nghiên cứu và vận hành hạ tầng Machine Learning chuyên sâu.",
    explanation: "Mức độ phù hợp 58%. Vị trí này đòi hỏi Senior 5+ năm kinh nghiệm về PyTorch, MLOps và hạ tầng Kubernetes phân tán. CV hiện tại của bạn phù hợp hơn với các vị trí AI Web Engineer hoặc Fullstack Engineer.",
    skillGapAnalysis: [
      {
        missingSkill: "PyTorch & Deep Learning Core",
        importance: "High",
        recommendation: "Yêu cầu bắt buộc để huấn luyện mô hình nền tảng. Cần có nền tảng toán cao cấp và học máy chuyên sâu."
      }
    ],
    interviewPreparationTips: [
      "Cần bổ sung các dự án nghiên cứu AI thực tế nếu muốn theo đuổi hướng MLOps chuyên nghiệp."
    ]
  },
  "job-5": {
    overallScore: 72,
    categoryScores: {
      skills: 75,
      experience: 65,
      education: 85,
      certifications: 80,
      language: 80,
    },
    matchedSkills: ["Design Systems", "Figma", "HTML/CSS basics"],
    missingSkills: ["User Research", "Wireframing chuyên sâu", "Prototyping nâng cao"],
    relevantExperienceSummary: "Ứng viên có mắt thẩm mỹ và chứng chỉ UI/UX, tuy nhiên kinh nghiệm thực tế thiên về lập trình giao diện hơn là Product Design thuần túy.",
    explanation: "Mức độ phù hợp 72%. Ứng viên có lợi thế lớn về việc hiểu sâu code Frontend, nhưng cần hoàn thiện thêm Portfolio thiết kế UX thực tế.",
    skillGapAnalysis: [
      {
        missingSkill: "User Research & Usability Testing",
        importance: "High",
        recommendation: "Bổ sung case study về cách nghiên cứu hành vi người dùng và đo lường chỉ số UX."
      }
    ],
    interviewPreparationTips: [
      "Nhấn mạnh lợi thế: Là Designer biết code giúp giao tiếp trơn tru với đội ngũ kỹ sư."
    ]
  }
};

export const MOCK_APPLICATIONS: Application[] = [
  {
    id: "app-1",
    jobId: "job-1",
    jobTitle: "Senior / Middle Frontend Engineer (React, Next.js)",
    company: "TechNova Solutions",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%230F172A'/><path d='M22 28L40 18L58 28V52L40 62L22 52Z' stroke='%23009951' stroke-width='4' fill='none'/><path d='M30 35H50M40 35V52' stroke='%2334D399' stroke-width='4' stroke-linecap='round'/><circle cx='40' cy='26' r='3' fill='%2310B981'/></svg>",
    candidateId: "cand-1",
    candidateName: "Lê Quang Thành",
    candidateAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    candidateEmail: "quangthanh@tdtu.edu.vn",
    cvId: "cv-1",
    cvTitle: "CV Fullstack React & AI Engineer (Bản chính)",
    appliedAt: "2026-09-06T09:15:00Z",
    status: "Interview",
    matchScore: 94,
    notes: "Hồ sơ xuất sắc, đã hẹn phỏng vấn vòng Kỹ thuật ngày 12/09/2026."
  },
  {
    id: "app-2",
    jobId: "job-2",
    jobTitle: "AI Web Application Engineer (GenAI & LLM Integration)",
    company: "FPT Software & AI Hub",
    companyLogo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%23FFFFFF' stroke='%23E2E8F0' stroke-width='2'/><path d='M16 46L28 24H38L26 46H16Z' fill='%23F37021'/><path d='M32 46L44 24H54L42 46H32Z' fill='%230054A6'/><path d='M48 46L60 24H70L58 46H48Z' fill='%23009951'/><text x='40' y='64' font-family='system-ui,sans-serif' font-size='12' font-weight='900' text-anchor='middle' fill='%230054A6'>FPT</text></svg>",
    candidateId: "cand-1",
    candidateName: "Lê Quang Thành",
    candidateAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    candidateEmail: "quangthanh@tdtu.edu.vn",
    cvId: "cv-1",
    cvTitle: "CV Fullstack React & AI Engineer (Bản chính)",
    appliedAt: "2026-09-08T14:20:00Z",
    status: "Screening",
    matchScore: 89,
    notes: "Đang được AI sàng lọc hồ sơ và xếp hạng trong top 5% ứng viên tiềm năng."
  }
];

export const MOCK_INTERVIEW_QUESTIONS = {
  "job-1": [
    {
      id: "q-1",
      questionNumber: 1,
      questionText: "Chào bạn! Trong CV bạn có nêu dự án tối ưu Core Web Vitals tại TechNova (giảm FCP từ 2.4s xuống 1.1s). Bạn có thể chia sẻ cụ thể bạn đã dùng các kỹ thuật gì trong Next.js để đạt được kết quả này?",
      category: "Technical" as const,
      targetSkill: "Next.js Performance & Core Web Vitals",
      difficulty: "Medium" as const,
      hint: "Hãy nhắc đến Server Components, tối ưu hình ảnh với next/image, dynamic import để code-splitting và caching trên CDN.",
      contextWhyAsked: "Câu hỏi dựa trực tiếp trên mục Kinh nghiệm trong CV và yêu cầu tối ưu hiệu năng trong JD của TechNova."
    },
    {
      id: "q-2",
      questionNumber: 2,
      questionText: "Trong JD của chúng tôi có yêu cầu về việc quản lý trạng thái phức tạp. Bạn hãy so sánh Zustand và TanStack Query (React Query): khi nào nên dùng Zustand và khi nào nên dùng TanStack Query?",
      category: "Technical" as const,
      targetSkill: "State Management (Zustand & TanStack Query)",
      difficulty: "Medium" as const,
      hint: "Phân biệt rõ giữa Client State (UI state, modal, theme, preferences) và Server Cache State (fetching, caching, deduplication, background sync).",
      contextWhyAsked: "JD yêu cầu nắm vững State Management, và CV của bạn đã liệt kê cả Zustand và React Query."
    },
    {
      id: "q-3",
      questionNumber: 3,
      questionText: "Hệ thống phân tích JobMatch AI nhận thấy bạn chưa liệt kê Docker trong CV trong khi dự án của chúng tôi triển khai trên container. Nếu cần đóng gói một ứng dụng Next.js 14+ chạy trên Docker trong môi trường production, bạn sẽ tối ưu kích thước image như thế nào?",
      category: "Skill Gap Deep-dive" as const,
      targetSkill: "Docker & Deployment (Skill Gap)",
      difficulty: "Hard" as const,
      hint: "Nhắc đến Multi-stage build (deps -> builder -> runner) và chế độ standalone output của Next.js (output: 'standalone') giúp giảm dung lượng image từ ~1GB xuống dưới 150MB.",
      contextWhyAsked: "Câu hỏi được hệ thống AI tự động sinh dựa trên Skill Gap được phát hiện giữa CV của bạn và JD."
    },
    {
      id: "q-4",
      questionNumber: 4,
      questionText: "Hãy chia sẻ một tình huống khi bạn gặp bất đồng ý kiến về giải pháp kỹ thuật với đồng nghiệp trong nhóm và cách bạn đã giải quyết để dự án đi đúng tiến độ?",
      category: "Behavioral" as const,
      targetSkill: "Team Collaboration & Communication",
      difficulty: "Easy" as const,
      hint: "Áp dụng phương pháp STAR (Situation, Task, Action, Result) để trả lời mạch lạc.",
      contextWhyAsked: "Đánh giá kỹ năng mềm và khả năng phối hợp nhóm theo tiêu chí tuyển dụng của công ty."
    }
  ],
  "job-2": [
    {
      id: "q-ai-1",
      questionNumber: 1,
      questionText: "Vị trí AI Web Application Engineer tại FPT đòi hỏi xử lý phản hồi từ LLM thời gian thực. Bạn sẽ thiết kế luồng hiển thị phản hồi dạng streaming (Server-Sent Events) từ Gemini API lên giao diện React như thế nào để đảm bảo mượt mà?",
      category: "Technical" as const,
      targetSkill: "LLM Streaming & Real-time UI",
      difficulty: "Medium" as const,
      hint: "Sử dụng ReadableStream, TextDecoderStream, cập nhật state từng chunk và dùng requestAnimationFrame nếu luồng text quá nhanh.",
      contextWhyAsked: "Dựa trên yêu cầu giao tiếp với Gemini API và trải nghiệm phản hồi AI trong JD."
    },
    {
      id: "q-ai-2",
      questionNumber: 2,
      questionText: "Hệ thống phát hiện Skill Gap của bạn là FastAPI và pgvector. Bạn có thể giải thích nguyên lý hoạt động của Semantic Search với Vector Embeddings và tại sao nó lại vượt trội hơn Full-text Search truyền thống?",
      category: "Skill Gap Deep-dive" as const,
      targetSkill: "Semantic Matching & Vector Search (Skill Gap)",
      difficulty: "Hard" as const,
      hint: "Giải thích về biểu diễn ngữ nghĩa trong không gian đa chiều, độ tương đồng Cosine (Cosine Similarity), và khả năng nhận diện các từ đồng nghĩa dù từ ngữ khác nhau hoàn toàn.",
      contextWhyAsked: "Câu hỏi kiểm tra khả năng bù đắp khoảng cách kỹ năng (Skill Gap) của ứng viên đối với yêu cầu lõi của đề tài."
    }
  ]
};

export const MOCK_INITIAL_INTERVIEW_SESSION: InterviewSession = {
  id: "session-demo-1",
  candidateId: "cand-1",
  jobId: "job-1",
  jobTitle: "Senior / Middle Frontend Engineer (React, Next.js)",
  company: "TechNova Solutions",
  cvId: "cv-1",
  status: "in-progress",
  startedAt: new Date().toISOString(),
  currentQuestionIndex: 0,
  questions: MOCK_INTERVIEW_QUESTIONS["job-1"],
  answers: {}
};
