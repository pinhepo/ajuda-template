import { ImageResponse } from "next/og";
import { DOACAO, NOME_DO_SITE, O_PACIENTE_MAIUSCULO } from "@/lib/campanha";

// Imagem que aparece quando o link do site é compartilhado (WhatsApp, Instagram...). Montada com os dados de campanha.config.ts.
export const alt = `${NOME_DO_SITE}: ${O_PACIENTE_MAIUSCULO} precisa de ${DOACAO}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagem() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#EFE9DD", color: "#17130F" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 34, color: "#E2492B", letterSpacing: 2 }}>♥ {NOME_DO_SITE.toUpperCase()}</div>
        <div style={{ display: "flex", fontSize: 96, fontWeight: 800, lineHeight: 1.05, marginTop: 28 }}>
          {O_PACIENTE_MAIUSCULO} precisa de {DOACAO} todos os dias
        </div>
        <div style={{ display: "flex", fontSize: 40, marginTop: 36, color: "#5b5348" }}>Escolha o seu dia e ajude.</div>
      </div>
    ),
    size,
  );
}
