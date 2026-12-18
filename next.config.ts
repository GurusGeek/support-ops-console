import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Live ops data. Caching the queue would show a reviewer a stale decision.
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
