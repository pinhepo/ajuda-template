// Foto do momento da doação. Pública só depois de aprovada; antes, só a gestão e a própria pessoa.
import { NextResponse } from "next/server";
import { lerDb, lerMomento } from "@/lib/db";
import { usuarioGestao, whatsappDaSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  const negado = () => new NextResponse(null, { status: 404 });
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(pid)) return negado();
  const db = await lerDb();
  const dona = db.pessoas.find((p) => p.momento?.pid === pid);
  const m = dona?.momento;
  if (!dona || !m) return negado();
  const publica = m.status === "aprovado" && dona.doou;
  if (!publica) {
    const w = dona.whatsapp ? await whatsappDaSessao() : null;
    if (!(await usuarioGestao()) && !(w && w === dona.whatsapp)) return negado();
  }
  const foto = await lerMomento(pid);
  if (!foto) return negado();
  return new NextResponse(Buffer.from(foto.slice(23), "base64"), {
    headers: {
      "content-type": "image/jpeg",
      // O endereço traz a versão (?v=): foto aprovada pode ficar em cache; a que ainda não é pública, não.
      "cache-control": publica ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
