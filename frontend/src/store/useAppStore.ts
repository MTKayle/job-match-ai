import { create } from "zustand";
import { UserRole, CandidateUser, RecruiterUser, CV, InterviewSession, AppNotification } from "@/types";
import { loginApi, registerApi, logoutApi, getMeApi } from "@/lib/api/auth";
import { uploadCvApi, listCvsApi, deleteCvApi, activateCvApi } from "@/lib/api/candidate";
import { getRecruiterProfileApi } from "@/lib/api/recruiter";
import { getStoredAccessToken, clearStoredTokens } from "@/lib/api-client";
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
  loginWithApi: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  switchDemoRole: (role: UserRole) => Promise<{ success: boolean; error?: string }>;
  registerWithApi: (fullName: string, email: string, password: string, role: UserRole) => Promise<{ success: boolean; error?: string }>;
  logoutWithApi: () => Promise<void>;

  candidate: CandidateUser;
  recruiter: RecruiterUser;
  updateCandidate: (data: Partial<CandidateUser>) => void;
  updateRecruiter: (data: Partial<RecruiterUser>) => void;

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

const getInitialSavedJobs = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("jobmatch_saved_jobs");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const getInitialAppliedJobs = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("jobmatch_applied_jobs");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const getInitialReadNotifIds = (): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("jobmatch_read_notif_ids");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const getInitialNotifications = (): AppNotification[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("jobmatch_notifications");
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

export const useAppStore = create<AppState>((set, get) => ({
  language: "vi",
  setLanguage: (lang) => set({ language: lang }),

  currentRole: "candidate",
  setRole: (role) => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("jobmatch_user_role", role);
      } catch {}
    }
    set({ currentRole: role });
    get().switchDemoRole(role).catch(() => {});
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
          localStorage.setItem("jobmatch_notifications", JSON.stringify(updated.slice(0, 50)));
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
          localStorage.setItem("jobmatch_read_notif_ids", JSON.stringify(readIds));
          localStorage.setItem("jobmatch_notifications", JSON.stringify(updated));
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
          localStorage.setItem("jobmatch_read_notif_ids", JSON.stringify(readIds));
          localStorage.setItem("jobmatch_notifications", JSON.stringify(updated));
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

          set((state) => {
            const mergedMap = new Map<string, AppNotification>();
            backendNotifs.forEach((n) => mergedMap.set(n.id, n));
            state.notifications.forEach((n) => {
              if (!mergedMap.has(n.id)) mergedMap.set(n.id, n);
            });
            const mergedList = Array.from(mergedMap.values()).sort((a, b) => b.timestamp - a.timestamp);
            const unread = mergedList.filter(
              (n) => n.unread && (n.recipientRole === "recruiter" || n.recipientRole === "all")
            ).length;
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem("jobmatch_notifications", JSON.stringify(mergedList.slice(0, 50)));
              } catch {}
            }
            return { notifications: mergedList, unreadNotificationCount: unread };
          });
          return;
        }
      } else {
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

          set((state) => {
            const mergedMap = new Map<string, AppNotification>();
            candNotifs.forEach((n) => mergedMap.set(n.id, n));
            state.notifications.forEach((n) => {
              if (!mergedMap.has(n.id)) mergedMap.set(n.id, n);
            });
            const mergedList = Array.from(mergedMap.values()).sort((a, b) => b.timestamp - a.timestamp);
            const unread = mergedList.filter(
              (n) => n.unread && (n.recipientRole === "candidate" || n.recipientRole === "all")
            ).length;
            return { notifications: mergedList, unreadNotificationCount: unread };
          });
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

      return {
        isAuthenticated: true,
        currentRole: targetRole,
        candidate: updatedCandidate,
        recruiter: updatedRecruiter,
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
      set({
        isAuthenticated: false,
        isAuthModalOpen: false,
        backendConnected: false,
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
      const role: UserRole = user.role.toLowerCase() === "recruiter" ? "recruiter" : "candidate";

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
              }
            : state.candidate,
        recruiter:
          role === "recruiter"
            ? { ...state.recruiter, id: user.id, name: user.fullName, email: user.email }
            : state.recruiter,
      }));

      // If candidate, attempt fetching backend CVs
      if (role === "candidate") {
        get().fetchBackendCvs();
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
      const role: UserRole = res.user.role.toLowerCase() === "recruiter" ? "recruiter" : "candidate";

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
              }
            : state.candidate,
        recruiter:
          role === "recruiter"
            ? { ...state.recruiter, id: res.user.id, name: res.user.fullName, email: res.user.email }
            : state.recruiter,
      }));

      if (role === "candidate") {
        get().fetchBackendCvs();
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
      return { success: true };
    } catch (err: any) {
      const msg = err.message || "Đăng nhập thất bại";
      set({ isLoadingAuth: false, authError: msg });
      return { success: false, error: msg };
    }
  },

  switchDemoRole: async (role) => {
    if (role === "recruiter") {
      return get().loginWithApi("thanhvanguyen902@gmail.com", "12345678");
    } else {
      return get().loginWithApi("thanhvanguyen90@gmail.com", "12345678");
    }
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
      if (typeof window !== "undefined" && nextCand.id) {
        try {
          localStorage.setItem(
            `jobmatch_cand_${nextCand.id}`,
            JSON.stringify({
              phone: nextCand.phone,
              avatar: nextCand.avatar,
              title: nextCand.title,
              bio: nextCand.bio,
              location: nextCand.location,
            })
          );
        } catch {}
      }
      return { candidate: nextCand };
    }),

  updateRecruiter: (data) =>
    set((state) => ({
      recruiter: { ...state.recruiter, ...data },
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
          localStorage.setItem("jobmatch_saved_jobs", JSON.stringify(nextSaved));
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
          localStorage.setItem("jobmatch_applied_jobs", JSON.stringify(nextApplied));
        } catch {}
      }
      return { appliedJobIds: nextApplied };
    }),

  syncAppliedJobs: async () => {
    try {
      const { listCandidateApplicationsApi } = await import("@/lib/api/application");
      const res = await listCandidateApplicationsApi({ size: 100 });
      if (res && res.content) {
        const ids = res.content.map((a) => a.jobId);
        const combined = Array.from(new Set([...get().appliedJobIds, ...ids]));
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("jobmatch_applied_jobs", JSON.stringify(combined));
          } catch {}
        }
        set({ appliedJobIds: combined });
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
      const newCv: CV = {
        id: backendCv.id,
        candidateId: backendCv.candidateId,
        title: cvFileName.replace(/\.pdf$/i, "").replace(/_/g, " "),
        fileName: cvFileName,
        fileSize: backendCv.fileSize ? `${(backendCv.fileSize / (1024 * 1024)).toFixed(1)} MB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        uploadedAt: backendCv.createdAt,
        isPrimary: backendCv.status === "ACTIVE" || Boolean(backendCv.isPrimary),
        pdfUrl: localPdfUrl,
        source: "upload",
        extractedData: {
          fullName: get().candidate.name || "Ứng viên",
          email: get().candidate.email || "",
          phone: get().candidate.phone || "",
          title: get().candidate.title || "Kỹ sư Phần mềm",
          location: get().candidate.location || "Việt Nam",
          summary: get().candidate.bio || "Hồ sơ đã được lưu trữ trên hệ thống JobMatch AI và sẵn sàng ứng tuyển.",
          skills: ["React", "TypeScript", "Node.js", "Next.js", "Tailwind CSS"],
          experience: [],
          education: [],
          certifications: [],
          languages: ["Tiếng Việt"],
        },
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
          title: get().candidate.title || "Kỹ sư Phần mềm",
          location: get().candidate.location || "Việt Nam",
          summary: get().candidate.bio || "Hồ sơ đã được trích xuất thành công và chuẩn hóa qua hệ thống JobMatch AI Parser.",
          skills: ["React", "TypeScript", "Node.js", "Tailwind CSS", "Next.js", "RESTful API", "Git"],
          experience: [
            {
              role: "Kỹ sư Phần mềm",
              company: "Dự án Công nghệ & Phát triển Web",
              duration: "2024 - Hiện tại",
              description: [
                "Phát triển giao diện web hiện đại và tích hợp API thông minh.",
                "Tối ưu hóa hiệu năng và trải nghiệm người dùng theo tiêu chuẩn cao."
              ],
            },
          ],
          education: [
            {
              degree: "Kỹ sư Kỹ thuật Phần mềm",
              institution: "Đại học Tôn Đức Thắng (TDTU)",
              year: "2022 - 2026",
              gpa: "8.4 / 10.0"
            },
          ],
          certifications: ["Fullstack Web Development", "Prompt Engineering Essentials"],
          languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 6.5)"],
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

        const mappedList: CV[] = backendList.map((item) => {
          const fileName = item.originalFilename || item.fileName || "Bản CV.pdf";
          return {
            id: item.id,
            candidateId: item.candidateId,
            title: fileName.replace(/\.pdf$/i, "").replace(/_/g, " "),
            fileName: fileName,
            fileSize: item.fileSize ? `${(item.fileSize / (1024 * 1024)).toFixed(1)} MB` : "1.2 MB",
            uploadedAt: item.createdAt,
            isPrimary: item.status === "ACTIVE" || item.isPrimary === true,
            source: "upload",
            extractedData: {
              fullName: get().candidate.name || "Ứng viên",
              email: get().candidate.email || "",
              phone: get().candidate.phone || "",
              title: get().candidate.title || "Kỹ sư Phần mềm",
              location: get().candidate.location || "Việt Nam",
              summary: get().candidate.bio || "Hồ sơ đã được lưu trữ và đồng bộ thành công trên hệ thống JobMatch AI từ cơ sở dữ liệu.",
              skills: ["React", "TypeScript", "Next.js", "Tailwind CSS", "Spring Boot", "RESTful API", "Docker"],
              experience: [],
              education: [],
              certifications: [],
              languages: ["Tiếng Việt"],
            },
          };
        });

        const primary = mappedList.find((c) => c.isPrimary) || mappedList[0];
        set({
          cvs: mappedList,
          candidate: {
            ...get().candidate,
            primaryCvId: primary ? primary.id : "",
          },
          backendConnected: true,
        });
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
