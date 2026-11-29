"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createJobApi, addJobRequirementApi, publishJobApi, BackendJobLevel } from "@/lib/api/job";
import { generateJdApi } from "@/lib/api/assistant";
import { mapFrontendJobTypeToBackend, formatExperience, getCompanyLogoFallback } from "@/lib/adapters/jobAdapter";
import { listCompaniesApi, createCompanyApi } from "@/lib/api/company";
import { getRecruiterProfileApi, updateRecruiterProfileApi } from "@/lib/api/recruiter";
import { useAppStore } from "@/store/useAppStore";
import { WorkplaceType, EmploymentType } from "@/types";
import { formatSalary } from "@/lib/utils";
import { SmartAutocompleteInput } from "@/components/shared/SmartAutocompleteInput";
import { JOB_TITLES, VIETNAM_LOCATIONS, ALL_SKILL_SUGGESTIONS } from "@/lib/data/cvSuggestions";
import {
  ArrowLeft,
  Loader2,
  X,
  AlertCircle,
  Upload,
  Image as ImageIcon,
  Trash2,
  Check,
  Sparkles,
  Wand2,
  Building2,
  Briefcase,
  MapPin,
  Clock,
  CheckCircle2,
  FileText,
  Layers,
  Laptop,
  Home,
} from "lucide-react";

export interface ExperienceOption {
  id: string;
  label: string;
  min: number;
  max?: number;
  level: BackendJobLevel;
}

export const EXPERIENCE_OPTIONS: ExperienceOption[] = [
  { id: "0-0", label: "Không yêu cầu kinh nghiệm (0 năm)", min: 0, max: 0, level: "FRESHER" },
  { id: "0-1", label: "Dưới 1 năm kinh nghiệm (0 - 1 năm)", min: 0, max: 1, level: "FRESHER" },
  { id: "1-1", label: "1 năm kinh nghiệm", min: 1, max: 1, level: "JUNIOR" },
  { id: "1-2", label: "1 - 2 năm kinh nghiệm", min: 1, max: 2, level: "JUNIOR" },
  { id: "1-3", label: "1 - 3 năm kinh nghiệm", min: 1, max: 3, level: "JUNIOR" },
  { id: "2-2", label: "2 năm kinh nghiệm", min: 2, max: 2, level: "MID_LEVEL" },
  { id: "2-3", label: "2 - 3 năm kinh nghiệm", min: 2, max: 3, level: "MID_LEVEL" },
  { id: "2-4", label: "2 - 4 năm kinh nghiệm", min: 2, max: 4, level: "MID_LEVEL" },
  { id: "3-3", label: "3 năm kinh nghiệm", min: 3, max: 3, level: "MID_LEVEL" },
  { id: "3-5", label: "3 - 5 năm kinh nghiệm", min: 3, max: 5, level: "SENIOR" },
  { id: "4-5", label: "4 - 5 năm kinh nghiệm", min: 4, max: 5, level: "SENIOR" },
  { id: "4-6", label: "4 - 6 năm kinh nghiệm", min: 4, max: 6, level: "SENIOR" },
  { id: "5-7", label: "5 - 7 năm kinh nghiệm", min: 5, max: 7, level: "LEAD" },
  { id: "7-9", label: "7 - 9 năm kinh nghiệm", min: 7, max: 9, level: "LEAD" },
  { id: "over-7", label: "Trên 7 năm kinh nghiệm (7+ năm)", min: 7, level: "LEAD" },
];

const PRESET_LOGOS = [
  { name: "TechNova", url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=120&auto=format&fit=crop&q=80" },
  { name: "VNG Corp", url: "https://images.unsplash.com/photo-1572021335469-31706a17aaef?w=120&auto=format&fit=crop&q=80" },
  { name: "Viettel", url: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=120&auto=format&fit=crop&q=80" },
  { name: "VinAI", url: "https://images.unsplash.com/photo-1551434678-e076c223a692?w=120&auto=format&fit=crop&q=80" },
];

const WORKPLACE_CHOICES: { value: WorkplaceType; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "On-site", label: "On-site", desc: "Tại văn phòng", icon: Building2 },
  { value: "Hybrid", label: "Hybrid", desc: "Linh hoạt", icon: Laptop },
  { value: "Remote", label: "Remote", desc: "Làm từ xa", icon: Home },
];

export default function NewJobPostingPage() {
  const router = useRouter();
  const { recruiter } = useAppStore();

  // Job Form State
  const [title, setTitle] = useState("");
  const [companyLogo, setCompanyLogo] = useState<string>("");
  const resolvedCompanyLogo = useMemo(
    () => companyLogo || getCompanyLogoFallback(recruiter.companyName || "Doanh nghiệp"),
    [companyLogo, recruiter.companyName]
  );
  const [logoFileName, setLogoFileName] = useState<string>("");
  const [workplaceType, setWorkplaceType] = useState<WorkplaceType>("Hybrid");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("Full-time");
  const [selectedExpId, setSelectedExpId] = useState<string>("2-4");
  const [location, setLocation] = useState("TP. Hồ Chí Minh");
  const [closesOn, setClosesOn] = useState(() => {
    const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [minSalary, setMinSalary] = useState<number>(25000000);
  const [maxSalary, setMaxSalary] = useState<number>(40000000);
  const [isSalaryNegotiable, setIsSalaryNegotiable] = useState(false);
  const [description, setDescription] = useState("");
  const [responsibilities, setResponsibilities] = useState<string>("");
  const [requirements, setRequirements] = useState<string>("");

  const selectedExp = useMemo(
    () => EXPERIENCE_OPTIONS.find((o) => o.id === selectedExpId) || EXPERIENCE_OPTIONS[7],
    [selectedExpId]
  );

  // Skills
  const [skillInput, setSkillInput] = useState("");
  const [skillsRequired, setSkillsRequired] = useState<string[]>([
    "React",
    "Next.js",
    "TypeScript",
  ]);

  // Selected Benefits
  const [selectedBenefits, setSelectedBenefits] = useState<string[]>([
    "MacBook Pro M3",
    "Bảo hiểm sức khỏe VIP",
    "Thưởng dự án & tháng 13",
  ]);

  const [loading, setLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [success, setSuccess] = useState(false);
  const [savedDraftSuccess, setSavedDraftSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const BENEFIT_CHIPS = [
    "MacBook Pro M3",
    "Bảo hiểm sức khỏe VIP",
    "Thưởng dự án & tháng 13",
    "Làm việc Hybrid (2 ngày WFH)",
    "Trợ cấp đào tạo 20tr/năm",
    "Du lịch nghỉ dưỡng hàng năm",
    "Cơm trưa & Phụ cấp",
    "Gói thể thao Gym",
  ];

  const SUGGESTED_SKILLS = [
    "Next.js", "React", "TypeScript", "Tailwind CSS", "Node.js",
    "Zustand", "Docker", "RESTful API", "Python", "PostgreSQL"
  ];

  const JD_TEMPLATES = [
    {
      name: "Senior Frontend Engineer",
      title: "Senior Frontend Engineer (React, Next.js)",
      expId: "3-5",
      workplace: "Hybrid" as WorkplaceType,
      minSal: 28000000,
      maxSal: 45000000,
      skills: ["React", "Next.js", "TypeScript", "Tailwind CSS", "RESTful API"],
      desc: "Tìm kiếm kỹ sư Frontend đam mê phát triển sản phẩm Web chất lượng cao, tối ưu hóa trải nghiệm người dùng và hiệu năng ứng dụng.",
      resp: "• Xây dựng và duy trì kiến trúc giao diện người dùng bằng Next.js và TypeScript.\n• Phối hợp với đội ngũ Backend và Product để hiện thực hóa tính năng sản phẩm.\n• Đảm bảo tiêu chuẩn code sạch, viết unit test và rà soát mã nguồn.",
      req: "• Tối thiểu 3 năm kinh nghiệm lập trình với React/Next.js.\n• Thành thạo TypeScript, quản lý trạng thái và tối ưu hóa CSS.\n• Khả năng tự chủ trong công việc và kỹ năng giao tiếp tốt."
    },
    {
      name: "AI Application Engineer",
      title: "AI Web Application Engineer (LLM Integration)",
      expId: "1-2",
      workplace: "Hybrid" as WorkplaceType,
      minSal: 22000000,
      maxSal: 38000000,
      skills: ["React", "TypeScript", "FastAPI", "Python", "Docker"],
      desc: "Tham gia xây dựng các giải pháp ứng dụng trí tuệ nhân tạo thế hệ mới, kết nối các mô hình ngôn ngữ lớn vào dịch vụ doanh nghiệp.",
      resp: "• Phát triển giao diện tương tác thông minh hỗ trợ streaming phản hồi AI.\n• Tích hợp API mô hình ngôn ngữ và xử lý lưu trữ dữ liệu vector.\n• Đo lường và tối ưu hóa độ trễ phản hồi của hệ thống.",
      req: "• Có 1-2 năm kinh nghiệm lập trình Web và tích hợp RESTful API.\n• Hiểu biết về cơ chế hoạt động của mô hình ngôn ngữ lớn (LLM).\n• Tinh thần ham học hỏi công nghệ mới và tư duy logic vững vàng."
    },
    {
      name: "Fullstack Developer",
      title: "Fullstack Developer (Node.js & React)",
      expId: "2-4",
      workplace: "On-site" as WorkplaceType,
      minSal: 25000000,
      maxSal: 42000000,
      skills: ["React", "Node.js", "TypeScript", "PostgreSQL", "Docker"],
      desc: "Đảm nhận thiết kế và triển khai toàn diện từ tầng cơ sở dữ liệu, API Backend đến giao diện Frontend.",
      resp: "• Thiết kế cơ sở dữ liệu quan hệ và xây dựng RESTful API bảo mật.\n• Phát triển các màn hình tương tác phức tạp cho người dùng quản trị.\n• Triển khai ứng dụng qua Docker và thiết lập quy trình CI/CD.",
      req: "• Có 2-4 năm kinh nghiệm toàn diện với hệ sinh thái JavaScript/TypeScript.\n• Hiểu sâu về database PostgreSQL và tối ưu hóa truy vấn.\n• Có trách nhiệm cao với chất lượng sản phẩm."
    }
  ];

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Vui lòng chọn file hình ảnh hợp lệ (PNG, JPG, SVG, WebP)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage("Dung lượng logo không được vượt quá 5MB");
      return;
    }
    setLogoFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const res = event.target?.result as string;
      if (res) {
        setCompanyLogo(res);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyTemplate = (tmpl: typeof JD_TEMPLATES[0]) => {
    setTitle(tmpl.title);
    setSelectedExpId(tmpl.expId);
    setWorkplaceType(tmpl.workplace);
    setMinSalary(tmpl.minSal);
    setMaxSalary(tmpl.maxSal);
    setSkillsRequired(tmpl.skills);
    setDescription(tmpl.desc);
    setResponsibilities(tmpl.resp);
    setRequirements(tmpl.req);
  };

  const handleAiGenerateJd = async () => {
    if (!title.trim()) {
      setErrorMessage("Vui lòng nhập chức danh công việc trước khi dùng AI soạn thảo JD.");
      return;
    }
    setErrorMessage(null);
    setIsAiGenerating(true);
    try {
      const res = await generateJdApi({
        title: title.trim(),
        level: selectedExp.level,
        companyName: recruiter.companyName || undefined,
        skills: skillsRequired,
        location,
        language: "vi",
      });

      if (res.description) {
        const descParts = res.description.split(/\n{2,}/);
        if (descParts.length >= 2) {
          setDescription(descParts[0].trim());
          setResponsibilities(descParts.slice(1).join("\n").trim());
        } else {
          setDescription(res.description.trim());
        }
      }
      if (Array.isArray(res.requirements) && res.requirements.length > 0) {
        setRequirements(
          res.requirements
            .map((r) => (r.startsWith("•") || r.startsWith("-") ? r : `• ${r}`))
            .join("\n")
        );
      }
      if (Array.isArray(res.suggestedSkills) && res.suggestedSkills.length > 0) {
        setSkillsRequired((prev) => Array.from(new Set([...prev, ...res.suggestedSkills])).slice(0, 12));
      }
      if (Array.isArray(res.benefits) && res.benefits.length > 0) {
        const benefitLines = res.benefits
          .map((l) => l.replace(/^[•\-\*\+]\s*/, "").trim())
          .filter((l) => l.length > 2);
        if (benefitLines.length > 0) {
          setSelectedBenefits((prev) => Array.from(new Set([...prev, ...benefitLines])).slice(0, 8));
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setErrorMessage(
        msg || "Không thể gọi trợ lý AI tạo JD lúc này. Vui lòng thử lại hoặc nhập thủ công."
      );
    } finally {
      setIsAiGenerating(false);
    }
  };

  const handleAddSkill = (e?: React.KeyboardEvent | React.MouseEvent, explicitSkill?: string) => {
    if (e && "key" in e && e.key !== "Enter") return;
    const trimmed = (explicitSkill ?? skillInput).trim();
    if (trimmed && !skillsRequired.includes(trimmed)) {
      setSkillsRequired([...skillsRequired, trimmed]);
      setSkillInput("");
    }
  };

  const handleRemoveSkill = (skill: string) => {
    setSkillsRequired(skillsRequired.filter((s) => s !== skill));
  };

  const handleToggleBenefit = (benefit: string) => {
    if (selectedBenefits.includes(benefit)) {
      setSelectedBenefits(selectedBenefits.filter((b) => b !== benefit));
    } else {
      setSelectedBenefits([...selectedBenefits, benefit]);
    }
  };

  const readinessChecklist = useMemo(() => [
    { label: "Chức danh rõ ràng (>= 5 ký tự)", done: title.trim().length >= 5 },
    { label: "Khoảng lương hợp lệ hoặc Thương lượng", done: isSalaryNegotiable || (minSalary > 0 && maxSalary >= minSalary) },
    { label: "Ít nhất 2 kỹ năng chuyên môn", done: skillsRequired.length >= 2 },
    { label: "Bối cảnh sản phẩm & dự án", done: description.trim().length >= 30 },
    { label: "Trách nhiệm hoặc Yêu cầu ứng viên", done: responsibilities.trim().length >= 20 || requirements.trim().length >= 20 },
  ], [title, isSalaryNegotiable, minSalary, maxSalary, skillsRequired, description, responsibilities, requirements]);

  const completionPercent = useMemo(
    () => readinessChecklist.filter((item) => item.done).length * 20,
    [readinessChecklist]
  );

  const submitJob = async (publishNow: boolean) => {
    if (!title.trim()) return;
    setErrorMessage(null);
    if (publishNow) {
      setLoading(true);
    } else {
      setSavingDraft(true);
    }

    const baseLoc = location.trim() || "TP. Hồ Chí Minh";
    const formattedLocation =
      workplaceType === "Remote" && !/remote|từ xa/i.test(baseLoc)
        ? `${baseLoc} (Remote)`
        : workplaceType === "Hybrid" && !/hybrid|linh hoạt/i.test(baseLoc)
        ? `${baseLoc} (Hybrid)`
        : baseLoc;

    const fullDescription = `${description}\n\n### Trách nhiệm công việc:\n${responsibilities}\n\n### Yêu cầu ứng viên:\n${requirements}\n\n### Quyền lợi:\n• ${selectedBenefits.join("\n• ")}`;

    try {
      let compId = recruiter.companyId;
      if (!compId) {
        try {
          const profile = await getRecruiterProfileApi();
          compId = profile.companyId;
        } catch {
          const companies = await listCompaniesApi();
          let targetComp = companies.find(
            (c) => c.name.toLowerCase() === (recruiter.companyName || "").toLowerCase()
          );
          if (!targetComp) {
            targetComp = await createCompanyApi({
              name: recruiter.companyName || "Doanh nghiệp",
              website: recruiter.companyWebsite?.trim() || undefined,
              description: "Doanh nghiệp tuyển dụng.",
            });
          }
          await updateRecruiterProfileApi({
            companyId: targetComp.id,
            title: "Trưởng phòng Tuyển dụng",
          });
          compId = targetComp.id;
        }
      }

      const newJob = await createJobApi({
        title,
        description: fullDescription,
        location: formattedLocation,
        jobType: mapFrontendJobTypeToBackend(employmentType),
        jobLevel: selectedExp.level,
        experienceMin: selectedExp.min,
        experienceMax: selectedExp.max,
        salaryMin: isSalaryNegotiable ? undefined : minSalary,
        salaryMax: isSalaryNegotiable ? undefined : maxSalary,
        salaryCurrency: "VND",
        closesOn: closesOn || undefined,
      });

      if (newJob?.id && skillsRequired.length > 0) {
        await Promise.allSettled(
          skillsRequired.map((skill) =>
            addJobRequirementApi(newJob.id, {
              category: "SKILL",
              name: skill,
              isRequired: true,
            })
          )
        );
      }

      if (newJob?.id) {
        if (companyLogo) {
          try {
            localStorage.setItem(`job_logo_${newJob.id}`, companyLogo);
          } catch {}
        }
        if (publishNow) {
          try {
            await publishJobApi(newJob.id);
          } catch (pubErr: unknown) {
            const errObj = pubErr as { status?: number; message?: string };
            if (errObj?.status === 402) {
              setErrorMessage(
                "Tin đã được lưu ở trạng thái Nháp (Draft), nhưng bạn đã đạt giới hạn tin tuyển dụng active của gói hiện tại. Vui lòng nâng cấp Business Pro để xuất bản."
              );
              setLoading(false);
              setSavingDraft(false);
              return;
            }
            throw pubErr;
          }
        }
      }

      if (publishNow) {
        setSuccess(true);
      } else {
        setSavedDraftSuccess(true);
      }
      setTimeout(() => {
        router.push("/recruiter/jobs");
      }, 1000);
      return;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setErrorMessage(msg || "Không thể đăng tin tuyển dụng vào cơ sở dữ liệu. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setLoading(false);
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitJob(true);
  };

  return (
    <div className="bg-slate-50/70 min-h-screen flex-1">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Top Aurora Studio Header */}
        <div className="relative rounded-3xl bg-gradient-to-br from-[#041f18] via-[#06382b] to-[#0f172a] p-6 sm:p-8 text-white shadow-xl border border-emerald-800/40 overflow-hidden">
          <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-16 w-60 h-60 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <Link
                href="/recruiter/dashboard"
                className="inline-flex items-center gap-1.5 text-xs text-emerald-200/80 hover:text-white font-semibold transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại Tổng quan Tuyển dụng</span>
              </Link>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                  AI JD Composer Studio
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Đăng tin Tuyển dụng Mới
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/80">
                Thiết kế bản mô tả công việc chuẩn ATS với sự hỗ trợ của AI để hệ thống tự động chấm điểm và kết nối đúng nhân tài.
              </p>
            </div>

            {/* Right: Templates & Readiness */}
            <div className="space-y-3 lg:text-right">
              <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md">
                <div className="text-left">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/80 block">
                    Độ hoàn thiện JD
                  </span>
                  <span className="text-lg font-black font-mono text-white">{completionPercent}%</span>
                </div>
                <div className="w-24 h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500"
                    style={{ width: `${completionPercent}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center lg:justify-end gap-1.5 flex-wrap text-xs">
                <span className="text-emerald-200/80 font-medium mr-1">Mẫu nhanh:</span>
                {JD_TEMPLATES.map((tmpl) => (
                  <button
                    key={tmpl.name}
                    type="button"
                    onClick={() => handleApplyTemplate(tmpl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/15 transition cursor-pointer font-semibold"
                  >
                    <Wand2 className="w-3 h-3 text-emerald-300" />
                    <span>{tmpl.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Main Studio: Form (7 cols) & Candidate-Facing Live Preview (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: 4 Elevated Form Section Cards */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
            {errorMessage && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-xs shadow-xs">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1 font-medium">{errorMessage}</div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-rose-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Section 1: Thông tin cơ bản & Logo */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <span className="w-7 h-7 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center font-black text-xs">
                  1
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Thông tin Vị trí & Logo Thương hiệu
                  </h2>
                  <p className="text-[11px] text-slate-500">Chức danh, kinh nghiệm và nhận diện doanh nghiệp</p>
                </div>
              </div>

              {/* Logo upload box */}
              <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#00875a]" />
                    <span>Ảnh logo hiển thị trên tin tuyển dụng</span>
                  </label>
                  {companyLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompanyLogo("");
                        setLogoFileName("");
                      }}
                      className="text-[11px] text-slate-500 hover:text-rose-600 flex items-center gap-1 transition cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Đặt lại mặc định</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl border border-slate-200 bg-white p-2 flex items-center justify-center shrink-0 shadow-2xs">
                    <img
                      src={resolvedCompanyLogo}
                      alt="Logo preview"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#009951] hover:bg-[#008043] text-white rounded-xl text-xs font-bold cursor-pointer transition shadow-2xs">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{logoFileName ? "Thay đổi ảnh logo" : "Tải ảnh logo lên"}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/svg+xml,image/webp"
                          onChange={handleLogoFileChange}
                          className="hidden"
                        />
                      </label>
                      {logoFileName ? (
                        <span className="text-xs text-slate-700 font-mono font-medium truncate max-w-[220px]">
                          {logoFileName}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          PNG, JPG, SVG, WebP tối đa 5MB
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] text-slate-500">Logo mẫu:</span>
                      {PRESET_LOGOS.map((p) => {
                        const isActive = companyLogo === p.url;
                        return (
                          <button
                            key={p.name}
                            type="button"
                            onClick={() => {
                              setCompanyLogo(p.url);
                              setLogoFileName("");
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors flex items-center gap-1 cursor-pointer ${
                              isActive
                                ? "bg-[#009951] text-white border-[#009951] font-semibold"
                                : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400"
                            }`}
                          >
                            {isActive && <Check className="w-2.5 h-2.5" />}
                            <span>{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Chức danh công việc <span className="text-rose-500">*</span>
                </label>
                <SmartAutocompleteInput
                  required
                  value={title}
                  onChange={setTitle}
                  suggestions={JOB_TITLES}
                  wrapperClassName="relative w-full"
                  placeholder="Ví dụ: Senior Frontend Engineer (React, Next.js)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-semibold text-slate-900 transition"
                />
              </div>

              {/* Visual Workplace Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Hình thức làm việc
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {WORKPLACE_CHOICES.map((opt) => {
                    const Icon = opt.icon;
                    const active = workplaceType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWorkplaceType(opt.value)}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? "bg-emerald-50/80 border-[#009951] text-emerald-950 shadow-2xs"
                            : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            active ? "bg-[#009951] text-white" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[10px] text-slate-500 truncate">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Yêu cầu kinh nghiệm <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedExpId}
                    onChange={(e) => setSelectedExpId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 text-slate-800"
                  >
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Loại hợp đồng
                  </label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 text-slate-800"
                  >
                    <option value="Full-time">Toàn thời gian (Full-time)</option>
                    <option value="Part-time">Bán thời gian (Part-time)</option>
                    <option value="Contract">Hợp đồng dự án (Contract)</option>
                    <option value="Internship">Thực tập (Internship)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Địa điểm làm việc
                  </label>
                  <SmartAutocompleteInput
                    value={location}
                    onChange={setLocation}
                    suggestions={VIETNAM_LOCATIONS}
                    maxResults={10}
                    wrapperClassName="relative w-full"
                    placeholder="Ví dụ: TP. Hồ Chí Minh"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Hạn nộp hồ sơ
                  </label>
                  <input
                    type="date"
                    value={closesOn}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setClosesOn(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 text-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Mức lương & Đãi ngộ */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center font-black text-xs">
                    2
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Mức lương & Chế độ Đãi ngộ</h2>
                    <p className="text-[11px] text-slate-500">Minh bạch mức thu nhập giúp tăng 40% lượt ứng tuyển</p>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={isSalaryNegotiable}
                    onChange={(e) => setIsSalaryNegotiable(e.target.checked)}
                    className="rounded border-slate-300 text-[#009951] focus:ring-[#009951]"
                  />
                  <span>Thương lượng</span>
                </label>
              </div>

              {!isSalaryNegotiable && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Lương tối thiểu (VND)
                      </label>
                      <input
                        type="number"
                        step={1000000}
                        value={minSalary}
                        onChange={(e) => setMinSalary(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Lương tối đa (VND)
                      </label>
                      <input
                        type="number"
                        step={1000000}
                        value={maxSalary}
                        onChange={(e) => setMaxSalary(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-mono font-semibold"
                      />
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00875a] bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200/70">
                    <span>Hiển thị tới ứng viên: {formatSalary(minSalary, maxSalary)}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Chế độ đãi ngộ nổi bật (bấm để chọn nhanh)
                </label>
                <div className="flex flex-wrap gap-2">
                  {BENEFIT_CHIPS.map((benefit) => {
                    const isSelected = selectedBenefits.includes(benefit);
                    return (
                      <button
                        key={benefit}
                        type="button"
                        onClick={() => handleToggleBenefit(benefit)}
                        className={`text-xs px-3 py-1.5 rounded-xl border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-[#009951] text-white border-[#009951] font-semibold shadow-2xs"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                        <span>{benefit}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 3: Kỹ năng yêu cầu */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <span className="w-7 h-7 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center font-black text-xs">
                  3
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Kỹ năng Trọng tâm</h2>
                  <p className="text-[11px] text-slate-500">AI dùng bộ kỹ năng này để tính Match Score cho từng hồ sơ</p>
                </div>
              </div>

              <div className="flex gap-2">
                <SmartAutocompleteInput
                  value={skillInput}
                  onChange={setSkillInput}
                  suggestions={ALL_SKILL_SUGGESTIONS}
                  clearOnSelect
                  onSelectItem={(val) => handleAddSkill(undefined, val)}
                  onEnterPress={() => handleAddSkill()}
                  wrapperClassName="relative w-full"
                  placeholder="Gõ tên kỹ năng (ví dụ: React, Docker...) rồi nhấn Enter"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15"
                />
                <button
                  type="button"
                  onClick={(e) => handleAddSkill(e)}
                  className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-[#00875a] text-xs font-bold rounded-xl border border-emerald-200 transition cursor-pointer shrink-0"
                >
                  + Thêm
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {skillsRequired.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap text-xs text-slate-500">
                <span className="font-medium mr-1">Gợi ý nhanh:</span>
                {SUGGESTED_SKILLS.filter((s) => !skillsRequired.includes(s)).slice(0, 6).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSkillsRequired([...skillsRequired, s])}
                    className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-[#00875a] text-slate-700 font-semibold transition cursor-pointer"
                  >
                    + {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 4: Mô tả chi tiết & AI JD Studio */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <span className="w-7 h-7 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center font-black text-xs">
                  4
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Mô tả Chi tiết & Yêu cầu Ứng viên</h2>
                  <p className="text-[11px] text-slate-500">Tự nhập nội dung hoặc để Trợ lý AI viết toàn bộ JD theo chức danh</p>
                </div>
              </div>

              {/* Prominent AI JD Generator Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white border border-emerald-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#009951] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-emerald-950">Trợ lý AI Soạn thảo JD Tự động</div>
                    <p className="text-[11px] text-emerald-800/80 mt-0.5">
                      Tự động tạo bối cảnh, trách nhiệm, yêu cầu, kỹ năng và quyền lợi dựa trên chức danh đã nhập.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAiGenerateJd}
                  disabled={isAiGenerating}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0 cursor-pointer"
                >
                  {isAiGenerating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang soạn JD...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Soạn thảo với AI →</span>
                    </>
                  )}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Bối cảnh dự án & Giới thiệu chung
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả bối cảnh sản phẩm, vai trò và môi trường làm việc..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Trách nhiệm chính
                </label>
                <textarea
                  rows={4}
                  value={responsibilities}
                  onChange={(e) => setResponsibilities(e.target.value)}
                  placeholder="• Xây dựng và bảo trì hệ thống...&#10;• Phối hợp với đội ngũ..."
                  className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-mono leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Yêu cầu ứng viên
                </label>
                <textarea
                  rows={4}
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="• Tối thiểu 2 năm kinh nghiệm...&#10;• Thành thạo các kỹ năng..."
                  className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-mono leading-relaxed"
                />
              </div>
            </div>

            {/* Form Submit Bar */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <Link
                href="/recruiter/dashboard"
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
              >
                ← Hủy bỏ & Quay lại
              </Link>

              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => submitJob(false)}
                  disabled={loading || savingDraft || !title.trim()}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  {savingDraft ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Đang lưu nháp...
                    </span>
                  ) : savedDraftSuccess ? (
                    "Đã lưu bản nháp"
                  ) : (
                    "Lưu bản nháp"
                  )}
                </button>

                <button
                  type="submit"
                  disabled={loading || savingDraft || !title.trim()}
                  className="px-6 py-2.5 bg-[#009951] hover:bg-[#008043] disabled:bg-slate-300 text-white text-xs font-bold rounded-xl transition shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Đang đăng tin...
                    </span>
                  ) : success ? (
                    "Đã đăng tin thành công!"
                  ) : (
                    "Đăng tin tuyển dụng ngay"
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Right Column: Candidate-Facing Live Preview Card (5 cols) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
            <div className="rounded-3xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
              {/* Mini Aurora Preview Strip */}
              <div className="h-16 bg-gradient-to-r from-[#041f18] via-[#06382b] to-[#0f172a] px-5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  <FileText className="w-3.5 h-3.5 text-emerald-300" />
                  Xem trước giao diện ứng viên
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-400/30 text-emerald-200 text-[10px] font-bold">
                  Live Preview
                </span>
              </div>

              <div className="p-6 space-y-5">
                {/* Company + Title */}
                <div className="flex items-start gap-3.5">
                  <div className="w-14 h-14 rounded-2xl border border-slate-200 bg-white p-2 flex items-center justify-center shrink-0 shadow-xs">
                    <img
                      src={resolvedCompanyLogo}
                      alt="Company Logo"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-[#00875a] uppercase tracking-wider truncate">
                      {recruiter.companyName || "Doanh nghiệp của bạn"}
                    </div>
                    <h3 className="text-lg font-black text-slate-950 mt-0.5 leading-snug">
                      {title || "Tiêu đề vị trí tuyển dụng"}
                    </h3>
                    <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 text-xs font-black">
                      {isSalaryNegotiable ? "Lương thỏa thuận" : formatSalary(minSalary, maxSalary)}
                    </div>
                  </div>
                </div>

                {/* Metadata Badges */}
                <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-700">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 rounded-lg font-semibold">
                    <Briefcase className="w-3 h-3 text-slate-500" />
                    {workplaceType}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 rounded-lg font-semibold">
                    <Layers className="w-3 h-3 text-slate-500" />
                    {employmentType}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg font-bold border border-emerald-200/70">
                    {formatExperience(selectedExp.min, selectedExp.max, selectedExp.level)}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 rounded-lg font-semibold">
                    <MapPin className="w-3 h-3 text-slate-500" />
                    {location}
                  </span>
                </div>

                {/* Skills */}
                {skillsRequired.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Kỹ năng yêu cầu ({skillsRequired.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {skillsRequired.map((s) => (
                        <span
                          key={s}
                          className="px-2.5 py-0.5 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-semibold border border-emerald-200/80"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Benefits */}
                {selectedBenefits.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Quyền lợi nổi bật
                    </div>
                    <ul className="text-xs text-slate-700 space-y-1">
                      {selectedBenefits.map((b) => (
                        <li key={b} className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#009951] shrink-0" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Description Snippet */}
                {description && (
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Mô tả ngắn
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {description}
                    </p>
                  </div>
                )}

                {closesOn && (
                  <div className="pt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Hạn nhận hồ sơ: {closesOn}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Readiness Checklist Card */}
            <div className="rounded-3xl border border-slate-200/90 bg-white shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Tiêu chuẩn JD AI Match
                </span>
                <span className="text-xs font-black font-mono text-[#00875a]">{completionPercent}%</span>
              </div>
              <div className="space-y-2">
                {readinessChecklist.map((item) => (
                  <div key={item.label} className="flex items-center gap-2 text-xs">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        item.done ? "text-[#009951]" : "text-slate-300"
                      }`}
                    />
                    <span className={item.done ? "text-slate-800 font-medium" : "text-slate-400"}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
