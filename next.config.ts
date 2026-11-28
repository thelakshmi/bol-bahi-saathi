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
  // The voice pipeline streams small JSON payloads; keep the serverless function
  // generous enough for a 15s recording plus the STT round trip.
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
