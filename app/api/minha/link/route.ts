// Link pessoal (gerado na gestão): /api/minha/link?t=... abre "Minha doação" sem pedir código.
import { NextResponse } from "next/server";
import { lerDb } from "@/lib/db";
import { acharPorWhatsapp } from "@/lib/regras";
import { entrarPessoa, lerTokenLink } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = lerTokenLink(url.searchParams.get("t") ?? "");
  const destino = new URL("/minha", url);
  if (token) {
    const db = await lerDb();
    // Vale só a versão mais recente: gerar um link novo na gestão desliga os antigos.
    const atual = Math.max(0, ...acharPorWhatsapp(db, token.whatsapp).map((p) => p.linkVersao ?? 0));
    if (atual > 0 && token.versao === atual) {
      await entrarPessoa(token.whatsapp);
      return NextResponse.redirect(destino, { headers: { "cache-control": "no-store" } });
    }
  }
  destino.searchParams.set("link", "invalido");
  return NextResponse.redirect(destino, { headers: { "cache-control": "no-store" } });
}
