import type { Metadata, Viewport } from "next";
import { Anton, Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./original.css";
import "./novo.css";
import Transicao from "@/components/comum/Transicao";
import { CARONAS_ATIVAS, DOACAO, LOCAL_NOME, MARCA, O_PACIENTE_MAIUSCULO, SITE_URL } from "@/lib/campanha";

const titulo = Anton({ weight: "400", subsets: ["latin"], variable: "--f-titulo" });
const texto = Inter_Tight({ subsets: ["latin"], variable: "--f-texto" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--f-mono" });

const descricao =
  `${O_PACIENTE_MAIUSCULO} precisa de doação de ${DOACAO} todos os dias. Marque seu dia no ${LOCAL_NOME}${CARONAS_ATIVAS ? " e combine a carona" : ""}.`;

export const metadata: Metadata = {
  // base para a imagem de prévia do link (app/opengraph-image.tsx)
  metadataBase: new URL(SITE_URL),
  title: `${MARCA} · Doe ${DOACAO}`,
  description: descricao,
  openGraph: { title: MARCA, description: descricao, locale: "pt_BR", type: "website", url: "/", siteName: MARCA },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#efe9dd",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable} ${mono.variable}`}>
      <body>
        {children}
        <Transicao />
      </body>
    </html>
  );
}
