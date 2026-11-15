import { create } from "zustand";
import { UserRole, CandidateUser, RecruiterUser, CV, InterviewSession, AppNotification } from "@/types";
import { loginApi, registerApi, logoutApi, getMeApi } from "@/lib/api/auth";
import { uploadCvApi, listCvsApi, deleteCvApi, activateCvApi } from "@/lib/api/candidate";
import { getRecruiterProfileApi } from "@/lib/api/recruiter";
import { getStoredAccessToken, clearStoredTokens, API_BASE_URL } from "@/lib/api-client";
import { listCompanyApplicationsApi, listCandidateApplicationsApi } from "@/lib/api/application";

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

  // Sync methods (legacy/mock compatibility)
  login: (role?: UserRole, customUser?: { name: string; email: string; companyName?: string }) => void;
  logout: () => Promise<void>;
  register: (data: { name: string; email: string; role: UserRole; companyName?: string }) => void;

  // Real Backend API methods
  initAuth: () => Promise<void>;
  loginWithApi: (email: string, password: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  switchDemoRole: (role: UserRole) => Promise<{ success: boolean; error?: string }>;
  registerWithApi: (fullName: string, email: string, password: string, role: UserRole) => Promise<{ success: boolean; error?: string }>;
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
  markJobAsApplied: (jobId: string) => void;
  syncAppliedJobs: () => Promise<void>;

  cvs: CV[];
  addCV: (cv: CV) => void;
  deleteCV: (id: string) => void;
  setPrimaryCV: (id: string) => void;

  // Real Backend CV operations
  uploadCvFile: (file: File) => Promise<{ success: boolean; cv?: CV; error?: string }>;
  fetchBackendCvs: () => Promise<void>;
  deleteCvBackend: (id: string) => Promise<boolean>;
  activateCvBackend: (id: string) => Promise<boolean>;

  activeInterviewSession: InterviewSession | null;
  setActiveInterviewSession: (session: InterviewSession | null) => void;
}

export const LOCALE_STORAGE_KEY = "jobmatch_locale";

const getInitialLanguage = (): "vi" | "en" => {
  if (typeof window === "undefined") return "vi";
  try {
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (raw === "en" || raw === "vi") return raw;
  } catch {}
  return "vi";
};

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

function parseCvMetadataToExtractedData(
  metadataRaw: any,
  fallbackUser: { name?: string; email?: string; phone?: string; title?: string; location?: string; bio?: string }
): CV["extractedData"] {
  let meta: any = {};
  if (typeof metadataRaw === "string") {
    try {
      meta = JSON.parse(metadataRaw);
    } catch {
      meta = {};
    }
  } else if (typeof metadataRaw === "object" && metadataRaw !== null) {
    meta = metadataRaw;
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
      ? e.description.map(String)
      : (e.description ? [String(e.description)] : []),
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
    technologies: Array.isArray(p.technologies) ? p.technologies.join(", ") : (p.technologies || ""),
    description: p.description || "",
    link: p.link || "",
  }));

  return {
    fullName: meta.full_name || fallbackUser.name || "Ứng viên",
    email: meta.email || fallbackUser.email || "",
    phone: meta.phone || fallbackUser.phone || "",
    title: meta.title || fallbackUser.title || "Chuyên viên",
    location: meta.location || fallbackUser.location || "Việt Nam",
    summary: meta.summary || fallbackUser.bio || "Hồ sơ đã được lưu trữ và bóc tách thành công qua hệ thống JobMatch AI.",
    skills: mergedSkills,
    experience: mappedExp,
    education: mappedEdu,
    certifications: mappedCerts,
    languages: mappedLangs.length > 0 ? mappedLangs : ["Tiếng Việt"],
    projects: mappedProjects,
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
        const res = await listCandidateApplicationsApi({ size: 30 });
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

  login: (role, customUser) =>
    set((state) => {
      const targetRole = role || state.currentRole;
      const updatedCandidate =
        targetRole === "candidate" && customUser
          ? {
              ...state.candidate,
              name: customUser.name || state.candidate.name,
              email: customUser.email || state.candidate.email,
            }
          : state.candidate;

      const updatedRecruiter =
        targetRole === "recruiter" && customUser
          ? {
              ...state.recruiter,
              name: customUser.name || state.recruiter.name,
              email: customUser.email || state.recruiter.email,
              companyName: customUser.companyName || state.recruiter.companyName,
            }
          : state.recruiter;

      const updatedAdmin =
        targetRole === "admin" && customUser
          ? {
              ...state.admin,
              name: customUser.name || state.admin.name,
              email: customUser.email || state.admin.email,
            }
          : state.admin;

      return {
        isAuthenticated: true,
        currentRole: targetRole,
        candidate: updatedCandidate,
        recruiter: updatedRecruiter,
        admin: updatedAdmin,
        isAuthModalOpen: false,
      };
    }),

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
        savedJobIds: [],
        cvs: [],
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

  register: (data) =>
    set((state) => {
      if (data.role === "candidate") {
        return {
          isAuthenticated: true,
          currentRole: "candidate",
          candidate: {
            ...state.candidate,
            name: data.name,
            email: data.email,
          },
          isAuthModalOpen: false,
        };
      } else {
        return {
          isAuthenticated: true,
          currentRole: "recruiter",
          recruiter: {
            ...state.recruiter,
            name: data.name,
            email: data.email,
            companyName: data.companyName || "Doanh nghiệp mới",
          },
          isAuthModalOpen: false,
        };
      }
    }),

  // Real Backend Auth Flow
  initAuth: async () => {
    const token = getStoredAccessToken();
    if (!token) {
      set({ isAuthenticated: false, isLoadingAuth: false, backendConnected: false });
      return;
    }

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
                avatar:
                  localCandData.avatar ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName || "User")}&background=0D8ABC&color=fff`,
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
            ? { ...state.recruiter, id: user.id, name: user.fullName, email: user.email }
            : state.recruiter,
        admin:
          role === "admin"
            ? {
                id: user.id,
                name: user.fullName,
                email: user.email,
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName || "Admin")}&background=4F46E5&color=fff`,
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
    } catch {
      // Offline / invalid token -> graceful fallback
      set({ isLoadingAuth: false, backendConnected: false });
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
                avatar:
                  localCandData.avatar ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName || "User")}&background=0D8ABC&color=fff`,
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
                avatar:
                  state.recruiter.avatar ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName || "Recruiter")}&background=0D8ABC&color=fff`,
              }
            : state.recruiter,
        admin:
          role === "admin"
            ? {
                id: res.user.id,
                name: res.user.fullName,
                email: res.user.email,
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName || "Admin")}&background=4F46E5&color=fff`,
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
      return { success: true, role };
    } catch (err: any) {
      const msg = err.message || "Đăng nhập thất bại";
      set({ isLoadingAuth: false, authError: msg });
      return { success: false, error: msg };
    }
  },

  switchDemoRole: async (role) => {
    if (role === "admin") {
      try {
        const res = await get().loginWithApi("admin@jobmatch.ai", "AdminPassword123!");
        if (res.success) return { success: true };
      } catch (e) {
        console.warn("Auto-login admin with backend failed:", e);
      }
    }
    get().setRole(role);
    set({ isAuthenticated: true });
    return { success: true };
  },

  registerWithApi: async (fullName, email, password, role) => {
    try {
      set({ isLoadingAuth: true, authError: null });
      const backendRole = role === "recruiter" ? "RECRUITER" : "CANDIDATE";
      const res = await registerApi({ fullName, email, password, role: backendRole });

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
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName || "User")}&background=0D8ABC&color=fff`,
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
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(res.user.fullName || "User")}&background=0D8ABC&color=fff`,
                companyName: "",
                companyLogo: "",
                companyWebsite: "",
              }
            : state.recruiter,
      }));

      if (role === "candidate") {
        get().fetchBackendCvs();
        get().syncAppliedJobs().catch(() => {});
      }
      get().syncNotifications().catch(() => {});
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
    name: "Nhà tuyển dụng",
    email: "recruiter@jobmatch.ai",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    companyName: "TechNova Solutions",
    companyLogo: "/images/companies/fpt.svg",
    companyWebsite: "https://technova.io",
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
    id: "admin-master",
    name: "Quản trị viên Hệ thống",
    email: "admin@jobmatch.ai",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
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
  markJobAsApplied: (jobId) =>
    set((state) => {
      const nextApplied = Array.from(new Set([...state.appliedJobIds, jobId]));
      if (typeof window !== "undefined") {
        try {
          const key = getUserScopedStorageKey("jobmatch_applied_jobs");
          localStorage.setItem(key, JSON.stringify(nextApplied));
        } catch {}
      }
      return { appliedJobIds: nextApplied };
    }),

  syncAppliedJobs: async () => {
    try {
      const role = get().currentRole;
      if (role !== "candidate") {
        set({ appliedJobIds: [] });
        return;
      }
      const token = typeof window !== "undefined" ? localStorage.getItem("jobmatch_access_token") : null;
      if (!token) {
        set({ appliedJobIds: [] });
        return;
      }
      const { listCandidateApplicationsApi } = await import("@/lib/api/application");
      const res = await listCandidateApplicationsApi({ size: 100 });
      if (res && res.content && Array.isArray(res.content)) {
        const backendAppliedJobIds = res.content
          .map((a) => a.jobId)
          .filter((id) => Boolean(id));

        const key = getUserScopedStorageKey("jobmatch_applied_jobs");
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(key, JSON.stringify(backendAppliedJobIds));
          } catch {}
        }
        set({ appliedJobIds: backendAppliedJobIds });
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
  uploadCvFile: async (file: File) => {
    let localPdfUrl: string | undefined;
    try {
      localPdfUrl = URL.createObjectURL(file);
    } catch {
      // ignore
    }

    try {
      const backendCv = await uploadCvApi(file);
      const cvFileName = backendCv.originalFilename || backendCv.fileName || file.name || "CV.pdf";
      const token = getStoredAccessToken();
      const fileUrl = backendCv.fileUrl || `/api/v1/candidates/me/cvs/${backendCv.id}/file`;
      const fullPdfUrl = localPdfUrl || `${API_BASE_URL}${fileUrl}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
      const extracted = parseCvMetadataToExtractedData(backendCv.metadata, get().candidate);

      const newCv: CV = {
        id: backendCv.id,
        candidateId: backendCv.candidateId,
        title: cvFileName.replace(/\.pdf$/i, "").replace(/_/g, " "),
        fileName: cvFileName,
        fileSize: backendCv.fileSize ? `${(backendCv.fileSize / (1024 * 1024)).toFixed(1)} MB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        uploadedAt: backendCv.createdAt,
        isPrimary: backendCv.status === "ACTIVE" || Boolean(backendCv.isPrimary),
        pdfUrl: fullPdfUrl,
        source: "upload",
        extractedData: extracted,
      };

      set((state) => ({
        cvs: [newCv, ...state.cvs],
        backendConnected: true,
      }));
      return { success: true, cv: newCv };
    } catch {
      // Seamless fallback when backend is offline or mock mode
      const newCv: CV = {
        id: `cv-${Date.now()}`,
        candidateId: get().candidate.id,
        title: file.name.replace(/\.pdf$/i, "") || "CV Mới Tải Lên",
        fileName: file.name,
        fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB` || "1.2 MB",
        uploadedAt: new Date().toISOString(),
        isPrimary: get().cvs.length === 0,
        pdfUrl: localPdfUrl,
        source: "upload",
        extractedData: {
          fullName: get().candidate.name || "Ứng viên",
          email: get().candidate.email || "",
          phone: get().candidate.phone || "",
          title: get().candidate.title || "Ứng viên",
          location: get().candidate.location || "Việt Nam",
          summary: get().candidate.bio || "Hồ sơ đã được lưu trữ trên hệ thống JobMatch AI.",
          skills: [],
          experience: [],
          education: [],
          certifications: [],
          languages: ["Tiếng Việt"],
        },
      };

      set((state) => ({
        cvs: [newCv, ...state.cvs],
      }));
      return { success: true, cv: newCv };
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

        const mappedList: CV[] = backendList.map((item) => {
          const fileName = item.originalFilename || item.fileName || "Bản CV.pdf";
          const fileUrl = item.fileUrl || `/api/v1/candidates/me/cvs/${item.id}/file`;
          const pdfUrl = `${API_BASE_URL}${fileUrl}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
          const extracted = parseCvMetadataToExtractedData(item.metadata, get().candidate);

          return {
            id: item.id,
            candidateId: item.candidateId,
            title: fileName.replace(/\.pdf$/i, "").replace(/_/g, " "),
            fileName: fileName,
            fileSize: item.fileSize ? `${(item.fileSize / (1024 * 1024)).toFixed(1)} MB` : "1.2 MB",
            uploadedAt: item.createdAt,
            isPrimary: item.status === "ACTIVE" || item.isPrimary === true,
            pdfUrl: pdfUrl,
            source: "upload",
            extractedData: extracted,
          };
        });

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
    } catch {
      // Local fallback
      get().deleteCV(id);
      return false;
    }
  },

  activateCvBackend: async (id: string) => {
    try {
      await activateCvApi(id);
      get().setPrimaryCV(id);
      return true;
    } catch {
      get().setPrimaryCV(id);
      return false;
    }
  },

  activeInterviewSession: null,
  setActiveInterviewSession: (session) => set({ activeInterviewSession: session }),
}));
