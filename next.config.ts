import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  async rewrites() {
    return [{ source: "/:screen(scan|manual|request|p|review|about)/:path*", destination: "/" }];
  },
};

export default config;
