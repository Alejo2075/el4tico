import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CLAUDE.md holds the project instructions; keep Next.js from writing its own.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Both values are safe in browser code: row level security protects the data.
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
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
