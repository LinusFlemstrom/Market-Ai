import type { NextConfig } from "next";

const API_URL = (process.env.API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // Browsers only talk to the website, which passes API calls on. So TAGR works from any address, such as
  // a phone, without telling the browser where the API runs.
  rewrites: async () => [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }],
  // Recognising a photo may take longer than the default of 30 seconds.
  experimental: { proxyTimeout: 120_000 },
};

export default config;
