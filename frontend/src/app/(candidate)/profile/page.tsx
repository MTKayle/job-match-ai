"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import {
  getProfileApi,
  updateProfileApi,
  addSkillApi,
  deleteSkillApi,
  listSkillsApi,
  addExperienceApi,
  deleteExperienceApi,
  listExperiencesApi,
  listEducationsApi,
  addEducationApi,
  deleteEducationApi,
  listCertificatesApi,
  addCertificateApi,
  deleteCertificateApi,
  listLanguagesApi,
  addLanguageApi,
  deleteLanguageApi,
  CertificateDto,
  LanguageDto,
} from "@/lib/api/candidate";
import { getRecruiterProfileApi, updateRecruiterProfileApi } from "@/lib/api/recruiter";
import { listCompaniesApi, createCompanyApi } from "@/lib/api/company";
import { formatDate } from "@/lib/utils";
import { CandidateExperienceItem, CandidateEducationItem } from "@/types";
import { SmartAutocompleteInput } from "@/components/shared/SmartAutocompleteInput";
import {
  JOB_TITLES,
  VIETNAM_LOCATIONS,
  ALL_SKILL_SUGGESTIONS,
  DEGREE_TYPES,
  VIETNAM_UNIVERSITIES,
  FIELD_OF_STUDY_SUGGESTIONS,
  CERTIFICATIONS_SUGGESTIONS,
  CERTIFICATION_ISSUERS,
  LANGUAGE_NAMES,
  SALARY_EXPECTATIONS,
  WORK_PREFERENCES,
} from "@/lib/data/cvSuggestions";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  GraduationCap,
  Camera,
  Upload,
  Trash2,
  CheckCircle2,
  Save,
  Building2,
  Globe,
  Sparkles,
  ShieldCheck,
  FileText,
  MessageSquareCode,
  ArrowRight,
  Award,
  Plus,
  X,
  Bell,
  Eye,
  Check,
  AlertCircle
} from "lucide-react";

function LinkedinIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.64 1.64 0 1 0-.02-3.28 1.64 1.64 0 0 0 .02 3.28m1.39 9.74v-8.37H5.07v8.37h2.78z" />
    </svg>
  );
}

function GithubIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function ProfileContent() {
  const router = useRouter();
  const {
    isAuthenticated,
    currentRole,
    candidate,
    recruiter,
    subscription,
    updateCandidate,
    updateRecruiter,
    language,
    cvs
  } = useAppStore();

  const searchParams = useSearchParams();
  const isOnboarding = searchParams?.get("onboarding") === "true" || searchParams?.get("newAccount") === "true";

  const isVi = language === "vi";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Active section tab
  const [activeTab, setActiveTab] = useState<"personal" | "skills" | "links" | "preferences">("personal");

  // Form State - Candidate
  const [name, setName] = useState(candidate.name || "");
  const [email, setEmail] = useState(candidate.email || "");
  const [phone, setPhone] = useState(candidate.phone || "");
  const [avatar, setAvatar] = useState(candidate.avatar || "");
  const [title, setTitle] = useState(candidate.title || "");
  const [location, setLocation] = useState(candidate.location || "");
  const [bio, setBio] = useState(candidate.bio || "");

  // Career & skills preferences
  const [skills, setSkills] = useState<string[]>(candidate.skills || []);
  const [newSkill, setNewSkill] = useState("");
  const [experiences, setExperiences] = useState<CandidateExperienceItem[]>(candidate.experiences || []);
  const [educations, setEducations] = useState<CandidateEducationItem[]>(candidate.educations || []);

  // Form for adding experience (vị trí và thời gian làm việc thực tế tại công ty)
  const [showAddExp, setShowAddExp] = useState(false);
  const [expRole, setExpRole] = useState("");
  const [expCompany, setExpCompany] = useState("");
  const [expStartedOn, setExpStartedOn] = useState("");
  const [expEndedOn, setExpEndedOn] = useState("");
  const [expDuration, setExpDuration] = useState("");

  // Form for adding education
  const [showAddEdu, setShowAddEdu] = useState(false);
  const [eduDegree, setEduDegree] = useState("");
  const [eduInstitution, setEduInstitution] = useState("");
  const [eduFieldOfStudy, setEduFieldOfStudy] = useState("");
  const [eduStartedOn, setEduStartedOn] = useState("");
  const [eduEndedOn, setEduEndedOn] = useState("");
  const [eduYear, setEduYear] = useState("");
  const [eduGpa, setEduGpa] = useState("");

  // Certificates & Languages (persisted via backend API)
  const [certificates, setCertificates] = useState<CertificateDto[]>([]);
  const [showAddCert, setShowAddCert] = useState(false);
  const [certName, setCertName] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certIssuedOn, setCertIssuedOn] = useState("");

  const [languagesList, setLanguagesList] = useState<LanguageDto[]>([]);
  const [showAddLang, setShowAddLang] = useState(false);
  const [langName, setLangName] = useState("");
  const [langProficiency, setLangProficiency] = useState("Intermediate");

  const [memberSince, setMemberSince] = useState<string>("");
  const [saveIsError, setSaveIsError] = useState(false);

  const showNotice = (msg: string, isError = false, ms = 3000) => {
    setSaveMessage(msg);
    setSaveIsError(isError);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), ms);
  };

  const extractIsoDateFromText = (raw?: string, fallback?: string): string | undefined => {
    if (!raw) return fallback;
    const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[0];
    const ym = raw.match(/(\d{2})\/(\d{4})/);
    if (ym) return `${ym[2]}-${ym[1]}-01`;
    const yr = raw.match(/\b(19|20)\d{2}\b/);
    if (yr) return `${yr[0]}-01-01`;
    return fallback;
  };

  const [salaryExpectation, setSalaryExpectation] = useState("");
  const [workPreference, setWorkPreference] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Social links
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [portfolio, setPortfolio] = useState("");

  // Job Preferences & Toggles
  const [isOpenToWork, setIsOpenToWork] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [aiInterviewInvites, setAiInterviewInvites] = useState(true);

  // Recruiter fields
  const [companyName, setCompanyName] = useState(recruiter.companyName || "");
  const [companyWebsite, setCompanyWebsite] = useState(recruiter.companyWebsite || "");

  // UI Toast
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const primaryCv = cvs.find((c) => c.isPrimary) || cvs[0];

  // Synchronize state with store candidate / recruiter updates
  useEffect(() => {
    if (currentRole === "candidate" && candidate.id) {
      if (candidate.name) setName(candidate.name);
      if (candidate.email) setEmail(candidate.email);
      if (candidate.phone) setPhone(candidate.phone);
      setAvatar(candidate.avatar && !candidate.avatar.includes("ui-avatars.com") ? candidate.avatar : "");
      setAvatarFailed(false);
      if (candidate.title) setTitle(candidate.title);
      if (candidate.location) setLocation(candidate.location);
      if (candidate.bio) setBio(candidate.bio);
      if (candidate.skills && candidate.skills.length > 0) setSkills(candidate.skills);
      if (candidate.experiences && candidate.experiences.length > 0) setExperiences(candidate.experiences);
      if (candidate.educations && candidate.educations.length > 0) setEducations(candidate.educations);
    } else if (currentRole === "recruiter" && recruiter.id) {
      if (recruiter.name) setName(recruiter.name);
      if (recruiter.email) setEmail(recruiter.email);
      if (recruiter.companyName) setCompanyName(recruiter.companyName);
      if (recruiter.companyWebsite) setCompanyWebsite(recruiter.companyWebsite);
      setAvatar(recruiter.avatar && !recruiter.avatar.includes("ui-avatars.com") ? recruiter.avatar : "");
      setAvatarFailed(false);
    }
  }, [candidate, recruiter, currentRole]);

  // Fetch real candidate or recruiter profile from backend on mount
  useEffect(() => {
    if (!isAuthenticated) return;
    if (currentRole === "candidate") {
      getProfileApi()
        .then((p) => {
          if (p) {
            if (p.headline) setTitle(p.headline);
            if (p.location) setLocation(p.location);
            if (p.summary) setBio(p.summary);
            if (p.createdAt) setMemberSince(formatDate(p.createdAt));
          }
        })
        .catch(() => {});

      listSkillsApi()
        .then((sList) => {
          if (sList && sList.length > 0) {
            const skillNames = sList.map((s) => s.name || "").filter(Boolean);
            if (skillNames.length > 0) {
              setSkills((prev) => Array.from(new Set([...prev, ...skillNames])));
            }
          }
        })
        .catch(() => {});

      listExperiencesApi()
        .then((eList) => {
          if (eList && eList.length > 0) {
            const mapped = eList.map((e) => ({
              id: e.id,
              role: e.title || "Chuyên viên",
              company: e.companyName,
              duration: [e.startedOn, e.endedOn].filter(Boolean).join(" - ") || "Đang làm việc",
              description: e.description,
            }));
            setExperiences((prev) => (prev.length > 0 ? prev : mapped));
          }
        })
        .catch(() => {});

      listEducationsApi()
        .then((edList) => {
          if (edList && edList.length > 0) {
            const mapped = edList.map((ed) => ({
              id: ed.id,
              institution: ed.institution,
              degree: ed.degree,
              fieldOfStudy: ed.fieldOfStudy || "",
              year: [ed.startedOn, ed.endedOn].filter((d): d is string => Boolean(d)).map((d) => d.slice(0, 4)).join(" - ") || "",
              gpa: ed.gpa ? String(ed.gpa) : undefined,
            }));
            setEducations((prev) => (prev.length > 0 ? prev : mapped));
          }
        })
        .catch(() => {});

      listCertificatesApi()
        .then((cList) => {
          if (Array.isArray(cList)) setCertificates(cList);
        })
        .catch(() => {});

      listLanguagesApi()
        .then((lList) => {
          if (Array.isArray(lList)) setLanguagesList(lList);
        })
        .catch(() => {});
    } else if (currentRole === "recruiter") {
      getRecruiterProfileApi()
        .then((rp) => {
          if (rp) {
            if (rp.title) setTitle(rp.title);
            if (rp.companyName) setCompanyName(rp.companyName);
            if (rp.createdAt) setMemberSince(formatDate(rp.createdAt));
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated, currentRole]);

  // Auto-fill from active CV if profile data, skills, experiences, or educations are missing
  useEffect(() => {
    if (isAuthenticated && currentRole === "candidate" && primaryCv && primaryCv.extractedData) {
      const ext = primaryCv.extractedData;
      
      setName((prev) => (!prev || prev === "Ứng viên" ? (ext.fullName || prev) : prev));
      setTitle((prev) => (!prev ? (ext.title || prev) : prev));
      setPhone((prev) => (!prev ? (ext.phone || prev) : prev));
      setLocation((prev) => (!prev ? (ext.location || prev) : prev));
      setBio((prev) => (!prev ? (ext.summary || prev) : prev));

      if (skills.length === 0 && ext.skills && ext.skills.length > 0) {
        setSkills(ext.skills);
        updateCandidate({ skills: ext.skills });
        listSkillsApi()
          .then((backendSkills) => {
            const existingNames = new Set((backendSkills || []).map((s) => (s.name || "").toLowerCase()));
            ext.skills.forEach((s) => {
              if (!existingNames.has(s.toLowerCase())) {
                addSkillApi({ name: s }).catch(() => {});
              }
            });
          })
          .catch(() => {});
      }

      if (experiences.length === 0 && ext.experience && ext.experience.length > 0) {
        const mappedExp: CandidateExperienceItem[] = ext.experience.map((e) => ({
          role: e.role || "Chuyên viên",
          company: e.company || "",
          duration: e.duration || "1 năm",
        }));
        setExperiences(mappedExp);
        updateCandidate({ experiences: mappedExp });
        listExperiencesApi()
          .then((backendExps) => {
            const existingKeys = new Set((backendExps || []).map((b) => `${b.companyName}_${b.title}`.toLowerCase()));
            mappedExp.forEach((e) => {
              if (!existingKeys.has(`${e.company}_${e.role}`.toLowerCase())) {
                const parts = (e.duration || "").split(/[-–]/);
                const startIso = extractIsoDateFromText(parts[0], new Date().toISOString().slice(0, 10))!;
                const endIso = parts[1] ? extractIsoDateFromText(parts[1]) : undefined;
                addExperienceApi({
                  companyName: e.company,
                  title: e.role,
                  startedOn: startIso,
                  endedOn: endIso,
                }).catch(() => {});
              }
            });
          })
          .catch(() => {});
      }

      if (educations.length === 0 && ext.education && ext.education.length > 0) {
        const mappedEdu: CandidateEducationItem[] = ext.education.map((ed) => ({
          institution: ed.institution || "",
          degree: ed.degree || "Đại học",
          fieldOfStudy: ed.degree?.includes("-") ? ed.degree.split("-")[1].trim() : "",
          year: ed.year || "",
          gpa: ed.gpa || "",
        }));
        setEducations(mappedEdu);
        updateCandidate({ educations: mappedEdu });
        listEducationsApi()
          .then((backendEdus) => {
            const existingKeys = new Set((backendEdus || []).map((b) => `${b.institution}_${b.degree}`.toLowerCase()));
            mappedEdu.forEach((ed) => {
              if (!existingKeys.has(`${ed.institution}_${ed.degree}`.toLowerCase())) {
                const parts = (ed.year || "").split(/[-–]/);
                const startIso = extractIsoDateFromText(parts[0]);
                const endIso = parts[1] ? extractIsoDateFromText(parts[1]) : undefined;
                addEducationApi({
                  institution: ed.institution,
                  degree: ed.degree,
                  fieldOfStudy: ed.fieldOfStudy,
                  startedOn: startIso,
                  endedOn: endIso,
                }).catch(() => {});
              }
            });
          })
          .catch(() => {});
      }
    }
  }, [primaryCv, currentRole]);

  // Explicit sync from CV button handler
  const handleSyncFromCv = async () => {
    if (!primaryCv || !primaryCv.extractedData) {
      showNotice(isVi ? "Chưa có dữ liệu CV để đồng bộ!" : "No CV data available to sync!", true);
      return;
    }
    const ext = primaryCv.extractedData;
    if (ext.fullName) setName(ext.fullName);
    if (ext.title) setTitle(ext.title);
    if (ext.phone) setPhone(ext.phone);
    if (ext.location) setLocation(ext.location);
    if (ext.summary) setBio(ext.summary);

    if (ext.skills && ext.skills.length > 0) {
      setSkills(ext.skills);
      try {
        const backendSkills = await listSkillsApi();
        const existingNames = new Set((backendSkills || []).map((s) => (s.name || "").toLowerCase()));
        ext.skills.forEach((s) => {
          if (!existingNames.has(s.toLowerCase())) {
            addSkillApi({ name: s }).catch(() => {});
          }
        });
      } catch {}
    }

    let mappedExp: CandidateExperienceItem[] = [];
    if (ext.experience && ext.experience.length > 0) {
      mappedExp = ext.experience.map((e) => ({
        role: e.role || "Chuyên viên",
        company: e.company || "",
        duration: e.duration || "",
      }));
      setExperiences(mappedExp);
      try {
        const backendExps = await listExperiencesApi();
        const existingKeys = new Set((backendExps || []).map((b) => `${b.companyName}_${b.title}`.toLowerCase()));
        mappedExp.forEach((e) => {
          if (!existingKeys.has(`${e.company}_${e.role}`.toLowerCase())) {
            const parts = (e.duration || "").split(/[-–]/);
            const startIso = extractIsoDateFromText(parts[0], new Date().toISOString().slice(0, 10))!;
            const endIso = parts[1] ? extractIsoDateFromText(parts[1]) : undefined;
            addExperienceApi({
              companyName: e.company,
              title: e.role,
              startedOn: startIso,
              endedOn: endIso,
            }).catch(() => {});
          }
        });
      } catch {}
    }

    let mappedEdu: CandidateEducationItem[] = [];
    if (ext.education && ext.education.length > 0) {
      mappedEdu = ext.education.map((ed) => ({
        institution: ed.institution || "",
        degree: ed.degree || "Đại học",
        fieldOfStudy: ed.degree?.includes("-") ? ed.degree.split("-")[1].trim() : "",
        year: ed.year || "",
        gpa: ed.gpa || "",
      }));
      setEducations(mappedEdu);
      try {
        const backendEdus = await listEducationsApi();
        const existingKeys = new Set((backendEdus || []).map((b) => `${b.institution}_${b.degree}`.toLowerCase()));
        mappedEdu.forEach((ed) => {
          if (!existingKeys.has(`${ed.institution}_${ed.degree}`.toLowerCase())) {
            const parts = (ed.year || "").split(/[-–]/);
            const startIso = extractIsoDateFromText(parts[0]);
            const endIso = parts[1] ? extractIsoDateFromText(parts[1]) : undefined;
            addEducationApi({
              institution: ed.institution,
              degree: ed.degree,
              fieldOfStudy: ed.fieldOfStudy,
              startedOn: startIso,
              endedOn: endIso,
            }).catch(() => {});
          }
        });
      } catch {}
    }

    updateCandidate({
      name: ext.fullName || name,
      title: ext.title || title,
      phone: ext.phone || phone,
      location: ext.location || location,
      bio: ext.summary || bio,
      skills: ext.skills || skills,
      experiences: mappedExp.length > 0 ? mappedExp : experiences,
      educations: mappedEdu.length > 0 ? mappedEdu : educations,
    });

    try {
      updateProfileApi({
        headline: ext.title || title,
        location: ext.location || location,
        summary: ext.summary || bio,
      }).catch(() => {});
    } catch {}

    showNotice(
      isVi
        ? "Đã đồng bộ toàn bộ dữ liệu từ CV (thông tin cá nhân, học vấn, vị trí làm việc & kỹ năng)!"
        : "Synced profile and educations from CV successfully!"
    );
  };

  // Handle local image file upload and convert to base64 Data URL
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showNotice(isVi ? "Kích thước ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn." : "File exceeds 5MB limit.", true);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setAvatar(base64);
        if (currentRole === "candidate") {
          updateCandidate({ avatar: base64 });
        } else {
          updateRecruiter({ avatar: base64 });
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAddSkill = async (e?: React.FormEvent | React.MouseEvent | React.KeyboardEvent, explicitSkill?: string) => {
    if (e) e.preventDefault();
    const trimmed = (explicitSkill ?? newSkill).trim();
    if (trimmed && !skills.includes(trimmed)) {
      const updated = [...skills, trimmed];
      setSkills(updated);
      setNewSkill("");
      // Immediately save to candidate store & localStorage
      updateCandidate({ skills: updated });
      // Save to backend API
      try {
        await addSkillApi({ name: trimmed });
      } catch (err: any) {
        if (err?.status !== 409 && !err?.message?.includes("already")) {
          console.warn("Backend addSkillApi error:", err);
        }
      }
      setSaveMessage(isVi ? `Đã lưu kỹ năng "${trimmed}"!` : `Saved skill "${trimmed}"!`);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    }
  };

  const handleRemoveSkill = async (skillToRemove: string) => {
    const updated = skills.filter((s) => s !== skillToRemove);
    setSkills(updated);
    updateCandidate({ skills: updated });
    try {
      const backendSkills = await listSkillsApi();
      const match = backendSkills.find((s) => s.name === skillToRemove);
      if (match && match.id) {
        await deleteSkillApi(match.id);
      }
    } catch (err) {
      console.warn("Backend deleteSkillApi error:", err);
    }
  };

  const handleAddExperience = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!expRole.trim() || !expCompany.trim() || !expStartedOn) {
      showNotice(
        isVi ? "Vui lòng nhập vị trí, tên công ty và ngày bắt đầu!" : "Please provide role, company name, and start date!",
        true
      );
      return;
    }

    const durationLabel =
      expDuration.trim() ||
      (expEndedOn ? `${expStartedOn} - ${expEndedOn}` : `${expStartedOn} - Hiện tại`);

    try {
      const saved = await addExperienceApi({
        companyName: expCompany.trim(),
        title: expRole.trim(),
        startedOn: expStartedOn,
        endedOn: expEndedOn || undefined,
      });

      const newExp: CandidateExperienceItem = {
        id: saved.id,
        role: expRole.trim(),
        company: expCompany.trim(),
        duration: durationLabel,
      };
      const updated = [...experiences, newExp];
      setExperiences(updated);
      updateCandidate({ experiences: updated });

      setExpRole("");
      setExpCompany("");
      setExpStartedOn("");
      setExpEndedOn("");
      setExpDuration("");
      setShowAddExp(false);
      showNotice(isVi ? "Đã lưu kinh nghiệm làm việc!" : "Saved work experience!");
    } catch (err: any) {
      showNotice(err?.message || "Không thể lưu kinh nghiệm lên máy chủ.", true);
    }
  };

  const handleRemoveExperience = async (index: number) => {
    const itemToRemove = experiences[index];
    const updated = experiences.filter((_, idx) => idx !== index);
    setExperiences(updated);
    updateCandidate({ experiences: updated });

    if (itemToRemove) {
      try {
        if (itemToRemove.id) {
          await deleteExperienceApi(itemToRemove.id);
        } else {
          const backendExps = await listExperiencesApi();
          const match = backendExps.find((b) => b.companyName === itemToRemove.company && b.title === itemToRemove.role);
          if (match && match.id) {
            await deleteExperienceApi(match.id);
          }
        }
      } catch (err) {
        console.warn("Backend deleteExperienceApi error:", err);
      }
    }
  };

  const handleAddEducation = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!eduDegree.trim() || !eduInstitution.trim()) {
      showNotice(isVi ? "Vui lòng nhập bằng cấp và tên trường!" : "Please provide degree and institution!", true);
      return;
    }

    const yearLabel =
      eduYear.trim() ||
      [eduStartedOn?.slice(0, 4), eduEndedOn?.slice(0, 4)].filter(Boolean).join(" - ");

    try {
      const saved = await addEducationApi({
        institution: eduInstitution.trim(),
        degree: eduDegree.trim(),
        fieldOfStudy: eduFieldOfStudy.trim() || undefined,
        startedOn: eduStartedOn || undefined,
        endedOn: eduEndedOn || undefined,
      });

      const newEdu: CandidateEducationItem = {
        id: saved.id,
        degree: eduDegree.trim(),
        institution: eduInstitution.trim(),
        fieldOfStudy: eduFieldOfStudy.trim(),
        year: yearLabel,
        gpa: eduGpa.trim(),
      };
      const updated = [...educations, newEdu];
      setEducations(updated);
      updateCandidate({ educations: updated });

      setEduDegree("");
      setEduInstitution("");
      setEduFieldOfStudy("");
      setEduStartedOn("");
      setEduEndedOn("");
      setEduYear("");
      setEduGpa("");
      setShowAddEdu(false);
      showNotice(isVi ? "Đã lưu thông tin học vấn mới!" : "Saved new education!");
    } catch (err: any) {
      showNotice(err?.message || "Không thể lưu học vấn lên máy chủ.", true);
    }
  };

  const handleRemoveEducation = async (index: number) => {
    const itemToRemove = educations[index];
    const updated = educations.filter((_, idx) => idx !== index);
    setEducations(updated);
    updateCandidate({ educations: updated });

    if (itemToRemove) {
      try {
        if (itemToRemove.id) {
          await deleteEducationApi(itemToRemove.id);
        } else {
          const backendEdus = await listEducationsApi();
          const match = backendEdus.find(
            (b) => b.institution === itemToRemove.institution && b.degree === itemToRemove.degree
          );
          if (match && match.id) {
            await deleteEducationApi(match.id);
          }
        }
      } catch (err) {
        console.warn("Backend deleteEducationApi error:", err);
      }
    }
  };

  const handleAddCertificate = async () => {
    if (!certName.trim()) {
      showNotice(isVi ? "Vui lòng nhập tên chứng chỉ!" : "Please enter certificate name!", true);
      return;
    }
    try {
      const saved = await addCertificateApi({
        name: certName.trim(),
        issuer: certIssuer.trim() || undefined,
        issuedOn: certIssuedOn || undefined,
      });
      setCertificates((prev) => [...prev, saved]);
      setCertName("");
      setCertIssuer("");
      setCertIssuedOn("");
      setShowAddCert(false);
      showNotice(isVi ? "Đã lưu chứng chỉ mới!" : "Certificate saved!");
    } catch (err: any) {
      showNotice(err?.message || "Không thể lưu chứng chỉ.", true);
    }
  };

  const handleRemoveCertificate = async (id: string) => {
    try {
      await deleteCertificateApi(id);
      setCertificates((prev) => prev.filter((c) => c.id !== id));
    } catch (err: any) {
      showNotice(err?.message || "Không thể xóa chứng chỉ.", true);
    }
  };

  const handleAddLanguage = async () => {
    if (!langName.trim()) {
      showNotice(isVi ? "Vui lòng nhập tên ngoại ngữ!" : "Please enter language name!", true);
      return;
    }
    try {
      const saved = await addLanguageApi({
        name: langName.trim(),
        proficiency: langProficiency,
      });
      setLanguagesList((prev) => [...prev, saved]);
      setLangName("");
      setLangProficiency("Intermediate");
      setShowAddLang(false);
      showNotice(isVi ? "Đã lưu ngoại ngữ mới!" : "Language saved!");
    } catch (err: any) {
      showNotice(err?.message || "Không thể lưu ngoại ngữ.", true);
    }
  };

  const handleRemoveLanguage = async (id: string) => {
    try {
      await deleteLanguageApi(id);
      setLanguagesList((prev) => prev.filter((l) => l.id !== id));
    } catch (err: any) {
      showNotice(err?.message || "Không thể xóa ngoại ngữ.", true);
    }
  };

  // Dynamic Completeness Calculation
  const calculateCompleteness = () => {
    let score = 0;
    if (name?.trim()) score += 20;
    if (email?.trim()) score += 20;
    if (phone?.trim()) score += 15;
    if (title?.trim()) score += 15;
    if (location?.trim()) score += 15;
    if (bio?.trim()) score += 15;
    return Math.min(score, 100);
  };
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const completeness = calculateCompleteness();
  const needsProfileCompletion =
    currentRole === "candidate" &&
    !onboardingDismissed &&
    (completeness < 70 || (isOnboarding && completeness < 100));

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);

    try {
      if (currentRole === "candidate") {
        try {
          await updateProfileApi({
            headline: title.trim(),
            location: location.trim(),
            summary: bio.trim(),
          });
        } catch (apiErr) {
          console.warn("Backend updateProfileApi error:", apiErr);
        }

        updateCandidate({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          avatar: avatar || candidate.avatar,
          title: title.trim(),
          location: location.trim(),
          bio: bio.trim(),
          skills: skills,
          experiences: experiences,
          educations: educations,
        });

      } else if (currentRole === "recruiter") {
        let compId = recruiter.companyId;
        const targetName = companyName.trim();
        if (targetName) {
          try {
            const companies = await listCompaniesApi();
            let matchedComp = companies.find(
              (c) => c.name.toLowerCase() === targetName.toLowerCase()
            );
            if (!matchedComp) {
              matchedComp = await createCompanyApi({
                name: targetName,
                website: companyWebsite.trim() || undefined,
              });
            }
            compId = matchedComp.id;
          } catch (compErr) {
            console.warn("Company lookup/create failed:", compErr);
          }
        }
        if (compId) {
          await updateRecruiterProfileApi({
            companyId: compId,
            title: title.trim() || "Nhà tuyển dụng",
          });
        }
        updateRecruiter({
          name: name.trim(),
          email: email.trim(),
          avatar: avatar || recruiter.avatar,
          companyId: compId || recruiter.companyId,
          companyName: targetName || recruiter.companyName,
          companyWebsite: companyWebsite.trim(),
        });
      }

      setOnboardingDismissed(true);
      if (isOnboarding) {
        router.replace("/profile");
      }
      showNotice(isVi ? "Đã lưu thông tin tài khoản thành công!" : "Account settings saved successfully!");
    } catch (err: any) {
      showNotice(err?.message || (isVi ? "Không thể lưu thay đổi lên máy chủ." : "Failed to save settings."), true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      {/* Toast Notification */}
      {saveSuccess && (
        <div
          className={`fixed bottom-6 right-6 z-50 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300 ${
            saveIsError ? "bg-rose-600" : "bg-emerald-950"
          }`}
        >
          <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
            {saveIsError ? <AlertCircle className="w-4 h-4 text-white" /> : <Check className="w-4 h-4 text-white" />}
          </div>
          <span className="text-sm font-bold">{saveMessage}</span>
        </div>
      )}

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-400 mb-4 font-medium">
        <Link href="/" className="hover:text-zinc-900 transition">Trang chủ</Link>
        <span>/</span>
        <span className="text-zinc-700 font-semibold">Thông tin tài khoản</span>
      </div>

      {/* Clean Executive Profile Header Card */}
      <div className="relative rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden mb-6">
        <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-400" />

        {/* Profile Info Row */}
        <div className="p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-5">
            {/* Avatar with Camera upload trigger */}
            <div className="relative group shrink-0">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-50 via-teal-50 to-slate-100 border border-slate-200/90 shadow-xs flex items-center justify-center">
                {avatar && !avatarFailed ? (
                  <img
                    src={avatar}
                    alt={name || "Avatar"}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tracking-tight">
                    {(name || email || "JM")
                      .trim()
                      .split(/\s+/)
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 bg-slate-900/65 rounded-2xl flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer backdrop-blur-[2px]"
                title="Thay đổi ảnh đại diện"
              >
                <Camera className="w-5 h-5 mb-1 text-white" />
                <span className="text-[11px] font-semibold">Đổi ảnh</span>
              </button>

              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow-xs" />

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  setAvatarFailed(false);
                  handleAvatarFile(e);
                }}
                className="hidden"
              />
            </div>

            {/* Profile Meta Info */}
            <div className="text-center sm:text-left space-y-1.5 min-w-0">
              <div className="flex items-center gap-2.5 justify-center sm:justify-start flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {name || (currentRole === "candidate" ? "Ứng viên mới" : "Nhà tuyển dụng")}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-50 text-emerald-700 text-[11px] font-semibold rounded-full border border-emerald-200/80">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  {currentRole === "candidate"
                    ? subscription?.planTier === "PRO"
                      ? "Ứng viên Pro"
                      : "Tài khoản Xác thực"
                    : subscription?.planTier === "PRO" || subscription?.planTier === "BUSINESS"
                    ? subscription?.planName || "Nhà tuyển dụng Pro"
                    : "Nhà tuyển dụng"}
                </span>
              </div>

              {(currentRole === "candidate" ? title : companyName) && (
                <p className="text-sm font-medium text-slate-600">
                  {currentRole === "candidate" ? title : companyName}
                </p>
              )}

              {(email || phone || location) && (
                <div className="flex items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 justify-center sm:justify-start flex-wrap pt-0.5">
                  {email && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{email}</span>
                    </span>
                  )}
                  {phone && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{phone}</span>
                    </span>
                  )}
                  {location && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{location}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2.5 justify-center sm:justify-end flex-wrap shrink-0">
            {currentRole === "candidate" ? (
              <Link
                href="/cv"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition border border-slate-200 shadow-2xs"
              >
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <span>Quản lý CV ({cvs.length})</span>
              </Link>
            ) : (
              <Link
                href="/recruiter/jobs"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition border border-slate-200 shadow-2xs"
              >
                <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                <span>Quản lý tin tuyển dụng</span>
              </Link>
            )}

            {currentRole === "candidate" && primaryCv && (
              <button
                type="button"
                onClick={handleSyncFromCv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 text-xs font-semibold rounded-xl transition border border-emerald-200/80 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Đồng bộ từ CV</span>
              </button>
            )}

            <button
              onClick={() => handleSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? "Đang lưu..." : "Lưu thay đổi"}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Profile Strength Bar */}
        <div className="bg-slate-50/80 border-t border-slate-100 px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                completeness >= 80
                  ? "bg-emerald-100 text-emerald-700"
                  : completeness >= 50
                  ? "bg-amber-100 text-amber-700"
                  : "bg-rose-100 text-rose-700"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-semibold text-slate-900">
                Độ hoàn thiện hồ sơ: {completeness}% (
                {completeness >= 80
                  ? "Rất tốt - Sẵn sàng ứng tuyển"
                  : completeness >= 50
                  ? "Khá tốt - Cần bổ sung thêm"
                  : "Chưa hoàn tất - Cần điền thông tin"}
                )
              </span>
              <p className="text-[11px] text-slate-500">
                {completeness < 70
                  ? "Hoàn tất thêm Chức danh, Địa điểm và Giới thiệu để AI gợi ý việc làm chính xác hơn."
                  : "Hồ sơ chi tiết giúp thuật toán JobMatch AI gợi ý công việc chuẩn xác và xếp hạng ứng viên cao hơn."}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-48 bg-slate-200/80 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                completeness >= 80 ? "bg-emerald-600" : completeness >= 50 ? "bg-amber-500" : "bg-rose-500"
              }`}
              style={{ width: `${Math.max(completeness, 5)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Onboarding Notice for New Account or Incomplete Profile */}
      {needsProfileCompletion && (
        <div
          id="profile-onboarding-banner"
          className="mb-8 p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-amber-500/10 via-amber-50 to-orange-500/10 border-2 border-amber-300 shadow-sm animate-in fade-in slide-in-from-top-4"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-2xl bg-amber-500 text-white shadow-sm shrink-0">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-zinc-900 flex items-center gap-2 flex-wrap">
                  Chào mừng bạn gia nhập JobMatch AI!
                  <span className="px-2.5 py-0.5 bg-amber-200 text-amber-900 text-[11px] font-bold rounded-full">
                    Yêu cầu hoàn tất thông tin tài khoản
                  </span>
                </h3>
                <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                  Để các nhà tuyển dụng và AI có thể so khớp việc làm chuẩn xác nhất, bạn vui lòng điền đầy đủ các thông tin:{" "}
                  <strong>Số điện thoại</strong>, <strong>Chức danh chuyên môn</strong>,{" "}
                  <strong>Địa điểm làm việc</strong> và <strong>Giới thiệu bản thân</strong> bên dưới.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("profile-form-section");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="px-4 py-2.5 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0 cursor-pointer"
            >
              Điền thông tin ngay ↓
            </button>
          </div>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation Tabs (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Navigation Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-2.5 space-y-1">
            {[
              {
                id: "personal" as const,
                label: "Thông tin cá nhân & Liên hệ",
                icon: User,
                desc: "Họ tên, email, điện thoại, giới thiệu"
              },
              {
                id: "skills" as const,
                label: "Kỹ năng & Nghề nghiệp",
                icon: Briefcase,
                desc: "Bộ kỹ năng, số năm kinh nghiệm, mức lương"
              },
              {
                id: "links" as const,
                label: "Liên kết & Dự án",
                icon: Globe,
                desc: "LinkedIn, GitHub, Portfolio cá nhân"
              },
              {
                id: "preferences" as const,
                label: "Cài đặt & Tùy chọn",
                icon: Bell,
                desc: "Chế độ tìm việc, thông báo cơ hội"
              }
            ].filter((tab) => currentRole === "candidate" || tab.id === "personal")
             .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full text-left p-3 rounded-xl transition flex items-start gap-3 cursor-pointer ${
                    isActive
                      ? "bg-emerald-50/70 border border-emerald-200/80 text-emerald-950 font-semibold"
                      : "hover:bg-slate-50 text-slate-700 border border-transparent"
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                      isActive ? "bg-emerald-600 text-white shadow-2xs" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-semibold ${isActive ? "text-emerald-950" : "text-slate-800"}`}>
                      {tab.label}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{tab.desc}</p>
                  </div>
                  {isActive && <div className="w-1 h-6 bg-emerald-600 rounded-full my-auto" />}
                </button>
              );
            })}
          </div>

          {/* CV & Quick Summary Box */}
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-5 space-y-4">
            {currentRole === "candidate" && (
              <>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  CV Đang Hoạt Động
                </h3>

                {primaryCv && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-zinc-900" />
                        <span className="text-xs font-bold text-zinc-900 line-clamp-1">{primaryCv.title}</span>
                      </div>
                      <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                        Bản chính
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      {primaryCv.fileName} ({primaryCv.fileSize})
                    </p>
                    <div className="pt-2 border-t border-zinc-200/60 flex items-center justify-between">
                      <Link
                        href="/cv"
                        className="text-xs font-bold text-zinc-900 hover:underline flex items-center gap-1"
                      >
                        Quản lý toàn bộ CV <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="pt-2 space-y-2.5 text-xs text-zinc-600">
              <div className="flex items-center justify-between">
                <span>Trạng thái tài khoản:</span>
                <span className="font-bold text-zinc-900 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-zinc-900" /> Đã xác thực
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Tham gia JobMatch AI:</span>
                <span className="font-semibold text-zinc-800">{memberSince || "Đang hoạt động"}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Main Form Content (8 cols) */}
        <div className="lg:col-span-8">
          <form id="profile-form-section" onSubmit={handleSave} className="space-y-6">
            {/* TAB 1: Personal Info */}
            {activeTab === "personal" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <User className="w-5 h-5 text-zinc-900" />
                    <span>Thông tin cá nhân & Định danh</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thông tin hiển thị khi gửi hồ sơ cho các nhà tuyển dụng và sử dụng trong buổi phỏng vấn AI.
                  </p>
                </div>

                {currentRole === "recruiter" && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-emerald-950">
                        Quản lý Thương hiệu & Doanh nghiệp Tuyển dụng
                      </p>
                      <p className="text-[11px] text-emerald-800/80 mt-0.5">
                        Bạn có thể chỉnh sửa đầy đủ tên công ty, website và mô tả doanh nghiệp tại trang Hồ sơ Doanh nghiệp.
                      </p>
                    </div>
                    <Link
                      href="/recruiter/company"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Mở Hồ sơ Công ty</span>
                    </Link>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Họ và tên <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nguyễn Văn A"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#009951]/20 focus:border-[#009951]"
                        required
                      />
                    </div>
                  </div>

                  {/* Title */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      {currentRole === "recruiter"
                        ? "Chức danh tuyển dụng"
                        : "Chức danh chuyên môn / Vị trí mục tiêu"}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <SmartAutocompleteInput
                      value={title}
                      onChange={setTitle}
                      suggestions={JOB_TITLES}
                      required
                      wrapperClassName="relative w-full"
                      leftIcon={<Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />}
                      placeholder={
                        currentRole === "recruiter"
                          ? "VD: Talent Acquisition Manager"
                          : "VD: Kỹ sư Phần mềm (React / Next.js / AI)"
                      }
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#009951]/20 focus:border-[#009951]"
                    />
                  </div>

                  {currentRole === "recruiter" && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                          Tên doanh nghiệp
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="VD: Công ty Công nghệ JobMatch"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#009951]/20 focus:border-[#009951]"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                          Website công ty
                        </label>
                        <div className="relative">
                          <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={companyWebsite}
                            onChange={(e) => setCompanyWebsite(e.target.value)}
                            placeholder="https://company.com.vn"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#009951]/20 focus:border-[#009951]"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Email */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Địa chỉ Email <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                        required
                      />
                    </div>
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Số điện thoại <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="VD: +84 912 345 678"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                      />
                    </div>
                  </div>

                  {/* Location */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Địa điểm làm việc (Tỉnh / Thành phố)
                    </label>
                    <SmartAutocompleteInput
                      value={location}
                      onChange={setLocation}
                      suggestions={VIETNAM_LOCATIONS}
                      maxResults={10}
                      wrapperClassName="relative w-full"
                      leftIcon={<MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />}
                      placeholder="VD: TP. Hồ Chí Minh, Hà Nội, Đà Nẵng..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                    />
                  </div>

                  {/* Bio */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Giới thiệu ngắn bản thân (Summary / Bio)
                    </label>
                    <textarea
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Mô tả về kinh nghiệm, điểm mạnh và định hướng nghề nghiệp của bạn..."
                      className="w-full p-3.5 rounded-xl border border-zinc-200 text-xs sm:text-sm text-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 leading-relaxed resize-y"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Skills & Career */}
            {activeTab === "skills" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-zinc-900" />
                    <span>Kỹ năng & Mục tiêu nghề nghiệp</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hệ thống sẽ dùng các kỹ năng này để gợi ý công việc có Match Score cao và tạo câu hỏi phỏng vấn.
                  </p>
                </div>

                {/* Skills Tags */}
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-2">
                    Kỹ năng cốt lõi ({skills.length})
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 text-zinc-800 text-xs font-semibold rounded-xl border border-zinc-200 shadow-2xs group"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => handleRemoveSkill(skill)}
                          className="text-slate-400 hover:text-red-500 rounded-full p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  {/* Add skill input */}
                  <div className="flex items-center gap-2 max-w-md">
                    <SmartAutocompleteInput
                      value={newSkill}
                      onChange={setNewSkill}
                      suggestions={ALL_SKILL_SUGGESTIONS}
                      clearOnSelect
                      onSelectItem={(val) => handleAddSkill(undefined, val)}
                      onEnterPress={() => handleAddSkill()}
                      placeholder="Thêm kỹ năng mới (ví dụ: Docker, GraphQL...)"
                      className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                    />
                    <button
                      type="button"
                      onClick={(e) => handleAddSkill(e)}
                      className="px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 hover:text-zinc-950 text-zinc-700 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1 border border-zinc-200 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm</span>
                    </button>
                  </div>
                </div>

                {/* Vị trí & Số năm làm việc tại các công ty */}
                <div className="pt-4 border-t border-zinc-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700">
                        Vị trí & Số năm làm việc tại công ty ({experiences.length})
                      </label>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Tóm lược các vị trí và số năm bạn từng công tác tại các doanh nghiệp
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddExp(!showAddExp)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-xl transition cursor-pointer border border-zinc-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm vị trí công tác</span>
                    </button>
                  </div>

                  {/* Add Experience Form (Real startedOn / endedOn dates) */}
                  {showAddExp && (
                    <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Vị trí / Chức danh <span className="text-red-500">*</span>
                          </label>
                          <SmartAutocompleteInput
                            value={expRole}
                            onChange={setExpRole}
                            suggestions={JOB_TITLES}
                            wrapperClassName="relative w-full"
                            placeholder="VD: Backend Software Engineer"
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Tên công ty <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={expCompany}
                            onChange={(e) => setExpCompany(e.target.value)}
                            placeholder="VD: Công ty TNHH ABC"
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Ngày bắt đầu <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="date"
                            value={expStartedOn}
                            onChange={(e) => setExpStartedOn(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Ngày kết thúc (để trống nếu đang làm)
                          </label>
                          <input
                            type="date"
                            value={expEndedOn}
                            onChange={(e) => setExpEndedOn(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleAddExperience}
                          className="px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-lg transition cursor-pointer"
                        >
                          Lưu vị trí
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddExp(false);
                            setExpRole("");
                            setExpCompany("");
                            setExpStartedOn("");
                            setExpEndedOn("");
                            setExpDuration("");
                          }}
                          className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-lg transition cursor-pointer border border-zinc-200"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Experience Cards List */}
                  {experiences.length > 0 ? (
                    <div className="space-y-2">
                      {experiences.map((exp, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-white border border-zinc-200 shadow-2xs flex items-center justify-between gap-3 group hover:border-zinc-300 transition"
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0">
                              <Briefcase className="w-4 h-4 text-zinc-700" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-zinc-900 truncate">{exp.role}</p>
                              <div className="flex items-center gap-2 text-xs text-zinc-600 mt-0.5 flex-wrap">
                                <span className="flex items-center gap-1 font-medium">
                                  <Building2 className="w-3.5 h-3.5 text-zinc-400" />
                                  {exp.company}
                                </span>
                                <span>•</span>
                                <span className="px-2 py-0.5 bg-zinc-100 text-zinc-700 text-[10px] font-bold rounded-md border border-zinc-200">
                                  {exp.duration || "1 năm"}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveExperience(idx)}
                            className="text-slate-300 hover:text-red-500 transition opacity-0 group-hover:opacity-100 p-1 shrink-0 cursor-pointer"
                            title="Xóa vị trí"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-5 bg-zinc-50 rounded-xl border border-dashed border-zinc-200">
                      <Briefcase className="w-7 h-7 text-zinc-300 mx-auto mb-1.5" />
                      <p className="text-xs text-zinc-500 font-medium">Chưa có thông tin vị trí làm việc</p>
                      <p className="text-[11px] text-zinc-400">Bấm "Thêm vị trí công tác" hoặc "Đồng bộ từ CV" để tự động điền</p>
                    </div>
                  )}
                </div>

                {/* Học vấn & Trình độ đào tạo (Educations) */}
                <div className="pt-4 border-t border-zinc-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700">
                        Học vấn & Trình độ đào tạo ({educations.length})
                      </label>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Trình độ học vấn, trường đại học/cao đẳng và chuyên ngành đào tạo
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddEdu(!showAddEdu)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-xl transition cursor-pointer border border-zinc-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm học vấn</span>
                    </button>
                  </div>

                  {/* Add Education Form */}
                  {showAddEdu && (
                    <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Bằng cấp / Trình độ <span className="text-red-500">*</span>
                          </label>
                          <SmartAutocompleteInput
                            value={eduDegree}
                            onChange={setEduDegree}
                            suggestions={DEGREE_TYPES}
                            wrapperClassName="relative w-full"
                            placeholder="VD: Cử nhân, Kỹ sư, Thạc sĩ..."
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Tên trường / Cơ sở đào tạo <span className="text-red-500">*</span>
                          </label>
                          <SmartAutocompleteInput
                            value={eduInstitution}
                            onChange={setEduInstitution}
                            suggestions={VIETNAM_UNIVERSITIES}
                            wrapperClassName="relative w-full"
                            placeholder="VD: Trường Đại học Ngoại Thương, ĐH Bách Khoa..."
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Chuyên ngành đào tạo
                          </label>
                          <SmartAutocompleteInput
                            value={eduFieldOfStudy}
                            onChange={setEduFieldOfStudy}
                            suggestions={FIELD_OF_STUDY_SUGGESTIONS}
                            wrapperClassName="relative w-full"
                            placeholder="VD: Quản trị Kinh doanh, CNTT, Kinh tế..."
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                              Ngày nhập học
                            </label>
                            <input
                              type="date"
                              value={eduStartedOn}
                              onChange={(e) => setEduStartedOn(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                              Ngày tốt nghiệp
                            </label>
                            <input
                              type="date"
                              value={eduEndedOn}
                              onChange={(e) => setEduEndedOn(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                            Điểm GPA (tùy chọn)
                          </label>
                          <input
                            type="text"
                            value={eduGpa}
                            onChange={(e) => setEduGpa(e.target.value)}
                            placeholder="VD: 3.4 / 4.0"
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleAddEducation}
                          className="px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-lg transition cursor-pointer"
                        >
                          Lưu học vấn
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddEdu(false);
                            setEduDegree("");
                            setEduInstitution("");
                            setEduFieldOfStudy("");
                            setEduYear("");
                            setEduGpa("");
                          }}
                          className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-lg transition cursor-pointer border border-zinc-200"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Education Cards List */}
                  {educations.length > 0 ? (
                    <div className="space-y-2">
                      {educations.map((edu, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-white border border-zinc-200 shadow-2xs flex items-center justify-between gap-3 group hover:border-zinc-300 transition"
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0">
                              <GraduationCap className="w-4 h-4 text-zinc-700" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-zinc-900 truncate">
                                {edu.degree} {edu.fieldOfStudy ? `• ${edu.fieldOfStudy}` : ""}
                              </p>
                              <div className="flex items-center gap-2 text-xs text-zinc-600 mt-0.5 flex-wrap">
                                <span className="font-medium text-zinc-700">{edu.institution}</span>
                                {edu.year && (
                                  <>
                                    <span>•</span>
                                    <span className="text-zinc-500">{edu.year}</span>
                                  </>
                                )}
                                {edu.gpa && (
                                  <>
                                    <span>•</span>
                                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-md border border-emerald-200">
                                      GPA: {edu.gpa}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveEducation(idx)}
                            className="text-slate-300 hover:text-red-500 transition opacity-0 group-hover:opacity-100 p-1 shrink-0 cursor-pointer"
                            title="Xóa học vấn"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-5 bg-zinc-50 rounded-xl border border-dashed border-zinc-200">
                      <GraduationCap className="w-7 h-7 text-zinc-300 mx-auto mb-1.5" />
                      <p className="text-xs text-zinc-500 font-medium">Chưa có thông tin trình độ học vấn</p>
                      <p className="text-[11px] text-zinc-400">Bấm "Thêm học vấn" hoặc "Đồng bộ từ CV" để tự động điền</p>
                    </div>
                  )}
                </div>

                  {/* Certificates Section (Backend Persisted) */}
                  <div className="pt-4 border-t border-zinc-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700">
                          Chứng chỉ chuyên môn ({certificates.length})
                        </label>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Các chứng chỉ nghề nghiệp giúp tăng độ tin cậy và điểm so khớp AI
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddCert(!showAddCert)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-xl transition cursor-pointer border border-zinc-200"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm chứng chỉ</span>
                      </button>
                    </div>

                    {showAddCert && (
                      <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <SmartAutocompleteInput
                            value={certName}
                            onChange={setCertName}
                            suggestions={CERTIFICATIONS_SUGGESTIONS}
                            wrapperClassName="relative w-full"
                            placeholder="Tên chứng chỉ (VD: AWS SAA) *"
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900"
                          />
                          <SmartAutocompleteInput
                            value={certIssuer}
                            onChange={setCertIssuer}
                            suggestions={CERTIFICATION_ISSUERS}
                            wrapperClassName="relative w-full"
                            placeholder="Tổ chức cấp (VD: Amazon Web Services)"
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900"
                          />
                          <input
                            type="date"
                            value={certIssuedOn}
                            onChange={(e) => setCertIssuedOn(e.target.value)}
                            className="px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleAddCertificate}
                            className="px-4 py-1.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Lưu chứng chỉ
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddCert(false)}
                            className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}

                    {certificates.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {certificates.map((cert) => (
                          <span
                            key={cert.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-xs font-semibold"
                          >
                            <Award className="w-3.5 h-3.5 text-amber-600" />
                            <span>
                              {cert.name}
                              {cert.issuer ? ` (${cert.issuer})` : ""}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCertificate(cert.id)}
                              className="text-amber-500 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400 italic">Chưa thêm chứng chỉ nào.</p>
                    )}
                  </div>

                  {/* Languages Section (Backend Persisted) */}
                  <div className="pt-4 border-t border-zinc-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700">
                          Ngoại ngữ ({languagesList.length})
                        </label>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Ngoại ngữ và trình độ sử dụng trong công việc
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddLang(!showAddLang)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-xl transition cursor-pointer border border-zinc-200"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm ngoại ngữ</span>
                      </button>
                    </div>

                    {showAddLang && (
                      <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <SmartAutocompleteInput
                            value={langName}
                            onChange={setLangName}
                            suggestions={LANGUAGE_NAMES}
                            wrapperClassName="relative w-full"
                            placeholder="Ngôn ngữ (VD: Tiếng Anh, Tiếng Nhật) *"
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900"
                          />
                          <select
                            value={langProficiency}
                            onChange={(e) => setLangProficiency(e.target.value)}
                            className="px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold bg-white focus:outline-none focus:border-zinc-900"
                          >
                            <option value="Basic">Cơ bản (Basic)</option>
                            <option value="Intermediate">Trung cấp (Intermediate)</option>
                            <option value="Professional">Thành thạo công việc (Professional)</option>
                            <option value="Fluent">Lưu loát (Fluent)</option>
                            <option value="Native">Bản ngữ (Native)</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleAddLanguage}
                            className="px-4 py-1.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Lưu ngoại ngữ
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddLang(false)}
                            className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}

                    {languagesList.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {languagesList.map((lang) => (
                          <span
                            key={lang.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 text-sky-900 border border-sky-200 rounded-xl text-xs font-semibold"
                          >
                            <Globe className="w-3.5 h-3.5 text-sky-600" />
                            <span>
                              {lang.name} • {lang.proficiency}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLanguage(lang.id)}
                              className="text-sky-500 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400 italic">Chưa thêm ngoại ngữ nào.</p>
                    )}
                  </div>

                {/* Salary & Work Preference Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-200">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Mức lương mong muốn
                    </label>
                    <SmartAutocompleteInput
                      value={salaryExpectation}
                      onChange={setSalaryExpectation}
                      suggestions={SALARY_EXPECTATIONS}
                      wrapperClassName="relative w-full"
                      placeholder="20,000,000 - 30,000,000 VNĐ"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:border-zinc-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Hình thức làm việc ưu tiên
                    </label>
                    <SmartAutocompleteInput
                      value={workPreference}
                      onChange={setWorkPreference}
                      suggestions={WORK_PREFERENCES}
                      wrapperClassName="relative w-full"
                      placeholder="Toàn thời gian (Full-time) / Hybrid / Remote"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Social & Links */}
            {activeTab === "links" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-zinc-900" />
                    <span>Mạng xã hội & Hồ sơ trực tuyến</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các liên kết này sẽ được AI gắn vào bản CV tự động và gửi cho nhà tuyển dụng để họ tham khảo dự án của bạn.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* LinkedIn */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Hồ sơ LinkedIn
                    </label>
                    <div className="relative">
                      <LinkedinIcon className="w-4 h-4 text-[#0077b5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={linkedin}
                        onChange={(e) => setLinkedin(e.target.value)}
                        placeholder="https://linkedin.com/in/username"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      />
                    </div>
                  </div>

                  {/* GitHub */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Hồ sơ GitHub
                    </label>
                    <div className="relative">
                      <GithubIcon className="w-4 h-4 text-zinc-800 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={github}
                        onChange={(e) => setGithub(e.target.value)}
                        placeholder="https://github.com/username"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      />
                    </div>
                  </div>

                  {/* Portfolio */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Trang web / Portfolio cá nhân
                    </label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-zinc-900 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={portfolio}
                        onChange={(e) => setPortfolio(e.target.value)}
                        placeholder="https://yourportfolio.dev"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: Preferences & Security */}
            {activeTab === "preferences" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <Bell className="w-5 h-5 text-zinc-900" />
                    <span>Cài đặt & Tùy chọn tìm việc</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kiểm soát quyền riêng tư và tần suất nhận đề xuất từ thuật toán JobMatch AI.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Open to work toggle */}
                  <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-900">
                        Bật chế độ tìm việc (Open to Work)
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Cho phép các nhà tuyển dụng hàng đầu tìm kiếm và chủ động gửi lời mời ứng tuyển đến bạn.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isOpenToWork}
                        onChange={(e) => setIsOpenToWork(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#009951]"></div>
                    </label>
                  </div>

                  {/* Email job alerts */}
                  <div className="p-4 rounded-xl border border-zinc-200 bg-white flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-900">
                        Thông báo việc làm phù hợp qua Email
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nhận báo cáo hàng ngày về các vị trí mới khớp từ 85% trở lên với hồ sơ của bạn.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={emailAlerts}
                        onChange={(e) => setEmailAlerts(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#009951]"></div>
                    </label>
                  </div>

                  {/* AI Interview invites */}
                  <div className="p-4 rounded-xl border border-zinc-200 bg-white flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-900">
                        Tự động mời tham gia Giả lập Phỏng vấn AI
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Khi ứng tuyển, hệ thống tự động chuẩn bị phòng phỏng vấn thử nghiệm để bạn rèn luyện trước.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={aiInterviewInvites}
                        onChange={(e) => setAiInterviewInvites(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#009951]"></div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Save Bar */}
            <div className="p-4 rounded-2xl bg-white border border-zinc-200 shadow-sm flex items-center justify-between">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-zinc-900" />
                Dữ liệu tài khoản được mã hóa và bảo mật an toàn
              </span>

              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer hover:-translate-y-0.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? "Đang lưu..." : "Lưu thông tin"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải trang hồ sơ...</div>}>
      <ProfileContent />
    </Suspense>
  );
}
