"""Domain Vocabulary & Context Extractor for Dynamic Speech-to-Text (STT) Adaptation.

Provides 3-Tier Dynamic Vocabulary and System Instruction adaptation for STT (gemini-3.5-transcribe-live)
and interview prompts across all job industries (IT, Marketing, Finance/Accounting, HR, Sales, Design,
Healthcare, Logistics, Engineering, and General).
"""

from __future__ import annotations

import logging
import re
from typing import Any

logger = logging.getLogger(__name__)

# ==============================================================================
# Tier 1: Workplace Core Vocabulary (Common to all industries and interview settings)
# ==============================================================================
WORKPLACE_CORE_VOCABULARY: list[str] = [
    "CV", "JD", "Portfolio", "KPI", "OKR", "Deadline", "Target", "Budget",
    "Ngân sách", "Feedback", "Phản hồi", "Report", "Báo cáo", "Meeting",
    "Teamwork", "Làm việc nhóm", "Brainstorming", "Timeline", "Milestone",
    "Onboarding", "Offboarding", "Probation", "Thử việc", "Performance",
    "Hiệu suất", "Stakeholder", "Review", "Work ethic", "SOP",
]

# ==============================================================================
# Tier 2: Domain Baseline Dictionaries (Pre-calibrated by industry)
# ==============================================================================
DOMAIN_BASELINE_DICTIONARIES: dict[str, list[str]] = {
    "MARKETING": [
        "SEO", "SEM", "CPC", "CPM", "CTR", "CPA", "CPL", "ROI", "ROAS",
        "KOL", "KOC", "Influencer", "Conversion Rate", "Tỷ lệ chuyển đổi",
        "Lead", "Sales Funnel", "Phễu chuyển đổi", "Retargeting", "Remarketing",
        "Brief", "Storytelling", "Inbound Marketing", "Outbound Marketing",
        "TikTok Ads", "Meta Ads", "Facebook Ads", "Google Ads", "Google Analytics",
        "GA4", "Content Strategy", "Copywriting", "A/B Testing", "Landing Page",
        "Brand Awareness", "Reach", "Impression", "Engagement Rate", "Omnichannel",
        "Customer Journey", "Target Audience", "Call to Action", "CTA",
    ],
    "FINANCE": [
        "BCTC", "Báo cáo tài chính", "P&L", "EBITDA", "Cash Flow", "Dòng tiền",
        "Khấu hao", "Depreciation", "Amortization", "Doanh thu", "Lợi nhuận gộp",
        "Lợi nhuận ròng", "Gross Margin", "Net Margin", "Bảng cân đối kế toán",
        "Balance Sheet", "Kiểm toán", "Audit", "Thuế TNDN", "Thuế GTGT", "VAT",
        "Hóa đơn điện tử", "MISA", "SAP", "ERP", "IFRS", "VAS", "GAAP",
        "Sổ cái", "General Ledger", "Định khoản", "Công nợ", "Accounts Payable",
        "Accounts Receivable", "AP/AR", "Hạch toán", "Báo cáo lưu chuyển tiền tệ",
        "Kê khai thuế", "Quyết toán thuế", "Working Capital", "Vốn lưu động",
    ],
    "HR": [
        "Tuyển dụng", "Headhunt", "Talent Acquisition", "C&B", "Compensation and Benefits",
        "L&D", "Learning and Development", "Onboarding", "Offboarding", "BHXH",
        "BHYT", "BHTN", "Hợp đồng lao động", "Luật Lao động", "Employee Engagement",
        "Retention Rate", "Turnover Rate", "3P", "Lương 3P", "Văn hóa doanh nghiệp",
        "Sourcing", "Screening", "Talent Pool", "HRBP", "Human Resource Business Partner",
        "Đánh giá năng lực", "Mô tả công việc", "Quy chế lương", "Quan hệ lao động",
    ],
    "SALES": [
        "B2B", "B2C", "B2G", "Sales Pipeline", "Cold call", "Warm lead",
        "Upsell", "Cross-sell", "Chốt sale", "Doanh số", "Lead qualification",
        "CRM", "Salesforce", "HubSpot", "Sales Pitch", "Demo", "Proposal",
        "Hợp đồng kinh tế", "Báo giá", "Quotation", "KPI doanh số", "Target",
        "Khách hàng tiềm năng", "Closing rate", "Account Executive", "SDR",
        "Phễu bán hàng", "Thương lượng", "Đàm phán", "Customer Retention",
    ],
    "DESIGN": [
        "UI", "UX", "UI/UX", "Wireframe", "Prototype", "Mockup", "Typography",
        "Layout", "Grid System", "Figma", "Adobe XD", "Photoshop", "Illustrator",
        "After Effects", "Design System", "User Journey", "Usability Testing",
        "User Persona", "Information Architecture", "Vector", "Render",
        "Color Palette", "Responsive Design", "Interaction Design", "Motion Graphic",
    ],
    "HEALTHCARE": [
        "Lâm sàng", "Cận lâm sàng", "Chẩn đoán", "Phác đồ điều trị", "Dược động học",
        "Dược lực học", "Kháng sinh", "Triệu chứng", "Bệnh án", "FDA", "GMP",
        "GSP", "GLP", "GDP", "Kê đơn", "Dược liệu", "Tác dụng phụ", "Chỉ định",
        "Chống chỉ định", "Nội khoa", "Ngoại khoa", "Xét nghiệm", "Hồ sơ bệnh án",
    ],
    "LOGISTICS": [
        "Supply Chain", "Chuỗi cung ứng", "Logistics", "Kho bãi", "Warehouse",
        "Vận tải", "Transportation", "Xuất nhập khẩu", "Import Export", "Hải quan",
        "Customs Clearance", "CO", "CQ", "Bill of Lading", "B/L", "Incoterms",
        "FOB", "CIF", "EXW", "Tồn kho", "Inventory", "FIFO", "LIFO", "3PL", "4PL",
        "SCM", "Lead time", "PO", "Purchase Order", "Giao nhận hàng hóa",
    ],
    "ENGINEERING": [
        "AutoCAD", "SolidWorks", "Revit", "BIM", "Dự toán", "Bóc tách khối lượng",
        "Giám sát thi công", "HSE", "ISO 9001", "QC/QA", "KCS", "Bảo trì",
        "Maintenance", "PLC", "SCADA", "Vận hành máy", "An toàn lao động",
        "Tiêu chuẩn kỹ thuật", "Bản vẽ hoàn công", "Hồ sơ nghiệm thu",
    ],
    "IT": [
        "cache", "caching", "Redis", "Kafka", "RabbitMQ", "Memcached",
        "đa hình", "kế thừa", "đóng gói", "trừu tượng", "tính đa hình",
        "polymorphism", "inheritance", "encapsulation", "abstraction",
        "rate limit", "rate limiter", "rate limiting", "throttling", "token bucket", "leaky bucket",
        "deadlock", "transaction", "ACID", "indexing", "B-tree", "hash index",
        "optimistic locking", "pessimistic locking", "distributed locking", "concurrency control",
        "khóa lạc quan", "khóa bi quan", "khóa phân tán", "SELECT FOR UPDATE", "two-phase locking", "2PL",
        "isolation level", "read committed", "repeatable read", "serializable",
        "dirty read", "phantom read", "non-repeatable read", "mutex", "semaphore",
        "microservices", "Docker", "Kubernetes", "container", "RESTful API", "REST API", "gRPC", "GraphQL",
        "Spring Boot", "Spring Data JPA", "Hibernate", "PostgreSQL", "MySQL", "MongoDB", "NoSQL",
        "ORM", "JPA", "CI/CD", "Git", "GitHub", "GitLab", "unit test", "integration test",
        "OOP", "SOLID", "Clean Architecture", "design pattern", "singleton", "factory",
    ],
}

# Domain detection keyword mapping based on job titles and skills
DOMAIN_KEYWORDS: dict[str, list[str]] = {
    "MARKETING": [
        "marketing", "seo", "sem", "content", "copywriter", "media", "brand",
        "quảng cáo", "truyền thông", "kỹ thuật số", "digital", "social media",
    ],
    "FINANCE": [
        "kế toán", "kiểm toán", "tài chính", "finance", "financial", "accountant", "accounting",
        "auditor", "thuế", "tax", "bctc", "thủ quỹ", "ngân hàng", "banking", "p&l", "cash flow",
    ],
    "HR": [
        "nhân sự", "hr", "tuyển dụng", "recruitment", "talent", "c&b", "l&d",
        "đào tạo", "nhân sự", "human resources", "headhunt",
    ],
    "SALES": [
        "sales", "bán hàng", "kinh doanh", "business development", "account executive",
        "sdr", "telesales", "tư vấn bán hàng", "thị trường",
    ],
    "DESIGN": [
        "thiết kế", "design", "ui", "ux", "ui/ux", "graphic", "đồ họa",
        "figma", "illustrator", "photoshop", "art director",
    ],
    "HEALTHCARE": [
        "bác sĩ", "y sĩ", "dược sĩ", "điều dưỡng", "y tế", "healthcare",
        "medical", "doctor", "pharmacist", "nurse", "bệnh viện", "phòng khám",
    ],
    "LOGISTICS": [
        "logistics", "kho vận", "chuỗi cung ứng", "supply chain", "xuất nhập khẩu",
        "forwarder", "kho bãi", "customs", "hải quan",
    ],
    "ENGINEERING": [
        "xây dựng", "cơ khí", "điện", "cơ điện", "civil", "mechanical", "electrical",
        "autocad", "kỹ sư xây dựng", "giám sát", "thi công",
    ],
    "IT": [
        "developer", "engineer", "software", "backend", "frontend", "fullstack",
        "devops", "cloud", "data", "qa", "tester", "lập trình", "lập trình viên",
        "phần mềm", "cntt", "it", "java", "python", "golang", "nodejs", "react",
    ],
}

NON_DOMAIN_STOPWORDS = {
    "AND", "FOR", "THE", "WITH", "FROM", "VÀ", "CHO", "VỚI", "TỪ", "CỦA",
    "KHI", "NẾU", "TRONG", "THEO", "CÁC", "NHỮNG", "MỘT", "ĐƯỢC", "LÀ",
    "CÓ", "KHÔNG", "BẠN", "TÔI", "CHÚNG", "TA", "THIS", "THAT", "HAVE",
}


def detect_domain(
    job_title: str,
    skills: list[str] | None = None,
    description: str | None = None,
) -> str:
    """Detect primary industry domain based on job title, skills, and description."""
    text_corpus = f"{job_title or ''} {' '.join(skills or [])} {description or ''}".lower()

    # Score matches per domain
    scores: dict[str, int] = {}
    for domain, kws in DOMAIN_KEYWORDS.items():
        score = sum(1 for kw in kws if kw in text_corpus)
        if score > 0:
            # Extra weight if keyword is found directly in job_title
            title_lower = (job_title or "").lower()
            if any(kw in title_lower for kw in kws):
                score += 3
            scores[domain] = score

    if not scores:
        return "GENERAL"

    return max(scores, key=scores.get)  # type: ignore[arg-type]


def extract_acronyms_and_jargons(text: str) -> list[str]:
    """Extract candidate acronyms (2-6 uppercase alphanumeric chars) and technical terms from text."""
    if not text:
        return []
    # Find uppercase abbreviations: e.g., ROI, CTR, P&L, IFRS, GA4, CI/CD, OOP, REST
    raw_acronyms = re.findall(r"\b[A-Za-z0-9&/]{2,8}\b", text)
    results: list[str] = []
    seen: set[str] = set()

    for item in raw_acronyms:
        clean = item.strip()
        # Keep if it contains uppercase and is not a common language stopword
        if clean.upper() not in NON_DOMAIN_STOPWORDS:
            # If all uppercase (or letters with numbers/symbols like P&L, GA4, CI/CD)
            if any(c.isupper() for c in clean) and len(clean) >= 2:
                upper = clean.upper()
                if upper not in seen:
                    seen.add(upper)
                    results.append(clean)
    return results


def extract_domain_vocabulary(
    snapshot_data: dict[str, Any] | None,
    language: str = "vi",
) -> dict[str, Any]:
    """Extract 3-tier dynamic vocabulary and tailored STT System Instruction from session snapshot data.

    Returns:
        dict with keys:
            - custom_vocabulary: combined Tier 1 + Tier 2 + Tier 3 (deduplicated)
            - adaptation_phrases: high-priority Tier 2 + Tier 3 phrases
            - domain: detected domain name (e.g. MARKETING, FINANCE, IT, etc.)
            - job_title: job title extracted
            - system_instruction: dynamic STT prompt oriented towards the JD & domain
            - sample_keywords: top 10 keywords for prompt injection
    """
    snap = snapshot_data or {}
    job = snap.get("job") if isinstance(snap.get("job"), dict) else snap
    cand = snap.get("candidate") if isinstance(snap.get("candidate"), dict) else snap
    cv = snap.get("cv") if isinstance(snap.get("cv"), dict) else {}

    # Extract Job Title
    job_title = str(
        job.get("job_title")
        or job.get("jobTitle")
        or job.get("title")
        or snap.get("job_title")
        or snap.get("title")
        or ("Software Engineer" if language != "vi" else "Kỹ sư phần mềm")
    ).strip()

    # Extract Skills from JD
    jd_skills: list[str] = []
    raw_req = job.get("requirements")
    if isinstance(raw_req, list):
        for item in raw_req:
            if isinstance(item, dict):
                name = item.get("name") or item.get("skill_name") or item.get("skillName")
                if name:
                    jd_skills.append(str(name).strip())
            elif isinstance(item, str):
                jd_skills.append(item.strip())

    alt_skills = job.get("required_skills") or job.get("requiredSkills") or job.get("preferred_skills") or []
    if isinstance(alt_skills, list):
        for s in alt_skills:
            if isinstance(s, str) and s.strip():
                jd_skills.append(s.strip())
            elif isinstance(s, dict):
                name = s.get("name") or s.get("skill_name")
                if name:
                    jd_skills.append(str(name).strip())

    # Extract JD Description
    jd_desc = str(job.get("description") or job.get("desc") or "")

    # Extract Candidate & CV Skills / Projects
    cand_skills: list[str] = []
    c_skills_raw = cand.get("skills") or cv.get("skills") or []
    if isinstance(c_skills_raw, list):
        for s in c_skills_raw:
            if isinstance(s, str) and s.strip():
                cand_skills.append(s.strip())
            elif isinstance(s, dict):
                name = s.get("name") or s.get("skill_name")
                if name:
                    cand_skills.append(str(name).strip())

    cv_projects = cv.get("projects") or cand.get("projects") or []
    proj_names: list[str] = []
    if isinstance(cv_projects, list):
        for p in cv_projects:
            if isinstance(p, dict):
                p_name = p.get("name")
                if p_name:
                    proj_names.append(str(p_name).strip())
                techs = p.get("technologies") or []
                if isinstance(techs, list):
                    for t in techs:
                        if isinstance(t, str) and t.strip():
                            cand_skills.append(t.strip())

    # Detect domain
    domain = detect_domain(job_title, jd_skills + cand_skills, jd_desc)

    # 1. Tier 1: Workplace Core
    tier1 = list(WORKPLACE_CORE_VOCABULARY)

    # 2. Tier 2: Domain Baseline
    tier2 = list(DOMAIN_BASELINE_DICTIONARIES.get(domain, []))

    # 3. Tier 3: JD & CV Extracted (skills, acronyms, project names)
    tier3: list[str] = []
    seen_tier3: set[str] = set()

    for s in jd_skills + cand_skills + proj_names:
        clean = (s or "").strip()
        if clean and clean.casefold() not in seen_tier3:
            seen_tier3.add(clean.casefold())
            tier3.append(clean)

    # Extract acronyms from JD description
    if jd_desc:
        acronyms = extract_acronyms_and_jargons(jd_desc)
        for acr in acronyms:
            if acr.casefold() not in seen_tier3:
                seen_tier3.add(acr.casefold())
                tier3.append(acr)

    # Combine all tiers while deduplicating
    all_vocab: list[str] = []
    seen_all: set[str] = set()
    for word in tier3 + tier2 + tier1:
        clean_w = word.strip()
        if clean_w and clean_w.casefold() not in seen_all:
            seen_all.add(clean_w.casefold())
            all_vocab.append(clean_w)

    # High-priority adaptation phrases (Tier 2 + Tier 3)
    adaptation_phrases: list[str] = []
    seen_adapt: set[str] = set()
    for word in tier3 + tier2:
        clean_w = word.strip()
        if clean_w and clean_w.casefold() not in seen_adapt:
            seen_adapt.add(clean_w.casefold())
            adaptation_phrases.append(clean_w)

    # Sample keywords for system instruction prompt
    sample_pool = [w for w in tier3 + tier2 if len(w) >= 2]
    sample_keywords = sample_pool[:10] if sample_pool else tier1[:8]
    sample_str = ", ".join(sample_keywords)

    # Build Dynamic STT System Instruction (Bilingual: vi / en)
    norm_lang = "en" if str(language).strip().lower() in ("en", "english") else "vi"
    if norm_lang == "vi":
        stt_si = (
            f"Bạn là bộ nhận diện giọng nói (STT) chuyên nghiệp phục vụ phỏng vấn tuyển dụng vị trí '{job_title}'. "
            f"Nhiệm vụ: Chuyển đổi chính xác âm thanh phát ngôn của ứng viên thành văn bản tiếng Việt. "
            f"Hãy nhận diện chính xác các thuật ngữ chuyên môn, từ viết tắt và tên công cụ thuộc ngành nghề '{job_title}' "
            f"(ví dụ: {sample_str}). "
            f"Khi ứng viên phát âm các thuật ngữ chuyên ngành (kể cả từ mượn tiếng Anh), luôn ưu tiên đúng thuật ngữ chuyên môn."
        )
    else:
        stt_si = (
            f"You are a professional real-time Speech-to-Text (STT) engine for job interview transcription targeting '{job_title}'. "
            f"Your task is to accurately transcribe candidate speech in English. "
            f"Pay special attention to domain-specific terminology, professional acronyms, tools, and methodologies relevant to '{job_title}' "
            f"(e.g.: {sample_str}). "
            f"Ensure high transcription precision for industry terminology."
        )

    return {
        "custom_vocabulary": all_vocab,
        "adaptation_phrases": adaptation_phrases,
        "domain": domain,
        "job_title": job_title,
        "system_instruction": stt_si,
        "sample_keywords": sample_keywords,
    }
