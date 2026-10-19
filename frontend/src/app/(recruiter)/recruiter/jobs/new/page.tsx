"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createJobApi, addJobRequirementApi, publishJobApi } from "@/lib/api/job";
import { mapFrontendJobTypeToBackend, mapFrontendExperienceLevelToBackend } from "@/lib/adapters/jobAdapter";
import { listCompaniesApi, createCompanyApi } from "@/lib/api/company";
import { getRecruiterProfileApi, updateRecruiterProfileApi } from "@/lib/api/recruiter";
import { createJobPosting } from "@/lib/api-mock";
import { useAppStore } from "@/store/useAppStore";
import { WorkplaceType, EmploymentType, ExperienceLevel } from "@/types";
import {
  Building2,
  Sparkles,
  Plus,
  X,
  Send,
  Loader2,
  CheckCircle2,
  Layers,
  ArrowLeft
} from "lucide-react";
import Link from "next/link";

export default function NewJobPostingPage() {
  const router = useRouter();
  const { recruiter } = useAppStore();

  const [title, setTitle] = useState("");
  const [workplaceType, setWorkplaceType] = useState<WorkplaceType>("Hybrid");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("Full-time");
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>("Middle (2-4 năm)");
  const [location, setLocation] = useState("TP. Hồ Chí Minh");
  const [minSalary, setMinSalary] = useState<number>(25000000);
  const [maxSalary, setMaxSalary] = useState<number>(40000000);
  const [description, setDescription] = useState("");

  const [skillInput, setSkillInput] = useState("");
  const [skillsRequired, setSkillsRequired] = useState<string[]>([
    "React",
    "Next.js",
    "TypeScript",
  ]);

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleAddSkill = (e: React.KeyboardEvent | React.MouseEvent) => {
    if ("key" in e && e.key !== "Enter") return;
    if (skillInput.trim() && !skillsRequired.includes(skillInput.trim())) {
      setSkillsRequired([...skillsRequired, skillInput.trim()]);
      setSkillInput("");
    }
  };

  const handleRemoveSkill = (skill: string) => {
    setSkillsRequired(skillsRequired.filter((s) => s !== skill));
  };

  const handleFillTemplate = () => {
    setTitle("Senior Fullstack AI Engineer (Next.js & Gemini)");
    setDescription(
      "Chúng tôi tìm kiếm Kỹ sư Fullstack tài năng để dẫn dắt xây dựng các tính năng ứng dụng Trí tuệ Nhân tạo thế hệ mới. Bạn sẽ thiết kế kiến trúc web chịu tải cao và tích hợp LLM APIs."
    );
    setSkillsRequired(["React", "Next.js", "TypeScript", "Node.js", "Gemini API", "PostgreSQL"]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !description) return;
    setLoading(true);

    try {
      // 1. Ensure recruiter has linked company
      let compId = recruiter.companyId;
      if (!compId) {
        try {
          const profile = await getRecruiterProfileApi();
          compId = profile.companyId;
        } catch {
          // Profile not yet created -> create or pick company
          const companies = await listCompaniesApi();
          let targetComp = companies.find(
            (c) => c.name.toLowerCase() === (recruiter.companyName || "").toLowerCase()
          );
          if (!targetComp) {
            targetComp = await createCompanyApi({
              name: recruiter.companyName || "FPT Software & AI Hub",
              website: recruiter.companyWebsite || "https://fptsoftware.com",
              description: "Doanh nghiệp công nghệ tuyển dụng nhân tài AI.",
            });
          }
          await updateRecruiterProfileApi({
            companyId: targetComp.id,
            title: "Trưởng phòng Tuyển dụng",
          });
          compId = targetComp.id;
        }
      }

      // 2. Call backend createJobApi (status = DRAFT)
      const newJob = await createJobApi({
        title,
        description,
        location,
        jobType: mapFrontendJobTypeToBackend(employmentType),
        jobLevel: mapFrontendExperienceLevelToBackend(experienceLevel),
        salaryMin: minSalary,
        salaryMax: maxSalary,
        salaryCurrency: "VND",
        closesOn: "2026-12-31",
      });

      // 3. Add requirements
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

      // 4. Publish job immediately
      if (newJob?.id) {
        await publishJobApi(newJob.id).catch(() => null);
      }

      setSuccess(true);
      setTimeout(() => {
        router.push("/recruiter/jobs");
      }, 1200);
      return;
    } catch (err: any) {
      console.warn("Backend create job failed, falling back to mock:", err);
    }

    // Demo / Mock fallback
    try {
      await createJobPosting({
        title,
        company: recruiter.companyName,
        companyLogo: recruiter.companyLogo,
        companyTagline: "Tập đoàn công nghệ hàng đầu Việt Nam",
        location,
        workplaceType,
        employmentType,
        experienceLevel,
        minSalary,
        maxSalary,
        currency: "VND",
        description,
        responsibilities: [
          "Phát triển giao diện web hiệu năng cao với Next.js và TypeScript.",
          "Thiết kế RESTful APIs và kết nối các mô hình AI/LLM.",
          "Đảm bảo chất lượng mã nguồn và tối ưu hóa trải nghiệm người dùng."
        ],
        requirements: [
          `Có từ 2+ năm kinh nghiệm tương đương cấp độ ${experienceLevel}.`,
          "Nắm vững các kỹ năng: " + skillsRequired.join(", "),
          "Tư duy độc lập, kỹ năng giải quyết vấn đề xuất sắc."
        ],
        skillsRequired,
        skillsPreferred: ["Docker", "Vector Search", "CI/CD"],
        benefits: [
          "Mức lương cạnh tranh theo năng lực.",
          "Chế độ làm việc linh hoạt Hybrid.",
          "Gói bảo hiểm sức khỏe cao cấp."
        ],
        deadline: "2026-10-31",
        recruiterId: recruiter.id,
      });

      setSuccess(true);
      setTimeout(() => {
        router.push("/recruiter/jobs");
      }, 1200);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full flex-1">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/recruiter/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Dashboard</span>
        </Link>

        <button
          type="button"
          onClick={handleFillTemplate}
          className="text-xs font-semibold text-[#009951] hover:underline flex items-center gap-1"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Điền mẫu JD AI chuẩn (Demo nhanh)</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#009951]" />
            <span>Đăng tin Tuyển dụng Mới</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Nhập thông tin yêu cầu tuyển dụng để hệ thống JobMatch tự động sàng lọc và xếp hạng ứng viên
          </p>
        </div>

        {success ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-16 h-16 bg-emerald-100 text-[#009951] rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Đăng tin thành công!</h2>
            <p className="text-xs text-slate-500">
              Đang chuyển hướng về danh sách tin tuyển dụng...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6 text-xs">
            {/* Title */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Chức danh công việc *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Senior Frontend Engineer (React, Next.js)"
                className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
              />
            </div>

            {/* Grid 4 configs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Hình thức làm việc
                </label>
                <select
                  value={workplaceType}
                  onChange={(e) => setWorkplaceType(e.target.value as WorkplaceType)}
                  className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                >
                  <option value="Hybrid">Hybrid (Linh hoạt)</option>
                  <option value="On-site">On-site (Tại văn phòng)</option>
                  <option value="Remote">Remote (Từ xa)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Loại hợp đồng
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                >
                  <option value="Full-time">Toàn thời gian (Full-time)</option>
                  <option value="Part-time">Bán thời gian (Part-time)</option>
                  <option value="Contract">Hợp đồng (Contract)</option>
                  <option value="Internship">Thực tập (Internship)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Cấp bậc kinh nghiệm
                </label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                  className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                >
                  <option value="Intern / Fresher">Intern / Fresher</option>
                  <option value="Junior (1-2 năm)">Junior (1-2 năm)</option>
                  <option value="Middle (2-4 năm)">Middle (2-4 năm)</option>
                  <option value="Senior (5+ năm)">Senior (5+ năm)</option>
                  <option value="Lead / Manager">Lead / Manager</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Địa điểm làm việc
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                />
              </div>
            </div>

            {/* Salary Range */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Mức lương tối thiểu (VND)
                </label>
                <input
                  type="number"
                  step={1000000}
                  value={minSalary}
                  onChange={(e) => setMinSalary(Number(e.target.value))}
                  className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Mức lương tối đa (VND)
                </label>
                <input
                  type="number"
                  step={1000000}
                  value={maxSalary}
                  onChange={(e) => setMaxSalary(Number(e.target.value))}
                  className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                />
              </div>
            </div>

            {/* Required Skills Tag Input */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Kỹ năng bắt buộc (Cơ sở để AI so khớp hồ sơ ứng viên)
              </label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={handleAddSkill}
                  placeholder="Gõ tên kỹ năng (VD: Python, Docker, Next.js) rồi nhấn Enter..."
                  className="flex-1 text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleAddSkill}
                  className="px-4 py-2 bg-slate-800 text-white rounded-xl font-semibold hover:bg-slate-900"
                >
                  Thêm
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {skillsRequired.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-800 font-bold rounded-lg border border-emerald-200 shadow-2xs"
                  >
                    <span>{s}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(s)}
                      className="text-emerald-600 hover:text-emerald-900"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Mô tả chi tiết công việc *
              </label>
              <textarea
                rows={5}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả bối cảnh dự án, trách nhiệm và môi trường làm việc..."
                className="w-full text-xs p-3 bg-slate-50 rounded-xl border border-slate-200 focus:bg-white focus:border-[#009951] outline-hidden leading-relaxed"
              />
            </div>

            {/* Submit */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              <Link
                href="/recruiter/dashboard"
                className="px-5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Hủy
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang đăng tin...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Đăng tin tuyển dụng ngay</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
