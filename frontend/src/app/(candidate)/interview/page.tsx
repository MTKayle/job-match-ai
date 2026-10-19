"use client";

import React from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import {
  MessageSquareCode,
  Sparkles,
  ArrowRight,
  BrainCircuit,
  Target,
  BarChart3,
  CheckCircle2,
  Clock,
  Play
} from "lucide-react";

export default function InterviewHubPage() {
  const { candidate } = useAppStore();

  const features = [
    {
      icon: BrainCircuit,
      title: "Cá nhân hóa theo CV & JD",
      desc: "Câu hỏi không cố định, được AI sinh tự động dựa trên vị trí bạn ứng tuyển và hồ sơ cụ thể.",
    },
    {
      icon: Target,
      title: "Đào sâu vào Skill Gap",
      desc: "Hệ thống tự động phát hiện kỹ năng bạn còn thiếu để đặt câu hỏi thử thách, giúp bạn chuẩn bị tốt nhất.",
    },
    {
      icon: Sparkles,
      title: "Độ khó thích ứng (Adaptive)",
      desc: "Điều chỉnh độ sâu của câu hỏi tiếp theo dựa trên chất lượng và độ mạch lạc của câu trả lời trước đó.",
    },
    {
      icon: BarChart3,
      title: "Báo cáo Đánh giá Đa chiều",
      desc: "Chấm điểm từng câu hỏi theo chuẩn STAR kèm câu trả lời mẫu tham khảo và biểu đồ năng lực tổng hợp.",
    },
  ];

  const recentSessions = [
    {
      id: "session-demo-1",
      jobTitle: "Senior / Middle Frontend Engineer",
      company: "TechNova Solutions",
      date: "08/09/2026",
      score: 88,
      questionsCount: 4,
      status: "Hoàn thành",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      {/* Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 p-8 sm:p-10 text-white shadow-xl relative overflow-hidden mb-10">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-bold text-emerald-300 mb-4 border border-white/20">
            <Sparkles className="w-4 h-4 text-emerald-300" />
            <span>Giả lập phỏng vấn thích ứng thông minh</span>
            <span className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-sm">
              MOCK
            </span>
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Luyện phỏng vấn cùng AI thích ứng theo năng lực
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100/90 mt-3 leading-relaxed">
            Luyện tập phỏng vấn tương tác với AI được cá nhân hóa riêng theo hồ sơ của bạn ({candidate.name}). Hệ thống tự động phát hiện các điểm thiếu hụt (Skill Gap) trong CV so với yêu cầu tuyển dụng và đưa ra phản hồi, gợi ý cải thiện tức thì.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/interview/new"
              className="flex items-center gap-2 px-6 py-3 bg-white hover:bg-emerald-50 text-[#009951] font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-black/10 transition"
            >
              <Play className="w-4 h-4 fill-[#009951]" />
              <span>Bắt đầu buổi phỏng vấn mới</span>
            </Link>
          </div>
        </div>

        {/* Decorative elements */}
        <div className="absolute -right-10 -bottom-10 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-12 top-1/2 -translate-y-1/2 hidden lg:flex flex-col items-center gap-3 bg-white/10 backdrop-blur-md p-6 rounded-2xl border border-white/20 text-center">
          <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-400 to-teal-400 flex items-center justify-center text-white text-2xl font-black shadow-lg">
            AI
          </div>
          <div>
            <p className="font-bold text-sm">Chuyên viên Phỏng vấn AI</p>
            <p className="text-xs text-emerald-200">JobMatch Adaptive Engine</p>
          </div>
          <span className="inline-block px-2.5 py-0.5 bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold rounded-full border border-emerald-400/30">
            Trực tuyến & Sẵn sàng
          </span>
        </div>
      </div>

      {/* 4 Key Pillars */}
      <div className="mb-10">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Cách thức hoạt động thông minh của JobMatch</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <div key={i} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs hover:border-emerald-200 hover:shadow-xs transition">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#009951] flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 mb-1">{f.title}</h3>
                <p className="text-xs text-slate-500 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Sessions */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">Lịch sử phỏng vấn gần đây</h2>
          <span className="text-xs text-slate-400">Đã hoàn thành 1 buổi</span>
        </div>

        <div className="space-y-3">
          {recentSessions.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs hover:shadow-xs hover:border-emerald-200 transition"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#009951] flex items-center justify-center shrink-0">
                  <MessageSquareCode className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{s.jobTitle}</h3>
                  <p className="text-xs text-slate-500">{s.company}</p>
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                    <Clock className="w-3 h-3" />
                    <span>Ngày thực hiện: {s.date}</span>
                    <span>•</span>
                    <span>{s.questionsCount} câu hỏi thích ứng</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Điểm tổng kết</span>
                  <span className="text-xl font-black text-[#009951]">{s.score}/100</span>
                </div>

                <Link
                  href={`/interview/${s.id}/report`}
                  className="flex items-center gap-1 px-4 py-2 bg-slate-100 hover:bg-emerald-50 hover:text-[#009951] text-slate-800 text-xs font-semibold rounded-xl transition"
                >
                  <span>Xem báo cáo chi tiết</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
