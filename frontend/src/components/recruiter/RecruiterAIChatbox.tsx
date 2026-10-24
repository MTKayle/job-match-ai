"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  X,
  Send,
  Bot,
  Copy,
  Check,
  RotateCcw,
  ArrowRight,
  MessageSquare
} from "lucide-react";

interface ChatMessage {
  id: string;
  sender: "ai" | "user";
  text: string;
  timestamp: string;
  link?: string;
  linkText?: string;
}

interface RecruiterAIChatboxProps {
  isOpen?: boolean;
  onOpen?: () => void;
  onClose?: () => void;
  initialPrompt?: string;
  recruiterName?: string;
  companyName?: string;
}

export function RecruiterAIChatbox({
  isOpen: externalIsOpen,
  onOpen: externalOnOpen,
  onClose: externalOnClose,
  initialPrompt,
  recruiterName = "Lương Minh Tân",
  companyName = "FPT Software & AI Hub",
}: RecruiterAIChatboxProps) {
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

  const initialMessages: ChatMessage[] = [
    {
      id: "msg-welcome",
      sender: "ai",
      text: `Xin chào ${recruiterName}. Tôi là Trợ lý AI Hỗ trợ Tuyển dụng của ${companyName}. Tôi có thể hỗ trợ bạn soạn thảo câu hỏi phỏng vấn, tạo nhanh bản mô tả công việc (JD), hoặc viết email liên hệ ứng viên.`,
      timestamp: "Vừa xong",
      link: "/recruiter/applicants",
      linkText: "Xem ứng viên Match ≥ 85%",
    },
  ];

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialMessages);

  const chatSuggestions = [
    "Gợi ý câu hỏi phỏng vấn Frontend",
    "Soạn JD vị trí AI Engineer",
    "Viết email mời phỏng vấn",
    "Phân tích khoảng cách kỹ năng ứng viên",
  ];

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() !== "") {
      handleOpen();
      handleSendChatMessage(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => {
    if (isMascotOpen) {
      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  }, [chatMessages, isMascotOpen]);

  const handleSendChatMessage = async (textToSend?: string) => {
    const messageText = textToSend || chatInput;
    if (!messageText.trim() || isAiTyping) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: messageText.trim(),
      timestamp: "Vừa xong",
    };

    setChatMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setChatInput("");
    setIsAiTyping(true);

    setTimeout(() => {
      let aiReply = "";
      let link: string | undefined = undefined;
      let linkText: string | undefined = undefined;

      const lower = messageText.toLowerCase();

      if (lower.includes("phỏng vấn") || lower.includes("câu hỏi")) {
        aiReply = `Bộ 4 câu hỏi phỏng vấn kỹ thuật đề xuất:\n\n1. Bạn tối ưu hóa Core Web Vitals và hiệu năng kết xuất trong Next.js (SSR / ISR) bằng những kỹ thuật cụ thể nào?\n2. Khi quản lý trạng thái phức tạp, bạn ưu tiên dùng Zustand hay React Context? Nêu rõ lý do và ranh giới áp dụng.\n3. Hãy chia sẻ một sự cố rò rỉ bộ nhớ (Memory Leak) bạn từng gặp và cách bạn debug giải quyết.\n4. Bạn đã từng tích hợp mô hình ngôn ngữ lớn (LLM Streaming) vào ứng dụng Web chưa? Thách thức lớn nhất là gì?`;
      } else if (lower.includes("jd") || lower.includes("mô tả")) {
        aiReply = `Đề cương bản mô tả công việc (JD):\n\n• Vị trí: Senior Frontend Engineer (React / Next.js)\n• Mức lương: 28,000,000 - 45,000,000 VND\n• Yêu cầu cốt lõi: 3+ năm kinh nghiệm React, TypeScript, Tailwind CSS, RESTful API, nắm vững State Management.\n• Đãi ngộ: Làm việc Hybrid, MacBook Pro M3, Bảo hiểm sức khỏe VIP, Thưởng dự án.`;
        link = "/recruiter/jobs/new";
        linkText = "Mở trang Đăng tin tuyển dụng";
      } else if (lower.includes("email") || lower.includes("thư")) {
        aiReply = `Mẫu email mời phỏng vấn:\n\nTiêu đề: [${companyName}] Thư mời tham gia phỏng vấn vị trí Senior Frontend Engineer\n\nChào bạn,\n\nBộ phận Tuyển dụng ${companyName} rất ấn tượng với hồ sơ của bạn. Chúng tôi trân trọng mời bạn tham gia buổi phỏng vấn trực tuyến vòng kỹ thuật vào lúc 14:30 ngày mai qua Google Meet.\n\nVui lòng xác nhận sự có mặt của bạn bằng cách phản hồi email này.\n\nTrân trọng,\nĐội ngũ Tuyển dụng ${companyName}`;
      } else {
        aiReply = `Tôi đã ghi nhận yêu cầu của bạn về "${messageText}". Hệ thống đang phân tích dữ liệu tuyển dụng từ ${companyName} để đưa ra phản hồi chính xác nhất.`;
      }

      const aiMessage: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: aiReply,
        timestamp: "Vừa xong",
        link,
        linkText,
      };

      setChatMessages((prev) => [...prev, aiMessage]);
      setIsAiTyping(false);
    }, 700);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    setChatMessages(initialMessages);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Pop-up Window */}
      {isMascotOpen && (
        <div className="mb-3 w-[340px] sm:w-[400px] h-[520px] bg-white rounded-xl shadow-xl border border-zinc-300 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
          {/* Header (Minimal Black) */}
          <div className="px-4 py-3 bg-zinc-950 text-white flex items-center justify-between shrink-0">
            <div>
              <div className="text-xs font-bold tracking-tight">Trợ lý AI Tuyển dụng</div>
              <div className="text-[10px] text-zinc-400 font-mono">
                {companyName}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                className="w-7 h-7 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors"
                title="Làm mới"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-7 h-7 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Chat Stream */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-zinc-50 font-sans">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] text-xs leading-relaxed p-3 rounded-lg ${
                    msg.sender === "user"
                      ? "bg-zinc-950 text-white"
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
                    {msg.sender === "ai" && (
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="hover:text-zinc-700 ml-2"
                      >
                        {copiedId === msg.id ? (
                          <span className="text-zinc-900 font-medium">Đã chép</span>
                        ) : (
                          "Sao chép"
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isAiTyping && (
              <div className="text-[11px] text-zinc-500 italic">
                AI đang soạn thảo câu trả lời...
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Suggestion Chips */}
          <div className="px-3 py-2 bg-white border-t border-zinc-200">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {chatSuggestions.map((sug, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendChatMessage(sug)}
                  className="shrink-0 px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[11px] rounded border border-zinc-200 transition-colors whitespace-nowrap"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChatMessage();
            }}
            className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Nhập nội dung cần hỗ trợ..."
              className="flex-1 bg-white border border-zinc-300 rounded-md px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || isAiTyping}
              className="px-3 py-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-300 text-white text-xs font-medium transition-colors"
            >
              Gửi
            </button>
          </form>
        </div>
      )}

      {/* Floating Minimal Trigger Button (Black & White style) */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-12 h-12 rounded-full bg-zinc-950 hover:bg-black text-white shadow-xl hover:shadow-2xl border border-zinc-800 hover:border-zinc-600 transition-all duration-200 hover:scale-105 active:scale-90 cursor-pointer flex items-center justify-center relative group"
        title="Trợ lý AI tuyển dụng"
        aria-label="Trợ lý AI tuyển dụng"
      >
        <span className="absolute right-full mr-3 px-2.5 py-1 bg-zinc-900/95 backdrop-blur-xs text-white text-[11px] font-medium rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-all duration-150 pointer-events-none shadow-lg border border-zinc-800 -translate-x-1 group-hover:translate-x-0">
          Hỏi AI Assistant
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
