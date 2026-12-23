import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This app lives in its own folder with its own lockfile
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
  outputFileTracingIncludes: { "/*": ["./public/fonts/*.woff"] },
  serverExternalPackages: ["@electric-sql/pglite", "pdfkit", "svg-to-pdfkit", "sharp"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
