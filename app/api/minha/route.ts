import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { dentroDoLimite, origemDe } from "@/lib/limite";
import { ErroDeUso, mudarMinha, pessoasPorWhats, visaoMinha } from "@/lib/regras";
import { abrirSessaoMinha, fecharSessaoMinha, hashDoCodigo, pessoaDaSessao, sessaoDisponivel } from "@/lib/sessao";
import { lerDb, mudarDb } from "@/lib/store";
import type { MudancaMinha } from "@/lib/types";

export const dynamic = "force-dynamic";

const SEM_CACHE = { "cache-control": "no-store" };
const json = (corpo: unknown, status = 200) => NextResponse.json(corpo, { status, headers: SEM_CACHE });
const semSessao = () => json({ erro: "Você saiu. Entre de novo com o seu WhatsApp.", semSessao: true }, 401);

/** Quem está logado e o que ela vê; `pessoa: null` se ninguém. */
export async function GET() {
  const id = await pessoaDaSessao();
  if (!id) return json({ pessoa: null, entrada: sessaoDisponivel() });
  try {
    const db = await lerDb();
    const p = db.pessoas.find((x) => x.id === id);
    if (!p) {
      await fecharSessaoMinha();
      return json({ pessoa: null, entrada: true });
    }
    return json({ pessoa: visaoMinha(db, p), entrada: true });
  } catch (e) {
    console.error("minha.ler", e);
    return json({ erro: "Não deu para abrir agora. Tente de novo." }, 500);
  }
}

/**
 * Entrar só com o WhatsApp: { whatsapp, id?, codigo? }.
 * Se o número é de mais de uma pessoa, devolve `escolher` (primeiros nomes) e a pessoa responde com o `id`.
 * Preparado para um código de 4 dígitos: se o cadastro tiver `pin`, ele é exigido.
 */
export async function POST(req: Request) {
  if (!sessaoDisponivel()) return json({ erro: "Entrar com o WhatsApp está indisponível agora. Fale com a organização." }, 503);
  if (!dentroDoLimite(`minha:${origemDe(req)}`, 12, 10 * 60_000)) {
    return json({ erro: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo." }, 429);
  }
  const corpo = (await req.json().catch(() => null)) as { whatsapp?: unknown; id?: unknown; codigo?: unknown } | null;
  if (!corpo || typeof corpo.whatsapp !== "string") return json({ erro: "Informe o WhatsApp com DDD." }, 400);

  try {
    const db = await lerDb();
    const achadas = pessoasPorWhats(db, corpo.whatsapp);
    if (achadas.length === 0) {
      return json({ erro: "Não achei esse WhatsApp na lista. Confira o número ou faça o seu cadastro." }, 404);
    }
    if (achadas.length > 1 && typeof corpo.id !== "string") {
      return json({ escolher: achadas.map((p) => ({ id: p.id, nome: p.nome.trim().split(/\s+/)[0] })) });
    }
    const p = achadas.length === 1 ? achadas[0] : achadas.find((x) => x.id === corpo.id);
    if (!p) return json({ erro: "Não achei esse cadastro." }, 404);
    if (p.pin) {
      if (typeof corpo.codigo !== "string") return json({ pedeCodigo: true });
      if (hashDoCodigo(p.id, corpo.codigo) !== p.pin) return json({ erro: "Código incorreto.", pedeCodigo: true }, 401);
    }
    await abrirSessaoMinha(p.id);
    return json({ pessoa: visaoMinha(db, p), entrada: true });
  } catch (e) {
    console.error("minha.entrar", e);
    return json({ erro: "Não deu para entrar agora. Tente de novo." }, 500);
  }
}

/** Mudanças da própria pessoa: trocar de dia, pedir/dispensar carona, cancelar, editar ou parar a carona. */
export async function PATCH(req: Request) {
  const id = await pessoaDaSessao();
  if (!id) return semSessao();
  const corpo = (await req.json().catch(() => null)) as MudancaMinha | null;
  if (!corpo || typeof corpo.op !== "string") return json({ erro: "Pedido inválido." }, 400);
  try {
    const { db, resultado } = await mudarDb((db) => mudarMinha(db, id, corpo));
    revalidatePath("/");
    return json({ pessoa: visaoMinha(db, resultado), entrada: true });
  } catch (e) {
    if (e instanceof ErroDeUso) {
      revalidatePath("/");
      return json({ erro: e.message }, 400);
    }
    console.error("minha.mudar", e);
    return json({ erro: "Não deu para salvar agora. Tente de novo." }, 500);
  }
}

/** "Sair deste número". */
export async function DELETE() {
  await fecharSessaoMinha();
  return json({ ok: true });
}
