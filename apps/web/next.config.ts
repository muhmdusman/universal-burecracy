import type { NextConfig } from "next";

/**
 * Static-first: `output: "export"` emits a self-contained `out/` folder that any static host can serve.
 * cacheComponents / partialPrefetching are intentionally OFF: they are not supported with static exports.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  transpilePackages: ["@clearpath/schemas", "@clearpath/dag-engine", "@clearpath/redflag-engine", "@clearpath/synthesizer"],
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
