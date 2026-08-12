import type { NextConfig } from "next";

const githubPages = process.env.RESEARCH_OS_GITHUB_PAGES === "1";
const basePath = process.env.NEXT_PUBLIC_RESEARCH_OS_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  ...(githubPages ? {
    output: "export" as const,
    basePath,
    assetPrefix: basePath,
    trailingSlash: true,
    images: { unoptimized: true },
  } : {}),
  experimental: {
    serverActions: {
      // Leave room for multipart framing around the route's 8 MB image limit.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
