import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/shared/Navbar";
import { Footer } from "@/components/shared/Footer";
import { AuthModal } from "@/components/shared/AuthModal";
import { AuthInitializer } from "@/components/shared/AuthInitializer";
import { UpgradeModal } from "@/components/shared/UpgradeModal";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "JobMatch AI - Kết nối việc làm & Giả lập phỏng vấn thông minh",
  description: "Hệ thống so khớp CV - Job Description, phân tích Skill Gap và luyện tập phỏng vấn thích ứng bằng AI.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "32x32" },
    ],
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="vi"
      className={`${inter.variable} font-sans h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col bg-[#F9FBFA] text-slate-900 overflow-x-hidden font-sans">
        <AuthInitializer />
        <Navbar />
        <AuthModal />
        <UpgradeModal />
        <main className="flex-1 flex flex-col overflow-x-hidden">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
