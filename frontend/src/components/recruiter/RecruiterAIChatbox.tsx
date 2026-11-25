"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { X, Bot, RotateCcw, ArrowRight } from "lucide-react";
import { assistantChatApi } from "@/lib/api/assistant";
import { useAppStore } from "@/store/useAppStore";

interface ChatMessage {
  id: string;
  sender: "ai" | "user";
  text: string;
  timestamp: string;
  link?: string;
  linkText?: string;
  isError?: boolean;
}

interface RecruiterAIChatboxProps {
  isOpen?: boolean;
  onOpen?: () => void;
  onClose?: () => void;
  initialPrompt?: string;
  recruiterName?: string;
  companyName?: string;
  contextData?: Record<string, unknown>;
}

export function RecruiterAIChatbox({
  isOpen: externalIsOpen,
  onOpen: externalOnOpen,
  onClose: externalOnClose,
  initialPrompt,
  recruiterName,
  companyName,
  contextData,
}: RecruiterAIChatboxProps) {
  const { language } = useAppStore();
  const isVi = language === "vi";
  const displayName = recruiterName?.trim() || (isVi ? "Nhà tuyển dụng" : "Recruiter");
  const displayCompany = companyName?.trim() || (isVi ? "Doanh nghiệp của bạn" : "Your Company");

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isControlled = externalIsOpen !== undefined;
  const isMascotOpen = isControlled ? externalIsOpen : internalIsOpen;

  const handleOpen = () => {
    if (isControlled) {
      externalOnOpen?.();
    } else {
      setInternalIsOpen(true);
    }
  };

  const handleClose = () => {
    if (isControlled) {
      externalOnClose?.();
    } else {
      setInternalIsOpen(false);
    }
  };

  const handleToggle = () => {
    if (isMascotOpen) {
      handleClose();
    } else {
      handleOpen();
    }
  };

  const [chatInput, setChatInput] = useState("");
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const lastInitialPromptRef = useRef<string>("");

  const buildWelcomeMessage = (): ChatMessage => ({
    id: "msg-welcome",
    sender: "ai",
    text: isVi
      ? `Xin chào ${displayName}. Tôi là Trợ lý AI Tuyển dụng (Gemini) hỗ trợ ${displayCompany}. Tôi có thể giúp bạn soạn câu hỏi phỏng vấn, tối ưu mô tả công việc (JD), hoặc gợi ý tiêu chí sàng lọc ứng viên.`
      : `Hello ${displayName}. I am the Gemini Recruitment Assistant for ${displayCompany}. I can help draft interview questions, optimize job descriptions, or suggest candidate screening criteria.`,
    timestamp: isVi ? "Vừa xong" : "Just now",
    link: "/recruiter/applicants",
    linkText: isVi ? "Xem danh sách ứng viên" : "View applicants",
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([buildWelcomeMessage()]);

  const chatSuggestions = isVi
    ? [
        "Gợi ý bộ câu hỏi phỏng vấn kỹ thuật",
        "Đề xuất khung JD thu hút ứng viên",
        "Viết email mời phỏng vấn chuyên nghiệp",
        "Cách đánh giá ứng viên có khoảng trống kỹ năng",
      ]
    : [
        "Suggest technical interview questions",
        "Draft an engaging JD structure",
        "Write an interview invitation email",
        "How to evaluate candidate skill gaps",
      ];

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() !== "" && initialPrompt !== lastInitialPromptRef.current) {
      lastInitialPromptRef.current = initialPrompt;
      handleOpen();
      void handleSendChatMessage(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  useEffect(() => {
    if (isMascotOpen) {
      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  }, [chatMessages, isMascotOpen]);

  const handleSendChatMessage = async (textToSend?: string) => {
    const messageText = (textToSend || chatInput).trim();
    if (!messageText || isAiTyping) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: messageText,
      timestamp: isVi ? "Vừa xong" : "Just now",
    };

    const history = chatMessages
      .filter((m) => m.id !== "msg-welcome" && !m.isError)
      .slice(-8)
      .map((m) => ({
        role: (m.sender === "user" ? "user" : "assistant") as "user" | "assistant",
        content: m.text,
      }));

    setChatMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setChatInput("");
    setIsAiTyping(true);

    try {
      const res = await assistantChatApi({
        message: messageText,
        role: "recruiter",
        language: isVi ? "vi" : "en",
        history,
        context: {
          recruiterName: displayName,
          companyName: displayCompany,
          ...(contextData || {}),
        },
      });

      const lower = messageText.toLowerCase();
      let link: string | undefined;
      let linkText: string | undefined;
      if (lower.includes("jd") || lower.includes("mô tả")) {
        link = "/recruiter/jobs/new";
        linkText = isVi ? "Mở trang Đăng tin tuyển dụng" : "Open Post Job page";
      } else if (lower.includes("ứng viên") || lower.includes("applicant") || lower.includes("sàng lọc")) {
        link = "/recruiter/applicants";
        linkText = isVi ? "Xem bảng xếp hạng ứng viên" : "View ranked applicants";
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: res.reply || (isVi ? "Không nhận được phản hồi từ AI." : "No reply received from AI."),
          timestamp: isVi ? "Vừa xong" : "Just now",
          link,
          linkText,
        },
      ]);
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          sender: "ai",
          text:
            err?.message ||
            (isVi
              ? "Trợ lý AI tạm thời không thể kết nối đến Gemini. Vui lòng thử lại sau."
              : "AI Assistant is temporarily unable to reach Gemini. Please try again later."),
          timestamp: isVi ? "Vừa xong" : "Just now",
          isError: true,
        },
      ]);
    } finally {
      setIsAiTyping(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    lastInitialPromptRef.current = "";
    setChatMessages([buildWelcomeMessage()]);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {isMascotOpen && (
        <div className="mb-3 w-[340px] sm:w-[400px] h-[520px] bg-white rounded-xl shadow-xl border border-zinc-300 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="px-4 py-3 bg-zinc-950 text-white flex items-center justify-between shrink-0">
            <div>
              <div className="text-xs font-bold tracking-tight">
                {isVi ? "Trợ lý AI Tuyển dụng (Gemini)" : "Recruitment AI Assistant (Gemini)"}
              </div>
              <div className="text-[10px] text-zinc-400 font-mono truncate max-w-[240px]">
                {displayCompany}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                className="w-7 h-7 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
                title={isVi ? "Làm mới" : "Reset"}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-7 h-7 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
                title={isVi ? "Đóng" : "Close"}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-zinc-50 font-sans">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] text-xs leading-relaxed p-3 rounded-lg ${
                    msg.sender === "user"
                      ? "bg-zinc-950 text-white"
                      : msg.isError
                      ? "bg-rose-50 text-rose-800 border border-rose-200"
                      : "bg-white text-zinc-900 border border-zinc-200"
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.text}</p>

                  {msg.link && (
                    <Link
                      href={msg.link}
                      onClick={handleClose}
                      className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-600"
                    >
                      <span>{msg.linkText}</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}

                  <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-400 border-t border-zinc-100 pt-1">
                    <span>{msg.timestamp}</span>
                    {msg.sender === "ai" && !msg.isError && (
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="hover:text-zinc-700 ml-2 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <span className="text-zinc-900 font-medium">{isVi ? "Đã chép" : "Copied"}</span>
                        ) : isVi ? (
                          "Sao chép"
                        ) : (
                          "Copy"
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isAiTyping && (
              <div className="text-[11px] text-zinc-500 italic">
                {isVi ? "Gemini AI đang soạn thảo câu trả lời..." : "Gemini AI is thinking..."}
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          <div className="px-3 py-2 bg-white border-t border-zinc-200">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {chatSuggestions.map((sug, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isAiTyping}
                  onClick={() => handleSendChatMessage(sug)}
                  className="shrink-0 px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 text-zinc-700 text-[11px] rounded border border-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendChatMessage();
            }}
            className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={isAiTyping}
              placeholder={isVi ? "Nhập nội dung cần hỗ trợ..." : "Ask hiring assistant..."}
              className="flex-1 bg-white border border-zinc-300 rounded-md px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-900 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || isAiTyping}
              className="px-3 py-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-300 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              {isVi ? "Gửi" : "Send"}
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={handleToggle}
        className="w-12 h-12 rounded-full bg-zinc-950 hover:bg-black text-white shadow-xl hover:shadow-2xl border border-zinc-800 hover:border-zinc-600 transition-all duration-200 hover:scale-105 active:scale-90 cursor-pointer flex items-center justify-center relative group"
        title={isVi ? "Trợ lý AI tuyển dụng" : "Recruitment AI Assistant"}
        aria-label={isVi ? "Trợ lý AI tuyển dụng" : "Recruitment AI Assistant"}
      >
        <span className="absolute right-full mr-3 px-2.5 py-1 bg-zinc-900/95 backdrop-blur-xs text-white text-[11px] font-medium rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-all duration-150 pointer-events-none shadow-lg border border-zinc-800 -translate-x-1 group-hover:translate-x-0">
          {isVi ? "Hỏi AI Assistant" : "Ask AI Assistant"}
        </span>
        <span className="absolute top-1 right-1 flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border-2 border-zinc-950"></span>
        </span>
        {isMascotOpen ? (
          <X className="w-5 h-5 text-white transition-transform duration-200 rotate-0 hover:rotate-90" />
        ) : (
          <Bot className="w-5 h-5 text-white group-hover:scale-110 transition-transform duration-200" />
        )}
      </button>
    </div>
  );
}
