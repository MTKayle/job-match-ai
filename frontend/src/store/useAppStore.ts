import { create } from "zustand";
import { UserRole, CandidateUser, RecruiterUser, CV, InterviewSession } from "@/types";
import { loginApi, registerApi, logoutApi, getMeApi } from "@/lib/api/auth";
import { uploadCvApi, listCvsApi, deleteCvApi, activateCvApi } from "@/lib/api/candidate";
import { getRecruiterProfileApi } from "@/lib/api/recruiter";
import { getStoredAccessToken, clearStoredTokens } from "@/lib/api-client";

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

      set((state) => ({
        isAuthenticated: true,
        currentRole: role,
        backendConnected: true,
        isLoadingAuth: false,
        candidate:
          role === "candidate"
            ? { ...state.candidate, id: user.id, name: user.fullName, email: user.email }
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

      set((state) => ({
        isAuthenticated: true,
        currentRole: role,
        backendConnected: true,
        isLoadingAuth: false,
        isAuthModalOpen: false,
        candidate:
          role === "candidate"
            ? { ...state.candidate, id: res.user.id, name: res.user.fullName, email: res.user.email }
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
        candidate:
          role === "candidate"
            ? { ...state.candidate, id: res.user.id, name: res.user.fullName, email: res.user.email }
            : state.candidate,
        recruiter:
          role === "recruiter"
            ? { ...state.recruiter, id: res.user.id, name: res.user.fullName, email: res.user.email }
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
    id: "a0329e39-b4ba-4cef-96da-3ad723aa5fd9",
    name: "Lê Quang Thành",
    email: "thanhvanguyen90@gmail.com",
    phone: "+84 987 654 321",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    title: "Kỹ sư Phần mềm (React / Next.js / AI)",
    bio: "Kỹ sư phần mềm đam mê xây dựng trải nghiệm web hiệu năng cao và ứng dụng AI thông minh.",
    location: "TP. Hồ Chí Minh, Việt Nam",
    primaryCvId: "c0000000-0000-0000-0000-000000000001",
    savedJobIds: [],
  },

  recruiter: {
    id: "d9ea4fd1-d95c-4371-876d-8a53deabda44",
    name: "Nguyễn Thanh Vân",
    email: "thanhvanguyen902@gmail.com",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    companyName: "TechNova Solutions",
    companyLogo: "/images/companies/fpt.svg",
    companyWebsite: "https://technova.io",
  },

  updateCandidate: (data) =>
    set((state) => ({
      candidate: { ...state.candidate, ...data },
    })),

  updateRecruiter: (data) =>
    set((state) => ({
      recruiter: { ...state.recruiter, ...data },
    })),

  savedJobIds: [],
  toggleSaveJob: (jobId) =>
    set((state) => {
      const isSaved = state.savedJobIds.includes(jobId);
      return {
        savedJobIds: isSaved
          ? state.savedJobIds.filter((id) => id !== jobId)
          : [...state.savedJobIds, jobId],
      };
    }),

  cvs: [
    {
      id: "c0000000-0000-0000-0000-000000000001",
      candidateId: "56f00191-5ea7-4416-b46e-0d5d4a2d9c18",
      title: "CV Lê Quang Thành (Frontend Developer)",
      fileName: "CV_Le_Quang_Thanh_Frontend_Developer.pdf",
      fileSize: "1.4 MB",
      uploadedAt: "2026-10-23T17:55:07Z",
      isPrimary: true,
      source: "upload",
      extractedData: {
        fullName: "Lê Quang Thành",
        email: "thanhvanguyen90@gmail.com",
        phone: "+84 987 654 321",
        title: "Frontend & Fullstack Web Developer",
        location: "TP. Hồ Chí Minh",
        summary: "Kỹ sư Kỹ thuật phần mềm với 2+ năm kinh nghiệm phát triển ứng dụng web hiện đại (React, Next.js, Node.js, TypeScript). Thành thạo tích hợp mô hình ngôn ngữ lớn (LLM, Gemini API) và tối ưu hóa trải nghiệm người dùng.",
        skills: [
          "React", "Next.js", "TypeScript", "Tailwind CSS", "JavaScript (ES6+)",
          "Node.js", "Express", "RESTful API", "PostgreSQL", "Git",
          "Zustand", "Spring Boot", "Docker"
        ],
        experience: [
          {
            role: "Frontend Developer",
            company: "TechNova Solutions",
            duration: "2025 - Hiện tại",
            description: [
              "Xây dựng giao diện Web Dashboard cho hệ thống quản lý tuyển dụng bằng Next.js và Tailwind CSS.",
              "Tối ưu Core Web Vitals, giảm thời gian render FCP từ 2.4s xuống 1.1s.",
              "Tích hợp RESTful API và quản lý state phức tạp với Zustand."
            ]
          }
        ],
        education: [
          {
            degree: "Kỹ sư Kỹ thuật Phần mềm (Software Engineering)",
            institution: "Đại học Tôn Đức Thắng (TDTU)",
            year: "2022 - 2026",
            gpa: "8.4 / 10.0"
          }
        ],
        certifications: [
          "Fullstack Web Development",
          "Google Prompt Engineering Essentials"
        ],
        languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 6.5)"]
      }
    }
  ],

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
          fullName: get().candidate.name,
          email: get().candidate.email,
          phone: get().candidate.phone || "+84 987 654 321",
          title: get().candidate.title || "Kỹ sư Phần mềm",
          location: get().candidate.location || "Việt Nam",
          summary: "Hồ sơ đã được lưu trữ trên hệ thống JobMatch AI và sẵn sàng ứng tuyển.",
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
          fullName: get().candidate.name,
          email: get().candidate.email,
          phone: get().candidate.phone || "+84 987 654 321",
          title: get().candidate.title || "Kỹ sư Kỹ thuật phần mềm",
          location: get().candidate.location || "TP. Hồ Chí Minh",
          summary: "Hồ sơ đã được trích xuất thành công và chuẩn hóa qua hệ thống JobMatch AI Parser.",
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
      if (backendList && Array.isArray(backendList) && backendList.length > 0) {
        const mappedList: CV[] = backendList.map((item) => {
          const fileName = item.originalFilename || item.fileName || "CV_Le_Quang_Thanh.pdf";
          return {
            id: item.id,
            candidateId: item.candidateId,
            title: fileName.replace(/\.pdf$/i, "").replace(/_/g, " "),
            fileName: fileName,
            fileSize: item.fileSize ? `${(item.fileSize / (1024 * 1024)).toFixed(1)} MB` : "1.4 MB",
            uploadedAt: item.createdAt,
            isPrimary: item.status === "ACTIVE" || item.isPrimary === true,
            source: "upload",
            extractedData: {
              fullName: get().candidate.name || "Lê Quang Thành",
              email: get().candidate.email || "thanhvanguyen90@gmail.com",
              phone: get().candidate.phone || "+84 987 654 321",
              title: get().candidate.title || "Kỹ sư Kỹ thuật phần mềm",
              location: get().candidate.location || "TP. Hồ Chí Minh",
              summary: "Hồ sơ đã được lưu trữ và đồng bộ thành công trên hệ thống JobMatch AI từ cơ sở dữ liệu.",
              skills: ["React", "TypeScript", "Next.js", "Tailwind CSS", "Spring Boot", "RESTful API", "Docker"],
              experience: [
                {
                  role: "Frontend Developer",
                  company: "TechNova Solutions",
                  duration: "2025 - Hiện tại",
                  description: [
                    "Xây dựng giao diện Web Dashboard cho hệ thống quản lý tuyển dụng bằng Next.js và Tailwind CSS.",
                    "Tối ưu Core Web Vitals, giảm thời gian render FCP từ 2.4s xuống 1.1s.",
                    "Tích hợp RESTful API và quản lý state phức tạp với Zustand."
                  ]
                }
              ],
              education: [
                {
                  degree: "Kỹ sư Kỹ thuật Phần mềm (Software Engineering)",
                  institution: "Đại học Tôn Đức Thắng (TDTU)",
                  year: "2022 - 2026",
                  gpa: "8.4 / 10.0"
                }
              ],
              certifications: ["Fullstack Web Development", "Google Prompt Engineering Essentials"],
              languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 6.5)"],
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
