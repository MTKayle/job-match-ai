"use client";

import React from "react";
import { X, Sparkles } from "lucide-react";
import { ExplainableAiRadar, ExplainableAiData } from "./ExplainableAiRadar";

interface ExplainableAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ExplainableAiData | null;
  jobTitle?: string;
  isVi?: boolean;
}

export function ExplainableAiModal({
  isOpen,
  onClose,
  data,
  jobTitle,
  isVi = true,
}: ExplainableAiModalProps) {
  if (!isOpen || !data) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-950/70 backdrop-blur-xs animate-in fade-in">
      <div className="bg-slate-50 rounded-3xl max-w-4xl w-full p-5 sm:p-8 shadow-2xl border border-zinc-200 relative max-h-[92vh] overflow-y-auto space-y-6">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-zinc-400 hover:text-zinc-700 rounded-xl hover:bg-zinc-200 transition cursor-pointer z-10"
          title="Đóng modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Sub-Header */}
        {jobTitle && (
          <div className="text-xs text-zinc-500 font-medium flex items-center gap-1.5 pr-8">
            <span>{isVi ? "Vị trí tuyển dụng:" : "Target Job:"}</span>
            <strong className="text-zinc-900 font-bold">{jobTitle}</strong>
          </div>
        )}

        {/* The Reusable Explainable AI Radar Component */}
        <ExplainableAiRadar data={data} isVi={isVi} />

        {/* Footer Actions */}
        <div className="pt-4 border-t border-zinc-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-[#009951] hover:bg-[#008043] text-white rounded-full font-medium text-xs transition cursor-pointer"
          >
            {isVi ? "Đã hiểu & Đóng" : "Got it & Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
