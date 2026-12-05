import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The shared package ships TypeScript source, so Next compiles it like the app's own code.
  transpilePackages: ["@cuny-connect/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    instantInsights: {
      // Every page sits behind StageGate, which waits for the browser's Supabase session before rendering it,
      // so no page can prerender past the gate's spinner. Only check pages that opt in with `instant`.
      validationLevel: "manual-warning",
    },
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
