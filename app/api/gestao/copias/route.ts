import { NextResponse } from "next/server";
import { criarCopia, lerCopia, lerDb, listarCopias, substituirDb } from "@/lib/db";
import { ErroGestao, exigirUsuario, naoAutorizado, respostaErro, semCache } from "../_servidor";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await exigirUsuario())) return naoAutorizado();
  try {
    return NextResponse.json({ copias: await listarCopias() }, { headers: semCache });
  } catch (e) {
    return respostaErro(e);
  }
}

/**
 * { acao: "criar" }              → guarda uma cópia manual agora
 * { acao: "restaurar", id } / { id } → volta o banco para a cópia (guardando antes o estado atual)
 */
export async function POST(req: Request) {
  const usuario = await exigirUsuario();
  if (!usuario) return naoAutorizado();
  try {
    const corpo = ((await req.json().catch(() => null)) ?? {}) as { acao?: unknown; id?: unknown };
    if (corpo.acao === "criar") {
      await criarCopia(`Manual · ${usuario}`);
      return NextResponse.json({ copias: await listarCopias() }, { headers: semCache });
    }
    if (typeof corpo.id !== "string" || !corpo.id) throw new ErroGestao("Escolha uma cópia.");
    const copia = await lerCopia(corpo.id);
    if (!copia) throw new ErroGestao("Essa cópia não existe mais.", 404);
    await criarCopia(`Antes de restaurar · ${usuario}`);
    await substituirDb(copia);
    return NextResponse.json({ db: await lerDb(), copias: await listarCopias() }, { headers: semCache });
  } catch (e) {
    return respostaErro(e);
  }
}
