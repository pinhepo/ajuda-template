import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { configPadrao } from "./padrao";
import { ErroDeUso } from "./regras";
import type { DB, Pessoa } from "./types";

/**
 * Banco de dados em um único JSON.
 * - Produção: Vercel Blob privado, com escrita condicional (ETag) para não perder cadastros simultâneos.
 * - Dev local (sem credenciais do Blob): arquivo .data/db.json.
 * - Cópias de segurança: o estado anterior à primeira alteração de cada hora, e antes de remover alguém ou mudar a
 *   configuração (no máximo uma a cada 10 minutos), fica guardado ao lado do banco. Ficam as 60 mais recentes.
 */

const CAMINHO = "campanha/db.json";

export function dbVazio(): DB {
  return { config: configPadrao(), pessoas: [], logistica: {} };
}

const PESSOA_BASE: Omit<Pessoa, "id" | "nome"> = {
  criadoEm: "",
  via: "gestao",
  whatsapp: "",
  dias: [],
  diaMarcado: null,
  soMotorista: false,
  diasDirige: [],
  diasConfirmados: [],
  acesso: "",
  pin: "",
  cidade: "",
  confirmado: false,
  doou: false,
  precisaCarona: false,
  aDefinir: false,
  origem: "",
  horario: "qualquer",
  horarioObs: "",
  temCarro: false,
  daCarona: false,
  vagas: 0,
  contato: "",
  obs: "",
};

/** Formato antigo: quem só dirige tinha um único dia, guardado em `diaMarcado`. Hoje a escala fica em `diasDirige`. */
function migrar(p: Pessoa): Pessoa {
  if (!p.soMotorista || !p.diaMarcado) return p;
  return {
    ...p,
    diasDirige: [...new Set([...p.diasDirige, p.diaMarcado])],
    diasConfirmados: p.confirmado ? [...new Set([...p.diasConfirmados, p.diaMarcado])] : p.diasConfirmados,
    diaMarcado: null,
    confirmado: false,
    doou: false,
  };
}

export function normalizar(bruto: unknown): DB {
  const base = dbVazio();
  if (!bruto || typeof bruto !== "object") return base;
  const b = bruto as Partial<DB>;
  return {
    // sem config salva, vale a configuração inicial da campanha
    config: b.config ? { ...base.config, ...b.config, dias: (b.config.dias ?? []).map((d) => ({ ...d, responsavel: d.responsavel ?? "" })) } : base.config,
    pessoas: Array.isArray(b.pessoas) ? b.pessoas.filter((p) => p && p.id && p.nome).map((p) => migrar({ ...PESSOA_BASE, ...p })) : [],
    logistica: b.logistica && typeof b.logistica === "object" ? b.logistica : {},
  };
}

const usaBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export class ErroConflito extends Error {}

type Lido = { db: DB; etag: string | null };

// ---------- Vercel Blob ----------

async function lerBlob(): Promise<Lido> {
  const { get } = await import("@vercel/blob");
  const r = await get(CAMINHO, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return { db: dbVazio(), etag: null };
  const texto = await new Response(r.stream).text();
  return { db: normalizar(JSON.parse(texto)), etag: etagForte(r.blob.etag) };
}

/**
 * A leitura vem comprimida (br/gzip) e, por isso, com ETag "fraco": W/"abc".
 * A escrita condicional (ifMatch) só aceita o ETag forte do arquivo: "abc".
 * Sem tirar o prefixo, toda gravação é recusada como conflito.
 */
function etagForte(etag: string | null | undefined): string | null {
  return etag ? etag.replace(/^W\//, "") : null;
}

async function gravarBlob(db: DB, etag: string | null): Promise<void> {
  const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
  try {
    await put(CAMINHO, JSON.stringify(db), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      // Sem etag = primeira gravação: falha se alguém já criou o arquivo.
      ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
    });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) throw new ErroConflito();
    // Primeira gravação disputada: o arquivo já existe.
    if (!etag && e instanceof Error && /already exists/i.test(e.message)) throw new ErroConflito();
    throw e;
  }
}

// ---------- Arquivo local (dev) ----------

const ARQUIVO = path.join(process.cwd(), ".data", "db.json");
let filaLocal: Promise<unknown> = Promise.resolve();

async function lerArquivo(): Promise<Lido> {
  try {
    return { db: normalizar(JSON.parse(await fs.readFile(ARQUIVO, "utf8"))), etag: null };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { db: dbVazio(), etag: null };
    throw e;
  }
}

async function gravarArquivo(db: DB): Promise<void> {
  await fs.mkdir(path.dirname(ARQUIVO), { recursive: true });
  const tmp = `${ARQUIVO}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, ARQUIVO);
}

// ---------- Cópias de segurança ----------

const PASTA_COPIAS = "campanha/backups/";
const PASTA_COPIAS_LOCAL = path.join(process.cwd(), ".data", "backups");
const NOME_COPIA = /^db-[0-9a-z-]{8,60}\.json$/;

export type Copia = { nome: string; tamanho: number; quando: string };

/**
 * Carimbo no fuso de Brasília, sempre com o dia e a hora: "2026-12-10-20h".
 * "dez" acrescenta os minutos arredondados para baixo de 10 em 10 ("2026-12-10-20h30m"); "fino" vai até o segundo.
 */
function carimbo(nivel: "hora" | "dez" | "fino" = "hora") {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  const base = `${p.year}-${p.month}-${p.day}-${p.hour}h`;
  if (nivel === "dez") return `${base}${String(Math.floor(Number(p.minute) / 10) * 10).padStart(2, "0")}m`;
  return nivel === "fino" ? `${base}${p.minute}m${p.second}s` : base;
}

/** Nunca sobrescreve: se a cópia com esse nome já existe, fica a que estava. */
async function gravarCopia(nome: string, conteudo: string): Promise<void> {
  if (usaBlob()) {
    const { put, head } = await import("@vercel/blob");
    try {
      await put(PASTA_COPIAS + nome, conteudo, { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false });
    } catch (e) {
      // recusou porque a cópia já existe (outra instância chegou antes)? então está tudo certo
      const existe = await head(PASTA_COPIAS + nome).then(
        () => true,
        () => false,
      );
      if (!existe) throw e;
    }
    return;
  }
  await fs.mkdir(PASTA_COPIAS_LOCAL, { recursive: true });
  try {
    await fs.writeFile(path.join(PASTA_COPIAS_LOCAL, nome), conteudo, { flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
}

export type MotivoCopia = "remover" | "config";
const SUFIXO_MOTIVO: Record<MotivoCopia, string> = { remover: "antes-de-remover", config: "antes-de-config" };
/** Cópias que nunca são apagadas pela poda: guardam o estado de antes de uma restauração ou importação. */
const COPIA_PROTEGIDA = /-antes-de-(restaurar|importar)\.json$/;
const MAX_COPIAS = 60;

const jaCopiadas = new Set<string>();

type CopiaComEndereco = Copia & { url: string };

async function listarComEndereco(): Promise<CopiaComEndereco[]> {
  const copias: CopiaComEndereco[] = [];
  if (usaBlob()) {
    const { list } = await import("@vercel/blob");
    let cursor: string | undefined;
    do {
      const r = await list({ prefix: PASTA_COPIAS, limit: 1000, cursor });
      for (const b of r.blobs) {
        copias.push({ nome: b.pathname.slice(PASTA_COPIAS.length), tamanho: b.size, quando: new Date(b.uploadedAt).toISOString(), url: b.url });
      }
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
  } else {
    const nomes = await fs.readdir(PASTA_COPIAS_LOCAL).catch(() => [] as string[]);
    for (const nome of nomes) {
      const st = await fs.stat(path.join(PASTA_COPIAS_LOCAL, nome));
      copias.push({ nome, tamanho: st.size, quando: st.mtime.toISOString(), url: "" });
    }
  }
  return copias.filter((c) => NOME_COPIA.test(c.nome)).sort((a, b) => b.quando.localeCompare(a.quando));
}

/** Apaga as cópias automáticas mais antigas, deixando as 60 mais recentes. Nunca mexe nas de restauração/importação. */
async function podarCopias() {
  const automaticas = (await listarComEndereco()).filter((c) => !COPIA_PROTEGIDA.test(c.nome));
  const velhas = automaticas.slice(MAX_COPIAS);
  if (velhas.length === 0) return;
  if (usaBlob()) {
    const { del } = await import("@vercel/blob");
    await del(velhas.map((c) => c.url));
  } else {
    await Promise.all(velhas.map((c) => fs.unlink(path.join(PASTA_COPIAS_LOCAL, c.nome)).catch(() => undefined)));
  }
}

/**
 * Guarda o banco como estava antes da alteração: uma cópia por hora e, quando a mudança é perigosa
 * (remover alguém, mudar a configuração), outra por janela de 10 minutos.
 * Uma falha aqui é registrada, mas nunca impede a gravação.
 */
async function copiarAntesDeMudar(conteudo: string, motivo?: MotivoCopia) {
  const nomes = [`db-${carimbo("hora")}.json`];
  if (motivo) nomes.push(`db-${carimbo("dez")}-${SUFIXO_MOTIVO[motivo]}.json`);
  let nova = false;
  for (const nome of nomes) {
    if (jaCopiadas.has(nome)) continue;
    try {
      await gravarCopia(nome, conteudo);
      jaCopiadas.add(nome);
      nova = true;
    } catch (e) {
      console.error("copia.automatica", e);
    }
  }
  if (jaCopiadas.size > 400) jaCopiadas.clear();
  if (nova) await podarCopias().catch((e) => console.error("copia.poda", e));
}

/** Mais recentes primeiro. */
export async function listarCopias(): Promise<Copia[]> {
  exigirArmazenamento();
  return (await listarComEndereco()).map(({ nome, tamanho, quando }) => ({ nome, tamanho, quando }));
}

/** Conteúdo (JSON) de uma cópia, ou null se o nome for inválido ou ela não existir. */
export async function lerCopia(nome: string): Promise<string | null> {
  if (!NOME_COPIA.test(nome)) return null;
  exigirArmazenamento();
  if (usaBlob()) {
    const { get } = await import("@vercel/blob");
    const r = await get(PASTA_COPIAS + nome, { access: "private", useCache: false });
    if (!r || r.statusCode !== 200) return null;
    return new Response(r.stream).text();
  }
  try {
    return await fs.readFile(path.join(PASTA_COPIAS_LOCAL, nome), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/**
 * Troca o banco atual pelo conteúdo de uma cópia. Antes, guarda o estado atual
 * em uma cópia própria ("antes-de-restaurar"), para a restauração poder ser desfeita.
 */
export async function restaurarCopia(nome: string): Promise<DB | null> {
  const texto = await lerCopia(nome);
  if (!texto) return null;
  const copia = normalizar(JSON.parse(texto));
  await gravarCopia(`db-${carimbo("fino")}-antes-de-restaurar.json`, JSON.stringify(await lerDb()));
  const { db } = await mudarDb((db) => {
    db.config = copia.config;
    db.pessoas = copia.pessoas;
    db.logistica = copia.logistica;
  });
  return db;
}

/**
 * Troca o banco atual pelo conteúdo de um arquivo "cópia completa" (JSON baixado da gestão).
 * Recusa arquivos que não parecem um banco. Antes de trocar, guarda o estado atual ("antes-de-importar").
 */
export async function importarCopia(texto: string): Promise<{ db: DB; pessoas: number; dias: number }> {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new ErroDeUso("O arquivo não é um JSON válido.");
  }
  const b = bruto as { config?: { dias?: unknown }; pessoas?: unknown } | null;
  if (!b || typeof b !== "object" || !b.config || !Array.isArray(b.config.dias) || !Array.isArray(b.pessoas)) {
    throw new ErroDeUso("Esse arquivo não é uma cópia completa. Use o arquivo de “Baixar cópia completa”.");
  }
  const copia = normalizar(bruto);
  if (copia.pessoas.length !== b.pessoas.length) {
    throw new ErroDeUso(`Arquivo recusado: ${b.pessoas.length - copia.pessoas.length} cadastro(s) sem nome ou id. Nada foi alterado.`);
  }
  await gravarCopia(`db-${carimbo("fino")}-antes-de-importar.json`, JSON.stringify(await lerDb()));
  const { db } = await mudarDb((db) => {
    db.config = copia.config;
    db.pessoas = copia.pessoas;
    db.logistica = copia.logistica;
  });
  return { db, pessoas: db.pessoas.length, dias: db.config.dias.length };
}

// ---------- API ----------

function exigirArmazenamento() {
  if (!usaBlob() && process.env.VERCEL) {
    throw new Error("Armazenamento não configurado: conecte um store do Vercel Blob ao projeto.");
  }
}

export async function lerDb(): Promise<DB> {
  exigirArmazenamento();
  return (usaBlob() ? await lerBlob() : await lerArquivo()).db;
}

/**
 * Lê, aplica a mudança e grava. `mudar` pode lançar um erro para abortar.
 * Em caso de escrita concorrente, relê e tenta de novo.
 */
export async function mudarDb<T>(mudar: (db: DB) => T, opcoes: { copia?: MotivoCopia } = {}): Promise<{ db: DB; resultado: T }> {
  exigirArmazenamento();

  if (!usaBlob()) {
    const tarefa = filaLocal.then(async () => {
      const { db } = await lerArquivo();
      // banco ainda vazio não precisa de cópia
      const antes = db.pessoas.length > 0 ? JSON.stringify(db) : "";
      const resultado = mudar(db);
      if (antes) await copiarAntesDeMudar(antes, opcoes.copia);
      await gravarArquivo(db);
      return { db, resultado };
    });
    filaLocal = tarefa.catch(() => undefined);
    return tarefa;
  }

  for (let tentativa = 0; ; tentativa++) {
    const { db, etag } = await lerBlob();
    const antes = etag && db.pessoas.length > 0 ? JSON.stringify(db) : "";
    const resultado = mudar(db);
    if (antes) await copiarAntesDeMudar(antes, opcoes.copia);
    try {
      await gravarBlob(db, etag);
      return { db, resultado };
    } catch (e) {
      if (e instanceof ErroConflito && tentativa < 8) {
        await new Promise((r) => setTimeout(r, 60 + Math.random() * 180 * (tentativa + 1)));
        continue;
      }
      throw e;
    }
  }
}
