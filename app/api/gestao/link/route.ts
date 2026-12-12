import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { novoAcesso } from "@/lib/acesso";
import { usuarioDaSessao } from "@/lib/auth";
import { ErroDeUso } from "@/lib/regras";
import { SITE_URL } from "@/lib/site";
import { mudarDb } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Gera um link pessoal novo para uma pessoa: { id }. O anterior deixa de valer.
 * O link só aparece nesta resposta; no banco fica apenas o hash.
 */
export async function POST(req: Request) {
  const usuario = await usuarioDaSessao();
  if (!usuario) return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  const corpo = (await req.json().catch(() => null)) as { id?: unknown } | null;
  if (!corpo || typeof corpo.id !== "string") return NextResponse.json({ erro: "Pessoa inválida." }, { status: 400 });

  try {
    const acesso = novoAcesso();
    const { db } = await mudarDb((db) => {
      const p = db.pessoas.find((x) => x.id === corpo.id);
      if (!p) throw new ErroDeUso("Essa pessoa não existe mais. Atualize a página.");
      p.acesso = acesso.hash;
    });
    console.warn("gestao.link", usuario.id, corpo.id);
    revalidatePath("/");
    // em produção o link usa sempre o endereço oficial; no teste local, o do próprio servidor
    const origem = process.env.VERCEL_ENV === "production" ? SITE_URL : new URL(req.url).origin;
    return NextResponse.json({ url: `${origem}/inscricao/${acesso.token}`, db }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ErroDeUso) return NextResponse.json({ erro: e.message }, { status: 400 });
    console.error("gestao.link", e);
    return NextResponse.json({ erro: "Não deu para gerar o link agora. Tente de novo." }, { status: 500 });
  }
}
