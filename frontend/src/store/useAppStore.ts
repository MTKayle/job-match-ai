import { create } from "zustand";
import { UserRole, CandidateUser, RecruiterUser, CV, InterviewSession, AppNotification } from "@/types";
import { loginApi, registerApi, logoutApi, getMeApi, exchangeOAuthCodeApi } from "@/lib/api/auth";
import { uploadCvApi, updateCvApi, renameCvApi, listCvsApi, deleteCvApi, activateCvApi, BackendCvDto } from "@/lib/api/candidate";
import { getRecruiterProfileApi } from "@/lib/api/recruiter";
import { getStoredAccessToken, clearStoredTokens, API_BASE_URL } from "@/lib/api-client";
import { listCompanyApplicationsApi, listCandidateApplicationsApi } from "@/lib/api/application";
import { getMySubscriptionApi, SubscriptionStatusResponse } from "@/lib/api/billing";

interface AppState {
  language: "vi" | "en";
  setLanguage: (lang: "vi" | "en") => void;

  currentRole: UserRole;
  setRole: (role: UserRole) => void;

  // Authentication State
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  authError: string | null;
  backendConnected: boolean;
  isAuthModalOpen: boolean;
  authModalTab: "login" | "register";
  openAuthModal: (tab?: "login" | "register") => void;
  closeAuthModal: () => void;

  // Notifications State
  notifications: AppNotification[];
  unreadNotificationCount: number;
  addNotification: (notif: Omit<AppNotification, "timestamp"> & { timestamp?: number }) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  syncNotifications: () => Promise<void>;

  // Real Backend API methods
  logout: () => Promise<void>;
  initAuth: () => Promise<void>;
  loginWithApi: (email: string, password: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  completeOAuthLogin: (code: string) => Promise<{ success: boolean; role?: UserRole; isNewUser?: boolean; error?: string }>;
  registerWithApi: (
    fullName: string,
    email: string,
    password: string,
    role: UserRole,
    companyName?: string
  ) => Promise<{ success: boolean; error?: string }>;
  logoutWithApi: () => Promise<void>;

  candidate: CandidateUser;
  recruiter: RecruiterUser;
  admin: {
    id: string;
    name: string;
    email: string;
    avatar: string;
  };
  updateCandidate: (data: Partial<CandidateUser>) => void;
  updateRecruiter: (data: Partial<RecruiterUser>) => void;
  updateAdmin: (data: Partial<{ id: string; name: string; email: string; avatar: string }>) => void;

  savedJobIds: string[];
  toggleSaveJob: (jobId: string) => void;
  appliedJobIds: string[];
  appliedJobScores: Record<string, number>;
  markJobAsApplied: (jobId: string, matchScore?: number) => void;
  syncAppliedJobs: () => Promise<void>;

  cvs: CV[];
  addCV: (cv: CV) => void;
  deleteCV: (id: string) => void;
  setPrimaryCV: (id: string) => void;

  // Real Backend CV operations
  uploadCvFile: (file: File, metadata?: Record<string, unknown>) => Promise<{ success: boolean; cv?: CV; error?: string }>;
  updateCvFile: (id: string, file: File, metadata?: Record<string, unknown>) => Promise<{ success: boolean; cv?: CV; error?: string }>;
  renameCvBackend: (id: string, title: string) => Promise<{ success: boolean; cv?: CV; error?: string }>;
  fetchBackendCvs: () => Promise<void>;
  deleteCvBackend: (id: string) => Promise<boolean>;
  activateCvBackend: (id: string) => Promise<boolean>;

  activeInterviewSession: InterviewSession | null;
  setActiveInterviewSession: (session: InterviewSession | null) => void;

  // Billing & Quota State
  subscription: SubscriptionStatusResponse | null;
  syncSubscription: () => Promise<void>;
  upgradeModal: {
    isOpen: boolean;
    featureKey: string | null;
    message: string | null;
  };
  openUpgradeModal: (featureKey?: string | null, message?: string | null) => void;
  closeUpgradeModal: () => void;
}

export const LOCALE_STORAGE_KEY = "jobmatch_locale";

function isPlaceholderAvatar(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  return url.includes("ui-avatars.com");
}

function resolveAccountAvatar(localAvatar?: string | null, backendAvatar?: string | null): string {
  if (localAvatar && !isPlaceholderAvatar(localAvatar)) {
    return localAvatar;
  }
  if (backendAvatar && backendAvatar.trim()) {
    return backendAvatar.trim();
  }
  return "";
}

// Always initialize deterministically as "vi" on SSR & first client paint;
// AuthInitializer syncs any persisted "en" preference after hydration.
const getInitialLanguage = (): "vi" | "en" => "vi";

let lastAppliedSyncAt = 0;
let appliedSyncInFlight: Promise<
  Awaited<ReturnType<typeof import("@/lib/api/application").listCandidateApplicationsApi>> | null
> | null = null;
let cachedCandidateApps: Awaited<
  ReturnType<typeof import("@/lib/api/application").listCandidateApplicationsApi>
> | null = null;

async function fetchCandidateApplicationsShared() {
  const now = Date.now();
  if (cachedCandidateApps && now - lastAppliedSyncAt < 30000) {
    return cachedCandidateApps;
  }
  if (appliedSyncInFlight) {
    return appliedSyncInFlight;
  }
  appliedSyncInFlight = (async () => {
    try {
      const res = await listCandidateApplicationsApi({ size: 50 });
      lastAppliedSyncAt = Date.now();
      cachedCandidateApps = res;
      return res;
    } finally {
      appliedSyncInFlight = null;
    }
  })();
  return appliedSyncInFlight;
}

function getUserScopedStorageKey(prefix: string): string {
  if (typeof window === "undefined") return `${prefix}_guest`;
  try {
    const token = localStorage.getItem("jobmatch_access_token");
    if (token) {
      const parts = token.split(".");
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1]));
        const key = payload.email || payload.sub;
        if (key) return `${prefix}_${key.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      }
    }
  } catch {}
  return `${prefix}_guest`;
}

function getUserNotifStorageKey(): string {
  return getUserScopedStorageKey("jobmatch_notifs");
}

const getInitialSavedJobs = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    localStorage.removeItem("jobmatch_saved_jobs");
    const token = localStorage.getItem("jobmatch_access_token");
    if (!token) return [];
    const key = getUserScopedStorageKey("jobmatch_saved_jobs");
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const getInitialAppliedJobs = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    localStorage.removeItem("jobmatch_applied_jobs");
    const token = localStorage.getItem("jobmatch_access_token");
    if (!token) return [];
    const key = getUserScopedStorageKey("jobmatch_applied_jobs");
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const getInitialReadNotifIds = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const key = `${getUserNotifStorageKey()}_read`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const getInitialNotifications = (): AppNotification[] => {
  if (typeof window === "undefined") return [];
  try {
    // Purge legacy global key so old accounts cannot bleed notifications
    localStorage.removeItem("jobmatch_notifications");
          localStorage.removeItem("jobmatch_applied_jobs");
          localStorage.removeItem("jobmatch_saved_jobs");
    const key = getUserNotifStorageKey();
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
};

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return "Vừa xong";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "Vừa xong";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} ngày trước`;
}

function parseRawMetadata(metadataRaw: any): Record<string, any> {
  if (typeof metadataRaw === "string") {
    try {
      const parsed = JSON.parse(metadataRaw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof metadataRaw === "object" && metadataRaw !== null) {
    return metadataRaw;
  }
  return {};
}

function formatCvFileSize(sizeBytes?: number): string {
  if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return "—";
  }
  if (sizeBytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseCvMetadataToExtractedData(
  metadataRaw: any,
  fallbackUser: { name?: string; email?: string; phone?: string; title?: string; location?: string; bio?: string },
  aiStatus?: string
): CV["extractedData"] {
  const meta = parseRawMetadata(metadataRaw);
  const studioForm = meta.studio?.formData && typeof meta.studio.formData === "object" ? meta.studio.formData : null;

  if (studioForm) {
    return {
      fullName: studioForm.fullName || meta.full_name || fallbackUser.name || "Ứng viên",
      email: studioForm.email || meta.email || fallbackUser.email || "",
      phone: studioForm.phone || meta.phone || fallbackUser.phone || "",
      title: studioForm.title || meta.title || fallbackUser.title || "Chuyên viên",
      location: studioForm.location || meta.location || fallbackUser.location || "Việt Nam",
      summary: studioForm.summary || meta.summary || fallbackUser.bio || "",
      avatar: studioForm.avatar || undefined,
      website: studioForm.website || undefined,
      skills: Array.isArray(studioForm.skills) ? studioForm.skills.map(String).filter(Boolean) : [],
      experience: Array.isArray(studioForm.experience) ? studioForm.experience : [],
      education: Array.isArray(studioForm.education) ? studioForm.education : [],
      certifications: Array.isArray(studioForm.certifications) ? studioForm.certifications.map(String).filter(Boolean) : [],
      languages: Array.isArray(studioForm.languages) && studioForm.languages.length > 0 ? studioForm.languages : ["Tiếng Việt"],
      projects: Array.isArray(studioForm.projects) ? studioForm.projects : [],
    };
  }

  // Skills & Programming Languages
  const rawSkills: any[] = Array.isArray(meta.skills) ? meta.skills : [];
  const progLangs: any[] = Array.isArray(meta.programming_languages) ? meta.programming_languages : [];
  const mergedSkills = Array.from(new Set([...rawSkills, ...progLangs])).map(String).filter(Boolean);

  // Experience
  const rawExp: any[] = Array.isArray(meta.experiences)
    ? meta.experiences
    : (Array.isArray(meta.experience) ? meta.experience : []);
  const mappedExp = rawExp.map((e: any) => ({
    role: e.title || e.role || "Chuyên viên",
    company: e.company || e.companyName || "",
    duration: [e.start_date, e.end_date].filter(Boolean).join(" - ") || e.duration || "",
    description: Array.isArray(e.description)
      ? e.description.flatMap((line: any) => String(line).split(/\r?\n/)).map((s: string) => s.trim()).filter(Boolean)
      : (e.description ? String(e.description).split(/\r?\n/).map((s: string) => s.trim()).filter(Boolean) : []),
  }));

  // Education
  const rawEdu: any[] = Array.isArray(meta.educations)
    ? meta.educations
    : (Array.isArray(meta.education) ? meta.education : []);
  const mappedEdu = rawEdu.map((ed: any) => ({
    degree: [ed.degree, ed.field_of_study].filter(Boolean).join(" - ") || ed.degree || "Đại học",
    institution: ed.institution || "",
    year: [ed.start_date, ed.end_date].filter(Boolean).join(" - ") || ed.year || "",
    gpa: ed.gpa ? String(ed.gpa) : undefined,
  }));

  // Certifications
  const rawCerts: any[] = Array.isArray(meta.certifications)
    ? meta.certifications
    : (Array.isArray(meta.certificates) ? meta.certificates : (Array.isArray(meta.certs) ? meta.certs : []));
  const mappedCerts = rawCerts
    .map((c: any) => {
      if (typeof c === "string") return c;
      if (c && typeof c === "object" && c.name) {
        return c.issuer ? `${c.name} (${c.issuer})` : c.name;
      }
      return "";
    })
    .filter(Boolean);

  // Languages
  const rawLangs: any[] = Array.isArray(meta.languages)
    ? meta.languages
    : (Array.isArray(meta.language) ? meta.language : []);
  const mappedLangs = rawLangs.map((l: any) => (typeof l === "string" ? l : (l.language || l.name || ""))).filter(Boolean);

  // Projects
  const rawProjects: any[] = Array.isArray(meta.projects)
    ? meta.projects
    : (Array.isArray(meta.project) ? meta.project : []);
  const mappedProjects = rawProjects.map((p: any) => ({
    name: p.name || "Dự án",
    role: p.role || "",
    duration: [p.start_date, p.end_date].filter(Boolean).join(" - ") || p.duration || "",
    technologies: Array.isArray(p.technologies) ? p.technologies.join(", ") : (p.technologies || ""),
    description: p.description || "",
    link: p.link || p.url || "",
  }));

  const isCompleted = !aiStatus || aiStatus === "COMPLETED";
  return {
    fullName: meta.full_name || fallbackUser.name || "Ứng viên",
    email: meta.email || fallbackUser.email || "",
    phone: meta.phone || fallbackUser.phone || "",
    title: meta.title || fallbackUser.title || "Chuyên viên",
    location: meta.location || fallbackUser.location || "Việt Nam",
    summary: meta.summary || meta.professional_summary || (isCompleted ? (fallbackUser.bio || "") : ""),
    skills: mergedSkills,
    experience: mappedExp,
    education: mappedEdu,
    certifications: mappedCerts,
    languages: mappedLangs.length > 0 ? mappedLangs : ["Tiếng Việt"],
    projects: mappedProjects,
  };
}

function mapBackendCvToFrontend(
  item: BackendCvDto,
  fallbackUser: CandidateUser,
  token: string | null,
  localPdfUrl?: string,
  localFileSize?: number
): CV {
  const meta = parseRawMetadata(item.metadata);
  const studioMeta = meta.studio && typeof meta.studio === "object" ? meta.studio : undefined;
  const cvFileName = item.originalFilename || item.fileName || "Bản CV.pdf";
  const fileUrl = item.fileUrl || `/api/v1/candidates/me/cvs/${item.id}/file`;
  const pdfUrl = localPdfUrl || `${API_BASE_URL}${fileUrl}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
  const rawBytes =
    typeof item.fileSize === "number"
      ? item.fileSize
      : typeof meta.file_size === "number"
      ? meta.file_size
      : localFileSize;
  const extracted = parseCvMetadataToExtractedData(meta, fallbackUser, item.aiProcessingStatus);

  return {
    id: item.id,
    candidateId: item.candidateId,
    title:
      (typeof studioMeta?.cvTitle === "string" && studioMeta.cvTitle.trim()) ||
      (typeof meta.cv_title === "string" && meta.cv_title.trim()) ||
      cvFileName.replace(/\.pdf$/i, "").replace(/_/g, " "),
    fileName: cvFileName,
    fileSize: formatCvFileSize(rawBytes),
    uploadedAt: item.updatedAt || item.createdAt,
    isPrimary: item.status === "ACTIVE" || Boolean(item.isPrimary),
    pdfUrl,
    templateId: typeof studioMeta?.templateId === "string" ? studioMeta.templateId : undefined,
    accentColor: typeof studioMeta?.accentColor === "string" ? studioMeta.accentColor : undefined,
    version: item.version || 1,
    status: item.status,
    aiProcessingStatus: item.aiProcessingStatus,
    source: studioMeta?.templateId ? "builder" : "upload",
    extractedData: extracted,
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  language: getInitialLanguage(),
  setLanguage: (lang) => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, lang);
      } catch {}
    }
    set({ language: lang });
  },

  currentRole: "candidate",
  setRole: (role) => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("jobmatch_user_role", role);
      } catch {}
    }
    set({ currentRole: role });
    get().syncNotifications().catch(() => {});
  },

  // Authentication initial state
  isAuthenticated: false,
  isLoadingAuth: false,
  authError: null,
  backendConnected: false,
  isAuthModalOpen: false,
  authModalTab: "login",
  openAuthModal: (tab = "login") => set({ isAuthModalOpen: true, authModalTab: tab, authError: null }),
  closeAuthModal: () => set({ isAuthModalOpen: false, authError: null }),

  // Notifications
  notifications: getInitialNotifications(),
  unreadNotificationCount: 0,

  addNotification: (notif) => {
    const newNotif: AppNotification = {
      ...notif,
      id: notif.id || `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: notif.timestamp || Date.now(),
    };
    set((state) => {
      const updated = [newNotif, ...state.notifications.filter((n) => n.id !== newNotif.id)];
      if (typeof window !== "undefined") {
        try {
          const key = getUserNotifStorageKey();
          localStorage.setItem(key, JSON.stringify(updated.slice(0, 50)));
        } catch {}
      }
      const currentUnread = updated.filter(
        (n) => n.unread && (n.recipientRole === state.currentRole || n.recipientRole === "all")
      ).length;
      return { notifications: updated, unreadNotificationCount: currentUnread };
    });
  },

  markAllNotificationsRead: () => {
    const role = get().currentRole;
    set((state) => {
      const readIds = getInitialReadNotifIds();
      const updated = state.notifications.map((n) => {
        if (n.recipientRole === role || n.recipientRole === "all") {
          if (!readIds.includes(n.id)) readIds.push(n.id);
          return { ...n, unread: false };
        }
        return n;
      });
      if (typeof window !== "undefined") {
        try {
          const key = getUserNotifStorageKey();
          localStorage.setItem(`${key}_read`, JSON.stringify(readIds));
          localStorage.setItem(key, JSON.stringify(updated));
        } catch {}
      }
      return { notifications: updated, unreadNotificationCount: 0 };
    });
  },

  markNotificationRead: (id: string) => {
    set((state) => {
      const readIds = getInitialReadNotifIds();
      if (!readIds.includes(id)) readIds.push(id);
      const updated = state.notifications.map((n) => (n.id === id ? { ...n, unread: false } : n));
      if (typeof window !== "undefined") {
        try {
          const key = getUserNotifStorageKey();
          localStorage.setItem(`${key}_read`, JSON.stringify(readIds));
          localStorage.setItem(key, JSON.stringify(updated));
        } catch {}
      }
      const unread = updated.filter(
        (n) => n.unread && (n.recipientRole === state.currentRole || n.recipientRole === "all")
      ).length;
      return { notifications: updated, unreadNotificationCount: unread };
    });
  },

  syncNotifications: async () => {
    if (!get().isAuthenticated) return;
    const role = get().currentRole;
    const readIds = getInitialReadNotifIds();
    const notifKey = getUserNotifStorageKey();

    try {
      if (role === "recruiter") {
        const res = await listCompanyApplicationsApi({ size: 30 });
        if (res && res.content && Array.isArray(res.content)) {
          const backendNotifs: AppNotification[] = res.content.map((app) => {
            const notifId = `notif-app-${app.id}`;
            return {
              id: notifId,
              recipientRole: "recruiter",
              type: "application_received",
              title: `Ứng viên mới: ${app.candidateName || "Ứng viên"}`,
              desc: `Đã nộp đơn vào vị trí "${app.jobTitle}". Bấm để xem và xếp hạng ứng viên bằng AI.`,
              time: formatRelativeTime(app.createdAt),
              timestamp: new Date(app.createdAt).getTime() || Date.now(),
              unread: !readIds.includes(notifId),
              link: `/recruiter/applicants?jobId=${app.jobId}`,
              candidateName: app.candidateName,
              jobTitle: app.jobTitle,
              jobId: app.jobId,
            };
          });

          set(() => {
            const unread = backendNotifs.filter((n) => n.unread).length;
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem(notifKey, JSON.stringify(backendNotifs.slice(0, 50)));
              } catch {}
            }
            return { notifications: backendNotifs, unreadNotificationCount: unread };
          });
          return;
        } else {
          set({ notifications: [], unreadNotificationCount: 0 });
          return;
        }
      } else if (role === "candidate") {
        const res = await fetchCandidateApplicationsShared();
        if (res && res.content && Array.isArray(res.content)) {
          const candNotifs: AppNotification[] = res.content.map((app) => {
            const notifId = `notif-cand-app-${app.id}`;
            return {
              id: notifId,
              recipientRole: "candidate",
              type: "application_received",
              title: `Hồ sơ đã nộp thành công!`,
              desc: `Vị trí "${app.jobTitle}" - Trạng thái: ${app.status}. Hồ sơ đang được đối soát.`,
              time: formatRelativeTime(app.createdAt),
              timestamp: new Date(app.createdAt).getTime() || Date.now(),
              unread: !readIds.includes(notifId),
              link: "/applications",
              jobTitle: app.jobTitle,
              jobId: app.jobId,
            };
          });

          set(() => {
            const unread = candNotifs.filter((n) => n.unread).length;
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem(notifKey, JSON.stringify(candNotifs.slice(0, 50)));
              } catch {}
            }
            return { notifications: candNotifs, unreadNotificationCount: unread };
          });
          return;
        } else {
          set({ notifications: [], unreadNotificationCount: 0 });
          return;
        }
      }
    } catch {
      // Fallback
    }

    // Default calculation
    set((state) => {
      const unread = state.notifications.filter(
        (n) => n.unread && (n.recipientRole === role || n.recipientRole === "all")
      ).length;
      return { unreadNotificationCount: unread };
    });
  },

  logout: async () => {
    try {
      await logoutApi();
    } catch (err) {
      console.warn("Logout error:", err);
    } finally {
      clearStoredTokens();
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("jobmatch_notifications");
        } catch {}
      }
      set({
        isAuthenticated: false,
        isAuthModalOpen: false,
        backendConnected: false,
        notifications: [],
        unreadNotificationCount: 0,
        appliedJobIds: [],
        appliedJobScores: {},
        savedJobIds: [],
        cvs: [],
        subscription: null,
        candidate: {
          id: "",
          name: "",
          email: "",
          phone: "",
          avatar: "",
          title: "",
          bio: "",
          location: "",
          primaryCvId: "",
          savedJobIds: [],
          skills: [],
          experiences: [],
        },
        recruiter: {
          id: "",
          name: "",
          email: "",
          avatar: "",
          companyName: "",
          companyLogo: "",
          companyWebsite: "",
        },
        admin: {
          id: "",
          name: "",
          email: "",
          avatar: "",
        },
      });
    }
  },

  // Real Backend Auth Flow
  initAuth: async () => {
    try {
      set({ isLoadingAuth: true });
      const user = await getMeApi();
      const roleLower = user.role.toLowerCase();
      const role: UserRole = roleLower === "admin" ? "admin" : roleLower === "recruiter" ? "recruiter" : "candidate";

      // If candidate, attempt fetching backend profile
      let candProfile: any = null;
      if (role === "candidate") {
        try {
          const { getProfileApi } = await import("@/lib/api/candidate");
          candProfile = await getProfileApi();
        } catch {
          // Profile may not exist yet
        }
      }

      let localCandData: any = {};
      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem(`jobmatch_cand_${user.id}`);
          if (raw) localCandData = JSON.parse(raw);
        } catch {}
      }

      set((state) => ({
        isAuthenticated: true,
        currentRole: role,
        backendConnected: true,
        isLoadingAuth: false,
        notifications: [],
        unreadNotificationCount: 0,
        candidate:
          role === "candidate"
            ? {
                ...state.candidate,
                id: user.id,
                name: user.fullName,
                email: user.email,
                title: candProfile?.headline || localCandData.title || "",
                location: candProfile?.location || localCandData.location || "",
                bio: candProfile?.summary || localCandData.bio || "",
                phone: localCandData.phone || "",
                avatar: resolveAccountAvatar(localCandData.avatar, user.avatarUrl),
                skills:
                  candProfile?.skills && candProfile.skills.length > 0
                    ? candProfile.skills.map((s: any) => s.name || s)
                    : localCandData.skills || [],
                experiences:
                  candProfile?.experiences && candProfile.experiences.length > 0
                    ? candProfile.experiences.map((e: any) => ({
                        id: e.id,
                        role: e.title || "Chuyên viên",
                        company: e.companyName || "",
                        duration: [e.startedOn, e.endedOn].filter(Boolean).join(" - ") || "Đang làm việc",
                        years: e.years,
                        description: e.description,
                      }))
                    : localCandData.experiences || [],
                educations:
                  candProfile?.educations && candProfile.educations.length > 0
                    ? candProfile.educations.map((ed: any) => ({
                        id: ed.id,
                        institution: ed.institution || "",
                        degree: ed.degree || "",
                        fieldOfStudy: ed.fieldOfStudy || "",
                        year: [ed.startedOn, ed.endedOn].filter(Boolean).join(" - ") || "",
                        gpa: ed.gpa,
                      }))
                    : localCandData.educations || [],
              }
            : state.candidate,
        recruiter:
          role === "recruiter"
            ? {
                ...state.recruiter,
                id: user.id,
                name: user.fullName,
                email: user.email,
                avatar: resolveAccountAvatar(state.recruiter.avatar, user.avatarUrl),
              }
            : state.recruiter,
        admin:
          role === "admin"
            ? {
                id: user.id,
                name: user.fullName,
                email: user.email,
                avatar: resolveAccountAvatar(state.admin.avatar, user.avatarUrl),
              }
            : state.admin,
      }));

      // If candidate, attempt fetching backend CVs
      if (role === "candidate") {
        get().fetchBackendCvs();
        get().syncAppliedJobs().catch(() => {});
      } else if (role === "recruiter") {
        try {
          const recProfile = await getRecruiterProfileApi();
          if (recProfile && recProfile.companyName) {
            const compName: string = recProfile.companyName;
            const compId: string | undefined = recProfile.companyId;
            set((state) => ({
              recruiter: {
                ...state.recruiter,
                companyId: compId,
                companyName: compName,
              },
            }));
          }
        } catch {
          // Profile may not be created yet
        }
      }
      get().syncNotifications().catch(() => {});
      get().syncSubscription().catch(() => {});
    } catch (err: unknown) {
      const status = typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status: unknown }).status)
        : 0;
      if (status === 401 || status === 403) {
        clearStoredTokens();
        logoutApi().catch(() => {});
      }
      // Offline / invalid token -> graceful fallback
      set({
        isAuthenticated: false,
        isLoadingAuth: false,
        backendConnected: status !== 0,
      });
    }
  },

  loginWithApi: async (email, password) => {
    try {
      set({ isLoadingAuth: true, authError: null });
      const res = await loginApi({ email, password });
      const roleLower = res.user.role.toLowerCase();
      const role: UserRole = roleLower === "admin" ? "admin" : roleLower === "recruiter" ? "recruiter" : "candidate";

      let candProfile: any = null;
      if (role === "candidate") {
        try {
          const { getProfileApi } = await import("@/lib/api/candidate");
          candProfile = await getProfileApi();
        } catch {}
      }

      let localCandData: any = {};
      if (typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem(`jobmatch_cand_${res.user.id}`);
          if (raw) localCandData = JSON.parse(raw);
        } catch {}
      }

      set((state) => ({
        isAuthenticated: true,
        currentRole: role,
        backendConnected: true,
        isLoadingAuth: false,
        isAuthModalOpen: false,
        notifications: [],
        unreadNotificationCount: 0,
        candidate:
          role === "candidate"
            ? {
                ...state.candidate,
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                title: candProfile?.headline || localCandData.title || "",
                location: candProfile?.location || localCandData.location || "",
                bio: candProfile?.summary || localCandData.bio || "",
                phone: localCandData.phone || "",
                avatar: resolveAccountAvatar(localCandData.avatar, res.user.avatarUrl),
                skills:
                  candProfile?.skills && candProfile.skills.length > 0
                    ? candProfile.skills.map((s: any) => s.name || s)
                    : localCandData.skills || [],
                experiences:
                  candProfile?.experiences && candProfile.experiences.length > 0
                    ? candProfile.experiences.map((e: any) => ({
                        id: e.id,
                        role: e.title || "Chuyên viên",
                        company: e.companyName || "",
                        duration: [e.startedOn, e.endedOn].filter(Boolean).join(" - ") || "Đang làm việc",
                        years: e.years,
                        description: e.description,
                      }))
                    : localCandData.experiences || [],
                educations:
                  candProfile?.educations && candProfile.educations.length > 0
                    ? candProfile.educations.map((ed: any) => ({
                        id: ed.id,
                        institution: ed.institution || "",
                        degree: ed.degree || "",
                        fieldOfStudy: ed.fieldOfStudy || "",
                        year: [ed.startedOn, ed.endedOn].filter(Boolean).join(" - ") || "",
                        gpa: ed.gpa,
                      }))
                    : localCandData.educations || [],
              }
            : state.candidate,
        recruiter:
          role === "recruiter"
            ? {
                ...state.recruiter,
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                avatar: resolveAccountAvatar(state.recruiter.avatar, res.user.avatarUrl),
              }
            : state.recruiter,
        admin:
          role === "admin"
            ? {
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                avatar: resolveAccountAvatar(state.admin.avatar, res.user.avatarUrl),
              }
            : state.admin,
      }));

      if (role === "candidate") {
        get().fetchBackendCvs();
        get().syncAppliedJobs().catch(() => {});
      } else if (role === "recruiter") {
        try {
          const recProfile = await getRecruiterProfileApi();
          if (recProfile && recProfile.companyName) {
            const compName: string = recProfile.companyName;
            const compId: string | undefined = recProfile.companyId;
            set((state) => ({
              recruiter: {
                ...state.recruiter,
                companyId: compId,
                companyName: compName,
              },
            }));
          }
        } catch {
          // Profile may not be created yet
        }
      }
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("jobmatch_user_role", role);
        } catch {}
      }
      get().syncNotifications().catch(() => {});
      get().syncSubscription().catch(() => {});
      return { success: true, role };
    } catch (err: any) {
      const msg = err.message || "Đăng nhập thất bại";
      set({ isLoadingAuth: false, authError: msg });
      return { success: false, error: msg };
    }
  },

  completeOAuthLogin: async (code) => {
    try {
      set({ isLoadingAuth: true, authError: null });
      const res = await exchangeOAuthCodeApi(code);
      const roleLower = res.user.role.toLowerCase();
      const role: UserRole = roleLower === "admin" ? "admin" : roleLower === "recruiter" ? "recruiter" : "candidate";

      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("jobmatch_user_role", role);
          if (res.avatarUrl && role === "candidate") {
            const raw = localStorage.getItem(`jobmatch_cand_${res.user.id}`);
            const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
            const existingAvatar = typeof parsed.avatar === "string" ? parsed.avatar : "";
            if (isPlaceholderAvatar(existingAvatar)) {
              localStorage.setItem(
                `jobmatch_cand_${res.user.id}`,
                JSON.stringify({ ...parsed, avatar: res.avatarUrl })
              );
            }
          }
        } catch {}
      }

      await get().initAuth();

      if (res.avatarUrl && role === "recruiter") {
        set((state) => ({
          recruiter: {
            ...state.recruiter,
            avatar: isPlaceholderAvatar(state.recruiter.avatar)
              ? res.avatarUrl || ""
              : state.recruiter.avatar,
          },
        }));
      } else if (res.avatarUrl && role === "admin") {
        set((state) => ({
          admin: {
            ...state.admin,
            avatar: isPlaceholderAvatar(state.admin.avatar)
              ? res.avatarUrl || ""
              : state.admin.avatar,
          },
        }));
      }

      return { success: true, role, isNewUser: res.isNewUser };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Đăng nhập OAuth thất bại";
      set({ isLoadingAuth: false, authError: msg });
      return { success: false, error: msg };
    }
  },

  registerWithApi: async (fullName, email, password, role, companyName) => {
    try {
      set({ isLoadingAuth: true, authError: null });
      const backendRole = role === "recruiter" ? "RECRUITER" : "CANDIDATE";
      const res = await registerApi({
        fullName,
        email,
        password,
        role: backendRole,
        companyName: role === "recruiter" ? companyName : undefined,
      });

      set((state) => ({
        isAuthenticated: true,
        currentRole: role,
        backendConnected: true,
        isLoadingAuth: false,
        isAuthModalOpen: false,
        cvs: [],
        notifications: [],
        unreadNotificationCount: 0,
        candidate:
          role === "candidate"
            ? {
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                phone: "",
                avatar: res.user.avatarUrl || "",
                title: "",
                bio: "",
                location: "",
                primaryCvId: "",
                savedJobIds: [],
              }
            : state.candidate,
        recruiter:
          role === "recruiter"
            ? {
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                avatar: res.user.avatarUrl || "",
                companyName: companyName?.trim() || "",
                companyLogo: "",
                companyWebsite: "",
              }
            : state.recruiter,
      }));

      if (role === "candidate") {
        get().fetchBackendCvs();
        get().syncAppliedJobs().catch(() => {});
      } else if (role === "recruiter") {
        try {
          const recProfile = await getRecruiterProfileApi();
          if (recProfile) {
            set((state) => ({
              recruiter: {
                ...state.recruiter,
                companyId: recProfile.companyId || state.recruiter.companyId,
                companyName: recProfile.companyName || state.recruiter.companyName,
              },
            }));
          }
        } catch {
          // Non-fatal fallback
        }
      }
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("jobmatch_user_role", role);
        } catch {}
      }
      get().syncNotifications().catch(() => {});
      get().syncSubscription().catch(() => {});
      return { success: true };
    } catch (err: any) {
      const msg = err.message || "Đăng ký thất bại";
      set({ isLoadingAuth: false, authError: msg });
      return { success: false, error: msg };
    }
  },

  logoutWithApi: async () => {
    await get().logout();
  },

  candidate: {
    id: "",
    name: "",
    email: "",
    phone: "",
    avatar: "",
    title: "",
    bio: "",
    location: "",
    primaryCvId: "",
    savedJobIds: [],
    skills: [],
    experiences: [],
    educations: [],
  },

  recruiter: {
    id: "",
    name: "",
    email: "",
    avatar: "",
    companyName: "",
    companyLogo: "",
    companyWebsite: "",
  },

  updateCandidate: (data) =>
    set((state) => {
      const nextCand = { ...state.candidate, ...data };
      if (typeof window !== "undefined") {
        try {
          const payload = JSON.stringify({
            name: nextCand.name,
            phone: nextCand.phone,
            avatar: nextCand.avatar,
            title: nextCand.title,
            bio: nextCand.bio,
            location: nextCand.location,
            skills: nextCand.skills || [],
            experiences: nextCand.experiences || [],
            educations: nextCand.educations || [],
          });
          if (nextCand.id) {
            localStorage.setItem(`jobmatch_cand_${nextCand.id}`, payload);
          }
          localStorage.setItem("jobmatch_cand_latest", payload);
        } catch {}
      }
      return { candidate: nextCand };
    }),

  updateRecruiter: (data) =>
    set((state) => ({
      recruiter: { ...state.recruiter, ...data },
    })),

  admin: {
    id: "",
    name: "",
    email: "",
    avatar: "",
  },

  updateAdmin: (data) =>
    set((state) => ({
      admin: { ...state.admin, ...data },
    })),

  savedJobIds: getInitialSavedJobs(),
  toggleSaveJob: (jobId) =>
    set((state) => {
      const isSaved = state.savedJobIds.includes(jobId);
      const nextSaved = isSaved
        ? state.savedJobIds.filter((id) => id !== jobId)
        : [...state.savedJobIds, jobId];
      if (typeof window !== "undefined") {
        try {
          const key = getUserScopedStorageKey("jobmatch_saved_jobs");
          localStorage.setItem(key, JSON.stringify(nextSaved));
        } catch {}
      }
      return {
        savedJobIds: nextSaved,
        candidate: {
          ...state.candidate,
          savedJobIds: nextSaved,
        },
      };
    }),

  appliedJobIds: getInitialAppliedJobs(),
  appliedJobScores: {},
  markJobAsApplied: (jobId, matchScore) =>
    set((state) => {
      lastAppliedSyncAt = 0;
      cachedCandidateApps = null;
      const nextApplied = Array.from(new Set([...state.appliedJobIds, jobId]));
      if (typeof window !== "undefined") {
        try {
          const key = getUserScopedStorageKey("jobmatch_applied_jobs");
          localStorage.setItem(key, JSON.stringify(nextApplied));
        } catch {}
      }
      const nextScores = { ...state.appliedJobScores };
      if (matchScore !== undefined && matchScore !== null && !Number.isNaN(Number(matchScore))) {
        const num = Number(matchScore);
        const normalized = num <= 0 ? 0 : Math.min(100, num <= 1 ? Math.round(num * 100) : Math.round(num));
        if (normalized > 0) {
          nextScores[jobId] = normalized;
        }
      }
      return { appliedJobIds: nextApplied, appliedJobScores: nextScores };
    }),

  syncAppliedJobs: async () => {
    if (!get().isAuthenticated || get().currentRole !== "candidate") {
      lastAppliedSyncAt = 0;
      cachedCandidateApps = null;
      set({ appliedJobIds: [], appliedJobScores: {} });
      return;
    }
    const token = typeof window !== "undefined" ? localStorage.getItem("jobmatch_access_token") : null;
    if (!token) {
      lastAppliedSyncAt = 0;
      cachedCandidateApps = null;
      set({ appliedJobIds: [], appliedJobScores: {} });
      return;
    }

    try {
      const res = await fetchCandidateApplicationsShared();
      if (res && res.content && Array.isArray(res.content)) {
        const backendAppliedJobIds = res.content
          .map((a) => a.jobId)
          .filter((id) => Boolean(id));
        const backendAppliedScores: Record<string, number> = {};
        for (const app of res.content) {
          if (!app?.jobId || app.matchScore === undefined || app.matchScore === null) continue;
          const num = Number(app.matchScore);
          if (Number.isNaN(num) || num <= 0) continue;
          const pct = Math.min(100, num <= 1 ? Math.round(num * 100) : Math.round(num));
          if (pct > 0) {
            backendAppliedScores[app.jobId] = pct;
          }
        }

        const key = getUserScopedStorageKey("jobmatch_applied_jobs");
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(key, JSON.stringify(backendAppliedJobIds));
          } catch {}
        }
        set({ appliedJobIds: backendAppliedJobIds, appliedJobScores: backendAppliedScores });
      }
    } catch {
      // Fallback
    }
  },

  cvs: [],

  addCV: (cv) => set((state) => ({ cvs: [cv, ...state.cvs] })),
  deleteCV: (id) => set((state) => ({ cvs: state.cvs.filter((c) => c.id !== id) })),
  setPrimaryCV: (id) =>
    set((state) => ({
      cvs: state.cvs.map((c) => ({ ...c, isPrimary: c.id === id })),
      candidate: { ...state.candidate, primaryCvId: id },
    })),

  // Real Backend CV Operations with Local PDF Viewer support
  uploadCvFile: async (file: File, metadata?: Record<string, unknown>) => {
    let localPdfUrl: string | undefined;
    try {
      localPdfUrl = URL.createObjectURL(file);
    } catch {
      // ignore
    }

    try {
      const backendCv = await uploadCvApi(file, metadata);
      const token = getStoredAccessToken();
      const newCv = mapBackendCvToFrontend(backendCv, get().candidate, token, localPdfUrl, file.size);

      set((state) => ({
        cvs: [newCv, ...state.cvs],
        backendConnected: true,
      }));
      return { success: true, cv: newCv };
    } catch (err: any) {
      console.error("CV upload failed:", err);
      return {
        success: false,
        error: err?.message || "Không thể tải file CV lên hệ thống. Vui lòng thử lại sau.",
      };
    }
  },

  updateCvFile: async (id: string, file: File, metadata?: Record<string, unknown>) => {
    let localPdfUrl: string | undefined;
    try {
      localPdfUrl = URL.createObjectURL(file);
    } catch {
      // ignore
    }

    try {
      const backendCv = await updateCvApi(id, file, metadata);
      const token = getStoredAccessToken();
      const updatedCv = mapBackendCvToFrontend(backendCv, get().candidate, token, localPdfUrl, file.size);

      set((state) => ({
        cvs: state.cvs.map((c) => (c.id === id ? updatedCv : c)),
        backendConnected: true,
      }));
      return { success: true, cv: updatedCv };
    } catch (err: any) {
      console.error("CV update failed:", err);
      return {
        success: false,
        error: err?.message || "Không thể cập nhật CV lên hệ thống. Vui lòng thử lại sau.",
      };
    }
  },

  renameCvBackend: async (id: string, title: string) => {
    try {
      const backendCv = await renameCvApi(id, title);
      const token = getStoredAccessToken();
      const existing = get().cvs.find((c) => c.id === id);
      const renamedCv = mapBackendCvToFrontend(backendCv, get().candidate, token, existing?.pdfUrl);

      set((state) => ({
        cvs: state.cvs.map((c) => (c.id === id ? renamedCv : c)),
      }));
      return { success: true, cv: renamedCv };
    } catch (err: any) {
      console.error("CV rename failed:", err);
      return {
        success: false,
        error: err?.message || "Không thể đổi tên CV lúc này.",
      };
    }
  },

  fetchBackendCvs: async () => {
    try {
      const backendList = await listCvsApi();
      if (backendList && Array.isArray(backendList)) {
        if (backendList.length === 0) {
          set({ cvs: [], candidate: { ...get().candidate, primaryCvId: "" } });
          return;
        }

        const token = getStoredAccessToken();
        const fallbackCand = get().candidate;
        const mappedList: CV[] = backendList.map((item) =>
          mapBackendCvToFrontend(item, fallbackCand, token)
        );

        const primary = mappedList.find((c) => c.isPrimary) || mappedList[0];
        const currentCand = get().candidate;
        let nextCand = {
          ...currentCand,
          primaryCvId: primary ? primary.id : "",
        };

        if (primary && primary.extractedData) {
          const ext = primary.extractedData;
          const mergedSkills = (currentCand.skills && currentCand.skills.length > 0)
            ? currentCand.skills
            : (ext.skills || []);

          const mergedExperiences = (currentCand.experiences && currentCand.experiences.length > 0)
            ? currentCand.experiences
            : (ext.experience || []).map((e: any) => ({
                role: e.role || "Chuyên viên",
                company: e.company || "",
                duration: e.duration || "",
                description: Array.isArray(e.description) ? e.description.join(". ") : (e.description || ""),
              }));

          const mergedEducations = (currentCand.educations && currentCand.educations.length > 0)
            ? currentCand.educations
            : (ext.education || []).map((ed: any) => ({
                degree: ed.degree || "Đại học",
                institution: ed.institution || "",
                year: ed.year || "",
                gpa: ed.gpa || "",
              }));

          nextCand = {
            ...nextCand,
            name: (currentCand.name && currentCand.name !== "Ứng viên") ? currentCand.name : (ext.fullName || nextCand.name),
            title: currentCand.title || ext.title || nextCand.title,
            phone: currentCand.phone || ext.phone || nextCand.phone,
            location: currentCand.location || ext.location || nextCand.location,
            bio: currentCand.bio || ext.summary || nextCand.bio,
            skills: mergedSkills,
            experiences: mergedExperiences,
            educations: mergedEducations,
          };
        }

        set({
          cvs: mappedList,
          candidate: nextCand,
          backendConnected: true,
        });

        if (nextCand.id) {
          get().updateCandidate(nextCand);
        }
      }
    } catch {
      // Ignore network errors
    }
  },

  deleteCvBackend: async (id: string) => {
    try {
      await deleteCvApi(id);
      get().deleteCV(id);
      return true;
    } catch (err) {
      console.error("Failed to delete CV on backend:", err);
      return false;
    }
  },

  activateCvBackend: async (id: string) => {
    try {
      await activateCvApi(id);
      get().setPrimaryCV(id);
      return true;
    } catch (err) {
      console.error("Failed to activate CV on backend:", err);
      return false;
    }
  },

  activeInterviewSession: null,
  setActiveInterviewSession: (session) => set({ activeInterviewSession: session }),

  subscription: null,
  syncSubscription: async () => {
    try {
      if (!get().isAuthenticated) return;
      const sub = await getMySubscriptionApi();
      set({ subscription: sub });
    } catch {
      // Ignore transient billing fetch errors
    }
  },
  upgradeModal: {
    isOpen: false,
    featureKey: null,
    message: null,
  },
  openUpgradeModal: (featureKey = null, message = null) =>
    set({
      upgradeModal: { isOpen: true, featureKey, message },
    }),
  closeUpgradeModal: () =>
    set({
      upgradeModal: { isOpen: false, featureKey: null, message: null },
    }),
}));
