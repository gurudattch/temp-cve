import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel manages its own output; standalone is only used for local self-hosting.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
