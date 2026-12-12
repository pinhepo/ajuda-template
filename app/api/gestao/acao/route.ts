import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { usuarioDaSessao } from "@/lib/auth";
import { ErroDeUso, aplicarAcao } from "@/lib/regras";
import { lerDb, mudarDb } from "@/lib/store";
import type { Acao } from "@/lib/types";

export const dynamic = "force-dynamic";

const negado = () => NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });

export async function GET() {
  if (!(await usuarioDaSessao())) return negado();
  try {
    return NextResponse.json({ db: await lerDb() });
  } catch (e) {
    console.error("gestao.ler", e);
    return NextResponse.json({ erro: "Não deu para carregar os dados." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!(await usuarioDaSessao())) return negado();
  const acao = (await req.json().catch(() => null)) as Acao | null;
  if (!acao || typeof acao.tipo !== "string") {
    return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  }
  try {
    // antes de remover alguém ou mudar a configuração, guarda uma cópia (no máximo uma a cada 10 minutos)
    const copia = acao.tipo === "pessoa.remover" ? "remover" : acao.tipo === "config.salvar" ? "config" : undefined;
    const { db } = await mudarDb((db) => aplicarAcao(db, acao), { copia });
    revalidatePath("/");
    return NextResponse.json({ db });
  } catch (e) {
    if (e instanceof ErroDeUso) return NextResponse.json({ erro: e.message }, { status: 400 });
    console.error("gestao.acao", e);
    return NextResponse.json({ erro: "Não deu para salvar agora. Tente de novo." }, { status: 500 });
  }
}
