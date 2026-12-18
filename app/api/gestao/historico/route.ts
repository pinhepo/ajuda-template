// Histórico geral da gestão (12.44): GET lista; POST { desfazer: id } volta a alteração.
import { NextResponse } from "next/server";
import { desfazer, ErroDesfazer, lerDb, listarHistorico } from "@/lib/db";
import { ErroGestao, exigirUsuario, naoAutorizado, respostaErro, semCache } from "../_servidor";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await exigirUsuario())) return naoAutorizado();
  const [lista, db] = await Promise.all([listarHistorico(), lerDb()]);
  // Mudanças feitas pelas próprias pessoas no site (ficam no histórico de cada cadastro).
  const site = db.pessoas.flatMap((p) =>
    (p.historico ?? []).filter((h) => h.site).map((h) => ({ id: `s-${p.id}-${h.em}`, em: h.em, usuario: "", tipo: "site", texto: `${p.nome}: ${h.texto.replace(/\b\d{4}-(\d{2})-(\d{2})\b/g, "$2/$1")}`, pessoaId: p.id })),
  );
  const gestao = lista.map(({ marca: _m, ...e }) => e);
  const tudo = [...gestao, ...site].sort((a, b) => b.em.localeCompare(a.em)).slice(0, 400);
  // Só a mais recente que ainda não foi desfeita pode ser desfeita (o servidor confere de novo).
  return NextResponse.json({ historico: tudo }, { headers: semCache });
}

export async function POST(req: Request) {
  const usuario = await exigirUsuario();
  if (!usuario) return naoAutorizado();
  try {
    const c = (await req.json().catch(() => ({}))) as { desfazer?: unknown };
    if (typeof c.desfazer !== "string") throw new ErroGestao("Pedido inválido.");
    try {
      const { db, entrada } = await desfazer(c.desfazer, usuario);
      return NextResponse.json({ db, feito: { id: entrada.id, texto: entrada.texto, desfazer: false } }, { headers: semCache });
    } catch (e) {
      if (e instanceof ErroDesfazer) throw new ErroGestao(e.message, 409);
      throw e;
    }
  } catch (e) {
    return respostaErro(e);
  }
}
