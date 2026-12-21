const devDistDir =
  process.env.CREATORPULSE_PLAYWRIGHT === "1" ? ".next-e2e" : ".next-dev";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  logging: {
    incomingRequests: { ignore: [/\/instagram\/callback/, /\/reset-password/] },
  },
  async headers() {
    return [
      {
        source: "/instagram/callback",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      {
        source: "/reset-password",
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
