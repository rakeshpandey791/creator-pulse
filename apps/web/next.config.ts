import type { NextConfig } from "next";

const devDistDir =
  process.env.CREATORPULSE_PLAYWRIGHT === "1" ? ".next-e2e" : ".next-dev";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  logging: { incomingRequests: { ignore: [/\/instagram\/callback/] } },
  async headers() {
    return [
      {
        source: "/instagram/callback",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  // Each running server needs its own compiled routes and manifests.
  distDir: process.env.NODE_ENV === "development" ? devDistDir : ".next",
};

export default nextConfig;
