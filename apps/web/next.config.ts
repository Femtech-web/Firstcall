import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@firstcall/sdk", "@firstcall/agent"],
  serverExternalPackages: [],
  devIndicators: false,
};

export default config;
