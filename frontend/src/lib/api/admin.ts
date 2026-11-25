import { apiClient } from "@/lib/api-client";
import {
  AdminApplication,
  AdminCompany,
  AdminJob,
  AdminSkillMarket,
  AdminStats,
  AdminUser,
  AdminUserProfile,
  UserRole,
} from "@/types";

export interface SpringPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

/**
 * Lấy số liệu thống kê tổng thể toàn hệ thống cho Admin trực tiếp từ Database
 */
export async function getAdminStatsApi(): Promise<AdminStats> {
  const data = await apiClient<AdminStats>("/api/v1/admin/stats");
  if (!data) {
    throw new Error("Không thể tải dữ liệu thống kê từ hệ thống");
  }
  return {
    ...data,
    candidateCount: data.candidateCount ?? data.totalCandidates ?? 0,
    recruiterCount: data.recruiterCount ?? data.totalRecruiters ?? 0,
    adminCount: data.adminCount ?? data.totalAdmins ?? 0,
    activeUsers: data.activeUsers ?? data.totalUsers ?? 0,
    totalJobs: data.totalJobs ?? 0,
    publishedJobs: data.publishedJobs ?? 0,
    draftJobs: data.draftJobs ?? 0,
    closedJobs: data.closedJobs ?? 0,
    totalApplications: data.totalApplications ?? 0,
    totalCompanies: data.totalCompanies ?? 0,
    averageMatchScore: typeof data.averageMatchScore === "number" ? data.averageMatchScore : 0,
    recentActivities: data.recentActivities || [],
  };
}

/**
 * Danh sách người dùng hệ thống trực tiếp từ DB (kèm bộ lọc role và search)
 */
export async function getAdminUsersApi(params?: {
  role?: string;
  search?: string;
  page?: number;
  size?: number;
}): Promise<AdminUser[]> {
  const query = new URLSearchParams();
  if (params?.role && params.role !== "ALL") query.set("role", params.role.toUpperCase());
  if (params?.search) query.set("search", params.search);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const data = await apiClient<SpringPage<any> | any[]>(
    `/api/v1/admin/users${query.toString() ? `?${query.toString()}` : ""}`
  );

  const rawList: any[] = data && "content" in data ? data.content : Array.isArray(data) ? data : [];
  return rawList.map((u: any): AdminUser => ({
    id: String(u.id),
    email: u.email,
    fullName: u.fullName,
    role: (u.role?.toLowerCase() as UserRole) || "candidate",
    isActive: u.isActive ?? u.active ?? true,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    detail: u.detail || "",
  }));
}

/**
 * Lấy hồ sơ chi tiết của người dùng (kèm Skills, CVs, Học vấn, Kinh nghiệm cho Candidate hoặc Công ty cho Recruiter)
 */
export async function getAdminUserDetailApi(userId: string): Promise<AdminUserProfile> {
  const data = await apiClient<any>(`/api/v1/admin/users/${userId}/details`);
  return {
    userId: String(data.userId),
    email: data.email,
    fullName: data.fullName,
    role: (data.role?.toLowerCase() as UserRole) || "candidate",
    isActive: data.isActive ?? data.active ?? true,
    createdAt: data.createdAt,
    candidateProfileId: data.candidateProfileId,
    headline: data.headline,
    location: data.location,
    summary: data.summary,
    phone: data.phone,
    skills: data.skills || [],
    experiences: data.experiences || [],
    educations: data.educations || [],
    cvs: data.cvs || [],
    recruiterProfileId: data.recruiterProfileId,
    companyId: data.companyId,
    companyName: data.companyName,
    companyWebsite: data.companyWebsite,
    companyDescription: data.companyDescription,
    totalJobsPosted: data.totalJobsPosted || 0,
  };
}

/**
 * Khóa hoặc Mở khóa tài khoản người dùng
 */
export async function toggleUserStatusApi(userId: string, active: boolean): Promise<AdminUser> {
  const u = await apiClient<any>(`/api/v1/admin/users/${userId}/status`, {
    method: "PUT",
    body: JSON.stringify({ active }),
  });

  return {
    id: String(u.id),
    email: u.email,
    fullName: u.fullName,
    role: (u.role?.toLowerCase() as UserRole) || "candidate",
    isActive: u.isActive ?? u.active ?? active,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    detail: u.detail || "",
  };
}

/**
 * Phân quyền tài khoản (CANDIDATE, RECRUITER, ADMIN)
 */
export async function updateUserRoleApi(userId: string, role: UserRole): Promise<AdminUser> {
  const roleUpper = role.toUpperCase();
  const u = await apiClient<any>(`/api/v1/admin/users/${userId}/role`, {
    method: "PUT",
    body: JSON.stringify({ role: roleUpper }),
  });

  return {
    id: String(u.id),
    email: u.email,
    fullName: u.fullName,
    role: (u.role?.toLowerCase() as UserRole) || role,
    isActive: u.isActive ?? u.active ?? true,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    detail: u.detail || "",
  };
}

/**
 * Danh sách việc làm toàn hệ thống (Kiểm duyệt tin) từ Database
 */
export async function getAdminJobsApi(params?: {
  status?: string;
  search?: string;
  page?: number;
  size?: number;
}): Promise<AdminJob[]> {
  const query = new URLSearchParams();
  if (params?.status && params.status !== "ALL") query.set("status", params.status);
  if (params?.search) query.set("search", params.search);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const data = await apiClient<SpringPage<any> | any[]>(
    `/api/v1/admin/jobs${query.toString() ? `?${query.toString()}` : ""}`
  );

  const rawList: any[] = data && "content" in data ? data.content : Array.isArray(data) ? data : [];
  return rawList.map((j: any): AdminJob => ({
    id: String(j.id),
    title: j.title,
    companyId: j.companyId ? String(j.companyId) : undefined,
    companyName: j.companyName || "",
    createdByName: j.createdByName || "",
    createdByEmail: j.createdByEmail || "",
    location: j.location || "",
    jobType: j.jobType || "FULL_TIME",
    jobLevel: j.jobLevel || "MIDDLE",
    salaryMin: j.salaryMin,
    salaryMax: j.salaryMax,
    salaryCurrency: j.salaryCurrency || "VND",
    status: j.status || "PUBLISHED",
    isActive: j.isActive ?? j.active ?? true,
    applicantCount: j.applicantCount || 0,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
  }));
}

/**
 * Cập nhật trạng thái duyệt tin (PUBLISHED, CLOSED, ARCHIVED, DRAFT)
 */
export async function updateAdminJobStatusApi(
  jobId: string,
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED"
): Promise<AdminJob> {
  const j = await apiClient<any>(`/api/v1/admin/jobs/${jobId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });

  return {
    id: String(j.id),
    title: j.title,
    companyId: j.companyId ? String(j.companyId) : undefined,
    companyName: j.companyName || "",
    createdByName: j.createdByName || "",
    createdByEmail: j.createdByEmail || "",
    location: j.location || "",
    jobType: j.jobType || "FULL_TIME",
    jobLevel: j.jobLevel || "MIDDLE",
    salaryMin: j.salaryMin,
    salaryMax: j.salaryMax,
    salaryCurrency: j.salaryCurrency || "VND",
    status: j.status || status,
    isActive: j.isActive ?? j.active ?? (status === "PUBLISHED"),
    applicantCount: j.applicantCount || 0,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
  };
}

/**
 * Xóa tin tuyển dụng (Spam/Lừa đảo)
 */
export async function deleteAdminJobApi(jobId: string): Promise<void> {
  await apiClient<void>(`/api/v1/admin/jobs/${jobId}`, {
    method: "DELETE",
  });
}

/**
 * Danh sách toàn bộ đơn ứng tuyển trên hệ thống (Kiểm duyệt ATS)
 */
export async function getAdminApplicationsApi(params?: {
  status?: string;
  search?: string;
  page?: number;
  size?: number;
}): Promise<AdminApplication[]> {
  const query = new URLSearchParams();
  if (params?.status && params.status !== "ALL") query.set("status", params.status);
  if (params?.search) query.set("search", params.search);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const data = await apiClient<SpringPage<any> | any[]>(
    `/api/v1/admin/applications${query.toString() ? `?${query.toString()}` : ""}`
  );

  const rawList: any[] = data && "content" in data ? data.content : Array.isArray(data) ? data : [];
  return rawList.map((a: any): AdminApplication => ({
    id: String(a.id),
    candidateId: a.candidateId ? String(a.candidateId) : undefined,
    candidateName: a.candidateName || "Ứng viên",
    candidateEmail: a.candidateEmail || "",
    jobId: a.jobId ? String(a.jobId) : undefined,
    jobTitle: a.jobTitle || "Vị trí việc làm",
    companyId: a.companyId ? String(a.companyId) : undefined,
    companyName: a.companyName || "Chưa cập nhật",
    status: a.status || "APPLIED",
    isLocked: Boolean(a.isLocked),
    matchScore: typeof a.matchScore === "number" ? a.matchScore : 0,
    matchedSkills: a.matchedSkills || [],
    missingSkills: a.missingSkills || [],
    cvOriginalName: a.cvOriginalName || "",
    cvId: a.cvId ? String(a.cvId) : undefined,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }));
}

/**
 * Cập nhật trạng thái đơn ứng tuyển (APPLIED, SCREENING, SHORTLISTED, INTERVIEW, ACCEPTED, REJECTED)
 */
export async function updateAdminApplicationStatusApi(
  applicationId: string,
  status: "APPLIED" | "SCREENING" | "SHORTLISTED" | "INTERVIEW" | "ACCEPTED" | "REJECTED"
): Promise<AdminApplication> {
  const a = await apiClient<any>(`/api/v1/admin/applications/${applicationId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });

  return {
    id: String(a.id),
    candidateId: a.candidateId,
    candidateName: a.candidateName || "",
    candidateEmail: a.candidateEmail || "",
    jobId: a.jobId,
    jobTitle: a.jobTitle || "",
    companyId: a.companyId,
    companyName: a.companyName || "",
    status: a.status || status,
    isLocked: Boolean(a.isLocked),
    matchScore: typeof a.matchScore === "number" ? a.matchScore : 0,
    matchedSkills: a.matchedSkills || [],
    missingSkills: a.missingSkills || [],
    cvOriginalName: a.cvOriginalName || "",
    cvId: a.cvId,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

/**
 * Xóa đơn ứng tuyển
 */
export async function deleteAdminApplicationApi(applicationId: string): Promise<void> {
  await apiClient<void>(`/api/v1/admin/applications/${applicationId}`, {
    method: "DELETE",
  });
}

/**
 * Danh sách công ty từ Database
 */
export async function getAdminCompaniesApi(page?: number, size?: number): Promise<AdminCompany[]> {
  const query = new URLSearchParams();
  if (page !== undefined) query.set("page", String(page));
  if (size !== undefined) query.set("size", String(size));
  const queryString = query.toString() ? `?${query.toString()}` : "";

  const data = await apiClient<SpringPage<any> | any[]>(
    `/api/v1/admin/companies${queryString}`
  );

  const rawList: any[] = data && "content" in data ? data.content : Array.isArray(data) ? data : [];
  return rawList.map((c: any): AdminCompany => ({
    id: String(c.id),
    name: c.name,
    website: c.website,
    description: c.description || "",
    totalJobs: c.totalJobs || 0,
    activeJobs: c.activeJobs || 0,
    isVerified: Boolean(c.isVerified ?? false),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
}

/**
 * Tạo mới doanh nghiệp đối tác
 */
export async function createAdminCompanyApi(data: {
  name: string;
  website?: string;
  description?: string;
}): Promise<AdminCompany> {
  const c = await apiClient<any>("/api/v1/admin/companies", {
    method: "POST",
    body: JSON.stringify(data),
  });

  return {
    id: String(c.id),
    name: c.name,
    website: c.website,
    description: c.description || "",
    totalJobs: 0,
    activeJobs: 0,
    isVerified: true,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/**
 * Chỉnh sửa thông tin doanh nghiệp
 */
export async function updateAdminCompanyApi(
  companyId: string,
  data: {
    name: string;
    website?: string;
    description?: string;
  }
): Promise<AdminCompany> {
  const c = await apiClient<any>(`/api/v1/admin/companies/${companyId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });

  return {
    id: String(c.id),
    name: c.name,
    website: c.website,
    description: c.description || "",
    totalJobs: c.totalJobs || 0,
    activeJobs: c.activeJobs || 0,
    isVerified: Boolean(c.isVerified ?? false),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/**
 * Xóa doanh nghiệp đối tác
 */
export async function deleteAdminCompanyApi(companyId: string): Promise<void> {
  await apiClient<void>(`/api/v1/admin/companies/${companyId}`, {
    method: "DELETE",
  });
}

/**
 * Thống kê thị trường kỹ năng (Demand vs Supply) từ Database
 */
export async function getAdminSkillMarketApi(): Promise<AdminSkillMarket[]> {
  const data = await apiClient<AdminSkillMarket[]>("/api/v1/admin/analytics/skills");
  return Array.isArray(data) ? data : [];
}

export interface ServiceHealthItem {
  key: "backend" | "postgres" | "kafka" | "ai-service" | "interview-service" | string;
  name: string;
  port: number;
  status: "UP" | "DOWN";
  latencyMs: number;
  detail: string;
}

export interface AdminSystemHealthResponse {
  checkedAt: string;
  services: ServiceHealthItem[];
}

/**
 * Kiểm tra trạng thái sức khỏe thực tế của toàn bộ các dịch vụ & hạ tầng
 */
export async function getAdminSystemHealthApi(): Promise<AdminSystemHealthResponse> {
  return apiClient<AdminSystemHealthResponse>("/api/v1/admin/system/health");
}
