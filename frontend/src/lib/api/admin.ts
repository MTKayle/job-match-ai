import { apiClient } from "@/lib/api-client";
import { AdminCompany, AdminJob, AdminStats, AdminUser, UserRole } from "@/types";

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
    isVerified: true,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
}
