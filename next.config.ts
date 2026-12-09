import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [60, 65, 75, 80],
    deviceSizes: [384, 640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  poweredByHeader: false,
  compress: true,
  experimental: {
    agentUpgrade: "security",
    optimizePackageImports: ["lucide-react", "motion", "swiper"],
  },
  // Keep Cache Components for App Router performance; production uses .next after build.
  cacheComponents: true,
  partialPrefetching: true,
  // Preserve CSS Module exports; apply the Tailwind loader to global styles only.
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
