import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Pin the workspace root: a stray package.json in the home folder otherwise
  // makes Turbopack walk up and complain about the lockfile location.
  turbopack: {
    root: import.meta.dirname,
  },
  images: {
    // The PWA icons and OG image are plain static files under /public.
    unoptimized: true,
  },
};

export default nextConfig;
