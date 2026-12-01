import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel tự quản lý output serverless/NFT; chỉ bật standalone cho Docker/self-host
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  devIndicators: {
    position: "bottom-right",
  },
};

export default nextConfig;
