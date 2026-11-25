"use client";

import React from "react";
import {
  PostmanLogo,
  KlaviyoLogo,
  BrazeLogo,
  ZiplineLogo,
  AppliedIntuitionLogo,
  AstranisLogo,
  IonqLogo,
  OkloLogo,
  PelotonLogo,
  ScaleLogo,
  NeuralinkLogo,
  CognitionLogo,
  OpenAiLogo,
  GoogleLogo,
  FptSoftwareLogo,
  VngLogo,
} from "./CompanyLogos";

import { useAppStore } from "@/store/useAppStore";

export function CompanyMarquee() {
  const { language } = useAppStore();
  const isVi = language === "vi";

  const brandLogos = [
    { id: "postman", Component: PostmanLogo },
    { id: "klaviyo", Component: KlaviyoLogo },
    { id: "braze", Component: BrazeLogo },
    { id: "zipline", Component: ZiplineLogo },
    { id: "applied", Component: AppliedIntuitionLogo },
    { id: "astranis", Component: AstranisLogo },
    { id: "ionq", Component: IonqLogo },
    { id: "oklo", Component: OkloLogo },
    { id: "peloton", Component: PelotonLogo },
    { id: "scale", Component: ScaleLogo },
    { id: "neuralink", Component: NeuralinkLogo },
    { id: "cognition", Component: CognitionLogo },
    { id: "openai", Component: OpenAiLogo },
    { id: "google", Component: GoogleLogo },
    { id: "fpt", Component: FptSoftwareLogo },
    { id: "vng", Component: VngLogo },
  ];

  // Duplicate for seamless infinite marquee
  const marqueeItems = [...brandLogos, ...brandLogos];

  return (
    <div className="py-12 bg-white border-y border-slate-200/80 overflow-hidden relative select-none">
      {/* Top Heading */}
      <div className="text-center mb-8 px-4">
        <p className="text-xs sm:text-sm font-semibold tracking-wide text-slate-500 uppercase">
          {isVi ? (
            <>
              Các doanh nghiệp tiên phong công nghệ{" "}
              <span className="italic font-bold text-zinc-950">đang tuyển dụng trên JobMatch.</span>
            </>
          ) : (
            <>
              The teams building what&apos;s next{" "}
              <span className="italic font-bold text-zinc-950">hire on JobMatch.</span>
            </>
          )}
        </p>
      </div>

      {/* Marquee Wrapper with soft edge fades */}
      <div className="relative w-full overflow-hidden">
        {/* Left Gradient Fade Mask */}
        <div className="absolute left-0 top-0 bottom-0 w-24 sm:w-40 bg-gradient-to-r from-white via-white/80 to-transparent z-10 pointer-events-none" />

        {/* Right Gradient Fade Mask */}
        <div className="absolute right-0 top-0 bottom-0 w-24 sm:w-40 bg-gradient-to-l from-white via-white/80 to-transparent z-10 pointer-events-none" />

        {/* Infinite Running Marquee Track */}
        <div className="animate-marquee flex items-center gap-12 sm:gap-16 py-2">
          {marqueeItems.map((item, index) => {
            const LogoComp = item.Component;
            return (
              <div
                key={`${item.id}-${index}`}
                className="flex items-center shrink-0 hover:scale-110 transition-transform duration-200 cursor-pointer"
              >
                <LogoComp />
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Subtitle */}
      <div className="text-center mt-7">
        <p className="text-[11px] font-mono tracking-widest text-slate-400 uppercase">
          {isVi
            ? "NỀN TẢNG KẾT NỐI NHÂN TÀI & DOANH NGHIỆP BẰNG AI MATCHING VÀ PHỎNG VẤN THÍCH ỨNG"
            : "CONNECTING TALENT & EMPLOYERS WITH SEMANTIC AI MATCHING & ADAPTIVE INTERVIEWS"}
        </p>
      </div>
    </div>
  );
}
