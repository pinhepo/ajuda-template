// Imagem de prévia do link de uma foto da galeria (1200×630): a foto de um lado, o agradecimento do outro.
// É o que aparece quando o link /obrigado?f=… é colado no WhatsApp, Instagram, X, iMessage… Só para fotos aprovadas.
import { ImageResponse } from "next/og";
import { lerDb, lerMomento } from "@/lib/db";
import { nomeNaGaleria } from "@/lib/galeria";
import { SITE_CURTO } from "@/lib/campanha";
import { DOACAO, MARCA, PELO_PACIENTE } from "@/lib/campanha";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  const negado = () => new Response(null, { status: 404 });
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(pid)) return negado();
  const dona = (await lerDb()).pessoas.find((p) => p.momento?.pid === pid);
  const m = dona?.momento;
  if (!dona || !m || m.status !== "aprovado" || !dona.doou) return negado();
  const foto = await lerMomento(pid);
  if (!foto) return negado();
  const nome = nomeNaGaleria(dona, m);
  const frase = m.frase.length > 110 ? m.frase.slice(0, 107).trimEnd() + "…" : m.frase;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#efe9dd", color: "#17130f" }}>
        <div style={{ display: "flex", width: 630, height: 630 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto} width={630} height={630} alt="" style={{ objectFit: "cover", width: 630, height: 630 }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "0 56px" }}>
          <div style={{ display: "flex", color: "#e2492b", fontSize: 28, fontWeight: 700, letterSpacing: 4 }}>{MARCA.toUpperCase()}</div>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.02, marginTop: 18 }}>{nome ? `${nome} doou ${DOACAO}` : `Alguém doou ${DOACAO}`}</div>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, marginTop: 10, color: "#e2492b" }}>{PELO_PACIENTE}</div>
          {frase && <div style={{ display: "flex", fontSize: 28, marginTop: 28, color: "#5d544b", fontStyle: "italic" }}>{`“${frase}”`}</div>}
          <div style={{ display: "flex", fontSize: 26, marginTop: 36, color: "#17130f", fontWeight: 700 }}>{`Doe você também · ${SITE_CURTO}`}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "cache-control": "public, max-age=3600, stale-while-revalidate=86400", "x-content-type-options": "nosniff" },
    },
  );
}
