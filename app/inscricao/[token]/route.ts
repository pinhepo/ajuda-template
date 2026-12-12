import { NextResponse } from "next/server";
import { hashDoToken, tokenPlausivel } from "@/lib/acesso";
import { pessoaPorAcesso } from "@/lib/regras";
import { abrirSessaoMinha, sessaoDisponivel } from "@/lib/sessao";
import { lerDb } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Link pessoal antigo (/inscricao/<token>): continua valendo. Quem abre entra direto em "Minha doação".
 * O link é um segredo: nada de cache, indexação nem cabeçalho de origem.
 */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  let destino = "/minha?link=invalido";
  if (tokenPlausivel(token) && sessaoDisponivel()) {
    try {
      const p = pessoaPorAcesso(await lerDb(), hashDoToken(token));
      if (p) {
        await abrirSessaoMinha(p.id);
        destino = "/minha";
      }
    } catch (e) {
      console.error("inscricao.link", e);
    }
  } else if (tokenPlausivel(token)) {
    destino = "/minha";
  }
  const r = NextResponse.redirect(new URL(destino, req.url), 303);
  r.headers.set("referrer-policy", "no-referrer");
  r.headers.set("cache-control", "no-store");
  r.headers.set("x-robots-tag", "noindex, nofollow");
  return r;
}
