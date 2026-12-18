import { NextResponse } from "next/server";
import { criarCopia, lerDb, listarCopias, normalizarDb, substituirDb } from "@/lib/db";
import { CIDADE_DE_SAIDA, CIDADE_DO_LOCAL } from "@/lib/campanha";
import { chaveTexto } from "@/lib/gestao";
import { ErroGestao, exigirUsuario, naoAutorizado, respostaErro, semCache } from "../_servidor";

export const dynamic = "force-dynamic";

type Bruto = Record<string, unknown>;

/**
 * Converte a cópia exportada pelo site antigo para o formato atual.
 * O site antigo usava `via` (em vez de `fonte`), `config.blocos` (orientações) e `config.maximo`.
 */
function converter(json: unknown) {
  if (!json || typeof json !== "object") throw new ErroGestao("Arquivo vazio ou inválido.");
  const raiz = json as Bruto;
  const db = (raiz.db && typeof raiz.db === "object" ? raiz.db : raiz) as Bruto;
  if (!Array.isArray(db.pessoas) || !db.config || typeof db.config !== "object")
    throw new ErroGestao("Esse arquivo não parece uma cópia do site (faltam pessoas ou configurações).");

  const config = { ...(db.config as Bruto) };
  if (!Array.isArray(config.orientacoes) && Array.isArray(config.blocos)) config.orientacoes = config.blocos;
  if (typeof config.maxPorDia !== "number" && typeof config.maximo === "number") config.maxPorDia = config.maximo;
  delete config.blocos;
  delete config.maximo;

  const pessoas = (db.pessoas as Bruto[]).filter((p) => p && typeof p === "object").map((p) => {
    const n: Bruto = { ...p };
    if (!n.fonte && typeof n.via === "string") n.fonte = n.via;
    delete n.via;
    if (!n.cidade && typeof n.origem === "string") {
      const o = chaveTexto(n.origem);
      if (o === chaveTexto(CIDADE_DE_SAIDA)) n.cidade = "saida";
      else if (o === chaveTexto(CIDADE_DO_LOCAL)) n.cidade = "destino";
    }
    return n;
  });
  return normalizarDb({ ...db, config, pessoas });
}

export async function POST(req: Request) {
  const usuario = await exigirUsuario();
  if (!usuario) return naoAutorizado();
  try {
    const bruto = await req.text();
    if (bruto.length > 20 * 1024 * 1024) throw new ErroGestao("Arquivo grande demais.");
    let json: unknown;
    try {
      json = JSON.parse(bruto.replace(/^\uFEFF/, ""));
    } catch {
      throw new ErroGestao("Não deu para ler o arquivo: ele precisa ser o JSON da cópia completa.");
    }
    const novo = converter(json);
    await criarCopia(`Antes de importar · ${usuario}`);
    await substituirDb(novo);
    const db = await lerDb();
    return NextResponse.json(
      { db, copias: await listarCopias(), importadas: db.pessoas.length },
      { headers: semCache },
    );
  } catch (e) {
    return respostaErro(e);
  }
}
