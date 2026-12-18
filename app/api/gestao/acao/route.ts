import { NextResponse } from "next/server";
import { alterarDbComHistorico, lerDb } from "@/lib/db";
import { ACOES_DESTRUTIVAS, aplicarAcao, TIPOS_ACAO } from "./acoes";
import { descreverAcao } from "./descrever";
import { copiaAutomatica, ErroGestao, exigirUsuario, naoAutorizado, respostaErro, semCache } from "../_servidor";

export const dynamic = "force-dynamic";

/** Atualizar: devolve o banco inteiro. */
export async function GET() {
  if (!(await exigirUsuario())) return naoAutorizado();
  return NextResponse.json({ db: await lerDb() }, { headers: semCache });
}

/** Sem corpo = atualizar; com { tipo, ... } = aplica a ação e devolve { db }. */
export async function POST(req: Request) {
  const usuario = await exigirUsuario();
  if (!usuario) return naoAutorizado();
  try {
    const bruto = await req.text();
    if (!bruto.trim()) return NextResponse.json({ db: await lerDb() }, { headers: semCache });
    let corpo: unknown;
    try {
      corpo = JSON.parse(bruto);
    } catch {
      throw new ErroGestao("Pedido inválido.");
    }
    if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) throw new ErroGestao("Pedido inválido.");
    const c = corpo as Record<string, unknown>;
    if (!TIPOS_ACAO.includes(c.tipo as (typeof TIPOS_ACAO)[number])) throw new ErroGestao("Ação desconhecida.");
    const tipo = c.tipo as string;
    await copiaAutomatica(tipo in ACOES_DESTRUTIVAS, ACOES_DESTRUTIVAS[tipo] ?? "alterar pelo painel");
    const { db, resultado, entrada } = await alterarDbComHistorico((d) => aplicarAcao(d, c), {
      usuario,
      tipo,
      descrever: (antes, depois) => descreverAcao(antes, depois, c),
    });
    // `feito`: o balão "Desfazer" da gestão (12.44).
    return NextResponse.json({ db, ...(resultado ?? {}), feito: entrada ? { id: entrada.id, texto: entrada.texto } : null }, { headers: semCache });
  } catch (e) {
    return respostaErro(e);
  }
}
