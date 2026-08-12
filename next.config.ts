import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Leave room for multipart framing around the route's 8 MB image limit.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
