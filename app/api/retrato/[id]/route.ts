// Foto do motorista (12.45). Só vê: a gestão, a própria pessoa e quem está num carro FECHADO com ela.
import { NextResponse } from "next/server";
import { lerDb, lerRetrato } from "@/lib/db";
import { usuarioGestao, whatsappDaSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const negado = () => new NextResponse(null, { status: 404 });
  if (!(await usuarioGestao())) {
    const w = await whatsappDaSessao();
    if (!w) return negado();
    const db = await lerDb();
    const minhas = new Set(db.pessoas.filter((p) => p.whatsapp === w).map((p) => p.id));
    const pode =
      minhas.has(id) ||
      // 12.50: precisa estar no carro fechado E continuar nele hoje (quem saiu do carro não vê mais).
      Object.values(db.logistica).some((l) => l.carros?.[id]?.fechado?.passageiros.some((pid) => minhas.has(pid) && l.caronas?.[pid] === id));
    if (!pode) return negado();
  }
  const foto = await lerRetrato(id);
  if (!foto) return negado();
  return new NextResponse(Buffer.from(foto.slice(23), "base64"), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" },
  });
}
