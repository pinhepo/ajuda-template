import { NextResponse } from "next/server";
import { lerDb } from "@/lib/db";
import { confirmarCadastros, enviarModelo, lembrarDia, MODELOS, zapConectado } from "@/lib/zap";
import { copiaAutomatica, ErroGestao, exigirUsuario, naoAutorizado, respostaErro, semCache } from "../_servidor";
import { normalizarFone } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Envios pelo WhatsApp oficial pedidos pela gestão: { tipo: "cadastros", ids } | { tipo: "lembrete", diaId } | { tipo: "teste", numero }. */
export async function POST(req: Request) {
  const usuario = await exigirUsuario();
  if (!usuario) return naoAutorizado();
  try {
    if (!zapConectado()) throw new ErroGestao("O WhatsApp oficial ainda não está conectado (faltam as chaves na Vercel).");
    const c = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!c || typeof c !== "object") throw new ErroGestao("Pedido inválido.");

    if (c.tipo === "teste") {
      const numero = normalizarFone(typeof c.numero === "string" ? c.numero : "");
      if (numero.length < 10 || numero.length > 11) throw new ErroGestao("Informe o WhatsApp com DDD.");
      const m = MODELOS.find((x) => x.nome === "cadastro_doador")!;
      const r = await enviarModelo(m.nome, numero, ["Teste", "segunda, 21/12", "Local de teste", "seusite.com.br/minha"]);
      return NextResponse.json({ ok: r.ok, erro: r.erro }, { headers: semCache });
    }

    await copiaAutomatica(false, "enviar pelo WhatsApp oficial");
    let resultados;
    if (c.tipo === "cadastros") {
      const ids = Array.isArray(c.ids) ? c.ids.filter((x): x is string => typeof x === "string").slice(0, 300) : [];
      if (!ids.length) throw new ErroGestao("Ninguém para enviar.");
      resultados = await confirmarCadastros(ids);
    } else if (c.tipo === "lembrete") {
      if (typeof c.diaId !== "string") throw new ErroGestao("Escolha o dia.");
      resultados = await lembrarDia(c.diaId);
    } else throw new ErroGestao("Pedido desconhecido.");

    const falhas = resultados.filter((r) => !r.ok);
    const db = await lerDb();
    return NextResponse.json(
      { enviados: resultados.length - falhas.length, falhas: falhas.length, primeiroErro: falhas[0]?.erro ?? null, db },
      { headers: semCache },
    );
  } catch (e) {
    return respostaErro(e);
  }
}
