// Gestão põe, troca ou tira a foto de um motorista (12.45).
import { NextResponse } from "next/server";
import { alterarDb, gravarRetrato, validarRetrato } from "@/lib/db";
import { usuarioGestao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await usuarioGestao())) return NextResponse.json({ erro: "Entre de novo na gestão." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const foto = b.foto === null ? null : validarRetrato(b.foto);
  if (b.foto !== null && !foto) return NextResponse.json({ erro: "Foto inválida." }, { status: 400 });
  const { db, resultado } = await alterarDb((db) => {
    const p = db.pessoas.find((x) => x.id === b.id);
    if (!p) return "Pessoa não encontrada.";
    if (foto) p.retrato = new Date().toISOString();
    else delete p.retrato;
    return null;
  }, async (r) => {
    if (r) return false;
    // 12.51: foto gravada dentro da trava, antes do banco; se falhar, nada é salvo.
    await gravarRetrato(String(b.id), foto);
    return true;
  });
  if (resultado) return NextResponse.json({ erro: resultado }, { status: 404 });
  return NextResponse.json({ db });
}
