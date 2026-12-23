import type { NextConfig } from "next";

/** Địa chỉ backend NestJS mà server Next.js gọi tới (Docker: http://api:4000, local: http://localhost:4000) */
const API = (process.env.API_INTERNAL_URL || "http://localhost:4000").replace(/\/$/, "");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  images: { formats: ["image/avif", "image/webp"] },
  experimental: {
    // form quản trị gửi ảnh & file thiết kế qua Server Actions rồi chuyển tiếp sang backend
    serverActions: { bodySizeLimit: "50mb" },
  },
  // Trình duyệt chỉ làm việc với một domain: /api/* và /media/* được chuyển tiếp sang backend
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      { source: "/media/:path*", destination: `${API}/media/:path*` },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
