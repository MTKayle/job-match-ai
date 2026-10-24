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

export function mapBackendJobLevel(level?: BackendJobLevel): ExperienceLevel {
  switch (level) {
    case "INTERN":
    case "FRESHER":
      return "Intern / Fresher";
    case "JUNIOR":
      return "Junior (1-2 năm)";
    case "MID_LEVEL":
      return "Middle (2-4 năm)";
    case "SENIOR":
      return "Senior (5+ năm)";
    case "LEAD":
    case "MANAGER":
      return "Lead / Manager";
    default:
      return "Middle (2-4 năm)";
  }
}

export function mapFrontendExperienceLevelToBackend(level?: ExperienceLevel): BackendJobLevel {
  switch (level) {
    case "Intern / Fresher":
      return "FRESHER";
    case "Junior (1-2 năm)":
      return "JUNIOR";
    case "Middle (2-4 năm)":
      return "MID_LEVEL";
    case "Senior (5+ năm)":
      return "SENIOR";
    case "Lead / Manager":
      return "LEAD";
    default:
      return "MID_LEVEL";
  }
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
 * Transforms BackendJobResponse + requirements into the rich UI Job format
 */
export function adaptBackendJob(
  backendJob: BackendJobResponse,
  requirements: BackendJobRequirementResponse[] = []
): Job {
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

  // Extract bullet points from description if available
  const descLines = backendJob.description
    ? backendJob.description
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
    : [];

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
    experienceLevel: mapBackendJobLevel(backendJob.jobLevel),
    minSalary: backendJob.salaryMin,
    maxSalary: backendJob.salaryMax,
    currency: backendJob.salaryCurrency || "VND",
    description: backendJob.description,
    responsibilities:
      descLines.length > 2
        ? descLines.slice(0, Math.ceil(descLines.length / 2))
        : [
            "Tham gia phát triển các giải pháp phần mềm chất lượng cao.",
            "Phối hợp cùng Product Owner và Tech Lead trong việc hiện thực hóa các tính năng.",
            "Viết clean code, unit test và tham gia code review định kỳ.",
          ],
    requirements:
      allReqs.length > 0
        ? allReqs
        : descLines.length > 2
        ? descLines.slice(Math.ceil(descLines.length / 2))
        : [
            "Có tư duy giải quyết vấn đề và nền tảng công nghệ vững chắc.",
            "Chủ động, có tinh thần trách nhiệm cao và khả năng làm việc nhóm tốt.",
          ],
    skillsRequired:
      reqSkills.length > 0
        ? reqSkills
        : ["React", "TypeScript", "Next.js", "RESTful API"],
    skillsPreferred: prefSkills,
    benefits: [
      "Thưởng tháng 13 + thưởng hiệu quả kinh doanh dự án",
      "Bảo hiểm sức khỏe cao cấp cho nhân viên và người thân",
      "Môi trường công nghệ hiện đại, khuyến khích ứng dụng GenAI",
      "Trợ cấp đào tạo và thi chứng chỉ quốc tế",
    ],
    postedDate: backendJob.createdAt || new Date().toISOString(),
    deadline: backendJob.closesOn || new Date(Date.now() + 30 * 86400000).toISOString(),
    recruiterId: backendJob.createdById || "",
    applicantsCount: backendJob.applicantCount ?? 0,
    isFeatured: backendJob.jobStatus === "PUBLISHED",
  };
}
