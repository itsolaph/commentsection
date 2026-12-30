import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "commentsection-alxe.onrender.com" }],
        destination: "https://commentsection-rho.vercel.app/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
