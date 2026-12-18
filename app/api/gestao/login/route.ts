import { NextResponse } from "next/server";
import { excedeu } from "@/lib/limite";
import { conferirSenha, entrarGestao, sairGestao } from "@/lib/sessao";
import { semCache } from "../_servidor";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (excedeu(req, "gestao", 8, 10 * 60_000))
    return NextResponse.json({ erro: "Muitas tentativas. Espere alguns minutos." }, { status: 429, headers: semCache });
  const corpo = (await req.json().catch(() => null)) as { usuario?: unknown; senha?: unknown } | null;
  const usuario = typeof corpo?.usuario === "string" ? corpo.usuario.trim() : "";
  const senha = typeof corpo?.senha === "string" ? corpo.senha : "";
  if (!usuario || !senha)
    return NextResponse.json({ erro: "Preencha usuário e senha." }, { status: 400, headers: semCache });
  const quem = conferirSenha(usuario, senha);
  if (!quem) {
    // Pequena espera para atrasar tentativas em sequência.
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ erro: "Usuário ou senha incorretos." }, { status: 401, headers: semCache });
  }
  await entrarGestao(quem);
  return NextResponse.json({ ok: true, usuario: quem }, { headers: semCache });
}

export async function DELETE() {
  await sairGestao();
  return NextResponse.json({ ok: true }, { headers: semCache });
}
