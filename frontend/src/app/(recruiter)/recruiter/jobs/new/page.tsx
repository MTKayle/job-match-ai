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
import { ArrowLeft, Loader2, X, AlertCircle, Upload, Image as ImageIcon, Trash2, Check } from "lucide-react";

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
  const [customLogoUrl, setCustomLogoUrl] = useState<string>("");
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

  // Common quick benefit chips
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

  // Quick skills suggestions
  const SUGGESTED_SKILLS = [
    "Next.js", "React", "TypeScript", "Tailwind CSS", "Node.js",
    "Zustand", "Docker", "RESTful API", "Python", "PostgreSQL"
  ];

  // Quick template selection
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
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Không thể gọi trợ lý AI tạo JD lúc này. Vui lòng thử lại hoặc nhập thủ công."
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

  // Completion calculation
  const completionPercent = useMemo(() => {
    let score = 0;
    if (title.trim().length >= 5) score += 20;
    if (!isSalaryNegotiable && minSalary > 0 && maxSalary >= minSalary) score += 20;
    if (skillsRequired.length >= 2) score += 20;
    if (description.trim().length >= 30) score += 20;
    if (responsibilities.trim().length >= 20 || requirements.trim().length >= 20) score += 20;
    return score;
  }, [title, isSalaryNegotiable, minSalary, maxSalary, skillsRequired, description, responsibilities, requirements]);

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
          } catch (pubErr: any) {
            if (pubErr?.status === 402) {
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
    } catch (err: any) {
      console.error("Job creation failed:", err);
      setErrorMessage(err?.message || "Không thể đăng tin tuyển dụng vào cơ sở dữ liệu. Vui lòng kiểm tra lại thông tin.");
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
    <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-14 py-8 flex-1 space-y-8 bg-white min-h-screen text-zinc-900">
      {/* Top Navigation Bar: Full width Minimalist Back and Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200">
        <div className="space-y-1">
          <Link
            href="/recruiter/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-950 font-medium transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại Tổng quan</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Đăng tin tuyển dụng
          </h1>
        </div>

        {/* Quick Fill Templates (Simple text buttons) */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="text-zinc-500">Mẫu điền nhanh:</span>
          {JD_TEMPLATES.map((tmpl) => (
            <button
              key={tmpl.name}
              type="button"
              onClick={() => handleApplyTemplate(tmpl)}
              className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded border border-zinc-200 transition-colors"
            >
              {tmpl.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Studio: Form (Left 7 cols) & Minimalist Preview (Right 5 cols) - Full Width Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Form Fields (7 cols) */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-8">
          {errorMessage && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-red-800 text-xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{errorMessage}</div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-400 hover:text-red-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Section 1: Thông tin cơ bản */}
          <div className="space-y-4">
            <div className="pb-2 border-b border-zinc-200">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-900">
                1. Thông tin vị trí & Logo thương hiệu
              </h2>
            </div>

            {/* Logo upload component */}
            <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-800 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-zinc-700" />
                  <span>Ảnh logo của Job / Doanh nghiệp</span>
                </label>
                {companyLogo && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompanyLogo("");
                      setLogoFileName("");
                      setCustomLogoUrl("");
                    }}
                    className="text-[11px] text-zinc-500 hover:text-red-600 flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Đặt lại mặc định</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {/* Logo Preview Frame */}
                <div className="w-16 h-16 rounded-xl border border-zinc-300 bg-white p-2 flex items-center justify-center shrink-0 shadow-2xs">
                  <img
                    src={resolvedCompanyLogo}
                    alt="Logo preview"
                    className="w-full h-full object-contain"
                  />
                </div>

                {/* Upload Action & Presets */}
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#009951] hover:bg-[#008043] text-white rounded-lg text-xs font-semibold cursor-pointer transition shadow-2xs">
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
                      <span className="text-xs text-zinc-700 font-mono font-medium truncate max-w-[220px]">
                        {logoFileName}
                      </span>
                    ) : (
                      <span className="text-[11px] text-zinc-400">
                        (Hỗ trợ PNG, JPG, SVG, WebP tối đa 5MB)
                      </span>
                    )}
                  </div>

                  {/* Preset Logos */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[11px] text-zinc-500">Logo mẫu:</span>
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
                          className={`px-2 py-0.5 rounded text-[11px] border transition-colors flex items-center gap-1 ${
                            isActive
                              ? "bg-[#009951] text-white border-[#009951] font-medium"
                              : "bg-white text-zinc-700 border-zinc-200 hover:border-emerald-400"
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
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Chức danh công việc *
              </label>
              <SmartAutocompleteInput
                required
                value={title}
                onChange={setTitle}
                suggestions={JOB_TITLES}
                wrapperClassName="relative w-full"
                placeholder="Ví dụ: Senior Frontend Engineer (React, Next.js)"
                className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900 transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Yêu cầu kinh nghiệm *
                </label>
                <select
                  value={selectedExpId}
                  onChange={(e) => setSelectedExpId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
                >
                  {EXPERIENCE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Khoảng số năm kinh nghiệm giúp AI định tuyến phỏng vấn và câu hỏi đúng cấp độ.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Hình thức làm việc
                </label>
                <select
                  value={workplaceType}
                  onChange={(e) => setWorkplaceType(e.target.value as WorkplaceType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
                >
                  <option value="On-site">On-site (Tại văn phòng)</option>
                  <option value="Hybrid">Hybrid (Linh hoạt)</option>
                  <option value="Remote">Remote (Từ xa)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Loại hợp đồng
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
                >
                  <option value="Full-time">Toàn thời gian (Full-time)</option>
                  <option value="Part-time">Bán thời gian (Part-time)</option>
                  <option value="Contract">Hợp đồng dự án (Contract)</option>
                  <option value="Internship">Thực tập (Internship)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Địa điểm làm việc
                </label>
                <SmartAutocompleteInput
                  value={location}
                  onChange={setLocation}
                  suggestions={VIETNAM_LOCATIONS}
                  maxResults={10}
                  wrapperClassName="relative w-full"
                  placeholder="Ví dụ: TP. Hồ Chí Minh"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Hạn nộp hồ sơ
                </label>
                <input
                  type="date"
                  value={closesOn}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setClosesOn(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Mức lương & Đãi ngộ */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-200">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-900">
                2. Mức lương & Đãi ngộ
              </h2>
              <label className="flex items-center gap-2 text-xs text-zinc-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSalaryNegotiable}
                  onChange={(e) => setIsSalaryNegotiable(e.target.checked)}
                  className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                />
                <span>Thương lượng</span>
              </label>
            </div>

            {!isSalaryNegotiable && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Lương tối thiểu (VND)
                  </label>
                  <input
                    type="number"
                    step={1000000}
                    value={minSalary}
                    onChange={(e) => setMinSalary(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Lương tối đa (VND)
                  </label>
                  <input
                    type="number"
                    step={1000000}
                    value={maxSalary}
                    onChange={(e) => setMaxSalary(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900 font-mono"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Chế độ đãi ngộ (chọn nhanh)
              </label>
              <div className="flex flex-wrap gap-2">
                {BENEFIT_CHIPS.map((benefit) => {
                  const isSelected = selectedBenefits.includes(benefit);
                  return (
                    <button
                      key={benefit}
                      type="button"
                      onClick={() => handleToggleBenefit(benefit)}
                      className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                        isSelected
                          ? "bg-[#009951] text-white border-[#009951] font-medium"
                          : "bg-white text-zinc-700 border-zinc-200 hover:border-emerald-400"
                      }`}
                    >
                      {benefit}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 3: Kỹ năng trọng tâm */}
          <div className="space-y-4">
            <div className="pb-2 border-b border-zinc-200">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-900">
                3. Kỹ năng yêu cầu
              </h2>
            </div>

            <div>
              <div className="flex gap-2">
                <SmartAutocompleteInput
                  value={skillInput}
                  onChange={setSkillInput}
                  suggestions={ALL_SKILL_SUGGESTIONS}
                  clearOnSelect
                  onSelectItem={(val) => handleAddSkill(undefined, val)}
                  onEnterPress={() => handleAddSkill()}
                  placeholder="Gõ tên kỹ năng (ví dụ: React, Docker...) rồi nhấn Enter"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
                />
                <button
                  type="button"
                  onClick={(e) => handleAddSkill(e)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-md border border-zinc-200 transition-colors shrink-0"
                >
                  Thêm
                </button>
              </div>

              {/* Tag list */}
              <div className="flex flex-wrap gap-1.5 mt-3">
                {skillsRequired.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-100 text-zinc-900 border border-zinc-300 rounded text-xs font-mono"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-zinc-400 hover:text-zinc-950"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              {/* Suggestions */}
              <div className="mt-3 text-xs text-zinc-500">
                <span className="mr-2">Gợi ý:</span>
                {SUGGESTED_SKILLS.filter((s) => !skillsRequired.includes(s)).slice(0, 6).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSkillsRequired([...skillsRequired, s])}
                    className="inline-block mr-2 underline hover:text-zinc-900"
                  >
                    +{s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 4: Mô tả công việc chi tiết */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-200">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-900">
                4. Mô tả chi tiết
              </h2>
              <button
                type="button"
                onClick={handleAiGenerateJd}
                disabled={isAiGenerating}
                className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600 disabled:opacity-50"
              >
                {isAiGenerating ? "Đang tạo nội dung..." : "Soạn thảo với AI →"}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Bối cảnh dự án & Giới thiệu chung
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả bối cảnh sản phẩm, vai trò và môi trường làm việc..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Trách nhiệm chính
              </label>
              <textarea
                rows={4}
                value={responsibilities}
                onChange={(e) => setResponsibilities(e.target.value)}
                placeholder="• Xây dựng và bảo trì hệ thống...&#10;• Phối hợp với đội ngũ..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Yêu cầu ứng viên
              </label>
              <textarea
                rows={4}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="• Tối thiểu 2 năm kinh nghiệm...&#10;• Thành thạo các kỹ năng..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-zinc-900 font-mono text-xs"
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t border-zinc-200 flex items-center justify-between">
            <Link
              href="/recruiter/dashboard"
              className="px-4 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
            >
              Hủy bỏ
            </Link>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => submitJob(false)}
                disabled={loading || savingDraft || !title.trim()}
                className="px-4 py-2.5 bg-white hover:bg-zinc-50 disabled:bg-zinc-100 disabled:text-zinc-400 text-zinc-800 border border-zinc-300 text-xs font-medium rounded-md transition-colors cursor-pointer"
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
                className="px-6 py-2.5 bg-[#009951] hover:bg-[#008043] disabled:bg-zinc-300 text-white text-xs font-semibold rounded-md transition-colors shadow-xs cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Đang xử lý...
                  </span>
                ) : success ? (
                  "Đã đăng tin thành công"
                ) : (
                  "Đăng tin tuyển dụng"
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Right Column: Clean Minimalist Live Preview (5 cols) - With Company Logo */}
        <div className="lg:col-span-5 lg:sticky lg:top-8 space-y-4">
          <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">
            Xem trước bản tin tuyển dụng
          </div>

          <div className="p-6 rounded-xl border border-zinc-300 bg-white space-y-5">
            {/* Header with Company Logo and Title */}
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-lg border border-zinc-200 bg-white p-1.5 flex items-center justify-center shrink-0">
                <img
                  src={resolvedCompanyLogo}
                  alt="Company Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-mono text-zinc-500 uppercase">
                  {recruiter.companyName || "Doanh nghiệp của bạn"}
                </div>
                <h3 className="text-lg font-bold text-zinc-950 mt-0.5">
                  {title || "Tiêu đề vị trí tuyển dụng"}
                </h3>
                <div className="text-base font-mono font-semibold text-zinc-900 mt-1">
                  {isSalaryNegotiable ? "Lương thỏa thuận" : formatSalary(minSalary, maxSalary)}
                </div>
              </div>
            </div>

            {/* Badges */}
            <div className="flex flex-wrap gap-1.5 text-xs text-zinc-600">
              <span className="px-2 py-0.5 bg-zinc-100 rounded border border-zinc-200">
                {workplaceType}
              </span>
              <span className="px-2 py-0.5 bg-zinc-100 rounded border border-zinc-200">
                {employmentType}
              </span>
              <span className="px-2 py-0.5 bg-zinc-100 rounded border border-zinc-200 font-medium text-zinc-800">
                {formatExperience(selectedExp.min, selectedExp.max, selectedExp.level)}
              </span>
              <span className="px-2 py-0.5 bg-zinc-100 rounded border border-zinc-200">
                {location}
              </span>
            </div>

            {/* Skills */}
            {skillsRequired.length > 0 && (
              <div className="space-y-1.5 pt-3 border-t border-zinc-100">
                <div className="text-[11px] font-mono uppercase text-zinc-500">
                  Kỹ năng yêu cầu
                </div>
                <div className="flex flex-wrap gap-1">
                  {skillsRequired.map((s) => (
                    <span
                      key={s}
                      className="px-2 py-0.5 bg-zinc-100 text-zinc-800 rounded text-xs font-mono border border-zinc-200"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Benefits */}
            {selectedBenefits.length > 0 && (
              <div className="space-y-1.5 pt-3 border-t border-zinc-100">
                <div className="text-[11px] font-mono uppercase text-zinc-500">
                  Quyền lợi
                </div>
                <ul className="text-xs text-zinc-700 space-y-1">
                  {selectedBenefits.map((b) => (
                    <li key={b}>• {b}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Description Preview snippet */}
            {description && (
              <div className="space-y-1 pt-3 border-t border-zinc-100">
                <div className="text-[11px] font-mono uppercase text-zinc-500">
                  Mô tả ngắn
                </div>
                <p className="text-xs text-zinc-600 line-clamp-3 leading-relaxed">
                  {description}
                </p>
              </div>
            )}

            {/* Completion indicator */}
            <div className="pt-3 border-t border-zinc-200 text-xs flex items-center justify-between text-zinc-500">
              <span>Độ hoàn thiện thông tin</span>
              <span className="font-mono font-medium text-zinc-900">{completionPercent}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
