"use client";

import React from "react";
import { CV } from "@/types";
import {
  Mail,
  Phone,
  MapPin,
  Globe,
  Award,
  GraduationCap,
  Briefcase,
  Layers,
  Star,
  CheckCircle2,
  FolderGit2,
  Calendar,
  ExternalLink,
  Sparkles,
  BookOpen,
  HeartHandshake,
  User,
  Code2
} from "lucide-react";

export type CVTemplateId =
  | "simple-dung"
  | "simple-trang"
  | "professional-nhu"
  | "it-modern"
  | "executive"
  | "creative"
  | "harvard-ats"
  | "novoresume-compact"
  | "zety-cascade"
  | "vietnamworks-senior"
  | "cakeresume-product"
  | "canva-editorial"
  | "topcv-dynamic"
  | "stanford-classic"
  | "enhancv-impact";

export interface CVTemplateProps {
  data: CV["extractedData"];
  accentColor?: string;
  templateId: CVTemplateId;
  isCardPreview?: boolean;
}

export function CVRenderView({ data, accentColor = "#009951", templateId, isCardPreview = false }: CVTemplateProps) {
  switch (templateId) {
    case "simple-dung":
      return <SimpleDungTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "simple-trang":
      return <SimpleTrangTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "professional-nhu":
      return <ProfessionalNhuTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "it-modern":
      return <ITModernTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "executive":
      return <ExecutiveTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "creative":
      return <CreativeTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "harvard-ats":
      return <HarvardATSTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "novoresume-compact":
      return <NovoresumeCompactTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "zety-cascade":
      return <ZetyCascadeTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "vietnamworks-senior":
      return <VietnamWorksSeniorTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "cakeresume-product":
      return <CakeResumeProductTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "canva-editorial":
      return <CanvaEditorialTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "topcv-dynamic":
      return <TopCVDynamicTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "stanford-classic":
      return <StanfordClassicTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    case "enhancv-impact":
      return <EnhancvImpactTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
    default:
      return <SimpleDungTemplate data={data} accentColor={accentColor} isCardPreview={isCardPreview} />;
  }
}

// -------------------------------------------------------------
// 1. MẪU IT & TECH MODERN (2 Cột Hiện Đại - Chuẩn JobMatch Tech)
// -------------------------------------------------------------
function ITModernTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-800 font-sans"
          : "w-full bg-white text-slate-800 shadow-lg rounded-xl overflow-hidden font-sans border border-slate-200 print:shadow-none print:border-none print:rounded-none"
      }
    >
      {/* Top Banner Header */}
      <div
        className={`${isCardPreview ? "p-3 sm:p-4 rounded-lg" : "p-6"} text-white flex flex-col sm:flex-row items-center justify-between gap-3`}
        style={{ backgroundColor: accentColor }}
      >
        <div className="flex items-center gap-3 text-center sm:text-left">
          {data.avatar ? (
            <img
              src={data.avatar}
              alt={data.fullName}
              crossOrigin="anonymous"
              className={`${isCardPreview ? "w-12 h-12" : "w-20 h-20"} rounded-full object-cover border-2 border-white/80 shadow-md shrink-0`}
            />
          ) : (
            <div
              className={`${isCardPreview ? "w-12 h-12 text-base" : "w-20 h-20 text-2xl"} rounded-full bg-white/20 border-2 border-white/80 flex items-center justify-center font-black shrink-0`}
            >
              {data.fullName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className={`${isCardPreview ? "text-base font-black" : "text-2xl sm:text-3xl font-black"} tracking-tight`}>
              {data.fullName}
            </h2>
            <p className={`${isCardPreview ? "text-[11px]" : "text-sm"} font-semibold text-white/90 mt-0.5`}>
              {data.title}
            </p>
          </div>
        </div>

        {/* Quick Contact Badges */}
        <div className="flex flex-col text-[10px] space-y-0.5 text-white/90 text-right sm:text-right">
          <span className="flex items-center sm:justify-end gap-1">
            <Mail className="w-3 h-3 shrink-0" /> {data.email}
          </span>
          <span className="flex items-center sm:justify-end gap-1">
            <Phone className="w-3 h-3 shrink-0" /> {data.phone}
          </span>
          <span className="flex items-center sm:justify-end gap-1">
            <MapPin className="w-3 h-3 shrink-0" /> {data.location}
          </span>
        </div>
      </div>

      {/* 2-Column Body Layout */}
      <div className={`grid grid-cols-1 md:grid-cols-12 ${isCardPreview ? "p-3 gap-3 text-[10px]" : "p-6 gap-6"}`}>
        {/* Left Column: Sidebar (4 cols) */}
        <div className="md:col-span-4 space-y-5 border-b md:border-b-0 md:border-r border-slate-100 pb-5 md:pb-0 md:pr-4">
          {/* Kỹ năng chuyên môn */}
          <div>
            <h3
              className="text-xs font-black uppercase tracking-wider pb-1.5 mb-2.5 border-b-2 flex items-center gap-1.5"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              <Layers className="w-4 h-4" /> Kỹ năng chuyên môn
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {data.skills?.map((skill, i) => (
                <span
                  key={i}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold rounded-md transition"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {/* Học vấn */}
          <div>
            <h3
              className="text-xs font-black uppercase tracking-wider pb-1.5 mb-2.5 border-b-2 flex items-center gap-1.5"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              <GraduationCap className="w-4 h-4" /> Học vấn
            </h3>
            <div className="space-y-2.5">
              {data.education?.map((edu, i) => (
                <div key={i} className="text-xs">
                  <p className="font-bold text-slate-900">{edu.degree}</p>
                  <p className="text-slate-600 text-[11px]">{edu.institution}</p>
                  <p className="text-slate-400 text-[10px] mt-0.5">Niên khóa: {edu.year}</p>
                  {edu.gpa && <p className="text-[10px] font-semibold text-emerald-700">GPA: {edu.gpa}</p>}
                </div>
              ))}
            </div>
          </div>

          {/* Chứng chỉ */}
          {data.certifications && data.certifications.length > 0 && (
            <div>
              <h3
                className="text-xs font-black uppercase tracking-wider pb-1.5 mb-2.5 border-b-2 flex items-center gap-1.5"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                <Award className="w-4 h-4" /> Chứng chỉ quốc tế
              </h3>
              <ul className="space-y-1 text-xs text-slate-700">
                {data.certifications.map((cert, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Ngoại ngữ */}
          {data.languages && data.languages.length > 0 && (
            <div>
              <h3
                className="text-xs font-black uppercase tracking-wider pb-1.5 mb-2.5 border-b-2 flex items-center gap-1.5"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                <Globe className="w-4 h-4" /> Ngoại ngữ
              </h3>
              <div className="space-y-1 text-xs text-slate-700">
                {data.languages.map((lang, i) => (
                  <p key={i} className="text-[11px] font-medium">
                    • {lang}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Main Content (8 cols) */}
        <div className="md:col-span-8 space-y-5">
          {/* Tóm tắt mục tiêu */}
          <div>
            <h3
              className="text-xs font-black uppercase tracking-wider pb-1.5 mb-2 border-b-2 flex items-center gap-1.5"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              <Star className="w-4 h-4" /> Mục tiêu & Tóm tắt nghề nghiệp
            </h3>
            <p className="text-xs text-slate-700 leading-relaxed text-justify">{data.summary}</p>
          </div>

          {/* Kinh nghiệm làm việc */}
          <div>
            <h3
              className="text-xs font-black uppercase tracking-wider pb-1.5 mb-3 border-b-2 flex items-center gap-1.5"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              <Briefcase className="w-4 h-4" /> Kinh nghiệm làm việc
            </h3>
            <div className="space-y-4">
              {data.experience?.map((exp, i) => (
                <div key={i} className="relative pl-3.5 border-l-2 border-slate-200">
                  <div
                    className="absolute -left-1.5 top-1 w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900">{exp.role}</h4>
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      {exp.duration}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 mb-1.5">{exp.company}</p>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {exp.description?.map((desc, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                        <span className="text-slate-400">•</span>
                        <span>{desc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Dự án nổi bật */}
          {data.projects && data.projects.length > 0 && (
            <div>
              <h3
                className="text-xs font-black uppercase tracking-wider pb-1.5 mb-2.5 border-b-2 flex items-center gap-1.5"
                style={{ borderColor: accentColor, color: accentColor }}
              >
                <FolderGit2 className="w-4 h-4" /> Dự án tiêu biểu
              </h3>
              <div className="space-y-2.5">
                {data.projects.map((proj, i) => (
                  <div key={i} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{proj.name}</span>
                      {proj.role && <span className="text-[10px] text-slate-500 font-medium">{proj.role}</span>}
                    </div>
                    {proj.technologies && (
                      <p className="text-[10px] font-semibold mt-0.5" style={{ color: accentColor }}>
                        Công nghệ: {proj.technologies}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-600 mt-1">{proj.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 2. MẪU EXECUTIVE ELEGANCE (Doanh Nghiệp & Lãnh Đạo)
// -------------------------------------------------------------
function ExecutiveTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-800 font-serif"
          : "w-full bg-white text-slate-800 shadow-lg rounded-xl overflow-hidden font-serif border border-slate-200 print:shadow-none print:border-none print:rounded-none p-8"
      }
    >
      {/* Classic Centered Header */}
      <div className={`text-center ${isCardPreview ? "pb-3" : "pb-5"} border-b-2`} style={{ borderColor: accentColor }}>
        <h2 className={`${isCardPreview ? "text-lg" : "text-3xl"} font-black tracking-tight text-slate-950 uppercase`}>
          {data.fullName}
        </h2>
        <p
          className={`${isCardPreview ? "text-[11px]" : "text-sm"} font-semibold tracking-wide uppercase mt-0.5`}
          style={{ color: accentColor }}
        >
          {data.title}
        </p>
        <div
          className={`flex flex-wrap items-center justify-center gap-2 ${
            isCardPreview ? "text-[9.5px]" : "text-xs"
          } text-slate-600 mt-1 font-sans`}
        >
          <span>{data.email}</span>
          <span>•</span>
          <span>{data.phone}</span>
          <span>•</span>
          <span>{data.location}</span>
        </div>
      </div>

      {/* Body Content */}
      <div className="space-y-5 mt-5 font-sans">
        {/* Tóm tắt năng lực */}
        <div>
          <h2
            className="text-xs font-black uppercase tracking-wider pb-1 mb-2 border-b"
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Tóm tắt năng lực & Mục tiêu nghề nghiệp
          </h2>
          <p className="text-xs text-slate-700 leading-relaxed text-justify">{data.summary}</p>
        </div>

        {/* Kinh nghiệm làm việc */}
        <div>
          <h2
            className="text-xs font-black uppercase tracking-wider pb-1 mb-3 border-b"
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Quá trình công tác & Kinh nghiệm chuyên môn
          </h2>
          <div className="space-y-3.5">
            {data.experience?.map((exp, i) => (
              <div key={i}>
                <div className="flex items-baseline justify-between flex-wrap">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900">{exp.role}</h3>
                  <span className="text-xs text-slate-500 italic">{exp.duration}</span>
                </div>
                <p className="text-xs font-semibold text-slate-600 mb-1">{exp.company}</p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                  {exp.description?.map((desc, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {desc}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Học vấn & Kỹ năng (Grid 2 cột) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
          <div>
            <h2
              className="text-xs font-black uppercase tracking-wider pb-1 mb-2.5 border-b"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Học vấn & Đào tạo
            </h2>
            <div className="space-y-2">
              {data.education?.map((edu, i) => (
                <div key={i} className="text-xs">
                  <p className="font-bold text-slate-900">{edu.degree}</p>
                  <p className="text-slate-600 text-[11px]">{edu.institution} ({edu.year})</p>
                  {edu.gpa && <p className="text-[10px] text-slate-500 font-semibold">Xếp loại: {edu.gpa}</p>}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2
              className="text-xs font-black uppercase tracking-wider pb-1 mb-2.5 border-b"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Năng lực & Kỹ năng cốt lõi
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {data.skills?.map((skill, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded text-[11px] font-medium border border-slate-200 bg-slate-50 text-slate-700"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 3. MẪU CREATIVE MINIMALIST (Sáng Tạo & Thiết Kế)
// -------------------------------------------------------------
function CreativeTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-800 font-sans"
          : "w-full bg-[#FAFAF9] text-slate-800 shadow-lg rounded-xl overflow-hidden font-sans border border-slate-200 print:shadow-none print:border-none print:rounded-none"
      }
    >
      {/* Bold Top Creative Bar */}
      <div className={`${isCardPreview ? "h-1.5" : "h-3"} w-full rounded-full`} style={{ backgroundColor: accentColor }} />

      <div className={isCardPreview ? "p-3" : "p-7"}>
        {/* Creative Flex Header */}
        <div
          className={`flex flex-col sm:flex-row items-start justify-between gap-3 ${
            isCardPreview ? "pb-3" : "pb-6"
          } border-b border-slate-200`}
        >
          <div className="flex items-center gap-3">
            {data.avatar && (
              <img
                src={data.avatar}
                alt={data.fullName}
                crossOrigin="anonymous"
                className={`${
                  isCardPreview ? "w-12 h-12 rounded-xl" : "w-18 h-18 rounded-2xl"
                } object-cover border-2 shadow-xs shrink-0`}
                style={{ borderColor: accentColor }}
              />
            )}
            <div>
              <span
                className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full text-white inline-block mb-0.5"
                style={{ backgroundColor: accentColor }}
              >
                Portfolio CV
              </span>
              <h2 className={`${isCardPreview ? "text-base" : "text-3xl"} font-black tracking-tight text-slate-900`}>
                {data.fullName}
              </h2>
              <p className={`${isCardPreview ? "text-[11px]" : "text-sm"} font-bold text-slate-600 mt-0.5`}>
                {data.title}
              </p>
            </div>
          </div>

          <div className="text-xs space-y-1 text-slate-500 font-medium">
            <p className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" /> {data.email}
            </p>
            <p className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400" /> {data.phone}
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" /> {data.location}
            </p>
          </div>
        </div>

        {/* Content Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
          {/* Left 1 Col: Highlights */}
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2">Giới thiệu</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{data.summary}</p>
            </div>

            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2">Kỹ năng</h3>
              <div className="flex flex-wrap gap-1.5">
                {data.skills?.map((s, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    style={{ backgroundColor: `${accentColor}18`, color: accentColor }}
                  >
                    #{s}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2">Học vấn</h3>
              {data.education?.map((e, i) => (
                <div key={i} className="text-xs mb-2">
                  <p className="font-bold text-slate-900">{e.degree}</p>
                  <p className="text-slate-500 text-[11px]">{e.institution} ({e.year})</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right 2 Cols: Experience & Projects */}
          <div className="md:col-span-2 space-y-5">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-3 flex items-center gap-1.5">
                <Briefcase className="w-4 h-4" style={{ color: accentColor }} /> Kinh nghiệm công tác
              </h3>
              <div className="space-y-4">
                {data.experience?.map((exp, i) => (
                  <div key={i} className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{exp.role}</span>
                      <span className="text-[10px] font-semibold text-slate-400">{exp.duration}</span>
                    </div>
                    <p className="text-xs font-semibold mt-0.5" style={{ color: accentColor }}>
                      {exp.company}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600 list-disc pl-3.5">
                      {exp.description?.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Dự án sáng tạo */}
            {data.projects && data.projects.length > 0 && (
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2.5 flex items-center gap-1.5">
                  <FolderGit2 className="w-4 h-4" style={{ color: accentColor }} /> Dự án nổi bật
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {data.projects.map((p, i) => (
                    <div key={i} className="p-3 bg-white rounded-xl border border-slate-200/80">
                      <p className="font-bold text-xs text-slate-900">{p.name}</p>
                      {p.technologies && <p className="text-[10px] text-slate-500 mt-0.5">{p.technologies}</p>}
                      <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 4. MẪU HARVARD STANDARD (Chuẩn ATS Quốc Tế - 1 Cột Tinh Giản)
// -------------------------------------------------------------
function HarvardATSTemplate({
  data,
  accentColor = "#0F172A",
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor?: string;
  isCardPreview?: boolean;
}) {
  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-900 font-sans"
          : "w-full bg-white text-slate-900 p-8 sm:p-10 font-sans shadow-xl rounded-md border border-slate-200/90 print:shadow-none print:border-none print:p-0"
      }
    >
      {/* Header */}
      <div
        className={`w-full text-center ${isCardPreview ? "pb-2 mb-2" : "pb-4 mb-4"} border-b-2`}
        style={{ borderColor: accentColor }}
      >
        <h2 className={`${isCardPreview ? "text-base font-bold" : "text-3xl font-extrabold"} tracking-tight uppercase text-slate-950`}>
          {data.fullName}
        </h2>
        <p className={`${isCardPreview ? "text-[9px]" : "text-xs sm:text-[13px]"} mt-1 text-slate-600 font-medium`}>
          {[data.location, data.phone, data.email, data.website].filter(Boolean).join("  |  ")}
        </p>
        {data.title && (
          <p
            className={`${isCardPreview ? "text-[9.5px]" : "text-xs sm:text-sm"} uppercase tracking-wider font-bold mt-1`}
            style={{ color: accentColor }}
          >
            {data.title}
          </p>
        )}
      </div>

      <div className={`w-full ${isCardPreview ? "space-y-3" : "space-y-5"}`}>
        {/* Tóm tắt */}
        {data.summary && (
          <div className="w-full">
            <h2
              className={`font-black uppercase tracking-wider pb-0.5 mb-1.5 border-b-2 ${
                isCardPreview ? "text-[10px]" : "text-xs sm:text-[14px]"
              }`}
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Mục tiêu nghề nghiệp (Professional Summary)
            </h2>
            <p className={`${isCardPreview ? "text-[9px]" : "text-xs sm:text-[13px]"} text-justify leading-relaxed text-slate-700`}>
              {data.summary}
            </p>
          </div>
        )}

        {/* Học vấn */}
        {data.education && data.education.length > 0 && (
          <div className="w-full">
            <h2
              className={`font-black uppercase tracking-wider pb-0.5 mb-1.5 border-b-2 ${
                isCardPreview ? "text-[10px]" : "text-xs sm:text-[14px]"
              }`}
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Học vấn (Education)
            </h2>
            <div className="space-y-2">
              {data.education.map((e, i) => (
                <div key={i} className="w-full">
                  <div className={`flex justify-between items-baseline font-bold ${isCardPreview ? "text-[9.5px]" : "text-xs sm:text-[14px]"} text-slate-900`}>
                    <span>{e.institution}</span>
                    <span className="text-slate-600 font-semibold text-xs">{e.year}</span>
                  </div>
                  <div className={`flex justify-between items-baseline ${isCardPreview ? "text-[8.5px]" : "text-xs sm:text-[13px]"} text-slate-700`}>
                    <span>{e.degree}</span>
                    {e.gpa && <span className="font-semibold text-slate-600">GPA: {e.gpa}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Kinh nghiệm */}
        {data.experience && data.experience.length > 0 && (
          <div className="w-full">
            <h2
              className={`font-black uppercase tracking-wider pb-0.5 mb-1.5 border-b-2 ${
                isCardPreview ? "text-[10px]" : "text-xs sm:text-[14px]"
              }`}
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Kinh nghiệm làm việc (Professional Experience)
            </h2>
            <div className="space-y-3">
              {data.experience.map((exp, i) => (
                <div key={i} className="w-full">
                  <div className={`flex justify-between items-baseline font-bold ${isCardPreview ? "text-[9.5px]" : "text-xs sm:text-[14px]"} text-slate-900`}>
                    <span>{exp.company}</span>
                    <span className="text-slate-600 font-semibold text-xs">{exp.duration}</span>
                  </div>
                  <p className={`font-bold mb-1 ${isCardPreview ? "text-[9px]" : "text-xs sm:text-[13px]"}`} style={{ color: accentColor }}>
                    {exp.role}
                  </p>
                  {Array.isArray(exp.description) ? (
                    <ul className={`list-disc pl-4 space-y-0.5 text-slate-700 leading-relaxed ${isCardPreview ? "text-[8.5px]" : "text-xs sm:text-[13px]"}`}>
                      {exp.description.map((desc, idx) => (
                        <li key={idx}>{desc}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className={`text-slate-700 leading-relaxed ${isCardPreview ? "text-[8.5px]" : "text-xs sm:text-[13px]"}`}>{exp.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Kỹ năng */}
        {data.skills && data.skills.length > 0 && (
          <div className="w-full">
            <h2
              className={`font-black uppercase tracking-wider pb-0.5 mb-1.5 border-b-2 ${
                isCardPreview ? "text-[10px]" : "text-xs sm:text-[14px]"
              }`}
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Kỹ năng & Chuyên môn (Skills)
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {data.skills.map((skill, i) => (
                <span
                  key={i}
                  className={`font-semibold rounded border ${
                    isCardPreview
                      ? "px-1.5 py-0.5 text-[8.5px] bg-slate-100 border-slate-200"
                      : "px-2.5 py-1 text-xs bg-slate-50 border-slate-200 text-slate-800"
                  }`}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Dự án */}
        {data.projects && data.projects.length > 0 && (
          <div className="w-full">
            <h2
              className={`font-black uppercase tracking-wider pb-0.5 mb-1.5 border-b-2 ${
                isCardPreview ? "text-[10px]" : "text-xs sm:text-[14px]"
              }`}
              style={{ borderColor: accentColor, color: accentColor }}
            >
              Dự án tiêu biểu (Key Projects)
            </h2>
            <div className="space-y-2">
              {data.projects.map((proj, i) => (
                <div key={i} className={`p-2.5 rounded bg-slate-50/60 border border-slate-200/70 ${isCardPreview ? "text-[8.5px]" : "text-xs sm:text-[13px]"}`}>
                  <div className="flex justify-between items-baseline font-bold text-slate-900">
                    <span>{proj.name}</span>
                    {proj.role && <span className="text-xs font-semibold" style={{ color: accentColor }}>{proj.role}</span>}
                  </div>
                  {proj.tech && <p className="text-[11px] text-slate-500 font-medium">Công nghệ: {proj.tech}</p>}
                  <p className="text-slate-700 leading-relaxed mt-0.5">{proj.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Chứng chỉ & Ngoại ngữ */}
        {((data.certifications && data.certifications.length > 0) || (data.languages && data.languages.length > 0)) && (
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {data.certifications && data.certifications.length > 0 && (
              <div>
                <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b ${isCardPreview ? "text-[9px]" : "text-xs font-bold"}`} style={{ borderColor: accentColor, color: accentColor }}>
                  Chứng chỉ (Certifications)
                </h3>
                <p className={`${isCardPreview ? "text-[8.5px]" : "text-xs text-slate-700"}`}>{data.certifications.join(" • ")}</p>
              </div>
            )}
            {data.languages && data.languages.length > 0 && (
              <div>
                <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b ${isCardPreview ? "text-[9px]" : "text-xs font-bold"}`} style={{ borderColor: accentColor, color: accentColor }}>
                  Ngoại ngữ (Languages)
                </h3>
                <p className={`${isCardPreview ? "text-[8.5px]" : "text-xs text-slate-700"}`}>{data.languages.join(" • ")}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 5. MẪU CV ĐƠN GIẢN CHUẨN 2026 (Lê Quang Dũng - Business Executive)
// -------------------------------------------------------------
function SimpleDungTemplate({
  data,
  accentColor = "#18181b",
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor?: string;
  isCardPreview?: boolean;
}) {
  const avatarUrl =
    data.avatar ||
    "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80";

  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-800 font-sans"
          : "w-full bg-white text-slate-800 shadow-xl rounded-md overflow-hidden font-sans border border-slate-200/90 p-8 sm:p-10 md:p-12 print:shadow-none print:border-none print:p-0"
      }
    >
      {/* Top Header: Photo on left, Name & Table Info on right */}
      <div
        className={`w-full flex items-start ${isCardPreview ? "gap-3 pb-3 mb-3" : "gap-6 pb-6 mb-6"} border-b-2`}
        style={{ borderColor: accentColor }}
      >
        <img
          src={avatarUrl}
          alt={data.fullName || "Nguyễn Hoàng Nam"}
          crossOrigin="anonymous"
          className={`${
            isCardPreview ? "w-16 h-20" : "w-28 h-36"
          } object-cover rounded-xl border-2 shadow-md shrink-0`}
          style={{ borderColor: accentColor }}
        />
        <div className="flex-1 min-w-0">
          <h2
            className={`${
              isCardPreview ? "text-base font-black" : "text-3xl sm:text-4xl font-black"
            } text-slate-900 tracking-tight leading-tight`}
          >
            {data.fullName || "Nguyễn Hoàng Nam"}
          </h2>
          <p
            className={`${
              isCardPreview ? "text-[11px] font-bold mt-0.5 mb-2" : "text-sm sm:text-base font-bold mt-1 mb-3"
            } uppercase tracking-wider`}
            style={{ color: accentColor }}
          >
            {data.title || "Business Development Executive"}
          </p>
          <div
            className={`w-full grid grid-cols-1 sm:grid-cols-2 ${
              isCardPreview ? "gap-x-2 gap-y-0.5 text-[9.5px]" : "gap-x-4 gap-y-2 text-xs sm:text-[13px]"
            } text-slate-700`}
          >
            {data.phone && (
              <div className="flex items-center gap-2">
                <Phone className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: accentColor }} />
                <span>{data.phone}</span>
              </div>
            )}
            {data.email && (
              <div className="flex items-center gap-2">
                <Mail className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: accentColor }} />
                <span className="truncate">{data.email}</span>
              </div>
            )}
            {data.location && (
              <div className="flex items-center gap-2">
                <MapPin className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: accentColor }} />
                <span>{data.location}</span>
              </div>
            )}
            {data.website && (
              <div className="flex items-center gap-2">
                <Globe className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: accentColor }} />
                <span className="truncate">{data.website}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sections */}
      <div className={`w-full ${isCardPreview ? "space-y-3" : "space-y-6"}`}>
        {/* Mục tiêu nghề nghiệp */}
        {data.summary && (
          <div className="w-full">
            <h2
              className={`${
                isCardPreview ? "text-[10.5px]" : "text-[15px]"
              } font-extrabold uppercase tracking-wider pb-1 mb-2 border-l-4 pl-3`}
              style={{ borderLeftColor: accentColor, color: accentColor }}
            >
              Mục tiêu nghề nghiệp
            </h2>
            <p
              className={`${
                isCardPreview ? "text-[9.5px]" : "text-[13px] sm:text-sm"
              } text-slate-700 leading-relaxed text-justify`}
            >
              {data.summary}
            </p>
          </div>
        )}

        {/* Kinh nghiệm làm việc */}
        {data.experience && data.experience.length > 0 && (
          <div className="w-full">
            <h2
              className={`${
                isCardPreview ? "text-[10.5px]" : "text-[15px]"
              } font-extrabold uppercase tracking-wider pb-1 mb-3 border-l-4 pl-3`}
              style={{ borderLeftColor: accentColor, color: accentColor }}
            >
              Kinh nghiệm làm việc
            </h2>
            <div className="space-y-4">
              {data.experience.map((exp, i) => (
                <div key={i} className={`w-full ${isCardPreview ? "text-[9.5px]" : "text-[13px]"}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>
                      {exp.company}
                    </p>
                    <span className="text-slate-500 font-semibold text-xs shrink-0">
                      {exp.duration}
                    </span>
                  </div>
                  <p className="font-bold mb-1" style={{ color: accentColor }}>
                    {exp.role}
                  </p>
                  {Array.isArray(exp.description) ? (
                    <ul className="space-y-1 text-slate-700">
                      {exp.description.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0" style={{ backgroundColor: accentColor }} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-700 leading-relaxed">{exp.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Học vấn */}
        {data.education && data.education.length > 0 && (
          <div className="w-full">
            <h2
              className={`${
                isCardPreview ? "text-[10.5px]" : "text-[15px]"
              } font-extrabold uppercase tracking-wider pb-1 mb-3 border-l-4 pl-3`}
              style={{ borderLeftColor: accentColor, color: accentColor }}
            >
              Học vấn
            </h2>
            <div className="space-y-3">
              {data.education.map((edu, i) => (
                <div key={i} className={`w-full ${isCardPreview ? "text-[9.5px]" : "text-[13px]"}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>
                      {edu.institution}
                    </p>
                    <span className="text-slate-500 font-semibold text-xs shrink-0">
                      {edu.year}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-0.5">{edu.degree}</p>
                  {edu.gpa && (
                    <span className="inline-block mt-1 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[11px]">
                      GPA: {edu.gpa}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Kỹ năng chuyên môn */}
        {data.skills && data.skills.length > 0 && (
          <div className="w-full">
            <h2
              className={`${
                isCardPreview ? "text-[10.5px]" : "text-[15px]"
              } font-extrabold uppercase tracking-wider pb-1 mb-2.5 border-l-4 pl-3`}
              style={{ borderLeftColor: accentColor, color: accentColor }}
            >
              Kỹ năng chuyên môn
            </h2>
            <div className="flex flex-wrap gap-2">
              {data.skills.map((skill, i) => (
                <span
                  key={i}
                  className={`font-semibold rounded-lg border ${
                    isCardPreview
                      ? "px-2 py-0.5 text-[9px] bg-slate-100 border-slate-200"
                      : "px-3 py-1 text-xs sm:text-[13px] bg-slate-50 border-slate-200"
                  } text-slate-800`}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Dự án */}
        {data.projects && data.projects.length > 0 && (
          <div className="w-full">
            <h2
              className={`${
                isCardPreview ? "text-[10.5px]" : "text-[15px]"
              } font-extrabold uppercase tracking-wider pb-1 mb-3 border-l-4 pl-3`}
              style={{ borderLeftColor: accentColor, color: accentColor }}
            >
              Dự án tiêu biểu
            </h2>
            <div className="space-y-3">
              {data.projects.map((proj, i) => (
                <div key={i} className={`p-3 rounded-lg bg-slate-50/70 border border-slate-200/80 ${isCardPreview ? "text-[9.5px]" : "text-[13px]"}`}>
                  <p className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>{proj.name}</p>
                  {proj.tech && <p className="text-xs text-slate-500 font-medium">Công nghệ: {proj.tech}</p>}
                  <p className="text-slate-700 leading-relaxed mt-1">{proj.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Chứng chỉ & Ngoại ngữ */}
        {((data.certifications && data.certifications.length > 0) || (data.languages && data.languages.length > 0)) && (
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {data.certifications && data.certifications.length > 0 && (
              <div>
                <h3 className={`font-black uppercase tracking-wider pb-1 mb-2 border-b-2 flex items-center gap-1.5 ${isCardPreview ? "text-[10px]" : "text-xs sm:text-[13px]"}`} style={{ borderColor: accentColor, color: accentColor }}>
                  <Award className="w-4 h-4 shrink-0" /> Chứng chỉ
                </h3>
                <div className="space-y-1">
                  {data.certifications.map((c, i) => (
                    <div key={i} className={`flex items-center gap-2 ${isCardPreview ? "text-[9px]" : "text-[12.5px]"} text-slate-700`}>
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
                      <span className="font-semibold">{c}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {data.languages && data.languages.length > 0 && (
              <div>
                <h3 className={`font-black uppercase tracking-wider pb-1 mb-2 border-b-2 flex items-center gap-1.5 ${isCardPreview ? "text-[10px]" : "text-xs sm:text-[13px]"}`} style={{ borderColor: accentColor, color: accentColor }}>
                  <Globe className="w-4 h-4 shrink-0" /> Ngoại ngữ
                </h3>
                <div className="space-y-1">
                  {data.languages.map((l, i) => (
                    <div key={i} className={`flex items-center gap-2 ${isCardPreview ? "text-[9px]" : "text-[12.5px]"} text-slate-700`}>
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
                      <span className="font-semibold">{l}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 6. MẪU CV ĐƠN GIẢN TINH TẾ (Nguyễn Minh Trang - Audit Intern)
// -------------------------------------------------------------
function SimpleTrangTemplate({
  data,
  accentColor = "#1e3a8a",
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor?: string;
  isCardPreview?: boolean;
}) {
  const avatarUrl =
    data.avatar ||
    "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=300&auto=format&fit=crop&q=80";

  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-800 font-sans"
          : "w-full bg-white text-slate-800 shadow-xl rounded-md overflow-hidden font-sans border border-slate-200/90 p-8 sm:p-10 md:p-12 print:shadow-none print:border-none print:p-0"
      }
    >
      {/* Centered Top Header */}
      <div
        className={`w-full flex flex-col items-center text-center ${isCardPreview ? "pb-2.5 mb-2.5" : "pb-6 mb-6"} border-b-2`}
        style={{ borderColor: accentColor }}
      >
        <div className="relative mb-2">
          <img
            src={avatarUrl}
            alt={data.fullName || "Nguyễn Minh Trang"}
            crossOrigin="anonymous"
            className={`${
              isCardPreview ? "w-16 h-16 border-2" : "w-28 h-28 border-4"
            } rounded-full object-cover shadow-md shrink-0`}
            style={{ borderColor: accentColor }}
          />
        </div>
        <h2
          className={`${
            isCardPreview ? "text-base font-black" : "text-3xl sm:text-4xl font-black"
          } text-slate-900 tracking-tight uppercase`}
        >
          {data.fullName || "Nguyễn Minh Trang"}
        </h2>
        <p
          className={`${
            isCardPreview ? "text-[11px] font-bold" : "text-sm sm:text-base font-bold"
          } uppercase tracking-widest mt-1`}
          style={{ color: accentColor }}
        >
          {data.title || "Audit Intern"}
        </p>

        {/* Contact Badges */}
        <div
          className={`w-full flex flex-wrap items-center justify-center gap-2 ${
            isCardPreview ? "text-[9px] mt-1.5" : "text-xs sm:text-[13px] mt-3"
          } text-slate-600`}
        >
          {data.phone && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/70 rounded-full font-medium">
              <Phone className={isCardPreview ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} style={{ color: accentColor }} />
              {data.phone}
            </span>
          )}
          {data.email && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/70 rounded-full font-medium">
              <Mail className={isCardPreview ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} style={{ color: accentColor }} />
              {data.email}
            </span>
          )}
          {data.location && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/70 rounded-full font-medium">
              <MapPin className={isCardPreview ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} style={{ color: accentColor }} />
              {data.location}
            </span>
          )}
          {data.website && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/70 rounded-full font-medium">
              <Globe className={isCardPreview ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} style={{ color: accentColor }} />
              {data.website}
            </span>
          )}
        </div>
      </div>

      {/* Sections Body */}
      <div className={`w-full ${isCardPreview ? "space-y-3" : "space-y-6"}`}>
        {/* Mục tiêu nghề nghiệp */}
        {data.summary && (
          <div className="w-full">
            <div className="flex items-center gap-3 mb-2.5">
              <div className="h-0.5 flex-1 bg-slate-200" />
              <h2
                className={`${
                  isCardPreview ? "text-[10.5px]" : "text-sm sm:text-[15px]"
                } font-black uppercase tracking-wider px-3 py-1 rounded-md`}
                style={{ color: accentColor, backgroundColor: `${accentColor}15` }}
              >
                Mục tiêu nghề nghiệp
              </h2>
              <div className="h-0.5 flex-1 bg-slate-200" />
            </div>
            <div
              className={`p-3.5 sm:p-4 rounded-xl bg-slate-50 border-l-4 ${
                isCardPreview ? "text-[9.5px]" : "text-[13px] sm:text-sm"
              } text-slate-700 leading-relaxed text-justify`}
              style={{ borderLeftColor: accentColor }}
            >
              {data.summary}
            </div>
          </div>
        )}

        {/* Học vấn */}
        {data.education && data.education.length > 0 && (
          <div className="w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-0.5 flex-1 bg-slate-200" />
              <h2
                className={`${
                  isCardPreview ? "text-[10.5px]" : "text-sm sm:text-[15px]"
                } font-black uppercase tracking-wider px-3 py-1 rounded-md`}
                style={{ color: accentColor, backgroundColor: `${accentColor}15` }}
              >
                Học vấn & Bằng cấp
              </h2>
              <div className="h-0.5 flex-1 bg-slate-200" />
            </div>
            <div className="space-y-3">
              {data.education.map((edu, i) => (
                <div
                  key={i}
                  className={`grid grid-cols-12 gap-3 items-baseline ${
                    isCardPreview ? "text-[9.5px]" : "text-[13px]"
                  }`}
                >
                  <div className="col-span-3">
                    <span
                      className={`inline-block font-bold text-slate-600 bg-slate-100 ${
                        isCardPreview ? "px-1.5 py-0.5 text-[8.5px]" : "px-2.5 py-1 text-xs"
                      } rounded-md`}
                    >
                      {edu.year}
                    </span>
                  </div>
                  <div className="col-span-9">
                    <p className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>
                      {edu.institution}
                    </p>
                    <p className="font-semibold text-slate-700 mt-0.5">{edu.degree}</p>
                    {edu.gpa && (
                      <span className="inline-block mt-1 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[11px]">
                        GPA: {edu.gpa}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Kinh nghiệm làm việc */}
        {data.experience && data.experience.length > 0 && (
          <div className="w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-0.5 flex-1 bg-slate-200" />
              <h2
                className={`${
                  isCardPreview ? "text-[10.5px]" : "text-sm sm:text-[15px]"
                } font-black uppercase tracking-wider px-3 py-1 rounded-md`}
                style={{ color: accentColor, backgroundColor: `${accentColor}15` }}
              >
                Kinh nghiệm làm việc & Thực tập
              </h2>
              <div className="h-0.5 flex-1 bg-slate-200" />
            </div>
            <div className="space-y-4">
              {data.experience.map((exp, i) => (
                <div
                  key={i}
                  className={`grid grid-cols-12 gap-3 ${
                    isCardPreview ? "text-[9.5px]" : "text-[13px]"
                  }`}
                >
                  <div className="col-span-3">
                    <span
                      className={`inline-block font-bold text-slate-600 bg-slate-100 ${
                        isCardPreview ? "px-1.5 py-0.5 text-[8.5px]" : "px-2.5 py-1 text-xs"
                      } rounded-md`}
                    >
                      {exp.duration}
                    </span>
                  </div>
                  <div className="col-span-9">
                    <p className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>
                      {exp.company}
                    </p>
                    <p className="font-bold mb-1" style={{ color: accentColor }}>
                      {exp.role}
                    </p>
                    {Array.isArray(exp.description) ? (
                      <ul className="space-y-1 text-slate-700">
                        {exp.description.map((bullet, idx) => (
                          <li key={idx} className="flex items-start gap-2 leading-relaxed">
                            <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0" style={{ backgroundColor: accentColor }} />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-700 leading-relaxed">{exp.description}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Kỹ năng chuyên môn */}
        {data.skills && data.skills.length > 0 && (
          <div className="w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-0.5 flex-1 bg-slate-200" />
              <h2
                className={`${
                  isCardPreview ? "text-[10.5px]" : "text-sm sm:text-[15px]"
                } font-black uppercase tracking-wider px-3 py-1 rounded-md`}
                style={{ color: accentColor, backgroundColor: `${accentColor}15` }}
              >
                Kỹ năng chuyên môn
              </h2>
              <div className="h-0.5 flex-1 bg-slate-200" />
            </div>
            <div className="flex flex-wrap gap-2 justify-center">
              {data.skills.map((skill, i) => (
                <span
                  key={i}
                  className={`font-semibold rounded-lg border transition-all ${
                    isCardPreview
                      ? "px-2 py-0.5 text-[9px] bg-slate-100 border-slate-200"
                      : "px-3 py-1.5 text-xs sm:text-[13px] bg-slate-50/80 border-slate-200 shadow-2xs hover:border-slate-300"
                  } text-slate-800`}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Hoạt động & Dự án (Projects) */}
        {data.projects && data.projects.length > 0 && (
          <div className="w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-0.5 flex-1 bg-slate-200" />
              <h2
                className={`${
                  isCardPreview ? "text-[10.5px]" : "text-sm sm:text-[15px]"
                } font-black uppercase tracking-wider px-3 py-1 rounded-md`}
                style={{ color: accentColor, backgroundColor: `${accentColor}15` }}
              >
                Dự án & Hoạt động tiêu biểu
              </h2>
              <div className="h-0.5 flex-1 bg-slate-200" />
            </div>
            <div className="space-y-3">
              {data.projects.map((proj, i) => (
                <div
                  key={i}
                  className={`p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 ${
                    isCardPreview ? "text-[9.5px]" : "text-[13px]"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>
                      {proj.name}
                    </p>
                    {proj.role && (
                      <span className="font-bold text-xs" style={{ color: accentColor }}>
                        {proj.role}
                      </span>
                    )}
                  </div>
                  {proj.tech && (
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                      Công nghệ / Vai trò: {proj.tech}
                    </p>
                  )}
                  <p className="text-slate-700 leading-relaxed mt-1.5 text-justify">
                    {proj.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Chứng chỉ & Ngoại ngữ */}
        {((data.certifications && data.certifications.length > 0) || (data.languages && data.languages.length > 0)) && (
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {data.certifications && data.certifications.length > 0 && (
              <div>
                <h3
                  className={`font-black uppercase tracking-wider pb-1 mb-2 border-b-2 flex items-center gap-1.5 ${
                    isCardPreview ? "text-[10px]" : "text-xs sm:text-[13px]"
                  }`}
                  style={{ borderColor: accentColor, color: accentColor }}
                >
                  <Award className="w-4 h-4 shrink-0" /> Chứng chỉ
                </h3>
                <div className="space-y-1.5">
                  {data.certifications.map((c, i) => (
                    <div key={i} className={`flex items-center gap-2 ${isCardPreview ? "text-[9px]" : "text-[12.5px]"} text-slate-700`}>
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
                      <span className="font-semibold">{c}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {data.languages && data.languages.length > 0 && (
              <div>
                <h3
                  className={`font-black uppercase tracking-wider pb-1 mb-2 border-b-2 flex items-center gap-1.5 ${
                    isCardPreview ? "text-[10px]" : "text-xs sm:text-[13px]"
                  }`}
                  style={{ borderColor: accentColor, color: accentColor }}
                >
                  <Globe className="w-4 h-4 shrink-0" /> Ngoại ngữ
                </h3>
                <div className="space-y-1.5">
                  {data.languages.map((l, i) => (
                    <div key={i} className={`flex items-center gap-2 ${isCardPreview ? "text-[9px]" : "text-[12.5px]"} text-slate-700`}>
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
                      <span className="font-semibold">{l}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 7. MẪU CHUYÊN NGHIỆP QUẢN LÝ (Nguyễn Quỳnh Như - Quản lý F&B)
// -------------------------------------------------------------
function ProfessionalNhuTemplate({
  data,
  accentColor = "#e11d48",
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor?: string;
  isCardPreview?: boolean;
}) {
  const avatarUrl =
    data.avatar ||
    "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=300&auto=format&fit=crop&q=80";
  const barColor = accentColor || "#e11d48";

  return (
    <div
      className={
        isCardPreview
          ? "w-full text-slate-800 font-sans"
          : "w-full bg-white text-slate-800 shadow-xl rounded-md overflow-hidden font-sans border border-slate-200/90 p-8 sm:p-10 print:shadow-none print:border-none print:p-0"
      }
    >
      {/* 2-Column Header */}
      <div
        className={`w-full grid grid-cols-12 ${isCardPreview ? "gap-3 pb-3 mb-3" : "gap-6 pb-6 mb-6"} border-b-2`}
        style={{ borderColor: barColor }}
      >
        {/* Left Column: Photo & Contact */}
        <div className={`col-span-4 pr-3 border-r border-slate-200 ${isCardPreview ? "space-y-2" : "space-y-4"}`}>
          <img
            src={avatarUrl}
            alt={data.fullName || "Nguyễn Quỳnh Như"}
            crossOrigin="anonymous"
            className={`${
              isCardPreview ? "w-16 h-20" : "w-28 h-36"
            } object-cover rounded-xl border-2 shadow-md`}
            style={{ borderColor: barColor }}
          />
          <div>
            <h3
              className={`${
                isCardPreview ? "text-[9px]" : "text-xs font-black"
              } uppercase tracking-wider pb-1 mb-2 border-b-2`}
              style={{ borderColor: barColor, color: barColor }}
            >
              Thông tin liên hệ
            </h3>
            <div className={`space-y-1.5 ${isCardPreview ? "text-[9px]" : "text-xs sm:text-[13px]"} text-slate-700`}>
              {data.phone && (
                <div className="flex items-center gap-2">
                  <Phone className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: barColor }} />
                  <span>{data.phone}</span>
                </div>
              )}
              {data.email && (
                <div className="flex items-center gap-2">
                  <Mail className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: barColor }} />
                  <span className="truncate">{data.email}</span>
                </div>
              )}
              {data.location && (
                <div className="flex items-center gap-2">
                  <MapPin className={isCardPreview ? "w-3 h-3" : "w-4 h-4"} style={{ color: barColor }} />
                  <span>{data.location}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Name, Title & Summary */}
        <div className={`col-span-8 pl-3 flex flex-col justify-between ${isCardPreview ? "space-y-2" : "space-y-4"}`}>
          <div>
            <h2
              className={`${
                isCardPreview ? "text-base font-black" : "text-3xl sm:text-4xl font-black"
              } text-slate-900 tracking-tight leading-tight`}
            >
              {data.fullName || "Nguyễn Quỳnh Như"}
            </h2>
            <p
              className={`${
                isCardPreview ? "text-[10.5px] font-bold mt-0.5 mb-2" : "text-sm sm:text-base font-bold mt-1 mb-3"
              } uppercase tracking-wider`}
              style={{ color: barColor }}
            >
              {data.title || "Quản lý nhà hàng"}
            </p>
            {data.summary && (
              <p
                className={`${
                  isCardPreview ? "text-[9.5px]" : "text-[13px] sm:text-sm"
                } text-slate-700 leading-relaxed text-justify bg-slate-50 p-3 sm:p-4 rounded-xl border-l-4`}
                style={{ borderLeftColor: barColor }}
              >
                {data.summary}
              </p>
            )}
          </div>

          {/* Education & Certs highlights in Header Right */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {data.education && data.education.length > 0 && (
              <div>
                <h4 className={`font-black uppercase tracking-wider pb-0.5 mb-1 border-b ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor, color: barColor }}>
                  Học vấn
                </h4>
                <p className={`font-bold ${isCardPreview ? "text-[9.5px]" : "text-[13px]"} text-slate-900`}>{data.education[0].institution}</p>
                <p className={`${isCardPreview ? "text-[8.5px]" : "text-xs"} text-slate-600`}>{data.education[0].degree}</p>
              </div>
            )}
            {data.skills && data.skills.length > 0 && (
              <div>
                <h4 className={`font-black uppercase tracking-wider pb-0.5 mb-1 border-b ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor, color: barColor }}>
                  Kỹ năng cốt lõi
                </h4>
                <p className={`${isCardPreview ? "text-[8.5px]" : "text-xs font-semibold"} text-slate-700`}>{data.skills.slice(0, 3).join(" • ")}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Experience Section */}
      {data.experience && data.experience.length > 0 && (
        <div className={`w-full ${isCardPreview ? "mt-3" : "mt-5"}`}>
          <h3
            className={`${
              isCardPreview ? "text-[10px]" : "text-[15px]"
            } font-black uppercase tracking-wider pb-1 mb-3 border-b-2 flex items-center justify-between`}
            style={{ borderColor: barColor, color: barColor }}
          >
            <span>Kinh nghiệm làm việc & Quản lý</span>
          </h3>
          <div className={`w-full space-y-4 ${isCardPreview ? "text-[9.5px]" : "text-[13px]"}`}>
            {data.experience.map((exp, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between items-baseline gap-2">
                  <span className={`font-black text-slate-900 ${isCardPreview ? "text-[10.5px]" : "text-[14px]"}`}>{exp.company}</span>
                  <span className={`${isCardPreview ? "text-[9px]" : "text-xs"} text-slate-500 font-semibold`}>
                    {exp.duration}
                  </span>
                </div>
                <p className="font-bold" style={{ color: barColor }}>
                  {exp.role}
                </p>
                {Array.isArray(exp.description) ? (
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                    {exp.description.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700 leading-relaxed">{exp.description}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Skills & Certifications Bottom Bar */}
      {((data.skills && data.skills.length > 3) || (data.certifications && data.certifications.length > 0)) && (
        <div className={`w-full grid grid-cols-1 sm:grid-cols-2 gap-4 ${isCardPreview ? "mt-3" : "mt-6"} pt-4 border-t border-slate-200`}>
          {data.skills && data.skills.length > 3 && (
            <div>
              <h4 className={`font-black uppercase tracking-wider pb-1 mb-2 border-b-2 ${isCardPreview ? "text-[9px]" : "text-xs font-bold"}`} style={{ borderColor: barColor, color: barColor }}>
                Tất cả kỹ năng
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {data.skills.map((s, idx) => (
                  <span key={idx} className={`px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-medium ${isCardPreview ? "text-[8.5px]" : "text-xs"}`}>
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
          {data.certifications && data.certifications.length > 0 && (
            <div>
              <h4 className={`font-black uppercase tracking-wider pb-1 mb-2 border-b-2 ${isCardPreview ? "text-[9px]" : "text-xs font-bold"}`} style={{ borderColor: barColor, color: barColor }}>
                Chứng chỉ chuyên ngành
              </h4>
              <div className="space-y-1">
                {data.certifications.map((c, idx) => (
                  <div key={idx} className={`flex items-center gap-2 text-slate-700 ${isCardPreview ? "text-[8.5px]" : "text-xs"}`}>
                    <Award className="w-3.5 h-3.5 shrink-0" style={{ color: barColor }} />
                    <span className="font-semibold">{c}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// 8. MẪU NOVORÉSUMÉ COMPACT (Chuẩn Quốc Tế Châu Âu - 2 Cột Cân Đối)
// -------------------------------------------------------------
function NovoresumeCompactTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#18181b";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800`}>
      {/* Header with full width border */}
      <div className={`w-full border-b-2 pb-3 mb-3`} style={{ borderColor: barColor }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className={`font-extrabold uppercase tracking-tight text-slate-900 ${isCardPreview ? "text-base" : "text-2xl"}`}>
              {data.fullName}
            </h2>
            <p className={`font-semibold tracking-wide ${isCardPreview ? "text-[10px]" : "text-sm"}`} style={{ color: barColor }}>
              {data.title || "Chuyên gia / Kỹ sư"}
            </p>
          </div>
          {data.avatar && (
            <img
              src={data.avatar}
              alt={data.fullName}
              crossOrigin="anonymous"
              className={`rounded-lg object-cover border-2 shrink-0 ${isCardPreview ? "w-11 h-11" : "w-16 h-16"}`}
              style={{ borderColor: barColor }}
            />
          )}
        </div>
        {/* Contact strip */}
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-slate-600 ${isCardPreview ? "text-[8.5px]" : "text-[11px]"}`}>
          {data.email && <span className="flex items-center gap-1">✉ {data.email}</span>}
          {data.phone && <span className="flex items-center gap-1">☎ {data.phone}</span>}
          {data.location && <span className="flex items-center gap-1">📍 {data.location}</span>}
          {data.website && <span className="flex items-center gap-1">🔗 {data.website}</span>}
        </div>
      </div>

      {/* 2-Column Body (35% Left Sidebar / 65% Main) */}
      <div className="w-full grid grid-cols-12 gap-3 sm:gap-4">
        {/* Left Sidebar */}
        <div className="col-span-4 space-y-3 bg-slate-50/70 p-2 sm:p-2.5 rounded-lg border border-slate-100">
          {/* Skills */}
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-1 mb-1.5 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Kỹ năng chuyên môn
            </h3>
            <div className="space-y-1">
              {(data.skills || []).slice(0, 6).map((sk, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className={`font-medium truncate ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`}>{sk}</span>
                  <div className="flex gap-0.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((dot) => (
                      <span
                        key={dot}
                        className={`w-1.5 h-1.5 rounded-full ${dot <= 4 ? "bg-emerald-500" : "bg-slate-200"}`}
                        style={{ backgroundColor: dot <= 4 ? barColor : undefined }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Education */}
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-1 mb-1.5 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Học vấn
            </h3>
            {(data.education || []).slice(0, 1).map((edu, i) => (
              <div key={i} className={isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}>
                <p className="font-bold text-slate-900 leading-tight">{edu.institution}</p>
                <p className="text-slate-600">{edu.degree}</p>
                <p className="text-slate-400 font-medium">{edu.year}</p>
              </div>
            ))}
          </div>

          {/* Languages */}
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-1 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Ngoại ngữ
            </h3>
            <p className={`text-slate-700 ${isCardPreview ? "text-[8.5px]" : "text-[10px]"}`}>
              {(data.languages || ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (Thành thạo)"]).join(" • ")}
            </p>
          </div>
        </div>

        {/* Right Main Column */}
        <div className="col-span-8 space-y-3">
          {/* Summary */}
          {data.summary && (
            <div>
              <h3 className={`font-bold uppercase tracking-wider pb-1 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
                Tóm tắt chuyên môn
              </h3>
              <p className={`text-slate-700 leading-relaxed text-justify ${isCardPreview ? "text-[9px]" : "text-xs"}`}>
                {data.summary}
              </p>
            </div>
          )}

          {/* Work Experience */}
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-1 mb-2 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Kinh nghiệm làm việc
            </h3>
            <div className="space-y-2">
              {(data.experience || []).slice(0, 2).map((exp, i) => (
                <div key={i} className="relative pl-3 border-l-2 border-slate-200">
                  <div className="absolute -left-1 top-1 w-2 h-2 rounded-full" style={{ backgroundColor: barColor }} />
                  <div className="flex justify-between items-baseline">
                    <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`}>{exp.role}</span>
                    <span className={`text-slate-500 font-medium ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>{exp.duration}</span>
                  </div>
                  <p className={`font-semibold ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`} style={{ color: barColor }}>
                    {exp.company}
                  </p>
                  <ul className={`list-disc pl-3 text-slate-600 space-y-0.5 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
                    {(exp.description || []).slice(0, 2).map((d, idx) => (
                      <li key={idx}>{d}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 9. MẪU ZETY CASCADE (Sidebar Nền Màu Sang Trọng & Timeline Sắc Nét)
// -------------------------------------------------------------
function ZetyCascadeTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#1e3a8a";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800 grid grid-cols-12 min-h-full`}>
      {/* Left Sidebar with Dark Tint */}
      <div
        className="col-span-4 p-3 sm:p-4 text-white flex flex-col justify-between"
        style={{ backgroundColor: barColor }}
      >
        <div className="space-y-3">
          {data.avatar && (
            <div className="flex justify-center mb-1">
              <img
                src={data.avatar}
                alt={data.fullName}
                crossOrigin="anonymous"
                className={`rounded-full object-cover border-2 border-white/60 shadow-xs ${isCardPreview ? "w-12 h-12" : "w-20 h-20"}`}
              />
            </div>
          )}
          <div>
            <h4 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b border-white/30 text-white/90 ${isCardPreview ? "text-[8.5px]" : "text-[11px]"}`}>
              Thông tin liên hệ
            </h4>
            <div className={`space-y-1 text-white/85 ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
              {data.phone && <p>📱 {data.phone}</p>}
              {data.email && <p className="truncate">✉ {data.email}</p>}
              {data.location && <p>📍 {data.location}</p>}
            </div>
          </div>

          <div>
            <h4 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b border-white/30 text-white/90 ${isCardPreview ? "text-[8.5px]" : "text-[11px]"}`}>
              Kỹ năng
            </h4>
            <div className="space-y-1">
              {(data.skills || []).slice(0, 5).map((sk, i) => (
                <div key={i} className={isCardPreview ? "text-[8px]" : "text-[10px]"}>
                  <p className="truncate text-white/90">{sk}</p>
                  <div className="w-full bg-white/20 h-1 rounded-full mt-0.5">
                    <div className="bg-white h-1 rounded-full" style={{ width: `${80 + (i % 3) * 8}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={`pt-2 border-t border-white/20 text-white/70 ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>
          Zety Cascade Standard
        </div>
      </div>

      {/* Right Content */}
      <div className="col-span-8 p-3 sm:p-4 space-y-3">
        <div className="border-b pb-2">
          <h2 className={`font-black text-slate-900 uppercase tracking-tight ${isCardPreview ? "text-base" : "text-2xl"}`}>
            {data.fullName}
          </h2>
          <p className={`font-bold uppercase tracking-wider ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ color: barColor }}>
            {data.title || "Chuyên gia Quản lý & Phát triển"}
          </p>
        </div>

        {data.summary && (
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Hồ sơ năng lực
            </h3>
            <p className={`text-slate-600 leading-relaxed text-justify ${isCardPreview ? "text-[8.5px]" : "text-[11px]"}`}>
              {data.summary}
            </p>
          </div>
        )}

        <div>
          <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-2 border-b text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor }}>
            Kinh nghiệm công tác
          </h3>
          <div className="space-y-2">
            {(data.experience || []).slice(0, 2).map((exp, i) => (
              <div key={i} className="relative pl-3 border-l-2 border-slate-200">
                <div className="absolute -left-1 top-1 w-2 h-2 rounded-full" style={{ backgroundColor: barColor }} />
                <div className="flex justify-between items-baseline">
                  <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`}>{exp.role}</span>
                  <span className={`text-slate-400 font-semibold ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>{exp.duration}</span>
                </div>
                <p className={`font-semibold ${isCardPreview ? "text-[8.5px]" : "text-[10px]"}`} style={{ color: barColor }}>
                  {exp.company}
                </p>
                <ul className={`list-disc pl-3 text-slate-600 space-y-0.5 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
                  {(exp.description || []).slice(0, 2).map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 10. MẪU VIETNAMWORKS SENIOR (Chuẩn Navigos & VietnamWorks Cho Lãnh Đạo)
// -------------------------------------------------------------
function VietnamWorksSeniorTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#0f172a";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800`}>
      {/* Top Banner Header */}
      <div className="w-full p-3 sm:p-4 rounded-xl text-white mb-3" style={{ backgroundColor: barColor }}>
        <div className="flex justify-between items-center gap-3">
          <div>
            <span className="text-[8px] sm:text-[9.5px] uppercase font-bold tracking-widest text-emerald-400 bg-white/10 px-2 py-0.5 rounded-full inline-block mb-1">
              Senior Specialist Profile
            </span>
            <h2 className={`font-extrabold uppercase tracking-tight text-white ${isCardPreview ? "text-base" : "text-2xl"}`}>
              {data.fullName}
            </h2>
            <p className={`font-medium text-slate-200 ${isCardPreview ? "text-[9.5px]" : "text-sm"}`}>
              {data.title || "Giám đốc / Trưởng phòng Cao cấp"}
            </p>
          </div>
          {data.avatar && (
            <img
              src={data.avatar}
              alt={data.fullName}
              crossOrigin="anonymous"
              className={`rounded-lg object-cover border-2 border-white/50 shrink-0 ${isCardPreview ? "w-11 h-11" : "w-16 h-16"}`}
            />
          )}
        </div>
      </div>

      {/* Metric Highlights Banner */}
      <div className="grid grid-cols-3 gap-2 mb-3 bg-slate-50 p-2 rounded-lg border border-slate-200/70 text-center">
        <div>
          <p className={`font-extrabold text-slate-900 ${isCardPreview ? "text-[10px]" : "text-sm"}`} style={{ color: barColor }}>5+ Năm</p>
          <p className={`text-slate-500 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[10px]"}`}>Kinh nghiệm</p>
        </div>
        <div>
          <p className={`font-extrabold text-slate-900 ${isCardPreview ? "text-[10px]" : "text-sm"}`} style={{ color: barColor }}>120% KPI</p>
          <p className={`text-slate-500 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[10px]"}`}>Hiệu suất bình quân</p>
        </div>
        <div>
          <p className={`font-extrabold text-slate-900 ${isCardPreview ? "text-[10px]" : "text-sm"}`} style={{ color: barColor }}>30+ Dự án</p>
          <p className={`text-slate-500 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[10px]"}`}>Vận hành thành công</p>
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-3">
        <div>
          <h3 className={`font-bold uppercase tracking-wider pb-1 mb-1.5 border-b-2 text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
            Kinh nghiệm làm việc & Trách nhiệm chủ chốt
          </h3>
          <div className="space-y-2">
            {(data.experience || []).slice(0, 2).map((exp, i) => (
              <div key={i} className="border-b border-slate-100 pb-2">
                <div className="flex justify-between items-baseline">
                  <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`}>{exp.role}</span>
                  <span className={`text-slate-500 font-semibold ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>{exp.duration}</span>
                </div>
                <p className={`font-semibold text-slate-700 ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`}>{exp.company}</p>
                <ul className={`list-disc pl-3 text-slate-600 space-y-0.5 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
                  {(exp.description || []).slice(0, 2).map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 11. MẪU CAKERESUME PRODUCT (Dạng Thẻ Module Khối Hộp Hiện Đại)
// -------------------------------------------------------------
function CakeResumeProductTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#2563eb";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800 space-y-3`}>
      {/* Top Profile Card */}
      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
        {data.avatar && (
          <img
            src={data.avatar}
            alt={data.fullName}
            crossOrigin="anonymous"
            className={`rounded-full object-cover border-2 shrink-0 ${isCardPreview ? "w-11 h-11" : "w-16 h-16"}`}
            style={{ borderColor: barColor }}
          />
        )}
        <div className="flex-1 min-w-0">
          <h2 className={`font-black text-slate-900 truncate ${isCardPreview ? "text-sm" : "text-xl"}`}>{data.fullName}</h2>
          <p className={`font-semibold truncate ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ color: barColor }}>
            {data.title || "Product Manager / Tech Lead"}
          </p>
          <p className={`text-slate-500 truncate ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
            📍 {data.location} • ✉ {data.email}
          </p>
        </div>
      </div>

      {/* Tech Stacks Tags */}
      <div className="flex flex-wrap gap-1">
        {(data.skills || []).slice(0, 7).map((sk, i) => (
          <span
            key={i}
            className={`px-2 py-0.5 rounded-md font-medium border ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}
            style={{ backgroundColor: `${barColor}10`, borderColor: `${barColor}30`, color: barColor }}
          >
            {sk}
          </span>
        ))}
      </div>

      {/* Module 1: Featured Project / Experience */}
      <div className="p-2.5 rounded-xl border border-slate-200/80 bg-white shadow-2xs space-y-1.5">
        <div className="flex justify-between items-center border-b pb-1">
          <span className={`font-bold uppercase tracking-wider text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`}>
            🚀 Dự án & Kinh nghiệm sản phẩm
          </span>
          <span className={`text-xs px-2 py-0.5 rounded-full text-white font-bold ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`} style={{ backgroundColor: barColor }}>
            CakeResume Style
          </span>
        </div>
        {(data.experience || []).slice(0, 2).map((exp, i) => (
          <div key={i} className="pt-1">
            <div className="flex justify-between items-baseline">
              <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`}>{exp.role}</span>
              <span className={`text-slate-400 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>{exp.duration}</span>
            </div>
            <p className={`font-medium ${isCardPreview ? "text-[8px]" : "text-[10px]"}`} style={{ color: barColor }}>{exp.company}</p>
            <p className={`text-slate-600 line-clamp-2 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
              {(exp.description || [])[0]}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 12. MẪU CANVA EDITORIAL (Phông Chữ Nghệ Thuật & Bố Cục Tạp Chí)
// -------------------------------------------------------------
function CanvaEditorialTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#7c3aed";
  return (
    <div className={`w-full bg-white font-serif ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800`}>
      {/* Editorial Header */}
      <div className="text-center pb-3 border-b-2 border-slate-200 mb-3">
        <h2 className={`font-bold tracking-wider text-slate-900 uppercase ${isCardPreview ? "text-lg" : "text-3xl"}`}>
          {data.fullName}
        </h2>
        <p className={`font-sans tracking-widest uppercase mt-0.5 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ color: barColor }}>
          — {data.title || "Art Director / Creative Lead"} —
        </p>
        <div className={`font-sans flex justify-center items-center gap-3 mt-1.5 text-slate-500 ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
          <span>{data.phone}</span> • <span>{data.email}</span> • <span>{data.location}</span>
        </div>
      </div>

      {/* Editorial Summary Quote */}
      {data.summary && (
        <div className="mb-3 px-3 py-2 bg-slate-50/80 rounded-lg italic text-slate-600 text-center border-l-2" style={{ borderColor: barColor }}>
          <p className={`${isCardPreview ? "text-[8.5px]" : "text-[11px]"} leading-relaxed`}>
            &ldquo;{data.summary}&rdquo;
          </p>
        </div>
      )}

      {/* 2-Column Editorial Grid */}
      <div className="grid grid-cols-12 gap-3 font-sans">
        <div className="col-span-8 space-y-2.5">
          <h3 className={`font-serif font-bold uppercase tracking-wider pb-0.5 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
            Quá trình hoạt động sáng tạo
          </h3>
          {(data.experience || []).slice(0, 2).map((exp, i) => (
            <div key={i}>
              <div className="flex justify-between items-baseline">
                <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`}>{exp.role}</span>
                <span className={`text-slate-400 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>{exp.duration}</span>
              </div>
              <p className={`font-medium ${isCardPreview ? "text-[8px]" : "text-[10px]"}`} style={{ color: barColor }}>{exp.company}</p>
              <p className={`text-slate-600 line-clamp-2 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
                {(exp.description || [])[0]}
              </p>
            </div>
          ))}
        </div>

        <div className="col-span-4 space-y-2.5 bg-slate-50 p-2 rounded-lg">
          <h3 className={`font-serif font-bold uppercase tracking-wider pb-0.5 border-b text-slate-900 ${isCardPreview ? "text-[9px]" : "text-[11px]"}`} style={{ borderColor: barColor }}>
            Năng lực cốt lõi
          </h3>
          <div className="space-y-1">
            {(data.skills || []).slice(0, 5).map((sk, i) => (
              <p key={i} className={`truncate font-medium text-slate-700 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
                ✦ {sk}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 13. MẪU NĂNG ĐỘNG (Dành Cho Gen Z, Sinh Viên & Fresher)
// -------------------------------------------------------------
function TopCVDynamicTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#ea580c";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800`}>
      {/* Dynamic Header */}
      <div className="flex items-center gap-3 pb-3 border-b-2 mb-3" style={{ borderColor: barColor }}>
        {data.avatar && (
          <img
            src={data.avatar}
            alt={data.fullName}
            crossOrigin="anonymous"
            className={`rounded-full object-cover border-2 shrink-0 ${isCardPreview ? "w-12 h-12" : "w-16 h-16"}`}
            style={{ borderColor: barColor }}
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className={`font-black text-slate-900 truncate ${isCardPreview ? "text-sm" : "text-xl"}`}>{data.fullName}</h2>
            <span className="px-2 py-0.5 rounded-full text-white font-bold text-[8px]" style={{ backgroundColor: barColor }}>
              Gen Z • Năng động
            </span>
          </div>
          <p className={`font-bold mt-0.5 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ color: barColor }}>
            {data.title || "Fresher / Chuyên viên Trẻ"}
          </p>
          <div className={`flex flex-wrap gap-2 text-slate-500 mt-1 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
            <span>✉ {data.email}</span>
            <span>📱 {data.phone}</span>
          </div>
        </div>
      </div>

      {/* Grid: 2 Columns */}
      <div className="grid grid-cols-12 gap-3">
        <div className="col-span-7 space-y-2.5">
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Mục tiêu phát triển
            </h3>
            <p className={`text-slate-600 leading-relaxed ${isCardPreview ? "text-[8.5px]" : "text-[11px]"}`}>
              {data.summary || "Mong muốn cống hiến hết mình, không ngừng học hỏi và mang lại giá trị thiết thực."}
            </p>
          </div>

          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor }}>
              Hoạt động & Dự án thực tế
            </h3>
            {(data.experience || []).slice(0, 2).map((exp, i) => (
              <div key={i} className="mb-1.5">
                <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`}>{exp.role}</span>
                <p className={`text-slate-500 ${isCardPreview ? "text-[8px]" : "text-[9.5px]"}`}>{exp.company} • {exp.duration}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="col-span-5 space-y-2 bg-orange-50/40 p-2 rounded-lg border border-orange-100">
          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`} style={{ borderColor: barColor }}>
              Học vấn
            </h3>
            {(data.education || []).slice(0, 1).map((edu, i) => (
              <div key={i} className={isCardPreview ? "text-[8px]" : "text-[10px]"}>
                <p className="font-bold text-slate-900">{edu.institution}</p>
                <p className="text-slate-600">{edu.degree}</p>
              </div>
            ))}
          </div>

          <div>
            <h3 className={`font-bold uppercase tracking-wider pb-0.5 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`} style={{ borderColor: barColor }}>
              Kỹ năng thế mạnh
            </h3>
            <div className="flex flex-wrap gap-1">
              {(data.skills || []).slice(0, 5).map((sk, i) => (
                <span key={i} className={`px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>
                  {sk}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 14. MẪU STANFORD CLASSIC (Chuẩn Ivy League 1 Cột Cực Kỳ Trang Trọng)
// -------------------------------------------------------------
function StanfordClassicTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#8c1515"; // Stanford Cardinal Red
  return (
    <div className={`w-full bg-white font-serif ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-900`}>
      {/* Centered Stanford Header */}
      <div className="text-center pb-2 border-b-2 mb-2" style={{ borderColor: barColor }}>
        <h2 className={`font-bold uppercase tracking-wider text-slate-900 ${isCardPreview ? "text-base" : "text-2xl"}`}>
          {data.fullName}
        </h2>
        <p className={`font-sans tracking-wide uppercase font-semibold ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ color: barColor }}>
          {data.title || "Senior Financial Analyst & Investment"}
        </p>
        <p className={`font-sans text-slate-600 mt-1 ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
          {data.location} | {data.phone} | {data.email} | {data.website || "linkedin.com/in/profile"}
        </p>
      </div>

      {/* 1-Column Classic Sections */}
      <div className="space-y-2.5 font-sans">
        {/* Education First (Standard for Stanford/Ivy League) */}
        <div>
          <h3 className={`font-serif font-bold uppercase tracking-wider pb-0.5 mb-1 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
            Học vấn & Bằng cấp
          </h3>
          {(data.education || []).slice(0, 1).map((edu, i) => (
            <div key={i} className="flex justify-between items-baseline">
              <div>
                <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`}>{edu.institution}</span>
                <p className={`text-slate-600 italic ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>{edu.degree}</p>
              </div>
              <span className={`text-slate-500 font-semibold ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>{edu.year}</span>
            </div>
          ))}
        </div>

        {/* Experience */}
        <div>
          <h3 className={`font-serif font-bold uppercase tracking-wider pb-0.5 mb-1.5 border-b text-slate-900 ${isCardPreview ? "text-[9.5px]" : "text-xs"}`} style={{ borderColor: barColor }}>
            Kinh nghiệm chuyên môn
          </h3>
          {(data.experience || []).slice(0, 2).map((exp, i) => (
            <div key={i} className="mb-2">
              <div className="flex justify-between items-baseline">
                <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`}>{exp.role}</span>
                <span className={`text-slate-500 font-semibold ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>{exp.duration}</span>
              </div>
              <p className={`font-semibold text-slate-700 italic ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>{exp.company}</p>
              <ul className={`list-disc pl-3 text-slate-600 space-y-0.5 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
                {(exp.description || []).slice(0, 2).map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 15. MẪU ENHANCV IMPACT (Nổi Bật Triết Lý Sống & Điểm Mạnh Cốt Lõi)
// -------------------------------------------------------------
function EnhancvImpactTemplate({
  data,
  accentColor,
  isCardPreview,
}: {
  data: CV["extractedData"];
  accentColor: string;
  isCardPreview?: boolean;
}) {
  const barColor = accentColor || "#059669";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800 space-y-2.5`}>
      {/* Enhancv Impact Header */}
      <div className="flex justify-between items-center gap-3 pb-2 border-b-2" style={{ borderColor: barColor }}>
        <div>
          <h2 className={`font-black text-slate-900 tracking-tight ${isCardPreview ? "text-base" : "text-2xl"}`}>
            {data.fullName}
          </h2>
          <p className={`font-bold uppercase tracking-wide ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ color: barColor }}>
            {data.title || "Human Resources Business Partner (HRBP)"}
          </p>
        </div>
        <div className={`text-right text-slate-500 font-medium ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
          <p>📍 {data.location}</p>
          <p>✉ {data.email}</p>
        </div>
      </div>

      {/* Philosophy / Impact Box */}
      <div className="p-2 rounded-lg bg-emerald-50/50 border border-emerald-200/60 flex items-center gap-2">
        <span className="text-lg">💡</span>
        <p className={`italic text-slate-700 leading-snug ${isCardPreview ? "text-[8px]" : "text-[10.5px]"}`}>
          &ldquo;Gắn kết con người với mục tiêu doanh nghiệp thông qua sự thấu cảm và hiệu quả đo lường được.&rdquo;
        </p>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-12 gap-3">
        <div className="col-span-8 space-y-2">
          <h3 className={`font-bold uppercase tracking-wider pb-0.5 border-b text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`} style={{ borderColor: barColor }}>
            Kinh nghiệm & Dấu ấn tác động
          </h3>
          {(data.experience || []).slice(0, 2).map((exp, i) => (
            <div key={i} className="relative pl-2.5 border-l-2" style={{ borderColor: barColor }}>
              <div className="flex justify-between items-baseline">
                <span className={`font-bold text-slate-900 ${isCardPreview ? "text-[9px]" : "text-xs"}`}>{exp.role}</span>
                <span className={`text-slate-400 font-semibold ${isCardPreview ? "text-[7.5px]" : "text-[9px]"}`}>{exp.duration}</span>
              </div>
              <p className="font-semibold text-[8px] text-slate-600">{exp.company}</p>
              <ul className={`list-disc pl-3 text-slate-600 space-y-0.5 mt-0.5 ${isCardPreview ? "text-[8px]" : "text-[10px]"}`}>
                {(exp.description || []).slice(0, 2).map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="col-span-4 space-y-2 bg-slate-50 p-2 rounded-lg">
          <h3 className={`font-bold uppercase tracking-wider pb-0.5 border-b text-slate-900 ${isCardPreview ? "text-[8.5px]" : "text-[10.5px]"}`} style={{ borderColor: barColor }}>
            Năng lực cốt lõi
          </h3>
          <div className="space-y-1">
            {(data.skills || []).slice(0, 5).map((sk, i) => (
              <span key={i} className={`block px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium ${isCardPreview ? "text-[7.5px]" : "text-[9.5px]"}`}>
                ✓ {sk}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

