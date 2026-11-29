/**
 * Curated suggestion dictionaries for JobMatch CV Studio.
 * Supports Vietnamese accent-insensitive matching and contextual role suggestions.
 */

export function normalizeVi(input: string): string {
  return (input || "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface SuggestionItem {
  value: string;
  subtitle?: string;
  keywords?: string[];
}

export const JOB_TITLES: SuggestionItem[] = [
  { value: "Frontend Engineer (React / Next.js)", subtitle: "IT & Phần mềm", keywords: ["fe", "web", "react"] },
  { value: "Backend Engineer (Java / Spring Boot)", subtitle: "IT & Phần mềm", keywords: ["be", "java", "api"] },
  { value: "Fullstack Software Engineer", subtitle: "IT & Phần mềm", keywords: ["fullstack", "web", "node"] },
  { value: "Mobile Developer (React Native / Flutter)", subtitle: "IT & Phần mềm", keywords: ["ios", "android", "app"] },
  { value: "AI / Machine Learning Engineer", subtitle: "Data & AI", keywords: ["llm", "python", "ai"] },
  { value: "Data Analyst / Business Intelligence", subtitle: "Data & AI", keywords: ["sql", "power bi", "tableau"] },
  { value: "Data Engineer", subtitle: "Data & AI", keywords: ["etl", "spark", "airflow"] },
  { value: "DevOps / Cloud Engineer", subtitle: "IT & Phần mềm", keywords: ["aws", "docker", "k8s"] },
  { value: "QA / QC Automation Engineer", subtitle: "IT & Phần mềm", keywords: ["tester", "selenium", "playwright"] },
  { value: "UI/UX Product Designer", subtitle: "Thiết kế & Sản phẩm", keywords: ["figma", "design system"] },
  { value: "Product Manager / Product Owner", subtitle: "Thiết kế & Sản phẩm", keywords: ["pm", "po", "agile"] },
  { value: "Business Analyst (IT BA)", subtitle: "Thiết kế & Sản phẩm", keywords: ["ba", "srs", "bpmn"] },
  { value: "Digital Marketing Specialist", subtitle: "Marketing", keywords: ["seo", "ads", "growth"] },
  { value: "Content Creator / Copywriter", subtitle: "Marketing", keywords: ["content", "social"] },
  { value: "Performance Marketing Executive", subtitle: "Marketing", keywords: ["facebook ads", "google ads"] },
  { value: "Business Development Executive", subtitle: "Kinh doanh", keywords: ["bd", "b2b", "sales"] },
  { value: "Account Executive / Key Account Manager", subtitle: "Kinh doanh", keywords: ["sales", "khach hang"] },
  { value: "Sales Executive / Tư vấn giải pháp", subtitle: "Kinh doanh", keywords: ["ban hang", "crm"] },
  { value: "HR Business Partner (HRBP)", subtitle: "Nhân sự", keywords: ["hr", "nhan su"] },
  { value: "Talent Acquisition / IT Recruiter", subtitle: "Nhân sự", keywords: ["tuyen dung", "headhunt"] },
  { value: "Chuyên viên Kế toán Tổng hợp", subtitle: "Tài chính & Kế toán", keywords: ["ke toan", "misa", "thue"] },
  { value: "Chuyên viên Kiểm toán (Audit)", subtitle: "Tài chính & Kế toán", keywords: ["audit", "acca", "big4"] },
  { value: "Financial Analyst / Phân tích Tài chính", subtitle: "Tài chính & Kế toán", keywords: ["finance", "cfa", "valuation"] },
  { value: "Operations / Supply Chain Specialist", subtitle: "Vận hành & Logistics", keywords: ["van hanh", "kho van"] },
  { value: "Project Manager / Scrum Master", subtitle: "Quản lý dự án", keywords: ["pmp", "scrum", "jira"] },
];

export const VIETNAM_LOCATIONS: SuggestionItem[] = [
  { value: "TP. Hồ Chí Minh", subtitle: "Miền Nam", keywords: ["hcm", "sai gon", "tphcm", "ho chi minh"] },
  { value: "Quận 1, TP. Hồ Chí Minh", subtitle: "TP. Hồ Chí Minh", keywords: ["q1", "hcm", "quan 1"] },
  { value: "Quận 3, TP. Hồ Chí Minh", subtitle: "TP. Hồ Chí Minh", keywords: ["q3", "hcm", "quan 3"] },
  { value: "Quận 7, TP. Hồ Chí Minh", subtitle: "TP. Hồ Chí Minh", keywords: ["q7", "phu my hung", "hcm"] },
  { value: "Bình Thạnh, TP. Hồ Chí Minh", subtitle: "TP. Hồ Chí Minh", keywords: ["binh thanh", "hcm"] },
  { value: "Tân Bình, TP. Hồ Chí Minh", subtitle: "TP. Hồ Chí Minh", keywords: ["tan binh", "hcm"] },
  { value: "TP. Thủ Đức, TP. Hồ Chí Minh", subtitle: "TP. Hồ Chí Minh", keywords: ["thu duc", "q2", "q9", "khu cong nghe cao"] },
  { value: "Hà Nội", subtitle: "Miền Bắc", keywords: ["hn", "ha noi", "hanoi"] },
  { value: "Cầu Giấy, Hà Nội", subtitle: "Hà Nội", keywords: ["cau giay", "duy tan", "hn"] },
  { value: "Ba Đình, Hà Nội", subtitle: "Hà Nội", keywords: ["ba dinh", "hn"] },
  { value: "Đống Đa, Hà Nội", subtitle: "Hà Nội", keywords: ["dong da", "hn"] },
  { value: "Nam Từ Liêm, Hà Nội", subtitle: "Hà Nội", keywords: ["my dinh", "nam tu liem", "hn"] },
  { value: "Thanh Xuân, Hà Nội", subtitle: "Hà Nội", keywords: ["thanh xuan", "hn"] },
  { value: "Hoàn Kiếm, Hà Nội", subtitle: "Hà Nội", keywords: ["hoan kiem", "hn"] },
  { value: "Đà Nẵng", subtitle: "Miền Trung", keywords: ["dn", "da nang", "danang"] },
  { value: "Hải Phòng", subtitle: "Miền Bắc", keywords: ["hp", "hai phong"] },
  { value: "Cần Thơ", subtitle: "Miền Tây", keywords: ["ct", "can tho"] },
  { value: "Bình Dương", subtitle: "Miền Nam", keywords: ["bd", "binh duong", "thu dau mot", "di an"] },
  { value: "Đồng Nai", subtitle: "Miền Nam", keywords: ["dong nai", "bien hoa"] },
  { value: "Bà Rịa - Vũng Tàu", subtitle: "Miền Nam", keywords: ["vung tau", "ba ria", "brvt"] },
  { value: "Khánh Hòa (Nha Trang)", subtitle: "Miền Trung", keywords: ["nha trang", "khanh hoa"] },
  { value: "Thừa Thiên Huế", subtitle: "Miền Trung", keywords: ["hue", "thua thien hue"] },
  { value: "Lâm Đồng (Đà Lạt)", subtitle: "Tây Nguyên", keywords: ["da lat", "lam dong"] },
  { value: "Bắc Ninh", subtitle: "Miền Bắc", keywords: ["bac ninh", "bn"] },
  { value: "Quảng Ninh", subtitle: "Miền Bắc", keywords: ["quang ninh", "ha long"] },
  { value: "Hải Dương", subtitle: "Miền Bắc", keywords: ["hai duong"] },
  { value: "Hưng Yên", subtitle: "Miền Bắc", keywords: ["hung yen", "ecopark"] },
  { value: "Vĩnh Phúc", subtitle: "Miền Bắc", keywords: ["vinh phuc", "vinh yen"] },
  { value: "Thái Nguyên", subtitle: "Miền Bắc", keywords: ["thai nguyen"] },
  { value: "Bắc Giang", subtitle: "Miền Bắc", keywords: ["bac giang"] },
  { value: "Thanh Hóa", subtitle: "Miền Trung", keywords: ["thanh hoa"] },
  { value: "Nghệ An (Vinh)", subtitle: "Miền Trung", keywords: ["nghe an", "vinh"] },
  { value: "Bình Định (Quy Nhơn)", subtitle: "Miền Trung", keywords: ["quy nhon", "binh dinh"] },
  { value: "Quảng Nam", subtitle: "Miền Trung", keywords: ["quang nam", "hoi an", "tam ky"] },
  { value: "Phú Yên", subtitle: "Miền Trung", keywords: ["phu yen", "tuy hoa"] },
  { value: "Đắk Lắk (Buôn Ma Thuột)", subtitle: "Tây Nguyên", keywords: ["dak lak", "buon ma thuot", "bmt"] },
  { value: "Long An", subtitle: "Miền Tây", keywords: ["long an", "tan an"] },
  { value: "Tiền Giang", subtitle: "Miền Tây", keywords: ["tien giang", "my tho"] },
  { value: "An Giang", subtitle: "Miền Tây", keywords: ["an giang", "long xuyen"] },
  { value: "Kiên Giang (Phú Quốc)", subtitle: "Miền Tây", keywords: ["kien giang", "phu quoc", "rach gia"] },
  { value: "Tây Ninh", subtitle: "Miền Nam", keywords: ["tay ninh"] },
  { value: "Làm việc từ xa (Remote)", subtitle: "Linh hoạt", keywords: ["remote", "wfh", "tu xa"] },
  { value: "Linh hoạt (Hybrid)", subtitle: "Linh hoạt", keywords: ["hybrid", "linh hoat"] },
];

export const VIETNAM_UNIVERSITIES: SuggestionItem[] = [
  { value: "Đại học Bách khoa TP.HCM (HCMUT)", subtitle: "ĐHQG TP.HCM", keywords: ["bach khoa", "bk", "hcmut"] },
  { value: "Đại học Bách khoa Hà Nội (HUST)", subtitle: "Hà Nội", keywords: ["bach khoa", "hust", "bkhn"] },
  { value: "Đại học Công nghệ Thông tin (UIT)", subtitle: "ĐHQG TP.HCM", keywords: ["uit", "cntt"] },
  { value: "Đại học Khoa học Tự nhiên TP.HCM (HCMUS)", subtitle: "ĐHQG TP.HCM", keywords: ["khtn", "hcmus"] },
  { value: "Đại học Công nghệ - ĐHQGHN (UET)", subtitle: "ĐHQG Hà Nội", keywords: ["uet", "vnu"] },
  { value: "Đại học FPT (FPT University)", subtitle: "Toàn quốc", keywords: ["fpt", "fu"] },
  { value: "Học viện Công nghệ Bưu chính Viễn thông (PTIT)", subtitle: "Hà Nội / TP.HCM", keywords: ["ptit", "buu chinh"] },
  { value: "Đại học Kinh tế Quốc dân (NEU)", subtitle: "Hà Nội", keywords: ["neu", "kinh te quoc dan"] },
  { value: "Đại học Ngoại thương (FTU)", subtitle: "Hà Nội / TP.HCM", keywords: ["ftu", "ngoai thuong"] },
  { value: "Đại học Kinh tế TP.HCM (UEH)", subtitle: "TP. Hồ Chí Minh", keywords: ["ueh", "kinh te"] },
  { value: "Đại học Kinh tế - Luật (UEL)", subtitle: "ĐHQG TP.HCM", keywords: ["uel"] },
  { value: "Đại học RMIT Việt Nam", subtitle: "TP.HCM / Hà Nội", keywords: ["rmit"] },
  { value: "Đại học Sư phạm Kỹ thuật TP.HCM (HCMUTE)", subtitle: "TP. Hồ Chí Minh", keywords: ["spkt", "hcmute"] },
  { value: "Đại học Tôn Đức Thắng (TDTU)", subtitle: "TP. Hồ Chí Minh", keywords: ["tdtu", "ton duc thang"] },
  { value: "Đại học Công nghiệp TP.HCM (IUH)", subtitle: "TP. Hồ Chí Minh", keywords: ["iuh", "cong nghiep"] },
  { value: "Đại học Công nghệ TP.HCM (HUTECH)", subtitle: "TP. Hồ Chí Minh", keywords: ["hutech"] },
  { value: "Đại học Giao thông Vận tải (UTC)", subtitle: "Hà Nội / TP.HCM", keywords: ["gtvt", "utc"] },
  { value: "Đại học Thương mại (TMU)", subtitle: "Hà Nội", keywords: ["thuong mai", "tmu"] },
  { value: "Học viện Ngân hàng (HVNH)", subtitle: "Hà Nội", keywords: ["ngan hang", "ba"] },
  { value: "Học viện Tài chính (AOF)", subtitle: "Hà Nội", keywords: ["tai chinh", "hvtc"] },
  { value: "Đại học Ngân hàng TP.HCM (HUB)", subtitle: "TP. Hồ Chí Minh", keywords: ["buh", "hub"] },
  { value: "Đại học Bách khoa Đà Nẵng (DUT)", subtitle: "Đà Nẵng", keywords: ["dut", "bkdn"] },
  { value: "Đại học Cần Thơ (CTU)", subtitle: "Cần Thơ", keywords: ["ctu", "can tho"] },
  { value: "Đại học Hoa Sen (HSU)", subtitle: "TP. Hồ Chí Minh", keywords: ["hoa sen", "hsu"] },
  { value: "Đại học Văn Lang (VLU)", subtitle: "TP. Hồ Chí Minh", keywords: ["van lang", "vlu"] },
  { value: "Đại học Quốc tế - ĐHQG TP.HCM (IU)", subtitle: "TP. Hồ Chí Minh", keywords: ["iu", "hcmiu"] },
  { value: "Đại học Khoa học Tự nhiên - ĐHQGHN (HUS)", subtitle: "Hà Nội", keywords: ["hus", "tu nhien"] },
  { value: "Đại học Mở TP.HCM (OU)", subtitle: "TP. Hồ Chí Minh", keywords: ["ou", "mo"] },
  { value: "Cao đẳng FPT Polytechnic", subtitle: "Toàn quốc", keywords: ["fpoly", "polytechnic"] },
];

export const DEGREES_AND_MAJORS: SuggestionItem[] = [
  { value: "Kỹ sư Công nghệ Thông tin", subtitle: "IT & Phần mềm", keywords: ["cntt", "it", "software"] },
  { value: "Cử nhân Khoa học Máy tính", subtitle: "IT & AI", keywords: ["cs", "computer science"] },
  { value: "Kỹ sư Kỹ thuật Phần mềm", subtitle: "IT & Phần mềm", keywords: ["se", "software engineering"] },
  { value: "Cử nhân Hệ thống Thông tin Quản lý", subtitle: "IT & Kinh doanh", keywords: ["mis", "httt"] },
  { value: "Kỹ sư Trí tuệ Nhân tạo & Khoa học Dữ liệu", subtitle: "Data & AI", keywords: ["ai", "data science"] },
  { value: "Kỹ sư An toàn Thông tin", subtitle: "An ninh mạng", keywords: ["cyber", "attt"] },
  { value: "Cử nhân Thiết kế Đồ họa / UI-UX", subtitle: "Thiết kế", keywords: ["design", "do hoa"] },
  { value: "Cử nhân Quản trị Kinh doanh", subtitle: "Kinh doanh", keywords: ["qtkd", "bba"] },
  { value: "Cử nhân Marketing / Truyền thông Đa phương tiện", subtitle: "Marketing", keywords: ["marketing", "media"] },
  { value: "Cử nhân Thương mại Điện tử", subtitle: "Kinh doanh số", keywords: ["tmdt", "ecommerce"] },
  { value: "Cử nhân Kinh doanh Quốc tế", subtitle: "Kinh doanh", keywords: ["kdqt", "international business"] },
  { value: "Cử nhân Tài chính - Ngân hàng", subtitle: "Tài chính", keywords: ["tcnh", "finance"] },
  { value: "Cử nhân Kế toán - Kiểm toán", subtitle: "Kế toán", keywords: ["ke toan", "kiem toan"] },
  { value: "Cử nhân Quản trị Nhân lực", subtitle: "Nhân sự", keywords: ["hr", "nhan luc"] },
  { value: "Cử nhân Logistics & Quản lý Chuỗi cung ứng", subtitle: "Vận hành", keywords: ["logistics", "supply chain"] },
  { value: "Cử nhân Ngôn ngữ Anh", subtitle: "Ngoại ngữ", keywords: ["tieng anh", "english"] },
  { value: "Thạc sĩ Quản trị Kinh doanh (MBA)", subtitle: "Sau đại học", keywords: ["mba", "master"] },
  { value: "Thạc sĩ Khoa học Máy tính", subtitle: "Sau đại học", keywords: ["master cs"] },
];

export const EDUCATION_YEARS_PRESETS = [
  "2022 - 2026",
  "2021 - 2025",
  "2020 - 2024",
  "2019 - 2023",
  "2018 - 2022",
  "2023 - Hiện tại",
];

export const EXPERIENCE_DURATION_PRESETS = [
  "01/2024 - Hiện tại",
  "06/2023 - Hiện tại",
  "2022 - Hiện tại",
  "2021 - 2024",
  "06/2024 - 09/2024 (Thực tập)",
];

export const SKILL_CATEGORIES: Array<{
  id: string;
  label: string;
  skills: string[];
}> = [
  {
    id: "it",
    label: "IT & Software",
    skills: [
      "React", "Next.js", "TypeScript", "JavaScript", "Tailwind CSS", "Node.js",
      "Java", "Spring Boot", "Python", "FastAPI", "Go", "C# / .NET",
      "PostgreSQL", "MySQL", "MongoDB", "Redis", "Docker", "Kubernetes",
      "AWS", "CI/CD", "Git", "RESTful API", "GraphQL", "Microservices",
    ],
  },
  {
    id: "data",
    label: "Data & AI",
    skills: [
      "Python", "SQL", "Power BI", "Tableau", "Excel nâng cao", "Pandas / NumPy",
      "PyTorch", "LangChain", "LLM / Prompt Engineering", "RAG", "ETL Pipeline",
      "Apache Spark", "Airflow", "BigQuery", "A/B Testing", "Data Modeling",
    ],
  },
  {
    id: "design",
    label: "Design & Product",
    skills: [
      "Figma", "UI/UX Design", "Design System", "Wireframing", "Prototyping",
      "User Research", "Usability Testing", "Product Strategy", "Agile / Scrum",
      "Jira / Linear", "SQL cơ bản", "PRD Writing", "Adobe Illustrator",
    ],
  },
  {
    id: "business",
    label: "Kinh doanh & Marketing",
    skills: [
      "B2B Sales", "Đàm phán thương mại", "CRM (Salesforce / HubSpot)", "Phát triển đối tác",
      "SEO / SEM", "Google Ads", "Meta Ads", "TikTok Ads", "Content Marketing",
      "Google Analytics 4", "Social Media Strategy", "Lập kế hoạch chiến dịch", "Nghiên cứu thị trường",
    ],
  },
  {
    id: "finance",
    label: "Tài chính, Kế toán & HR",
    skills: [
      "Báo cáo tài chính", "Kế toán thuế", "MISA / FAST / SAP", "Kiểm toán nội bộ",
      "Phân tích tài chính", "Excel / VBA", "Tuyển dụng (Talent Acquisition)",
      "HRBP", "C&B / Tính lương", "Đào tạo & Phát triển (L&D)", "Luật Lao động",
    ],
  },
  {
    id: "soft",
    label: "Kỹ năng mềm",
    skills: [
      "Giao tiếp hiệu quả", "Làm việc nhóm", "Quản lý thời gian", "Giải quyết vấn đề",
      "Thuyết trình", "Tư duy phản biện", "Lãnh đạo đội nhóm", "Thích ứng nhanh",
    ],
  },
];

export const ALL_SKILL_SUGGESTIONS: SuggestionItem[] = Array.from(
  new Map(
    SKILL_CATEGORIES.flatMap((cat) =>
      cat.skills.map((skill) => [skill.toLowerCase(), { value: skill, subtitle: cat.label }])
    )
  ).values()
);

export function getContextualSkillSuggestions(jobTitle: string, existingSkills: string[]): string[] {
  const norm = normalizeVi(jobTitle);
  const existing = new Set(existingSkills.map((s) => s.toLowerCase()));

  let preferredCats: string[] = ["it", "soft"];
  if (/data|analyst|ai|ml|llm|bi/.test(norm)) {
    preferredCats = ["data", "it", "soft"];
  } else if (/design|ui|ux|product|ba/.test(norm)) {
    preferredCats = ["design", "it", "soft"];
  } else if (/market|sales|business|bd|growth|content|account/.test(norm)) {
    preferredCats = ["business", "soft"];
  } else if (/ke toan|kiem toan|audit|finance|tai chinh|hr|nhan su|tuyen dung/.test(norm)) {
    preferredCats = ["finance", "soft"];
  }

  const ordered = preferredCats.flatMap(
    (id) => SKILL_CATEGORIES.find((c) => c.id === id)?.skills || []
  );
  return ordered.filter((skill) => !existing.has(skill.toLowerCase())).slice(0, 12);
}

export const CERTIFICATIONS_SUGGESTIONS: SuggestionItem[] = [
  { value: "IELTS 7.0", subtitle: "Ngoại ngữ" },
  { value: "IELTS 7.5", subtitle: "Ngoại ngữ" },
  { value: "TOEIC 800+", subtitle: "Ngoại ngữ" },
  { value: "TOEIC 900+", subtitle: "Ngoại ngữ" },
  { value: "JLPT N2", subtitle: "Tiếng Nhật" },
  { value: "HSK 5", subtitle: "Tiếng Trung" },
  { value: "AWS Certified Solutions Architect", subtitle: "Cloud" },
  { value: "AWS Certified Cloud Practitioner", subtitle: "Cloud" },
  { value: "Google Data Analytics Professional Certificate", subtitle: "Data" },
  { value: "Google UX Design Professional Certificate", subtitle: "Design" },
  { value: "Professional Scrum Master (PSM I)", subtitle: "Agile / PM" },
  { value: "PMP (Project Management Professional)", subtitle: "Quản lý dự án" },
  { value: "ACCA (Association of Chartered Certified Accountants)", subtitle: "Kiểm toán / Kế toán" },
  { value: "CFA Level I", subtitle: "Tài chính" },
  { value: "ISTQB Foundation Level", subtitle: "QA / Testing" },
];

export const LANGUAGES_SUGGESTIONS: SuggestionItem[] = [
  { value: "Tiếng Việt (Bản ngữ)", subtitle: "Mức độ thành thạo" },
  { value: "Tiếng Anh (Giao tiếp chuyên nghiệp / IELTS 7.0)", subtitle: "Ngoại ngữ phổ biến" },
  { value: "Tiếng Anh (Đọc hiểu tài liệu kỹ thuật tốt)", subtitle: "IT / Kỹ thuật" },
  { value: "Tiếng Anh (Thành thạo - C1)", subtitle: "Trình độ cao" },
  { value: "Tiếng Nhật (JLPT N2)", subtitle: "Ngoại ngữ" },
  { value: "Tiếng Nhật (JLPT N3)", subtitle: "Ngoại ngữ" },
  { value: "Tiếng Hàn (TOPIK 4)", subtitle: "Ngoại ngữ" },
  { value: "Tiếng Trung (HSK 5)", subtitle: "Ngoại ngữ" },
];

export const DEGREE_TYPES: SuggestionItem[] = [
  { value: "Cử nhân", subtitle: "Đại học (Bachelor)", keywords: ["cu nhan", "bachelor", "dai hoc"] },
  { value: "Kỹ sư", subtitle: "Đại học (Engineer)", keywords: ["ky su", "engineer", "dai hoc"] },
  { value: "Thạc sĩ", subtitle: "Sau đại học (Master / MBA)", keywords: ["thac si", "master", "mba"] },
  { value: "Tiến sĩ", subtitle: "Sau đại học (PhD)", keywords: ["tien si", "phd"] },
  { value: "Cao đẳng", subtitle: "College", keywords: ["cao dang", "college"] },
  { value: "Trung cấp", subtitle: "Trung cấp nghề", keywords: ["trung cap"] },
  { value: "Chứng chỉ nghề / Bootcamp", subtitle: "Đào tạo chuyên sâu", keywords: ["bootcamp", "chung chi"] },
];

export const FIELD_OF_STUDY_SUGGESTIONS: SuggestionItem[] = [
  { value: "Công nghệ Thông tin", subtitle: "IT & Phần mềm", keywords: ["cntt", "it", "information technology"] },
  { value: "Khoa học Máy tính", subtitle: "IT & AI", keywords: ["cs", "computer science"] },
  { value: "Kỹ thuật Phần mềm", subtitle: "IT & Phần mềm", keywords: ["se", "software engineering"] },
  { value: "Trí tuệ Nhân tạo & Khoa học Dữ liệu", subtitle: "Data & AI", keywords: ["ai", "data science", "ml"] },
  { value: "Hệ thống Thông tin Quản lý", subtitle: "IT & Kinh doanh", keywords: ["mis", "httt"] },
  { value: "An toàn Thông tin", subtitle: "An ninh mạng", keywords: ["attt", "cyber security"] },
  { value: "Kỹ thuật Máy tính / Điện tử Viễn thông", subtitle: "Phần cứng & Nhúng", keywords: ["dtvt", "embedded", "iot"] },
  { value: "Thiết kế Đồ họa / UI-UX", subtitle: "Thiết kế", keywords: ["design", "do hoa", "ui ux"] },
  { value: "Quản trị Kinh doanh", subtitle: "Kinh doanh", keywords: ["qtkd", "bba", "business"] },
  { value: "Marketing / Truyền thông Đa phương tiện", subtitle: "Marketing", keywords: ["marketing", "pr", "media"] },
  { value: "Thương mại Điện tử", subtitle: "Kinh doanh số", keywords: ["tmdt", "ecommerce"] },
  { value: "Kinh doanh Quốc tế", subtitle: "Kinh doanh", keywords: ["kdqt", "international business"] },
  { value: "Tài chính - Ngân hàng", subtitle: "Tài chính", keywords: ["tcnh", "finance", "banking"] },
  { value: "Kế toán - Kiểm toán", subtitle: "Kế toán", keywords: ["ke toan", "kiem toan", "audit"] },
  { value: "Kinh tế Đối ngoại / Kinh tế học", subtitle: "Kinh tế", keywords: ["kinh te", "economics"] },
  { value: "Quản trị Nhân lực", subtitle: "Nhân sự", keywords: ["hr", "nhan luc", "nhan su"] },
  { value: "Logistics & Quản lý Chuỗi cung ứng", subtitle: "Vận hành", keywords: ["logistics", "supply chain"] },
  { value: "Ngôn ngữ Anh", subtitle: "Ngoại ngữ", keywords: ["tieng anh", "english"] },
  { value: "Ngôn ngữ Nhật / Hàn / Trung", subtitle: "Ngoại ngữ", keywords: ["tieng nhat", "tieng han", "tieng trung"] },
  { value: "Luật Kinh tế", subtitle: "Pháp lý", keywords: ["luat", "law"] },
];

export const CERTIFICATION_ISSUERS: SuggestionItem[] = [
  { value: "Amazon Web Services (AWS)", subtitle: "Cloud", keywords: ["aws", "amazon"] },
  { value: "Google", subtitle: "Cloud / Data / UX", keywords: ["google", "gcp"] },
  { value: "Microsoft", subtitle: "Azure / Office", keywords: ["microsoft", "azure"] },
  { value: "Meta", subtitle: "Frontend / Marketing", keywords: ["meta", "facebook"] },
  { value: "British Council", subtitle: "IELTS", keywords: ["ielts", "british council"] },
  { value: "IDP Education", subtitle: "IELTS", keywords: ["ielts", "idp"] },
  { value: "IIG Việt Nam (ETS)", subtitle: "TOEIC / TOEFL", keywords: ["toeic", "iig", "ets"] },
  { value: "Scrum.org", subtitle: "Agile / Scrum", keywords: ["psm", "scrum"] },
  { value: "Project Management Institute (PMI)", subtitle: "PMP / CAPM", keywords: ["pmi", "pmp"] },
  { value: "ACCA", subtitle: "Kế toán / Kiểm toán", keywords: ["acca"] },
  { value: "CFA Institute", subtitle: "Tài chính", keywords: ["cfa"] },
  { value: "ISTQB", subtitle: "QA / Testing", keywords: ["istqb", "tester"] },
  { value: "Cisco", subtitle: "Networking", keywords: ["ccna", "cisco"] },
  { value: "Oracle", subtitle: "Java / Database", keywords: ["ocp", "oracle", "java"] },
  { value: "The Japan Foundation", subtitle: "JLPT", keywords: ["jlpt", "tieng nhat"] },
  { value: "Coursera / DeepLearning.AI", subtitle: "AI & Tech", keywords: ["coursera", "deeplearning"] },
];

export const LANGUAGE_NAMES: SuggestionItem[] = [
  { value: "Tiếng Anh", subtitle: "English", keywords: ["english", "anh", "en"] },
  { value: "Tiếng Việt", subtitle: "Vietnamese", keywords: ["vietnamese", "viet", "vi"] },
  { value: "Tiếng Nhật", subtitle: "Japanese", keywords: ["japanese", "nhat", "jlpt"] },
  { value: "Tiếng Trung", subtitle: "Chinese", keywords: ["chinese", "trung", "hsk"] },
  { value: "Tiếng Hàn", subtitle: "Korean", keywords: ["korean", "han", "topik"] },
  { value: "Tiếng Pháp", subtitle: "French", keywords: ["french", "phap"] },
  { value: "Tiếng Đức", subtitle: "German", keywords: ["german", "duc"] },
  { value: "Tiếng Tây Ban Nha", subtitle: "Spanish", keywords: ["spanish", "tay ban nha"] },
];

export const SALARY_EXPECTATIONS: SuggestionItem[] = [
  { value: "Thỏa thuận", subtitle: "Linh hoạt theo năng lực", keywords: ["thoa thuan", "negotiable"] },
  { value: "8,000,000 - 12,000,000 VNĐ", subtitle: "Fresher / Junior", keywords: ["8", "10", "12", "fresher"] },
  { value: "12,000,000 - 18,000,000 VNĐ", subtitle: "Junior", keywords: ["12", "15", "18", "junior"] },
  { value: "18,000,000 - 25,000,000 VNĐ", subtitle: "Middle", keywords: ["18", "20", "25", "middle"] },
  { value: "25,000,000 - 35,000,000 VNĐ", subtitle: "Middle / Senior", keywords: ["25", "30", "35", "senior"] },
  { value: "35,000,000 - 50,000,000 VNĐ", subtitle: "Senior", keywords: ["35", "40", "50", "senior"] },
  { value: "50,000,000 - 70,000,000 VNĐ", subtitle: "Lead / Manager", keywords: ["50", "60", "70", "lead"] },
  { value: "Trên 70,000,000 VNĐ", subtitle: "Principal / Director", keywords: ["70", "100", "director"] },
  { value: "$1,000 - $1,500 / tháng", subtitle: "USD", keywords: ["usd", "1000", "1500"] },
  { value: "$1,500 - $2,500 / tháng", subtitle: "USD", keywords: ["usd", "2000", "2500"] },
  { value: "$2,500 - $4,000 / tháng", subtitle: "USD", keywords: ["usd", "3000", "4000"] },
];

export const WORK_PREFERENCES: SuggestionItem[] = [
  { value: "Toàn thời gian (Full-time)", subtitle: "Tại văn phòng / Linh hoạt", keywords: ["fulltime", "full-time", "toan thoi gian"] },
  { value: "Làm việc kết hợp (Hybrid)", subtitle: "Văn phòng + Từ xa", keywords: ["hybrid", "ket hop", "linh hoat"] },
  { value: "Làm việc từ xa (Remote)", subtitle: "100% Online", keywords: ["remote", "wfh", "tu xa"] },
  { value: "Toàn thời gian (Full-time) / Hybrid", subtitle: "Phổ biến nhất", keywords: ["fulltime", "hybrid"] },
  { value: "Bán thời gian (Part-time)", subtitle: "Linh hoạt giờ giấc", keywords: ["parttime", "part-time", "ban thoi gian"] },
  { value: "Thực tập (Internship)", subtitle: "Sinh viên / Mới tốt nghiệp", keywords: ["intern", "thuc tap"] },
  { value: "Hợp đồng dự án (Contract / Freelance)", subtitle: "Theo dự án", keywords: ["contract", "freelance", "du an"] },
];

export const JOB_SEARCH_SUGGESTIONS: SuggestionItem[] = Array.from(
  new Map(
    [
      ...JOB_TITLES.map((item) => ({
        ...item,
        value: item.value.replace(/\s*\([^)]*\)\s*/g, "").trim(),
      })),
      ...ALL_SKILL_SUGGESTIONS,
    ].map((item) => [item.value.toLowerCase(), item])
  ).values()
);

export const TECH_STACK_SUGGESTIONS = [
  "React", "Next.js", "TypeScript", "Node.js", "Java Spring Boot",
  "Python / FastAPI", "PostgreSQL", "Redis", "Docker", "Tailwind CSS", "Figma", "OpenAI / Gemini API",
];

export const SUMMARY_TEMPLATES: Array<{ label: string; text: (title?: string) => string }> = [
  {
    label: "Sinh viên / Fresher",
    text: (title) =>
      `Sinh viên tốt nghiệp loại Khá/Giỏi, có nền tảng kiến thức vững vàng cho vị trí ${
        title || "chuyên viên"
      }. Đã thực hiện nhiều dự án thực tế, chủ động học hỏi công nghệ mới và mong muốn đóng góp giá trị bền vững cho đội ngũ sản phẩm.`,
  },
  {
    label: "Đã có 2-4 năm kinh nghiệm",
    text: (title) =>
      `Chuyên viên ${
        title || "phát triển sản phẩm"
      } với hơn 2 năm kinh nghiệm thực chiến trong xây dựng, tối ưu hiệu năng và phối hợp đa phòng ban. Tập trung vào kết quả đo lường được, chất lượng sản phẩm và giải quyết bài toán kinh doanh thực tế.`,
  },
  {
    label: "Senior / Trưởng nhóm",
    text: (title) =>
      `Nhân sự cấp cao vị trí ${
        title || "Tech Lead / Quản lý"
      } với hơn 5 năm dẫn dắt đội ngũ, thiết kế kiến trúc hệ thống quy mô lớn và tối ưu quy trình vận hành. Hướng tới vai trò dẫn dắt chiến lược và nâng cao năng lực đội ngũ.`,
  },
  {
    label: "Chuyển ngành / Đa năng",
    text: (title) =>
      `Ứng viên có tư duy phân tích logic và nền tảng thực tế linh hoạt, đang tập trung phát triển chuyên sâu ở vị trí ${
        title || "mục tiêu"
      }. Sẵn sàng tiếp thu nhanh quy trình mới và cam kết hiệu suất công việc cao.`,
  },
];

export function getExperienceBulletSuggestions(roleOrTitle: string): string[] {
  const norm = normalizeVi(roleOrTitle);
  if (/market|content|seo|growth/.test(norm)) {
    return [
      "Lập kế hoạch và triển khai chiến dịch đa kênh, giúp tăng 35% lượng khách hàng tiềm năng chất lượng (MQL).",
      "Tối ưu hóa chi phí quảng cáo (ROAS/CPA) giảm 18% ngân sách trong khi vẫn duy trì doanh số mục tiêu.",
      "Phân tích hành vi người dùng qua Google Analytics 4 và phối hợp thiết kế tối ưu tỷ lệ chuyển đổi landing page.",
    ];
  }
  if (/sales|bd|business|account/.test(norm)) {
    return [
      "Tìm kiếm, đàm phán và ký kết hợp đồng với hơn 30 khách hàng doanh nghiệp mới, đạt 120% KPI doanh số quý.",
      "Xây dựng và duy trì mối quan hệ dài hạn với khách hàng trọng điểm trên hệ thống CRM.",
      "Phân tích thị trường và đề xuất gói giải pháp phù hợp, nâng tỷ lệ gia hạn hợp đồng lên 92%.",
    ];
  }
  if (/audit|ke toan|kiem toan|finance|tai chinh/.test(norm)) {
    return [
      "Thực hiện đối chiếu sổ sách, kiểm tra chứng từ và lập báo cáo tài chính định kỳ đúng hạn, sai sót 0%.",
      "Phân tích biến động chi phí và đề xuất tối ưu quy trình kiểm soát nội bộ cho các phòng ban.",
      "Phối hợp kiểm toán độc lập và chuẩn hóa hồ sơ thuế, hóa đơn điện tử theo quy định hiện hành.",
    ];
  }
  if (/data|analyst|ai/.test(norm)) {
    return [
      "Xây dựng dashboard phân tích tự động bằng SQL và Power BI giúp ban lãnh đạo theo dõi KPI theo thời gian thực.",
      "Làm sạch và tổng hợp dữ liệu từ nhiều nguồn, rút ngắn 40% thời gian lập báo cáo hàng tuần.",
      "Thiết kế mô hình phân tích/thử nghiệm A/B giúp cải thiện 15% tỷ lệ giữ chân người dùng.",
    ];
  }
  return [
    "Thiết kế, phát triển và bảo trì các tính năng cốt lõi giúp cải thiện 30% hiệu năng và trải nghiệm người dùng.",
    "Phối hợp chặt chẽ cùng đội ngũ Product, Design và QA để bàn giao đúng tiến độ Sprint với chất lượng code sạch.",
    "Tự động hóa quy trình kiểm thử và rà soát mã nguồn, giảm 25% lỗi phát sinh trên môi trường production.",
  ];
}
