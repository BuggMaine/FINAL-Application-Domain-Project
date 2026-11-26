import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The website is plain files, no Node server: `npm run build` writes them to the "out" folder,
  // and that folder's contents are uploaded to https://www.drnos.com/OrderApp/
  output: 'export',
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '/OrderApp', // keep in step with app/lib/paths.ts
  trailingSlash: true, // /OrderApp/cart/ is a real folder with an index.html, which every web host can serve
  images: { unoptimized: true },
  typescript: {
    ignoreBuildErrors: true,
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