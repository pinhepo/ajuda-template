import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { dentroDoLimite, origemDe } from "@/lib/limite";
import { ErroDeUso, ErroJaCadastrado, cadastrarDoador, cadastrarMotorista, visaoMinha } from "@/lib/regras";
import { abrirSessaoMinha, sessaoDisponivel } from "@/lib/sessao";
import { mudarDb } from "@/lib/store";
import type { CadastroEntrada } from "@/lib/types";

export const dynamic = "force-dynamic";

/** POST { tipo: "doar" | "carona", ... }. O cadastro já deixa a pessoa logada em "Minha doação". */
export async function POST(req: Request) {
  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "Cadastro inválido." }, { status: 400 });
  }

  // Campo-isca: gente de verdade não preenche. Finge sucesso para o robô.
  if (typeof corpo.site === "string" && corpo.site.length > 0) {
    return NextResponse.json({ ok: true, pessoa: null });
  }
  if (!dentroDoLimite(`cadastro:${origemDe(req)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ erro: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo." }, { status: 429 });
  }

  const tipo = corpo.tipo === "carona" ? "carona" : "doar";
  const entrada = corpo as unknown as CadastroEntrada;
  try {
    const { db, resultado } = await mudarDb((db) =>
      tipo === "carona" ? cadastrarMotorista(db, entrada) : { pessoa: cadastrarDoador(db, entrada), junto: false },
    );
    revalidatePath("/");
    if (sessaoDisponivel()) await abrirSessaoMinha(resultado.pessoa.id);
    return NextResponse.json({ ok: true, junto: resultado.junto, pessoa: visaoMinha(db, resultado.pessoa) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ErroDeUso) {
      // a recusa pode ser por dia que acabou de fechar: a página pública precisa mostrar isso já
      revalidatePath("/");
      return NextResponse.json({ erro: e.message, jaTemCadastro: e instanceof ErroJaCadastrado }, { status: e instanceof ErroJaCadastrado ? 409 : 400 });
    }
    console.error("cadastro", e);
    return NextResponse.json({ erro: "Não deu para salvar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
