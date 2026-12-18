import type { NextConfig } from "next";
import { campanha } from "./campanha.config";

// Endereço público do site: variável NEXT_PUBLIC_SITE_URL > "siteUrl" do campanha.config.ts > endereço do projeto na Vercel.
const enderecoDaVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || campanha.siteUrl.trim() || enderecoDaVercel;

const config: NextConfig = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_SITE_URL: siteUrl },
  // Nenhuma página do site precisa abrir dentro de outra (evita clickjacking, principalmente na gestão).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default config;
