import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    // The game itself is a static client app under /public/game; serve it at the site root.
    return { beforeFiles: [{ source: "/", destination: "/game/index.html" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      { source: "/game/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }] },
    ];
  },
};

export default nextConfig;
