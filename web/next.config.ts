import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off for now: almost every page depends on the signed-in user.
  // Turn it on later for public pages once the app has settled.
  poweredByHeader: false,
  experimental: {
    // Order exports can have thousands of rows; the upload sends only the columns it needs.
    // Vercel accepts at most 4.5 MB per request, so stay under it (the upload page checks the size first).
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
