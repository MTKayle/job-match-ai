import { apiClient } from "@/lib/api-client";
import { AdminCompany, AdminJob, AdminStats, AdminUser, UserRole } from "@/types";

export interface SpringPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

// ================= Mock Fallback Data =================
const MOCK_ADMIN_STATS: AdminStats = {
  totalUsers: 148,
  totalCandidates: 112,
  totalRecruiters: 32,
  totalAdmins: 4,
  activeUsers: 140,
  candidateCount: 112,
  recruiterCount: 32,
  adminCount: 4,
  totalJobs: 56,
  publishedJobs: 42,
  draftJobs: 8,
  closedJobs: 6,
  totalApplications: 342,
  totalCompanies: 28,
  averageMatchScore: 84.5,
  recentActivities: [
    {
      id: "act-1",
      type: "application",
      title: "Ứng tuyển mới",
      description: "Nguyễn Văn An ứng tuyển vị trí Senior Fullstack Developer tại VNG Corporation",
      timestamp: "10 phút trước",
    },
    {
      id: "act-2",
      type: "job",
      title: "Tin tuyển dụng mới",
      description: "FPT Software đăng tuyển AI/ML Engineer (Hybrid)",
      timestamp: "45 phút trước",
    },
    {
      id: "act-3",
      type: "user",
      title: "Doanh nghiệp đăng ký",
      description: "Recruiter từ MoMo Talent Acquisition hoàn tất kích hoạt tài khoản",
      timestamp: "2 giờ trước",
    },
    {
      id: "act-4",
      type: "match",
      title: "Khớp hồ sơ cao (96%)",
      description: "AI Matcher tìm thấy ứng viên tiềm năng cho vị trí Cloud Architect tại Viettel",
      timestamp: "3 giờ trước",
    },
  ],
};

const MOCK_ADMIN_USERS: AdminUser[] = [
  {
    id: "usr-admin-1",
    email: "admin@jobmatch.ai",
    fullName: "Hệ Thống Admin",
    role: "admin",
    isActive: true,
    createdAt: "2026-01-01T08:00:00Z",
    updatedAt: "2026-11-10T10:00:00Z",
    detail: "Quản trị viên tối cao",
  },
  {
    id: "usr-cand-1",
    email: "nguyen.an@gmail.com",
    fullName: "Nguyễn Văn An",
    role: "candidate",
    isActive: true,
    createdAt: "2026-03-15T09:30:00Z",
    updatedAt: "2026-11-09T14:20:00Z",
    detail: "Senior Fullstack Developer (5 năm kinh nghiệm)",
  },
  {
    id: "usr-cand-2",
    email: "tran.binh@gmail.com",
    fullName: "Trần Thị Bình",
    role: "candidate",
    isActive: true,
    createdAt: "2026-04-10T11:15:00Z",
    updatedAt: "2026-11-08T16:00:00Z",
    detail: "UI/UX & Product Designer",
  },
  {
    id: "usr-cand-3",
    email: "le.hoang.spam@tempmail.com",
    fullName: "Lê Văn Hoàng",
    role: "candidate",
    isActive: false,
    createdAt: "2026-10-01T10:00:00Z",
    updatedAt: "2026-11-05T09:12:00Z",
    detail: "Tài khoản bị khóa do hành vi bất thường",
  },
  {
    id: "usr-rec-1",
    email: "recruiter@fpt.com",
    fullName: "Hoàng Minh Đức (FPT HR)",
    role: "recruiter",
    isActive: true,
    createdAt: "2026-02-20T14:00:00Z",
    updatedAt: "2026-11-10T08:00:00Z",
    detail: "Lead Talent Acquisition - FPT Software",
  },
  {
    id: "usr-rec-2",
    email: "hr@vng.com.vn",
    fullName: "Phạm Thúy Hằng (VNG)",
    role: "recruiter",
    isActive: true,
    createdAt: "2026-03-01T15:30:00Z",
    updatedAt: "2026-11-09T11:45:00Z",
    detail: "People & Organization - VNG",
  },
];

const MOCK_ADMIN_JOBS: AdminJob[] = [
  {
    id: "job-101",
    title: "Senior Fullstack Engineer (React & Java)",
    companyName: "VNG Corporation",
    location: "Hồ Chí Minh (Hybrid)",
    jobType: "FULL_TIME",
    jobLevel: "SENIOR",
    salaryMin: 2200,
    salaryMax: 3500,
    salaryCurrency: "USD",
    status: "PUBLISHED",
    isActive: true,
    applicantCount: 24,
    createdAt: "2026-10-25T10:00:00Z",
    updatedAt: "2026-11-10T12:00:00Z",
    createdByName: "Phạm Thúy Hằng",
  },
  {
    id: "job-102",
    title: "AI / Machine Learning Engineer",
    companyName: "FPT Software",
    location: "Hà Nội",
    jobType: "FULL_TIME",
    jobLevel: "MID_LEVEL",
    salaryMin: 1800,
    salaryMax: 2800,
    salaryCurrency: "USD",
    status: "PUBLISHED",
    isActive: true,
    applicantCount: 18,
    createdAt: "2026-10-28T09:00:00Z",
    updatedAt: "2026-11-09T17:00:00Z",
    createdByName: "Hoàng Minh Đức",
  },
  {
    id: "job-103",
    title: "DevOps / SRE Specialist (Kubernetes, AWS)",
    companyName: "MoMo (M-Service)",
    location: "Hồ Chí Minh",
    jobType: "FULL_TIME",
    jobLevel: "SENIOR",
    salaryMin: 2500,
    salaryMax: 4000,
    salaryCurrency: "USD",
    status: "PUBLISHED",
    isActive: true,
    applicantCount: 31,
    createdAt: "2026-11-01T08:30:00Z",
    updatedAt: "2026-11-10T09:15:00Z",
    createdByName: "MoMo HR",
  },
  {
    id: "job-104",
    title: "Thực tập sinh Marketing / Content AI (Cần kiểm duyệt)",
    companyName: "Startup Crypto X",
    location: "Remote",
    jobType: "INTERNSHIP",
    jobLevel: "INTERN",
    salaryMin: 300,
    salaryMax: 500,
    salaryCurrency: "USD",
    status: "DRAFT",
    isActive: false,
    applicantCount: 2,
    createdAt: "2026-11-09T18:00:00Z",
    updatedAt: "2026-11-09T18:00:00Z",
    createdByName: "Anonymous Poster",
  },
];

const MOCK_ADMIN_COMPANIES: AdminCompany[] = [
  {
    id: "comp-1",
    name: "VNG Corporation",
    website: "https://vng.com.vn",
    description: "Kỳ lân công nghệ hàng đầu Việt Nam trong lĩnh vực Games, Zalo, Thanh toán số.",
    totalJobs: 14,
    activeJobs: 11,
    isVerified: true,
    createdAt: "2026-01-10T00:00:00Z",
    updatedAt: "2026-11-10T00:00:00Z",
  },
  {
    id: "comp-2",
    name: "FPT Software",
    website: "https://fptsoftware.com",
    description: "Tập đoàn dịch vụ công nghệ toàn cầu với hơn 30,000 kỹ sư công nghệ.",
    totalJobs: 22,
    activeJobs: 18,
    isVerified: true,
    createdAt: "2026-01-12T00:00:00Z",
    updatedAt: "2026-11-10T00:00:00Z",
  },
  {
    id: "comp-3",
    name: "MoMo (M-Service)",
    website: "https://momo.vn",
    description: "Siêu ứng dụng tài chính số với hơn 30 triệu người dùng tại Việt Nam.",
    totalJobs: 9,
    activeJobs: 7,
    isVerified: true,
    createdAt: "2026-02-01T00:00:00Z",
    updatedAt: "2026-11-08T00:00:00Z",
  },
  {
    id: "comp-4",
    name: "Startup Crypto X",
    website: "https://cryptox-test.io",
    description: "Dự án mới thành lập đang trong giai đoạn xác minh thông tin doanh nghiệp.",
    totalJobs: 1,
    activeJobs: 0,
    isVerified: false,
    createdAt: "2026-11-08T10:00:00Z",
    updatedAt: "2026-11-08T10:00:00Z",
  },
];

// ================= API Functions =================

/**
 * Lấy số liệu thống kê tổng thể toàn hệ thống cho Admin
 */
export async function getAdminStatsApi(): Promise<AdminStats> {
  try {
    const data = await apiClient<AdminStats>("/api/v1/admin/stats");
    return data || MOCK_ADMIN_STATS;
  } catch (err) {
    console.warn("[Admin API] Failed to fetch stats, using mock fallback:", err);
    return MOCK_ADMIN_STATS;
  }
}

/**
 * Danh sách người dùng hệ thống (kèm bộ lọc role và search)
 */
export async function getAdminUsersApi(params?: {
  role?: string;
  search?: string;
  page?: number;
  size?: number;
}): Promise<AdminUser[]> {
  const query = new URLSearchParams();
  if (params?.role && params.role !== "ALL") query.set("role", params.role);
  if (params?.search) query.set("search", params.search);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.size !== undefined) query.set("size", String(params.size));

  try {
    const data = await apiClient<SpringPage<AdminUser> | AdminUser[]>(
      `/api/v1/admin/users?${query.toString()}`
    );
    if (data && "content" in data) {
      return data.content;
    }
    if (Array.isArray(data)) {
      return data;
    }
    return MOCK_ADMIN_USERS;
  } catch (err) {
    console.warn("[Admin API] Failed to fetch users, using mock fallback:", err);
    let list = [...MOCK_ADMIN_USERS];
    if (params?.role && params.role !== "ALL") {
      list = list.filter((u) => u.role.toLowerCase() === params.role?.toLowerCase());
    }
    if (params?.search) {
      const q = params.search.toLowerCase();
      list = list.filter(
        (u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      );
    }
    return list;
  }
}

/**
 * Khóa hoặc Mở khóa tài khoản người dùng
 */
export async function toggleUserStatusApi(userId: string, active: boolean): Promise<AdminUser> {
  try {
    const res = await apiClient<AdminUser>(`/api/v1/admin/users/${userId}/status`, {
      method: "PUT",
      body: JSON.stringify({ active }),
    });
    return res;
  } catch (err) {
    console.warn("[Admin API] Toggle user status fallback:", err);
    const existing = MOCK_ADMIN_USERS.find((u) => u.id === userId);
    if (existing) {
      existing.isActive = active;
      return { ...existing };
    }
    return {
      id: userId,
      email: "user@example.com",
      fullName: "Cập nhật trạng thái",
      role: "candidate",
      isActive: active,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

/**
 * Phân quyền tài khoản (CANDIDATE, RECRUITER, ADMIN)
 */
export async function updateUserRoleApi(userId: string, role: UserRole): Promise<AdminUser> {
  const roleUpper = role.toUpperCase();
  try {
    const res = await apiClient<AdminUser>(`/api/v1/admin/users/${userId}/role`, {
      method: "PUT",
      body: JSON.stringify({ role: roleUpper }),
    });
    return res;
  } catch (err) {
    console.warn("[Admin API] Update user role fallback:", err);
    const existing = MOCK_ADMIN_USERS.find((u) => u.id === userId);
    if (existing) {
      existing.role = role;
      return { ...existing };
    }
    return {
      id: userId,
      email: "user@example.com",
      fullName: "Cập nhật vai trò",
      role,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

/**
 * Danh sách việc làm toàn hệ thống (Kiểm duyệt tin)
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

  try {
    const data = await apiClient<SpringPage<AdminJob> | AdminJob[]>(
      `/api/v1/admin/jobs?${query.toString()}`
    );
    if (data && "content" in data) {
      return data.content;
    }
    if (Array.isArray(data)) {
      return data;
    }
    return MOCK_ADMIN_JOBS;
  } catch (err) {
    console.warn("[Admin API] Failed to fetch jobs, using mock fallback:", err);
    let list = [...MOCK_ADMIN_JOBS];
    if (params?.status && params.status !== "ALL") {
      list = list.filter((j) => j.status === params.status);
    }
    if (params?.search) {
      const q = params.search.toLowerCase();
      list = list.filter(
        (j) => j.title.toLowerCase().includes(q) || j.companyName.toLowerCase().includes(q)
      );
    }
    return list;
  }
}

/**
 * Cập nhật trạng thái duyệt tin (PUBLISHED, CLOSED, ARCHIVED, DRAFT)
 */
export async function updateAdminJobStatusApi(
  jobId: string,
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED"
): Promise<AdminJob> {
  try {
    const res = await apiClient<AdminJob>(`/api/v1/admin/jobs/${jobId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
    return res;
  } catch (err) {
    console.warn("[Admin API] Update job status fallback:", err);
    const existing = MOCK_ADMIN_JOBS.find((j) => j.id === jobId);
    if (existing) {
      existing.status = status;
      existing.isActive = status === "PUBLISHED";
      return { ...existing };
    }
    return {
      id: jobId,
      title: "Tin cập nhật",
      companyName: "Công ty",
      status,
      isActive: status === "PUBLISHED",
      applicantCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

/**
 * Danh sách công ty & trạng thái xác thực
 */
export async function getAdminCompaniesApi(): Promise<AdminCompany[]> {
  try {
    const data = await apiClient<SpringPage<AdminCompany> | AdminCompany[]>(
      "/api/v1/admin/companies"
    );
    if (data && "content" in data) {
      return data.content;
    }
    if (Array.isArray(data)) {
      return data;
    }
    return MOCK_ADMIN_COMPANIES;
  } catch (err) {
    console.warn("[Admin API] Failed to fetch companies, using mock fallback:", err);
    return MOCK_ADMIN_COMPANIES;
  }
}
