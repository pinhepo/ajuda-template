// Utilitários comuns às rotas da gestão (somente servidor).
import "server-only";
import { NextResponse } from "next/server";
import { criarCopia, listarCopias } from "@/lib/db";
import { usuarioGestao } from "@/lib/sessao";

/** Erro de entrada inválida: vira 400 { erro }. */
export class ErroGestao extends Error {
  constructor(
    mensagem: string,
    public status = 400,
  ) {
    super(mensagem);
  }
}

export const semCache = { "cache-control": "no-store" };

export function respostaErro(e: unknown) {
  if (e instanceof ErroGestao) return NextResponse.json({ erro: e.message }, { status: e.status, headers: semCache });
  console.error("[gestao]", e);
  const msg = e instanceof Error && e.message ? e.message : "Não deu para salvar agora.";
  return NextResponse.json({ erro: msg }, { status: 500, headers: semCache });
}

export const naoAutorizado = () =>
  NextResponse.json({ erro: "Entre de novo para continuar." }, { status: 401, headers: semCache });

export async function exigirUsuario() {
  return usuarioGestao();
}

const MOTIVO_AUTO = "Automática";

/**
 * Cópia automática antes de alterar: uma por hora em alterações comuns,
 * e no máximo uma a cada 10 minutos antes de alterações que apagam dados.
 */
export async function copiaAutomatica(destrutiva: boolean, detalhe: string) {
  try {
    const copias = await listarCopias();
    const ultima = copias.find((c) => c.motivo.startsWith(MOTIVO_AUTO));
    const idade = ultima ? Date.now() - Date.parse(ultima.criadaEm) : Infinity;
    const limite = destrutiva ? 10 * 60 * 1000 : 60 * 60 * 1000;
    if (idade >= limite) await criarCopia(`${MOTIVO_AUTO} · antes de ${detalhe}`);
  } catch (e) {
    // A cópia nunca deve impedir a alteração.
    console.error("[gestao] cópia automática falhou", e);
  }
}
