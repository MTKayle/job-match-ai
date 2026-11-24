import { BackendJobResponse, BackendJobRequirementResponse, BackendJobType, BackendJobLevel } from "@/lib/api/job";
import { Job, WorkplaceType, EmploymentType, ExperienceLevel } from "@/types";

export function mapBackendJobType(type?: BackendJobType): EmploymentType {
  switch (type) {
    case "FULL_TIME":
      return "Full-time";
    case "PART_TIME":
      return "Part-time";
    case "CONTRACT":
      return "Contract";
    case "INTERNSHIP":
      return "Internship";
    case "FREELANCE":
      return "Contract";
    default:
      return "Full-time";
  }
}

export function mapFrontendJobTypeToBackend(type?: EmploymentType): BackendJobType {
  switch (type) {
    case "Full-time":
      return "FULL_TIME";
    case "Part-time":
      return "PART_TIME";
    case "Contract":
      return "CONTRACT";
    case "Internship":
      return "INTERNSHIP";
    default:
      return "FULL_TIME";
  }
}

/**
 * Formats experience requirements in years (e.g. "Không yêu cầu kinh nghiệm", "1 năm", "1 - 2 năm", "3 - 5 năm").
 * Prioritizes experienceMin & experienceMax. Never displays level names like Intern/Fresher.
 */
export function formatExperience(
  min?: number,
  max?: number,
  level?: BackendJobLevel
): string {
  if (min !== undefined && min !== null) {
    if (max !== undefined && max !== null) {
      if (min === 0 && max === 0) return "Không yêu cầu kinh nghiệm";
      if (min === 0 && max === 1) return "Dưới 1 năm";
      if (min === max) return `${min} năm`;
      return `${min} - ${max} năm`;
    }
    if (min === 0) return "Không yêu cầu kinh nghiệm";
    return `${min}+ năm`;
  }
  if (max !== undefined && max !== null) {
    if (max === 0) return "Không yêu cầu kinh nghiệm";
    return `Tối đa ${max} năm`;
  }
  // Fallback to year ranges if min/max not present
  switch (level) {
    case "INTERN":
    case "FRESHER":
      return "Không yêu cầu kinh nghiệm";
    case "JUNIOR":
      return "1 - 2 năm";
    case "MID_LEVEL":
      return "2 - 4 năm";
    case "SENIOR":
      return "3 - 5 năm";
    case "LEAD":
    case "MANAGER":
      return "5 - 7 năm";
    default:
      return "Không yêu cầu kinh nghiệm";
  }
}

export function mapBackendJobLevel(level?: BackendJobLevel): ExperienceLevel {
  return formatExperience(undefined, undefined, level);
}

export function mapFrontendExperienceLevelToBackend(level?: string): BackendJobLevel {
  if (!level) return "MID_LEVEL";
  const l = level.toLowerCase();
  if (l.includes("intern") || l.includes("fresher") || l.includes("không yêu cầu") || l.includes("dưới 1")) {
    return "FRESHER";
  }
  if (l.includes("junior") || l.includes("1 - 2") || l.includes("1-2") || l.includes("1 - 3") || l.includes("1 năm")) {
    return "JUNIOR";
  }
  if (l.includes("middle") || l.includes("2 - 3") || l.includes("2 - 4") || l.includes("2-4") || l.includes("2 năm") || l.includes("3 năm")) {
    return "MID_LEVEL";
  }
  if (l.includes("senior") || l.includes("3 - 5") || l.includes("3-5") || l.includes("4 - 5") || l.includes("4 - 6") || l.includes("5 năm")) {
    return "SENIOR";
  }
  if (l.includes("lead") || l.includes("manager") || l.includes("5 - 7") || l.includes("5+") || l.includes("trên 5")) {
    return "LEAD";
  }
  return "MID_LEVEL";
}

export function inferWorkplaceType(location: string = ""): WorkplaceType {
  const loc = location.toLowerCase();
  if (loc.includes("remote") || loc.includes("từ xa")) return "Remote";
  if (loc.includes("hybrid") || loc.includes("linh hoạt")) return "Hybrid";
  return "On-site";
}

const DEFAULT_COMPANY_LOGOS = [
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1572021335469-31706a17aaef?w=100&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1551434678-e076c223a692?w=100&auto=format&fit=crop&q=80",
];

export function getCompanyLogoFallback(companyName: string = ""): string {
  const lower = companyName.toLowerCase();
  if (lower.includes("fpt")) return "/images/companies/fpt.svg";
  if (lower.includes("shopee")) return "/images/companies/shopee.svg";
  if (lower.includes("viettel")) return "/images/companies/viettel.svg";
  if (lower.includes("vinfast")) return "/images/companies/vinfast.svg";
  if (lower.includes("techcombank")) return "/images/companies/techcombank.png";
  if (lower.includes("mbbank") || lower.includes("quân đội")) return "/images/companies/mbbank.png";
  if (lower.includes("vng")) return "/images/companies/vng.svg";
  if (lower.includes("momo")) return "/images/companies/momo.svg";
  if (lower.includes("samsung")) return "/images/companies/samsung.svg";
  if (lower.includes("grab")) return "/images/companies/grab.svg";
  if (lower.includes("vietcombank") || lower.includes("ngoại thương")) return "/images/companies/vietcombank.svg";
  if (lower.includes("vpbank") || lower.includes("thịnh vượng")) return "/images/companies/vpbank.svg";
  if (lower.includes("mwg") || lower.includes("thế giới di động") || lower.includes("bách hóa xanh")) return "/images/companies/mwg.png";
  if (lower.includes("tiki")) return "/images/companies/tiki.png";
  if (lower.includes("highlands")) return "/images/companies/highlands.svg";
  if (lower.includes("pharmacity")) return "/images/companies/pharmacity.svg";
  if (lower.includes("unilever")) return "/images/companies/unilever.svg";
  if (lower.includes("honda")) return "/images/companies/honda.svg";

  let hash = 0;
  for (let i = 0; i < companyName.length; i++) {
    hash = companyName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % DEFAULT_COMPANY_LOGOS.length;
  return DEFAULT_COMPANY_LOGOS[index];
}

/**
 * Parses raw job description into structured sections
 */
export function parseJobDescriptionSections(rawDescription: string): {
  summary: string;
  responsibilities: string[];
  requirements: string[];
  benefits: string[];
} {
  if (!rawDescription) {
    return { summary: "", responsibilities: [], requirements: [], benefits: [] };
  }

  const lines = rawDescription.split("\n");
  let currentSection: "summary" | "responsibilities" | "requirements" | "benefits" = "summary";
  const sections: {
    summary: string[];
    responsibilities: string[];
    requirements: string[];
    benefits: string[];
  } = {
    summary: [],
    responsibilities: [],
    requirements: [],
    benefits: [],
  };

  const headerPatterns: {
    type: "summary" | "responsibilities" | "requirements" | "benefits";
    regex: RegExp;
  }[] = [
    {
      type: "responsibilities",
      regex: /^(?:###|##|#)?\s*(?:Trách nhiệm công việc|Trách nhiệm chính|Trách nhiệm|Nhiệm vụ chính|Responsibilities|What you will do)/i,
    },
    {
      type: "requirements",
      regex: /^(?:###|##|#)?\s*(?:Yêu cầu ứng viên|Yêu cầu công việc|Yêu cầu chuyên môn|Tiêu chuẩn tuyển dụng|Yêu cầu|Requirements|Skills & Qualifications|What we look for)/i,
    },
    {
      type: "benefits",
      regex: /^(?:###|##|#)?\s*(?:Quyền lợi nhân sự|Chế độ đãi ngộ|Quyền lợi được hưởng|Quyền lợi|Đãi ngộ|Benefits|What we offer)/i,
    },
    {
      type: "summary",
      regex: /^(?:###|##|#)?\s*(?:Mô tả công việc & Mục tiêu|Mục tiêu vị trí|Tổng quan vị trí|Tổng quan|Giới thiệu|Job Summary|Overview)/i,
    },
  ];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    let matchedHeader: "summary" | "responsibilities" | "requirements" | "benefits" | null = null;
    for (const h of headerPatterns) {
      if (h.regex.test(line)) {
        matchedHeader = h.type;
        break;
      }
    }

    if (matchedHeader) {
      currentSection = matchedHeader;
      continue;
    }

    // Clean bullet points and list numbers
    const cleanedLine = line
      .replace(/^[•\-\*\+]\s*/, "")
      .replace(/^\d+[\.\)]\s*/, "")
      .trim();

    if (cleanedLine && !cleanedLine.startsWith("#")) {
      sections[currentSection].push(cleanedLine);
    }
  }

  let summary = sections.summary.join("\n").trim();
  if (!summary) {
    const firstNonEmpty = lines.find((l) => l.trim().length > 0 && !l.trim().startsWith("#"));
    summary = firstNonEmpty ? firstNonEmpty.replace(/^[•\-\*\+]\s*/, "").trim() : "";
  }

  return {
    summary,
    responsibilities: sections.responsibilities,
    requirements: sections.requirements,
    benefits: sections.benefits,
  };
}

/**
 * Transforms BackendJobResponse + requirements into the rich UI Job format
 */
export function adaptBackendJob(
  backendJob: BackendJobResponse,
  requirements: BackendJobRequirementResponse[] = []
): Job {
  const parsed = parseJobDescriptionSections(backendJob.description || "");

  const reqSkills = requirements
    .filter((r) => r.isRequired)
    .map((r) => r.name);

  const prefSkills = requirements
    .filter((r) => !r.isRequired)
    .map((r) => r.name);

  const allReqs = requirements.map((r) => {
    let text = r.name;
    if (r.minimumYears) text += ` (${r.minimumYears}+ năm kinh nghiệm)`;
    if (r.minimumProficiency) text += ` [Trình độ: ${r.minimumProficiency}]`;
    return text;
  });

  const finalResponsibilities =
    parsed.responsibilities.length > 0
      ? parsed.responsibilities
      : [
          "Tham gia phát triển các giải pháp chuyên môn chất lượng cao.",
          "Phối hợp cùng đội ngũ dự án trong việc hiện thực hóa các mục tiêu.",
          "Chủ động báo cáo tiến độ và cải tiến quy trình công việc.",
        ];

  const finalRequirements =
    allReqs.length > 0
      ? allReqs
      : parsed.requirements.length > 0
      ? parsed.requirements
      : [
          "Có tư duy giải quyết vấn đề và nền tảng chuyên môn vững chắc.",
          "Chủ động, có tinh thần trách nhiệm cao và khả năng làm việc nhóm tốt.",
        ];

  const finalBenefits =
    parsed.benefits.length > 0
      ? parsed.benefits
      : [
          "Thưởng tháng 13 + thưởng hiệu quả kinh doanh dự án",
          "Bảo hiểm sức khỏe cao cấp cho nhân viên và người thân",
          "Môi trường làm việc hiện đại, năng động và cởi mở",
          "Trợ cấp đào tạo và phát triển năng lực định kỳ",
        ];

  return {
    id: backendJob.id,
    title: backendJob.title,
    company: backendJob.companyName || "Doanh nghiệp",
    companyLogo:
      (typeof window !== "undefined" &&
        (localStorage.getItem(`job_logo_${backendJob.id}`) || localStorage.getItem("company_logo_custom"))) ||
      getCompanyLogoFallback(backendJob.companyName),
    companyTagline: "Doanh nghiệp đã xác minh",
    location: backendJob.location || "Toàn quốc",
    workplaceType: inferWorkplaceType(backendJob.location),
    employmentType: mapBackendJobType(backendJob.jobType),
    experienceMin: backendJob.experienceMin,
    experienceMax: backendJob.experienceMax,
    experienceLevel: formatExperience(backendJob.experienceMin, backendJob.experienceMax, backendJob.jobLevel),
    minSalary: backendJob.salaryMin,
    maxSalary: backendJob.salaryMax,
    currency: backendJob.salaryCurrency || "VND",
    description: backendJob.description,
    roleSummary: parsed.summary || backendJob.title,
    responsibilities: finalResponsibilities,
    requirements: finalRequirements,
    skillsRequired:
      reqSkills.length > 0
        ? reqSkills
        : parsed.requirements.length > 0
        ? parsed.requirements
        : ["Giao tiếp tốt", "Làm việc nhóm"],
    skillsPreferred: prefSkills,
    benefits: finalBenefits,
    postedDate: backendJob.createdAt || new Date().toISOString(),
    deadline: backendJob.closesOn || new Date(Date.now() + 30 * 86400000).toISOString(),
    recruiterId: backendJob.createdById || "",
    applicantsCount: backendJob.applicantCount ?? 0,
    isFeatured: backendJob.jobStatus === "PUBLISHED",
  };
}
