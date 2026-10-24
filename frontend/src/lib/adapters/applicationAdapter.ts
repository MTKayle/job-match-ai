import { BackendApplicationResponse, BackendApplicationStatus } from "@/lib/api/application";
import { Application, ApplicationStatus } from "@/types";
import { getCompanyLogoFallback } from "./jobAdapter";

export function mapBackendApplicationStatus(status: BackendApplicationStatus): ApplicationStatus {
  switch (status) {
    case "APPLIED":
      return "Applied";
    case "SCREENING":
      return "Screening";
    case "SHORTLISTED":
    case "INTERVIEW":
      return "Interview";
    case "ACCEPTED":
      return "Offered";
    case "REJECTED":
      return "Rejected";
    default:
      return "Applied";
  }
}

export function mapFrontendApplicationStatusToBackend(status: ApplicationStatus): BackendApplicationStatus {
  switch (status) {
    case "Applied":
      return "APPLIED";
    case "Screening":
      return "SCREENING";
    case "Interview":
      return "INTERVIEW";
    case "Offered":
      return "ACCEPTED";
    case "Rejected":
      return "REJECTED";
    default:
      return "APPLIED";
  }
}

/**
 * Transforms BackendApplicationResponse into UI Application format
 */
export function adaptBackendApplication(
  backendApp: BackendApplicationResponse,
  extra?: {
    companyName?: string;
    candidateEmail?: string;
    candidateAvatar?: string;
    cvTitle?: string;
    matchScore?: number;
  }
): Application {
  return {
    id: backendApp.id,
    jobId: backendApp.jobId,
    jobTitle: backendApp.jobTitle || "Vị trí tuyển dụng",
    company: extra?.companyName || "Doanh nghiệp tuyển dụng",
    companyLogo: getCompanyLogoFallback(extra?.companyName),
    candidateId: backendApp.candidateId,
    candidateName: backendApp.candidateName || "Ứng viên",
    candidateAvatar:
      extra?.candidateAvatar ||
      (backendApp.candidateName
        ? `https://ui-avatars.com/api/?name=${encodeURIComponent(backendApp.candidateName)}&background=0D8ABC&color=fff`
        : "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"),
    candidateEmail:
      backendApp.candidateEmail ||
      extra?.candidateEmail ||
      "ungvien@jobmatch.ai",
    candidateHeadline: backendApp.candidateHeadline || "Chưa cập nhật chức danh",
    candidateLocation: backendApp.candidateLocation || "Chưa cập nhật địa điểm",
    candidateSummary: backendApp.candidateSummary || "Chưa có phần giới thiệu bản thân.",
    candidateSkills: backendApp.candidateSkills && backendApp.candidateSkills.length > 0
      ? backendApp.candidateSkills
      : [],
    cvId: backendApp.cvId,
    cvTitle: backendApp.cvOriginalFilename || extra?.cvTitle || "CV_Ung_Tuyen.pdf",
    appliedAt: backendApp.createdAt,
    status: mapBackendApplicationStatus(backendApp.status),
    matchScore: extra?.matchScore ?? 85,
    isLocked: backendApp.isLocked ?? false,
  };
}
