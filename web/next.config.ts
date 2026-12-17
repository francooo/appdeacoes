import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // O swing virou a aba Recomendações (ações e FIIs). A query (?ia=..., ?tipo=...) vai junto.
  async redirects() {
    return [{ source: "/swing", destination: "/recomendacoes", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
