import { apiClient } from "@/lib/api-client";
import {
  AdminApplication,
  AdminCompany,
  AdminJob,
  AdminJobDetail,
  AdminSkillMarket,
  AdminStats,
  AdminUser,
  AdminUserProfile,
  AdminUserQuotaItem,
  UserRole,
} from "@/types";

export interface SpringPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

type RawRecord = Record<string, unknown>;

function normalizePage<T>(
  data: SpringPage<RawRecord> | RawRecord[],
  mapper: (item: RawRecord) => T
): SpringPage<T> {
  if (data && !Array.isArray(data) && "content" in data) {
    const content = Array.isArray(data.content) ? data.content.map(mapper) : [];
    return {
      content,
      totalElements: typeof data.totalElements === "number" ? data.totalElements : content.length,
      totalPages: typeof data.totalPages === "number" ? data.totalPages : 1,
      size: typeof data.size === "number" ? data.size : content.length,
      number: typeof data.number === "number" ? data.number : 0,
    };
  }
  const list = Array.isArray(data) ? data.map(mapper) : [];
  return {
    content: list,
    totalElements: list.length,
    totalPages: 1,
    size: list.length,
    number: 0,
  };
}

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : val != null ? String(val) : fallback;
}

function asOptionalString(val: unknown): string | undefined {
  return typeof val === "string" && val.length > 0 ? val : undefined;
}

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === "number" && !Number.isNaN(val) ? val : fallback;
}

function asOptionalNumber(val: unknown): number | undefined {
  return typeof val === "number" && !Number.isNaN(val) ? val : undefined;
}

function asStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.map((item) => String(item)) : [];
}

function mapAdminUser(u: RawRecord): AdminUser {
  const roleStr = asString(u.role, "candidate").toLowerCase();
  const role: UserRole =
    roleStr === "admin" || roleStr === "recruiter" || roleStr === "candidate" ? roleStr : "candidate";
  return {
    id: String(u.id ?? ""),
    email: asString(u.email),
    fullName: asString(u.fullName),
    avatarUrl: asOptionalString(u.avatarUrl),
    role,
    isActive: typeof u.isActive === "boolean" ? u.isActive : typeof u.active === "boolean" ? u.active : true,
    createdAt: asString(u.createdAt),
    updatedAt: asString(u.updatedAt),
    detail: asString(u.detail),
    planId: asOptionalString(u.planId),
    planName: asOptionalString(u.planName),
    planTier: asOptionalString(u.planTier),
  };
}

function mapAdminJob(j: RawRecord): AdminJob {
  const rawStatus = asString(j.status, "PUBLISHED");
  const status: AdminJob["status"] =
    rawStatus === "DRAFT" || rawStatus === "PUBLISHED" || rawStatus === "CLOSED" || rawStatus === "ARCHIVED"
      ? rawStatus
      : "PUBLISHED";
  const isActive =
    typeof j.isActive === "boolean"
      ? j.isActive
      : typeof j.active === "boolean"
      ? j.active
      : status === "PUBLISHED";

  return {
    id: String(j.id ?? ""),
    title: asString(j.title),
    companyId: j.companyId ? String(j.companyId) : undefined,
    companyName: asString(j.companyName),
    createdByName: asString(j.createdByName),
    createdByEmail: asString(j.createdByEmail),
    location: asString(j.location),
    jobType: asString(j.jobType, "FULL_TIME"),
    jobLevel: asString(j.jobLevel, "MIDDLE"),
    experienceMin: asOptionalNumber(j.experienceMin),
    experienceMax: asOptionalNumber(j.experienceMax),
    salaryMin: asOptionalNumber(j.salaryMin),
    salaryMax: asOptionalNumber(j.salaryMax),
    salaryCurrency: asString(j.salaryCurrency, "VND"),
    status,
    isActive,
    aiProcessingStatus: asOptionalString(j.aiProcessingStatus),
    closesOn: asOptionalString(j.closesOn),
    applicantCount: asNumber(j.applicantCount, 0),
    createdAt: asString(j.createdAt),
    updatedAt: asString(j.updatedAt),
  };
}

function mapAdminCompany(c: RawRecord): AdminCompany {
  return {
    id: String(c.id ?? ""),
    name: asString(c.name),
    website: asOptionalString(c.website),
    description: asString(c.description),
    totalJobs: asNumber(c.totalJobs, 0),
    activeJobs: asNumber(c.activeJobs, 0),
    draftJobs: asNumber(c.draftJobs, 0),
    totalApplications: asNumber(c.totalApplications, 0),
    recruiterCount: asNumber(c.recruiterCount, 0),
    createdAt: asString(c.createdAt),
    updatedAt: asString(c.updatedAt),
  };
}

function mapAdminApplication(a: RawRecord): AdminApplication {
  const rawStatus = asString(a.status, "APPLIED");
  const status: AdminApplication["status"] =
    rawStatus === "APPLIED" ||
    rawStatus === "SCREENING" ||
    rawStatus === "SHORTLISTED" ||
    rawStatus === "INTERVIEW" ||
    rawStatus === "ACCEPTED" ||
    rawStatus === "REJECTED"
      ? rawStatus
      : "APPLIED";

  return {
    id: String(a.id ?? ""),
    candidateId: a.candidateId ? String(a.candidateId) : undefined,
    candidateName: asString(a.candidateName, "Ứng viên"),
    candidateEmail: asString(a.candidateEmail),
    jobId: a.jobId ? String(a.jobId) : undefined,
    jobTitle: asString(a.jobTitle, "Vị trí việc làm"),
    companyId: a.companyId ? String(a.companyId) : undefined,
    companyName: asString(a.companyName, "Chưa cập nhật"),
    status,
    isLocked: Boolean(a.isLocked),
    matchScore: asNumber(a.matchScore, 0),
    matchedSkills: asStringArray(a.matchedSkills),
    missingSkills: asStringArray(a.missingSkills),
    cvOriginalName: asString(a.cvOriginalName),
    cvId: a.cvId ? String(a.cvId) : undefined,
    createdAt: asString(a.createdAt),
    updatedAt: asString(a.updatedAt),
  };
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
    lockedUsers: data.lockedUsers ?? Math.max(0, (data.totalUsers ?? 0) - (data.activeUsers ?? 0)),
    totalJobs: data.totalJobs ?? 0,
    activeJobs: data.activeJobs ?? data.publishedJobs ?? 0,
    publishedJobs: data.publishedJobs ?? 0,
    draftJobs: data.draftJobs ?? 0,
    closedJobs: data.closedJobs ?? 0,
    archivedJobs: data.archivedJobs ?? 0,
    totalApplications: data.totalApplications ?? 0,
    totalCompanies: data.totalCompanies ?? 0,
    totalCvs: data.totalCvs ?? 0,
    aiCompletedCvs: data.aiCompletedCvs ?? 0,
    averageMatchScore: typeof data.averageMatchScore === "number" ? data.averageMatchScore : 0,
    applicationStatusBreakdown: data.applicationStatusBreakdown || {},
    recentActivities: data.recentActivities || [],
  };
}

/**
 * Danh sách người dùng hệ thống (phân trang server-side, lọc role, active status và search)
 */
export async function getAdminUsersApi(params?: {
  role?: string;
  active?: boolean;
  search?: string;
  page?: number;
  size?: number;
}): Promise<SpringPage<AdminUser>> {
  const query = new URLSearchParams();
  if (params?.role && params.role !== "ALL") query.set("role", params.role.toUpperCase());
  if (params?.active !== undefined) query.set("active", String(params.active));
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const data = await apiClient<SpringPage<RawRecord> | RawRecord[]>(
    `/api/v1/admin/users${query.toString() ? `?${query.toString()}` : ""}`
  );

  return normalizePage(data, mapAdminUser);
}

/**
 * Lấy hồ sơ chi tiết của người dùng (kèm Skills, CVs, Học vấn, Kinh nghiệm, Gói cước & Quota)
 */
export async function getAdminUserDetailApi(userId: string): Promise<AdminUserProfile> {
  const data = await apiClient<RawRecord>(`/api/v1/admin/users/${userId}/details`);
  const roleStr = asString(data.role, "candidate").toLowerCase();
  const role: UserRole =
    roleStr === "admin" || roleStr === "recruiter" || roleStr === "candidate" ? roleStr : "candidate";

  return {
    userId: String(data.userId ?? userId),
    email: asString(data.email),
    fullName: asString(data.fullName),
    avatarUrl: asOptionalString(data.avatarUrl),
    role,
    isActive: typeof data.isActive === "boolean" ? data.isActive : typeof data.active === "boolean" ? data.active : true,
    createdAt: asString(data.createdAt),
    candidateProfileId: asOptionalString(data.candidateProfileId),
    headline: asOptionalString(data.headline),
    location: asOptionalString(data.location),
    summary: asOptionalString(data.summary),
    phone: asOptionalString(data.phone),
    skills: asStringArray(data.skills),
    experiences: Array.isArray(data.experiences)
      ? (data.experiences as AdminUserProfile["experiences"])
      : [],
    educations: Array.isArray(data.educations)
      ? (data.educations as AdminUserProfile["educations"])
      : [],
    cvs: Array.isArray(data.cvs) ? (data.cvs as AdminUserProfile["cvs"]) : [],
    recruiterProfileId: asOptionalString(data.recruiterProfileId),
    recruiterTitle: asOptionalString(data.recruiterTitle),
    companyId: asOptionalString(data.companyId),
    companyName: asOptionalString(data.companyName),
    companyWebsite: asOptionalString(data.companyWebsite),
    companyDescription: asOptionalString(data.companyDescription),
    totalJobsPosted: asNumber(data.totalJobsPosted, 0),
    planId: asOptionalString(data.planId),
    planName: asOptionalString(data.planName),
    planTier: asOptionalString(data.planTier),
    planExpiresAt: asOptionalString(data.planExpiresAt),
    quotas: Array.isArray(data.quotas) ? (data.quotas as AdminUserQuotaItem[]) : [],
  };
}

/**
 * Khóa hoặc Mở khóa tài khoản người dùng
 */
export async function toggleUserStatusApi(userId: string, active: boolean): Promise<AdminUser> {
  const u = await apiClient<RawRecord>(`/api/v1/admin/users/${userId}/status`, {
    method: "PUT",
    body: JSON.stringify({ active }),
  });

  return mapAdminUser({
    ...u,
    isActive: typeof u.isActive === "boolean" ? u.isActive : typeof u.active === "boolean" ? u.active : active,
  });
}

/**
 * Phân quyền tài khoản (CANDIDATE, RECRUITER, ADMIN)
 */
export async function updateUserRoleApi(userId: string, role: UserRole): Promise<AdminUser> {
  const roleUpper = role.toUpperCase();
  const u = await apiClient<RawRecord>(`/api/v1/admin/users/${userId}/role`, {
    method: "PUT",
    body: JSON.stringify({ role: roleUpper }),
  });

  return mapAdminUser({ ...u, role: u.role || roleUpper });
}

/**
 * Danh sách việc làm toàn hệ thống (phân trang server-side, kiểm duyệt tin)
 */
export async function getAdminJobsApi(params?: {
  status?: string;
  companyId?: string;
  search?: string;
  page?: number;
  size?: number;
}): Promise<SpringPage<AdminJob>> {
  const query = new URLSearchParams();
  if (params?.status && params.status !== "ALL") query.set("status", params.status);
  if (params?.companyId) query.set("companyId", params.companyId);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  const data = await apiClient<SpringPage<RawRecord> | RawRecord[]>(
    `/api/v1/admin/jobs${query.toString() ? `?${query.toString()}` : ""}`
  );

  return normalizePage(data, mapAdminJob);
}

/**
 * Chi tiết tin tuyển dụng (full mô tả & kỹ năng yêu cầu) để Admin kiểm duyệt
 */
export async function getAdminJobDetailApi(jobId: string): Promise<AdminJobDetail> {
  const j = await apiClient<RawRecord>(`/api/v1/admin/jobs/${jobId}`);
  return {
    ...mapAdminJob(j),
    description: asString(j.description),
    companyWebsite: asOptionalString(j.companyWebsite),
    requirements: Array.isArray(j.requirements)
      ? (j.requirements as AdminJobDetail["requirements"])
      : [],
  };
}

/**
 * Cập nhật trạng thái duyệt tin (PUBLISHED, CLOSED, ARCHIVED, DRAFT)
 */
export async function updateAdminJobStatusApi(
  jobId: string,
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED"
): Promise<AdminJob> {
  const j = await apiClient<RawRecord>(`/api/v1/admin/jobs/${jobId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });

  return mapAdminJob({ ...j, status: j.status || status });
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
 * Danh sách toàn bộ đơn ứng tuyển trên hệ thống (giữ cho backward compatibility)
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

  const data = await apiClient<SpringPage<RawRecord> | RawRecord[]>(
    `/api/v1/admin/applications${query.toString() ? `?${query.toString()}` : ""}`
  );

  const rawList: RawRecord[] =
    data && !Array.isArray(data) && "content" in data
      ? data.content
      : Array.isArray(data)
      ? data
      : [];
  return rawList.map(mapAdminApplication);
}

export async function updateAdminApplicationStatusApi(
  applicationId: string,
  status: "APPLIED" | "SCREENING" | "SHORTLISTED" | "INTERVIEW" | "ACCEPTED" | "REJECTED"
): Promise<AdminApplication> {
  const a = await apiClient<RawRecord>(`/api/v1/admin/applications/${applicationId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });

  return mapAdminApplication({ ...a, status: a.status || status });
}

export async function deleteAdminApplicationApi(applicationId: string): Promise<void> {
  await apiClient<void>(`/api/v1/admin/applications/${applicationId}`, {
    method: "DELETE",
  });
}

/**
 * Danh sách công ty từ Database (phân trang server-side + search)
 */
export async function getAdminCompaniesApi(params?: {
  search?: string;
  page?: number;
  size?: number;
}): Promise<SpringPage<AdminCompany>> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));
  const queryString = query.toString() ? `?${query.toString()}` : "";

  const data = await apiClient<SpringPage<RawRecord> | RawRecord[]>(
    `/api/v1/admin/companies${queryString}`
  );

  return normalizePage(data, mapAdminCompany);
}

/**
 * Tạo mới doanh nghiệp đối tác
 */
export async function createAdminCompanyApi(data: {
  name: string;
  website?: string;
  description?: string;
}): Promise<AdminCompany> {
  const c = await apiClient<RawRecord>("/api/v1/admin/companies", {
    method: "POST",
    body: JSON.stringify(data),
  });

  return mapAdminCompany(c);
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
  const c = await apiClient<RawRecord>(`/api/v1/admin/companies/${companyId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });

  return mapAdminCompany(c);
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
 * Thống kê thị trường kỹ năng (giữ lại hàm API tránh breaking)
 */
export async function getAdminSkillMarketApi(): Promise<AdminSkillMarket[]> {
  const data = await apiClient<AdminSkillMarket[]>("/api/v1/admin/analytics/skills");
  return Array.isArray(data) ? data : [];
}

export interface ServiceHealthItem {
  key: "backend" | "postgres" | "redis" | "kafka" | "ai-service" | "interview-service" | string;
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
