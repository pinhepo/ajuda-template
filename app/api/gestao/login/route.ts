import { NextResponse } from "next/server";
import { abrirSessao, conferirLogin, fecharSessao, gestaoConfigurada } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!gestaoConfigurada()) {
    return NextResponse.json({ erro: "O acesso ainda não foi configurado." }, { status: 503 });
  }
  const { usuario, senha } = (await req.json().catch(() => ({}))) as { usuario?: unknown; senha?: unknown };
  const quem = typeof usuario === "string" && typeof senha === "string" ? conferirLogin(usuario, senha) : null;
  if (!quem) {
    await new Promise((r) => setTimeout(r, 900));
    return NextResponse.json({ erro: "Usuário ou senha incorretos." }, { status: 401 });
  }
  await abrirSessao(quem);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await fecharSessao();
  return NextResponse.json({ ok: true });
}
