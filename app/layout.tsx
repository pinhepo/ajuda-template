import type { Metadata, Viewport } from "next";
import { Anton, Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { DESCRICAO_DO_SITE, NOME_DO_SITE } from "@/lib/campanha";
import { SITE_URL } from "@/lib/site";

const titulo = Anton({ weight: "400", subsets: ["latin"], variable: "--f-titulo", display: "swap" });
const texto = Inter_Tight({ subsets: ["latin"], variable: "--f-texto", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--f-mono", display: "swap" });

export const metadata: Metadata = {
  // base para a imagem de prévia do link (app/opengraph-image.tsx)
  metadataBase: new URL(SITE_URL),
  title: NOME_DO_SITE,
  description: DESCRICAO_DO_SITE,
  openGraph: {
    title: NOME_DO_SITE,
    description: DESCRICAO_DO_SITE,
    locale: "pt_BR",
    type: "website",
    url: "/",
    siteName: NOME_DO_SITE,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#EFE9DD", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
