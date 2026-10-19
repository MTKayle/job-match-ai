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

export type CVTemplateId = "it-modern" | "executive" | "creative" | "harvard-ats";

export interface CVTemplateProps {
  data: CV["extractedData"];
  accentColor?: string;
  templateId: CVTemplateId;
}

export function CVRenderView({ data, accentColor = "#009951", templateId }: CVTemplateProps) {
  switch (templateId) {
    case "it-modern":
      return <ITModernTemplate data={data} accentColor={accentColor} />;
    case "executive":
      return <ExecutiveTemplate data={data} accentColor={accentColor} />;
    case "creative":
      return <CreativeTemplate data={data} accentColor={accentColor} />;
    case "harvard-ats":
      return <HarvardATSTemplate data={data} accentColor={accentColor} />;
    default:
      return <ITModernTemplate data={data} accentColor={accentColor} />;
  }
}

// -------------------------------------------------------------
// 1. MẪU IT & TECH MODERN (2 Cột Hiện Đại - Chuẩn TopCV Tech)
// -------------------------------------------------------------
function ITModernTemplate({ data, accentColor }: { data: CV["extractedData"]; accentColor: string }) {
  return (
    <div className="w-full bg-white text-slate-800 shadow-lg rounded-xl overflow-hidden font-sans border border-slate-200 print:shadow-none print:border-none print:rounded-none">
      {/* Top Banner Header */}
      <div
        className="p-6 text-white flex flex-col sm:flex-row items-center justify-between gap-4"
        style={{ backgroundColor: accentColor }}
      >
        <div className="flex items-center gap-4 text-center sm:text-left">
          {data.avatar ? (
            <img
              src={data.avatar}
              alt={data.fullName}
              className="w-20 h-20 rounded-full object-cover border-2 border-white/80 shadow-md shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-white/20 border-2 border-white/80 flex items-center justify-center font-black text-2xl shrink-0">
              {data.fullName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{data.fullName}</h1>
            <p className="text-sm font-semibold text-white/90 mt-0.5">{data.title}</p>
          </div>
        </div>

        {/* Quick Contact Badges */}
        <div className="flex flex-col text-xs space-y-1 text-white/90 text-right sm:text-right">
          <span className="flex items-center sm:justify-end gap-1.5">
            <Mail className="w-3.5 h-3.5 shrink-0" /> {data.email}
          </span>
          <span className="flex items-center sm:justify-end gap-1.5">
            <Phone className="w-3.5 h-3.5 shrink-0" /> {data.phone}
          </span>
          <span className="flex items-center sm:justify-end gap-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0" /> {data.location}
          </span>
        </div>
      </div>

      {/* 2-Column Body Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 p-6 gap-6">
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
function ExecutiveTemplate({ data, accentColor }: { data: CV["extractedData"]; accentColor: string }) {
  return (
    <div className="w-full bg-white text-slate-800 shadow-lg rounded-xl overflow-hidden font-serif border border-slate-200 print:shadow-none print:border-none print:rounded-none p-8">
      {/* Classic Centered Header */}
      <div className="text-center pb-5 border-b-2" style={{ borderColor: accentColor }}>
        <h1 className="text-3xl font-black tracking-tight text-slate-950 uppercase">{data.fullName}</h1>
        <p className="text-sm font-semibold tracking-wide uppercase mt-1" style={{ color: accentColor }}>
          {data.title}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 mt-2 font-sans">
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
function CreativeTemplate({ data, accentColor }: { data: CV["extractedData"]; accentColor: string }) {
  return (
    <div className="w-full bg-[#FAFAF9] text-slate-800 shadow-lg rounded-xl overflow-hidden font-sans border border-slate-200 print:shadow-none print:border-none print:rounded-none">
      {/* Bold Top Creative Bar */}
      <div className="h-3 w-full" style={{ backgroundColor: accentColor }} />

      <div className="p-7">
        {/* Creative Flex Header */}
        <div className="flex flex-col sm:flex-row items-start justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="flex items-center gap-4">
            {data.avatar && (
              <img
                src={data.avatar}
                alt={data.fullName}
                className="w-18 h-18 rounded-2xl object-cover border-2 shadow-xs shrink-0"
                style={{ borderColor: accentColor }}
              />
            )}
            <div>
              <span
                className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full text-white inline-block mb-1"
                style={{ backgroundColor: accentColor }}
              >
                Portfolio CV
              </span>
              <h1 className="text-3xl font-black tracking-tight text-slate-900">{data.fullName}</h1>
              <p className="text-sm font-bold text-slate-600 mt-0.5">{data.title}</p>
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
function HarvardATSTemplate({ data }: { data: CV["extractedData"]; accentColor?: string }) {
  return (
    <div className="w-full bg-white text-black p-8 font-serif shadow-lg rounded-xl border border-slate-200 print:shadow-none print:border-none print:rounded-none">
      {/* Header */}
      <div className="text-center pb-3 border-b border-black">
        <h1 className="text-2xl font-bold tracking-normal uppercase">{data.fullName}</h1>
        <p className="text-xs mt-1">
          {data.location} | {data.phone} | {data.email}
        </p>
        <p className="text-xs italic font-semibold mt-0.5">{data.title}</p>
      </div>

      <div className="space-y-4 mt-4 text-xs">
        {/* Tóm tắt */}
        <div>
          <h2 className="font-bold uppercase tracking-wider border-b border-black pb-0.5 mb-1.5">
            Mục tiêu nghề nghiệp (Professional Summary)
          </h2>
          <p className="text-[11px] text-justify leading-relaxed">{data.summary}</p>
        </div>

        {/* Học vấn */}
        <div>
          <h2 className="font-bold uppercase tracking-wider border-b border-black pb-0.5 mb-1.5">
            Học vấn (Education)
          </h2>
          {data.education?.map((e, i) => (
            <div key={i} className="mb-1.5">
              <div className="flex justify-between font-bold">
                <span>{e.institution}</span>
                <span>{e.year}</span>
              </div>
              <div className="flex justify-between text-[11px] italic">
                <span>{e.degree}</span>
                {e.gpa && <span>GPA: {e.gpa}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* Kinh nghiệm */}
        <div>
          <h2 className="font-bold uppercase tracking-wider border-b border-black pb-0.5 mb-1.5">
            Kinh nghiệm làm việc (Professional Experience)
          </h2>
          {data.experience?.map((exp, i) => (
            <div key={i} className="mb-2.5">
              <div className="flex justify-between font-bold">
                <span>{exp.company}</span>
                <span>{exp.duration}</span>
              </div>
              <p className="italic text-[11px] font-semibold mb-1">{exp.role}</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                {exp.description?.map((desc, idx) => (
                  <li key={idx}>{desc}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Kỹ năng */}
        <div>
          <h2 className="font-bold uppercase tracking-wider border-b border-black pb-0.5 mb-1.5">
            Kỹ năng & Chứng chỉ (Skills & Certifications)
          </h2>
          <p className="text-[11px]">
            <span className="font-bold">Kỹ năng chuyên môn: </span>
            {data.skills?.join(", ")}
          </p>
          {data.certifications && data.certifications.length > 0 && (
            <p className="text-[11px] mt-1">
              <span className="font-bold">Chứng chỉ: </span>
              {data.certifications.join(" | ")}
            </p>
          )}
          {data.languages && data.languages.length > 0 && (
            <p className="text-[11px] mt-0.5">
              <span className="font-bold">Ngoại ngữ: </span>
              {data.languages.join(", ")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
