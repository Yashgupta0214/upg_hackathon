import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  experimental: {
    // The agent package uses ESM .js specifiers for its TypeScript source.
    extensionAlias: { ".js": [".js", ".ts", ".tsx"] },
  },
};

export default config;
