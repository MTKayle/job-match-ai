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
  FolderGit2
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
// 1. MẪU IT & TECH MODERN (2 Cột Hiện Đại - Chuẩn TopCV Tech)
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
            <h1 className={`${isCardPreview ? "text-base font-black" : "text-2xl sm:text-3xl font-black"} tracking-tight`}>
              {data.fullName}
            </h1>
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
        <h1 className={`${isCardPreview ? "text-lg" : "text-3xl"} font-black tracking-tight text-slate-950 uppercase`}>
          {data.fullName}
        </h1>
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
              <h1 className={`${isCardPreview ? "text-base" : "text-3xl"} font-black tracking-tight text-slate-900`}>
                {data.fullName}
              </h1>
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
          ? "w-full text-black font-sans"
          : "w-full bg-white text-black p-8 font-sans shadow-lg rounded-xl border border-slate-200 print:shadow-none print:border-none print:rounded-none"
      }
    >
      {/* Header */}
      <div
        className={`w-full text-center ${isCardPreview ? "pb-2" : "pb-3"} border-b-2`}
        style={{ borderColor: accentColor }}
      >
        <h1 className={`${isCardPreview ? "text-base" : "text-2xl"} font-bold tracking-normal uppercase`}>
          {data.fullName}
        </h1>
        <p className={`${isCardPreview ? "text-[9.5px]" : "text-xs"} mt-0.5 text-slate-600`}>
          {data.location} | {data.phone} | {data.email}
        </p>
        <p
          className={`${isCardPreview ? "text-[9.5px]" : "text-xs"} italic font-semibold mt-0.5`}
          style={{ color: accentColor }}
        >
          {data.title}
        </p>
      </div>

      <div className={`w-full ${isCardPreview ? "space-y-3 mt-3" : "space-y-4 mt-4"} text-xs`}>
        {/* Tóm tắt */}
        <div className="w-full">
          <h2
            className="font-bold uppercase tracking-wider pb-0.5 mb-1 border-b-2 text-[10px]"
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Mục tiêu nghề nghiệp (Professional Summary)
          </h2>
          <p className="text-[9.5px] text-justify leading-relaxed text-slate-700">{data.summary}</p>
        </div>

        {/* Học vấn */}
        <div className="w-full">
          <h2
            className="font-bold uppercase tracking-wider pb-0.5 mb-1 border-b-2 text-[10px]"
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Học vấn (Education)
          </h2>
          {data.education?.map((e, i) => (
            <div key={i} className="w-full mb-1">
              <div className="flex justify-between font-bold text-[9.5px]">
                <span>{e.institution}</span>
                <span>{e.year}</span>
              </div>
              <div className="flex justify-between text-[9px] italic text-slate-600">
                <span>{e.degree}</span>
                {e.gpa && <span>GPA: {e.gpa}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* Kinh nghiệm */}
        <div className="w-full">
          <h2
            className="font-bold uppercase tracking-wider pb-0.5 mb-1 border-b-2 text-[10px]"
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Kinh nghiệm làm việc (Professional Experience)
          </h2>
          {data.experience?.map((exp, i) => (
            <div key={i} className="w-full mb-1.5">
              <div className="flex justify-between font-bold text-[9.5px]">
                <span>{exp.company}</span>
                <span>{exp.duration}</span>
              </div>
              <p className="italic text-[9px] font-semibold mb-0.5" style={{ color: accentColor }}>
                {exp.role}
              </p>
              <ul className="list-disc pl-3.5 space-y-0.5 text-[9px] text-slate-700">
                {exp.description?.map((desc, idx) => (
                  <li key={idx}>{desc}</li>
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
// 5. MẪU CV ĐƠN GIẢN CHUẨN 2026 (Lê Quang Dũng - Business Executive)
// -------------------------------------------------------------
function SimpleDungTemplate({
  data,
  accentColor = "#00b14f",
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
          : "w-full bg-white text-slate-800 shadow-md rounded-lg overflow-hidden font-sans border border-slate-200 p-7"
      }
    >
      {/* Top Header: Photo on left, Name & Table Info on right */}
      <div
        className={`w-full flex items-start ${isCardPreview ? "gap-3 pb-3" : "gap-5 pb-5"} border-b-2`}
        style={{ borderColor: accentColor }}
      >
        <img
          src={avatarUrl}
          alt={data.fullName || "Lê Quang Dũng"}
          className={`${
            isCardPreview ? "w-16 h-20" : "w-24 h-28"
          } object-cover rounded border-2 shadow-2xs shrink-0`}
          style={{ borderColor: accentColor }}
        />
        <div className="flex-1 min-w-0">
          <h1
            className={`${
              isCardPreview ? "text-base font-black" : "text-xl sm:text-2xl font-black"
            } text-slate-900 tracking-tight leading-tight`}
          >
            {data.fullName || "Lê Quang Dũng"}
          </h1>
          <p
            className={`${
              isCardPreview ? "text-[11px] font-bold mt-0.5 mb-1.5" : "text-xs sm:text-sm font-bold mt-0.5 mb-2"
            } uppercase tracking-wide`}
            style={{ color: accentColor }}
          >
            {data.title || "Business Development Executive"}
          </p>
          <div
            className={`w-full grid grid-cols-2 ${
              isCardPreview ? "gap-x-2 gap-y-0.5 text-[9.5px]" : "gap-x-4 gap-y-1 text-[11px]"
            } text-slate-700`}
          >
            <div>
              <span className="font-semibold text-slate-500">Ngày sinh: </span>04/12/1998
            </div>
            <div>
              <span className="font-semibold text-slate-500">Giới tính: </span>Nam
            </div>
            <div>
              <span className="font-semibold text-slate-500">Điện thoại: </span>
              {data.phone || "0123456789"}
            </div>
            <div>
              <span className="font-semibold text-slate-500">Email: </span>
              {data.email || "dung.le@topcv.vn"}
            </div>
            <div>
              <span className="font-semibold text-slate-500">Website: </span>linkedin.com/in/dung-le
            </div>
            <div>
              <span className="font-semibold text-slate-500">Địa chỉ: </span>
              {data.location || "Ba Đình, Hà Nội"}
            </div>
          </div>
        </div>
      </div>

      {/* Sections */}
      <div className={`w-full ${isCardPreview ? "space-y-3 mt-3" : "space-y-4 mt-4"} text-xs`}>
        {/* Mục tiêu nghề nghiệp */}
        <div className="w-full">
          <h2
            className={`${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-1 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Mục tiêu nghề nghiệp
          </h2>
          <p
            className={`${
              isCardPreview ? "text-[9.5px]" : "text-[11px]"
            } text-slate-700 leading-relaxed text-justify`}
          >
            {data.summary ||
              "Với hơn 2 năm kinh nghiệm công tác ở vị trí nhân viên phát triển kinh doanh tại các doanh nghiệp lớn trong và ngoài nước, tôi có khả năng xây dựng phát triển chiến lược kinh doanh và mở rộng mạng lưới khách hàng tiềm năng. Mục tiêu trở thành Trưởng nhóm phát triển kinh doanh trong 2 năm tới."}
          </p>
        </div>

        {/* Học vấn */}
        <div className="w-full">
          <h2
            className={`${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-1 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Học vấn
          </h2>
          {data.education && data.education.length > 0 ? (
            data.education.map((edu, i) => (
              <div
                key={i}
                className={`w-full grid grid-cols-12 gap-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"} mb-1.5`}
              >
                <div className="col-span-3 font-semibold text-slate-500">{edu.year}</div>
                <div className="col-span-9">
                  <p className="font-bold text-slate-900">{edu.institution}</p>
                  <p className="text-slate-700">{edu.degree}</p>
                  {edu.gpa && <p className="text-slate-500">GPA: {edu.gpa}</p>}
                </div>
              </div>
            ))
          ) : (
            <div className={`w-full grid grid-cols-12 gap-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"}`}>
              <div className="col-span-3 font-semibold text-slate-500">2016 - 2020</div>
              <div className="col-span-9">
                <p className="font-bold text-slate-900">Trường Đại học Ngoại Thương</p>
                <p className="text-slate-700">Chuyên ngành: Quản trị Kinh doanh</p>
                <p className="text-slate-500">Tốt nghiệp loại Giỏi - GPA: 3.4/4.0</p>
              </div>
            </div>
          )}
        </div>

        {/* Kinh nghiệm làm việc */}
        <div className="w-full">
          <h2
            className={`${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-1 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Kinh nghiệm làm việc
          </h2>
          <div className={`w-full grid grid-cols-12 gap-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"} mb-1.5`}>
            <div className="col-span-3 font-semibold text-slate-500">03/2023 - 08/2023</div>
            <div className="col-span-9">
              <p className="font-bold text-slate-900">Công ty TNHH ABC</p>
              <p className="font-semibold mb-0.5" style={{ color: accentColor }}>
                Business Development Executive
              </p>
              <p className="text-slate-600 leading-relaxed">
                • Thu thập, phân tích thông tin thị trường để phát triển chiến lược kinh doanh mới.
              </p>
              <p className="text-slate-600 leading-relaxed">
                • Duy trì và chăm sóc tệp hơn 50 đối tác doanh nghiệp lớn trong ngành.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// 6. MẪU CV ĐƠN GIẢN TINH TẾ (Nguyễn Minh Trang - Audit Intern)
// -------------------------------------------------------------
function SimpleTrangTemplate({
  data,
  accentColor = "#00b14f",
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
          : "w-full bg-white text-slate-800 shadow-md rounded-lg overflow-hidden font-sans border border-slate-200 p-7"
      }
    >
      {/* Centered Top Header */}
      <div
        className={`w-full flex flex-col items-center text-center ${isCardPreview ? "pb-2.5" : "pb-4"} border-b-2`}
        style={{ borderColor: accentColor }}
      >
        <img
          src={avatarUrl}
          alt={data.fullName || "Nguyễn Minh Trang"}
          className={`${
            isCardPreview ? "w-14 h-14" : "w-20 h-20"
          } rounded-full object-cover border-2 shadow-xs mb-1.5 shrink-0`}
          style={{ borderColor: accentColor }}
        />
        <h1
          className={`${
            isCardPreview ? "text-base font-black" : "text-xl sm:text-2xl font-black"
          } text-slate-900 tracking-tight`}
        >
          {data.fullName || "Nguyễn Minh Trang"}
        </h1>
        <p
          className={`${
            isCardPreview ? "text-[10.5px] font-bold" : "text-xs sm:text-sm font-bold"
          } uppercase tracking-wide mt-0.5`}
          style={{ color: accentColor }}
        >
          {data.title || "Audit Intern"}
        </p>
        <div
          className={`w-full flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 ${
            isCardPreview ? "text-[9.5px]" : "text-[11px]"
          } text-slate-600 mt-1.5`}
        >
          <span>📅 06/10/2003</span>
          <span style={{ color: accentColor }}>•</span>
          <span>📞 {data.phone || "0943 562 612"}</span>
          <span style={{ color: accentColor }}>•</span>
          <span>✉️ {data.email || "trang@topcv.vn"}</span>
          <span style={{ color: accentColor }}>•</span>
          <span>📍 {data.location || "Thanh Xuân, Hà Nội"}</span>
        </div>
      </div>

      {/* Sections */}
      <div className={`w-full ${isCardPreview ? "space-y-3 mt-3" : "space-y-4 mt-4"} text-xs`}>
        {/* Mục tiêu nghề nghiệp */}
        <div className="w-full">
          <h2
            className={`text-center ${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-0.5 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Mục tiêu nghề nghiệp
          </h2>
          <p
            className={`${
              isCardPreview ? "text-[9.5px]" : "text-[11px]"
            } text-slate-700 leading-relaxed text-justify`}
          >
            {data.summary ||
              "Là sinh viên năm 4 chuyên ngành Kế toán - Kiểm toán, tôi mong muốn áp dụng kiến thức học thuật vào môi trường thực tế, phát triển kỹ năng làm việc nhóm và đóng góp tích cực cho công ty..."}
          </p>
        </div>

        {/* Học vấn */}
        <div className="w-full">
          <h2
            className={`text-center ${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-0.5 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Học vấn
          </h2>
          <div className={`w-full grid grid-cols-12 gap-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"}`}>
            <div className="col-span-3 font-semibold text-slate-500">2021 - 2025</div>
            <div className="col-span-9">
              <p className="font-bold text-slate-900">Đại học Ngoại Thương Hà Nội</p>
              <p className="text-slate-700">Chuyên ngành: Kế toán & Kiểm toán Quốc tế</p>
              <p className="font-semibold text-slate-500">Xếp loại: Giỏi • GPA: 3.6/4.0</p>
            </div>
          </div>
        </div>

        {/* Hoạt động */}
        <div className="w-full">
          <h2
            className={`text-center ${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-0.5 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Hoạt động ngoại khóa
          </h2>
          <div className={`w-full grid grid-cols-12 gap-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"}`}>
            <div className="col-span-3 font-semibold text-slate-500">2022 - 2024</div>
            <div className="col-span-9">
              <p className="font-bold text-slate-900">CLB Kế toán - Kiểm toán trẻ T-Club</p>
              <p className="text-slate-600">
                Thành viên Ban Chuyên môn, phụ trách tổ chức hội thảo nghề nghiệp kiểm toán viên.
              </p>
            </div>
          </div>
        </div>

        {/* Kinh nghiệm làm việc */}
        <div className="w-full">
          <h2
            className={`text-center ${
              isCardPreview ? "text-[10px]" : "text-[11.5px]"
            } font-black uppercase tracking-wider pb-0.5 mb-1 border-b-2`}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            Kinh nghiệm làm việc
          </h2>
          <div className={`w-full grid grid-cols-12 gap-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"}`}>
            <div className="col-span-3 font-semibold text-slate-500">2024 - Nay</div>
            <div className="col-span-9">
              <p className="font-bold text-slate-900">Phòng Kế toán - Công ty Cổ phần VinaTech</p>
              <p className="text-slate-600">Hỗ trợ kiểm tra chứng từ, rà soát sổ sách kế toán thuế hàng quý.</p>
            </div>
          </div>
        </div>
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
          : "w-full bg-white text-slate-800 shadow-md rounded-lg overflow-hidden font-sans border border-slate-200 p-6"
      }
    >
      {/* 2-Column Header */}
      <div
        className={`w-full grid grid-cols-12 ${isCardPreview ? "gap-3 pb-3" : "gap-5 pb-4"} border-b-2`}
        style={{ borderColor: barColor }}
      >
        {/* Left Column: Photo & Contact */}
        <div className={`col-span-4 pr-1.5 border-r border-slate-200 ${isCardPreview ? "space-y-2" : "space-y-3"}`}>
          <img
            src={avatarUrl}
            alt={data.fullName || "Nguyễn Quỳnh Như"}
            className={`${
              isCardPreview ? "w-16 h-20" : "w-24 h-28"
            } object-cover rounded border-2 shadow-2xs`}
            style={{ borderColor: barColor }}
          />
          <div>
            <h3
              className={`${
                isCardPreview ? "text-[9px]" : "text-[10px]"
              } font-black uppercase tracking-wider pb-0.5 mb-1 border-b-2`}
              style={{ borderColor: barColor, color: barColor }}
            >
              Thông tin cá nhân
            </h3>
            <div className={`space-y-0.5 ${isCardPreview ? "text-[9px]" : "text-[10.5px]"} text-slate-600`}>
              <p>📞 {data.phone || "0978 123 456"}</p>
              <p className="truncate">✉️ {data.email || "quynhnhu@topcv.vn"}</p>
              <p>📍 {data.location || "Cầu Giấy, HN"}</p>
            </div>
          </div>
        </div>

        {/* Right Column: Name, Title & 2 sub-columns */}
        <div className={`col-span-8 pl-1 ${isCardPreview ? "space-y-2" : "space-y-3"}`}>
          <div>
            <h1
              className={`${
                isCardPreview ? "text-base font-black" : "text-xl sm:text-2xl font-black"
              } text-slate-900 tracking-tight leading-tight`}
            >
              {data.fullName || "Nguyễn Quỳnh Như"}
            </h1>
            <p
              className={`${
                isCardPreview ? "text-[10.5px] font-bold" : "text-xs sm:text-sm font-bold"
              } uppercase mt-0.5`}
              style={{ color: barColor }}
            >
              {data.title || "Quản lý nhà hàng"}
            </p>
            <p
              className={`${
                isCardPreview ? "text-[9.5px]" : "text-[10.5px]"
              } text-slate-600 leading-relaxed mt-1 text-justify`}
            >
              {data.summary ||
                "Quản lý nhà hàng với hơn 5 năm kinh nghiệm trong ngành F&B. Có kỹ năng lãnh đạo đội ngũ hơn 30 nhân sự, tối ưu chi phí vận hành và phát triển dịch vụ khách hàng."}
            </p>
          </div>

          <div className="w-full grid grid-cols-2 gap-2 pt-0.5">
            <div>
              <h3
                className={`${
                  isCardPreview ? "text-[9px]" : "text-[10px]"
                } font-black uppercase tracking-wider pb-0.5 mb-0.5 border-b-2`}
                style={{ borderColor: barColor, color: barColor }}
              >
                Học vấn
              </h3>
              <p className={`font-bold ${isCardPreview ? "text-[9.5px]" : "text-[11px]"} text-slate-900`}>
                ĐH Thương Mại
              </p>
              <p className={`${isCardPreview ? "text-[9px]" : "text-[10px]"} text-slate-600`}>Quản trị KS & Du lịch</p>
            </div>
            <div>
              <h3
                className={`${
                  isCardPreview ? "text-[9px]" : "text-[10px]"
                } font-black uppercase tracking-wider pb-0.5 mb-0.5 border-b-2`}
                style={{ borderColor: barColor, color: barColor }}
              >
                Chứng chỉ
              </h3>
              <p className={`font-bold ${isCardPreview ? "text-[9.5px]" : "text-[11px]"} text-slate-900 truncate`}>
                Hospitality Mgmt
              </p>
              <p className={`${isCardPreview ? "text-[9px]" : "text-[10px]"} text-slate-600`}>F&B Quốc tế</p>
            </div>
          </div>
        </div>
      </div>

      {/* Full-width Experience Section */}
      <div className={`w-full ${isCardPreview ? "mt-3" : "mt-4"}`}>
        <h3
          className={`${
            isCardPreview ? "text-[10px]" : "text-[11px]"
          } font-black uppercase tracking-wider pb-0.5 mb-1.5 border-b-2 flex items-center justify-between`}
          style={{ borderColor: barColor, color: barColor }}
        >
          <span>Kinh nghiệm làm việc</span>
        </h3>
        <div className={`w-full space-y-2 ${isCardPreview ? "text-[9.5px]" : "text-[11px]"}`}>
          <div>
            <div className="flex justify-between items-baseline">
              <span className="font-bold text-slate-900">Nhà hàng Golden Gate Group</span>
              <span className={`${isCardPreview ? "text-[9px]" : "text-[10px]"} text-slate-500 font-semibold`}>
                05/2022 - Nay
              </span>
            </div>
            <p className="font-semibold text-[9.5px]" style={{ color: barColor }}>
              Quản lý ca / Store Manager
            </p>
            <ul className="list-disc pl-3.5 space-y-0.5 text-slate-600 text-[9px] mt-0.5">
              <li>Chịu trách nhiệm toàn bộ vận hành ca làm việc, quản lý kho nguyên liệu và chi phí.</li>
              <li>Đào tạo và giám sát tác phong hơn 25 nhân viên phục vụ và bếp.</li>
              <li>Duy trì điểm đánh giá dịch vụ khách hàng đạt 4.8/5.0 sao.</li>
            </ul>
          </div>
          <div>
            <div className="flex justify-between items-baseline">
              <span className="font-bold text-slate-900">Chuỗi Cà phê Highlands Coffee</span>
              <span className={`${isCardPreview ? "text-[9px]" : "text-[10px]"} text-slate-500 font-semibold`}>
                01/2020 - 04/2022
              </span>
            </div>
            <p className="font-semibold text-[9.5px]" style={{ color: barColor }}>
              Trợ lý Quản lý cửa hàng
            </p>
            <ul className="list-disc pl-3.5 space-y-0.5 text-slate-600 text-[9px] mt-0.5">
              <li>Quản lý thu ngân, kiểm quỹ tiền mặt và báo cáo doanh thu hàng ngày.</li>
              <li>Hỗ trợ xử lý phản hồi của khách hàng và duy trì vệ sinh an toàn thực phẩm.</li>
            </ul>
          </div>
        </div>
      </div>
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
  const barColor = accentColor || "#00b14f";
  return (
    <div className={`w-full bg-white font-sans ${isCardPreview ? "text-[10px]" : "text-xs"} text-slate-800`}>
      {/* Header with full width border */}
      <div className={`w-full border-b-2 pb-3 mb-3`} style={{ borderColor: barColor }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className={`font-extrabold uppercase tracking-tight text-slate-900 ${isCardPreview ? "text-base" : "text-2xl"}`}>
              {data.fullName}
            </h1>
            <p className={`font-semibold tracking-wide ${isCardPreview ? "text-[10px]" : "text-sm"}`} style={{ color: barColor }}>
              {data.title || "Chuyên gia / Kỹ sư"}
            </p>
          </div>
          {data.avatar && (
            <img
              src={data.avatar}
              alt={data.fullName}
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
          <h1 className={`font-black text-slate-900 uppercase tracking-tight ${isCardPreview ? "text-base" : "text-2xl"}`}>
            {data.fullName}
          </h1>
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
            <h1 className={`font-extrabold uppercase tracking-tight text-white ${isCardPreview ? "text-base" : "text-2xl"}`}>
              {data.fullName}
            </h1>
            <p className={`font-medium text-slate-200 ${isCardPreview ? "text-[9.5px]" : "text-sm"}`}>
              {data.title || "Giám đốc / Trưởng phòng Cao cấp"}
            </p>
          </div>
          {data.avatar && (
            <img
              src={data.avatar}
              alt={data.fullName}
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
            className={`rounded-full object-cover border-2 shrink-0 ${isCardPreview ? "w-11 h-11" : "w-16 h-16"}`}
            style={{ borderColor: barColor }}
          />
        )}
        <div className="flex-1 min-w-0">
          <h1 className={`font-black text-slate-900 truncate ${isCardPreview ? "text-sm" : "text-xl"}`}>{data.fullName}</h1>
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
        <h1 className={`font-bold tracking-wider text-slate-900 uppercase ${isCardPreview ? "text-lg" : "text-3xl"}`}>
          {data.fullName}
        </h1>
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
// 13. MẪU TOPCV NĂNG ĐỘNG (Dành Cho Gen Z, Sinh Viên & Fresher)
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
            className={`rounded-full object-cover border-2 shrink-0 ${isCardPreview ? "w-12 h-12" : "w-16 h-16"}`}
            style={{ borderColor: barColor }}
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className={`font-black text-slate-900 truncate ${isCardPreview ? "text-sm" : "text-xl"}`}>{data.fullName}</h1>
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
        <h1 className={`font-bold uppercase tracking-wider text-slate-900 ${isCardPreview ? "text-base" : "text-2xl"}`}>
          {data.fullName}
        </h1>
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
          <h1 className={`font-black text-slate-900 tracking-tight ${isCardPreview ? "text-base" : "text-2xl"}`}>
            {data.fullName}
          </h1>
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

