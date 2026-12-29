import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CLAUDE.md holds the project instructions; keep Next.js from writing its own.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
