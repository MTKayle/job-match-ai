"use client";

import React from "react";

export function PostmanLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-6 h-6" viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="14" fill="#FF6C37" />
        <path
          d="M10 18c0-3.3 2.7-6 6-6s6 2.7 6 6"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="16" cy="11" r="2.5" fill="#FFFFFF" />
        <path d="M12 21l4-2 4 2" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="font-extrabold text-sm tracking-wider text-[#FF6C37] font-sans">
        POSTMAN
      </span>
    </div>
  );
}

export function KlaviyoLogo() {
  return (
    <div className="px-3 py-1.5 bg-[#E25643] rounded-md flex items-center shadow-2xs">
      <span className="font-serif font-bold text-sm tracking-tight text-white">
        klaviyo<span className="text-amber-200">*</span>
      </span>
    </div>
  );
}

export function BrazeLogo() {
  return (
    <div className="flex items-center gap-1.5">
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
        <path
          d="M4 6c4-3 10-3 14 0s4 9 0 12-10 3-14 0"
          stroke="#06B6D4"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="3" fill="#2563EB" />
      </svg>
      <span className="font-bold text-base tracking-tight text-slate-900 font-sans italic">
        braze
      </span>
    </div>
  );
}

export function ZiplineLogo() {
  return (
    <div className="flex items-center gap-1.5">
      <svg className="w-5 h-5 text-slate-950" viewBox="0 0 24 24" fill="currentColor">
        <path d="M4 5h14l-8 9h8v5H4l8-9H4V5z" />
      </svg>
      <span className="font-black text-base tracking-tighter text-slate-950 font-sans">
        zipline
      </span>
    </div>
  );
}

export function AppliedIntuitionLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-4 h-4 text-slate-900" viewBox="0 0 20 20" fill="currentColor">
        <path d="M10 2L2 18h5l3-6 3 6h5L10 2z" />
      </svg>
      <span className="font-bold text-sm tracking-tight text-slate-900 font-sans">
        Applied Intuition
      </span>
    </div>
  );
}

export function AstranisLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5 text-slate-900" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M12 2L4 20h4l4-10 4 10h4L12 2z" />
        <path d="M8 15h8" />
      </svg>
      <span className="font-black text-sm tracking-widest text-slate-900 font-sans uppercase">
        ASTRANIS
      </span>
    </div>
  );
}

export function IonqLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-6 h-6" viewBox="0 0 32 32" fill="none">
        <path d="M16 2l12 7v14l-12 7-12-7V9l12-7z" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="2" />
        <path d="M16 2l12 7-12 7-12-7 12-7z" fill="#F59E0B" opacity="0.8" />
        <path d="M16 16l12-7v14l-12 7V16z" fill="#D97706" />
        <path d="M16 16L4 9v14l12 7V16z" fill="#EA580C" />
      </svg>
      <span className="font-black text-base tracking-wider text-slate-800 font-sans">
        IONQ
      </span>
    </div>
  );
}

export function OkloLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5 text-slate-800" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeDasharray="3 3" />
        <circle cx="12" cy="12" r="4" fill="currentColor" />
      </svg>
      <span className="font-extrabold text-base tracking-tight text-slate-900 font-sans">
        Oklo
      </span>
    </div>
  );
}

export function PelotonLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14.5l-4.5-2.5 4.5-6.5v9z" />
      </svg>
      <span className="font-black text-sm tracking-wider text-slate-900 font-sans uppercase">
        PELOTON
      </span>
    </div>
  );
}

export function ScaleLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5 text-slate-950" viewBox="0 0 24 24" fill="currentColor">
        <path d="M3 4h8l-5 8h8l-8 8V4z" />
      </svg>
      <span className="font-black text-base tracking-tighter text-slate-950 font-sans">
        scale
      </span>
    </div>
  );
}

export function NeuralinkLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-6 h-6 text-slate-900" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M4 22C8 10 12 10 16 16C20 22 24 22 28 10" strokeLinecap="round" />
        <circle cx="28" cy="10" r="2" fill="currentColor" />
      </svg>
      <span className="font-extrabold text-xs tracking-widest text-slate-900 font-sans uppercase">
        NEURALINK
      </span>
    </div>
  );
}

export function CognitionLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5 text-slate-900" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="5" r="2.5" />
        <circle cx="12" cy="19" r="2.5" />
        <circle cx="5" cy="12" r="2.5" />
        <circle cx="19" cy="12" r="2.5" />
        <circle cx="7" cy="7" r="2" />
        <circle cx="17" cy="17" r="2" />
        <circle cx="7" cy="17" r="2" />
        <circle cx="17" cy="7" r="2" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <span className="font-black text-base tracking-tight text-slate-900 font-sans">
        Cognition
      </span>
    </div>
  );
}

export function FptSoftwareLogo() {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center -space-x-1">
        <div className="w-3.5 h-6 bg-[#F37021] rounded-l-full transform -skew-x-12" />
        <div className="w-3.5 h-6 bg-[#0072BC] transform -skew-x-12" />
        <div className="w-3.5 h-6 bg-[#00A859] rounded-r-full transform -skew-x-12" />
      </div>
      <div className="flex flex-col -space-y-1">
        <span className="font-black text-base tracking-tight text-slate-900">FPT</span>
        <span className="text-[9px] font-bold text-blue-600 tracking-wider">SOFTWARE</span>
      </div>
    </div>
  );
}

export function VngLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-6 h-6" viewBox="0 0 32 32" fill="none">
        <path
          d="M16 3C16 3 24 9 24 18C24 23.5 19.5 28 16 28C12.5 28 8 23.5 8 18C8 9 16 3 16 3Z"
          fill="#FF5722"
        />
        <path
          d="M16 11C16 11 20 15 20 20C20 22.8 18 25 16 25C14 25 12 22.8 12 20C12 15 16 11 16 11Z"
          fill="#FFC107"
        />
      </svg>
      <span className="font-black text-base tracking-tight text-[#FF5722] font-sans">
        VNG
      </span>
    </div>
  );
}

export function OpenAiLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-6 h-6 text-[#10A37F]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M22.28 9.5a5.57 5.57 0 0 0-.48-3.7 5.7 5.7 0 0 0-3.64-2.8 5.75 5.75 0 0 0-4.63.43A5.6 5.6 0 0 0 9.2 1.45a5.67 5.67 0 0 0-4.4 2.38 5.6 5.6 0 0 0-.82 4.6 5.56 5.56 0 0 0-3.1 3.55 5.68 5.68 0 0 0 .54 4.8 5.6 5.6 0 0 0 4.33 2.98 5.68 5.68 0 0 0 4.33 2 5.63 5.63 0 0 0 4.4-2.4 5.6 5.6 0 0 0 4.14-.14 5.67 5.67 0 0 0 3.66-3.82 5.6 5.6 0 0 0-.48-4.9zM12 13.5a1.5 1.5 0 1 1 1.5-1.5 1.5 1.5 0 0 1-1.5 1.5z" />
      </svg>
      <span className="font-black text-sm tracking-tight text-slate-900 font-sans">
        OpenAI
      </span>
    </div>
  );
}

export function GoogleLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg className="w-5 h-5" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.35 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.14-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.99 0 12s.45 3.83 1.25 5.42l4.03-3.15z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
        />
      </svg>
      <span className="font-bold text-sm tracking-tight text-slate-800 font-sans">
        Google
      </span>
    </div>
  );
}
