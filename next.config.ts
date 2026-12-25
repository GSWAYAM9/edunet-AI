import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Microphone is used for voice input in MyTuty.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Once CANONICAL_URL is set (e.g. https://educonnect.nilaaai.com), the old Vercel address forwards there.
  async redirects() {
    const canonical = process.env.CANONICAL_URL?.replace(/\/$/, "");
    if (!canonical) return [];
    return [{ source: "/:path*", has: [{ type: "host", value: "principalsnilaaai.vercel.app" }], destination: `${canonical}/:path*`, permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
