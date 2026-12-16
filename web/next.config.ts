import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components is off for now: almost every page depends on the signed-in user.
  // Turn it on later for public pages once the app has settled.
  poweredByHeader: false,
};

export default nextConfig;
