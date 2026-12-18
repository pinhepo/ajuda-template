// Armazenamento: um único JSON num store PRIVADO do Vercel Blob (produção), com escrita condicional por ETag
// para duas gravações simultâneas nunca se atropelarem. Sem credenciais do Blob (desenvolvimento), usa .data/.
import "server-only";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Copia, Db, Dia, DoadorManual, EntradaHistorico, Pessoa } from "./tipos";
import { campanha } from "@/campanha.config";
import { LOCAL_NOME } from "./campanha";

/** Pasta do banco dentro do store. BLOB_RAIZ só é usada para testar numa pasta separada, sem tocar no banco real. */
const RAIZ = (process.env.BLOB_RAIZ || "ajuda").replace(/[^a-z0-9-]/gi, "");
const CAMINHO = `${RAIZ}/db.json`;
/** Cópias novas: o nome do arquivo carrega data, nº de pessoas e motivo (assim listar não precisa abrir cada uma). */
const PASTA_COPIAS = `${RAIZ}/copias/`;
/** Cópias feitas pelo site anterior (db-2026-12-13-12h.json…): continuam aparecendo e podem ser restauradas. */
const PASTA_COPIAS_ANTIGAS = `${RAIZ}/backups/`;
const MAX_COPIAS = 60;

const usaBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

const PASTA = path.join(process.cwd(), ".data");
const ARQ_DB = path.join(PASTA, "db.json");
const PASTA_COPIAS_LOCAL = path.join(PASTA, "copias");

export function novoId(prefixo = "") {
  return prefixo + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

/** Dias de coleta a partir de campanha.config.ts (início, fim, dias da semana e datas sem coleta). */
function diasIniciais(): Dia[] {
  const dias: Dia[] = [];
  const semanas = new Set(campanha.diasDaSemana);
  const semColeta = new Set(campanha.semColeta);
  // limite de segurança: no máximo 400 dias, mesmo que as datas estejam erradas no arquivo
  for (let t = Date.parse(campanha.inicio), n = 0; t <= Date.parse(campanha.fim) && n < 400; t += 86400000, n++) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (!semanas.has(new Date(t).getUTCDay()) || semColeta.has(iso)) continue;
    dias.push({ id: iso, data: iso, meta: campanha.metaPorDia, responsavel: "" });
  }
  return dias;
}

/**
 * Configuração inicial, montada a partir de campanha.config.ts. Só vale na PRIMEIRA vez que o site abre:
 * depois disso tudo é editado em Gestão → Configurações, e mudar o arquivo não altera o que já foi salvo.
 */
export function dbInicial(): Db {
  const recepcao = campanha.local.recepcao.trim();
  return {
    versao: 1,
    config: {
      dias: diasIniciais(),
      local: LOCAL_NOME,
      endereco: campanha.local.endereco,
      horario: campanha.local.horario,
      contato: campanha.local.contato,
      whatsappOrganizacao: campanha.whatsappOrganizacao,
      maxPorDia: campanha.metaPorDia,
      orientacoes: [
        ...(recepcao ? [{ titulo: "Na recepção", texto: recepcao }] : []),
        { titulo: "Quem pode doar", texto: "Em geral: ter entre 16 e 69 anos (menores de 18 com autorização do responsável), pesar 50 kg ou mais, estar bem de saúde e levar documento oficial com foto. As regras exatas são do hemocentro: confirme com eles." },
        { titulo: "Antes de doar", texto: "Durma bem na noite anterior, não vá em jejum (coma normalmente, evitando comida gordurosa nas horas antes), beba bastante água e não tome bebida alcoólica nas 12 horas anteriores." },
        { titulo: "Quem não pode doar agora", texto: "Quem está gripado, resfriado ou com febre, e quem fez tatuagem ou piercing recentemente (a triagem do hemocentro informa o prazo)." },
        { titulo: "Por que todos os dias", texto: `Uma campanha grande num dia só não resolve: o que ajuda é ter ${campanha.metaPorDia} doadores por dia, todos os dias.` },
        { titulo: "Uma doação por pessoa", texto: "Quem já doou não precisa voltar durante a campanha. O hemocentro informa o intervalo certo para uma próxima doação." },
      ],
    },
    pessoas: [],
    logistica: {},
  };
}

/** Completa campos que faltem (ex.: ao importar a cópia do site antigo). */
export function normalizarDb(bruto: unknown): Db {
  const base = dbInicial();
  const b = (bruto ?? {}) as Partial<Db>;
  // O banco de produção foi criado pelo site anterior: `config.blocos` eram as orientações e
  // `config.maximo` era o teto de doadores por dia (não existe mais; a meta de cada dia continua).
  const antiga = (b.config ?? {}) as Record<string, unknown>;
  const configLida = { ...antiga } as Partial<Db["config"]> & Record<string, unknown>;
  if (!Array.isArray(configLida.orientacoes) && Array.isArray(antiga.blocos)) configLida.orientacoes = antiga.blocos as Db["config"]["orientacoes"];
  delete configLida.blocos;
  delete configLida.maximo;
  delete configLida.modeloConfirmar;
  delete configLida.modeloLembrar;
  const config = { ...base.config, ...configLida } as Db["config"];
  if (!Array.isArray(config.orientacoes)) config.orientacoes = base.config.orientacoes;
  if (typeof config.maxPorDia !== "number" || !Number.isFinite(config.maxPorDia)) config.maxPorDia = base.config.maxPorDia;
  config.dias = (Array.isArray(config.dias) ? config.dias.filter((d) => d && typeof d === "object") : []).map((d: Partial<Dia>) => ({ responsavel: "", meta: config.maxPorDia, ...d, id: d.id || d.data || "", data: d.data || d.id || "" }) as Dia);
  const pessoas: Pessoa[] = (Array.isArray(b.pessoas) ? b.pessoas.filter((p) => p && typeof p === "object") : []).map((p: Partial<Pessoa>) => ({
    id: novoId("p"),
    nome: "",
    whatsapp: "",
    dias: [],
    diaMarcado: null,
    diasDirige: [],
    diasConfirmados: [],
    confirmado: false,
    doou: false,
    soMotorista: false,
    precisaCarona: false,
    temCarro: false,
    daCarona: false,
    aDefinir: false,
    vagas: 0,
    origem: "",
    horario: "qualquer",
    horarioObs: "",
    contato: "",
    obs: "",
    criadoEm: new Date().toISOString(),
    ...p,
    // site anterior: `via` em vez de `fonte`
    fonte: p.fonte ?? ((p as { via?: Pessoa["fonte"] }).via || "site"),
  }));
  const idsDeDia = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  for (const p of pessoas) {
    delete (p as { via?: unknown }).via;
    // um arquivo importado com formato errado não pode derrubar o site
    p.nome = typeof p.nome === "string" ? p.nome : "";
    p.whatsapp = typeof p.whatsapp === "string" ? p.whatsapp.replace(/\D/g, "") : "";
    p.obs = typeof p.obs === "string" ? p.obs : "";
    p.dias = idsDeDia(p.dias);
    p.diasDirige = idsDeDia(p.diasDirige);
    p.diasConfirmados = idsDeDia(p.diasConfirmados);
    if (p.diasPodeDirigir !== undefined) p.diasPodeDirigir = idsDeDia(p.diasPodeDirigir);
    if (typeof p.diaMarcado !== "string") p.diaMarcado = null;
    p.vagas = Number.isFinite(Number(p.vagas)) ? Math.max(0, Math.min(8, Math.round(Number(p.vagas)))) : 0;
    if (p.historico !== undefined && !Array.isArray(p.historico)) delete p.historico;
    if (p.horarios !== undefined && (typeof p.horarios !== "object" || p.horarios === null || Array.isArray(p.horarios))) delete p.horarios;
  }
  // Linhas automáticas antigas ("11/12/2026, 09:38:27: trocou o dia… (pelo site)") saem da observação e vão para o histórico.
  const linhaAuto = /^(\d{2})\/(\d{2})\/(\d{4}),? (\d{2}):(\d{2})(?::(\d{2}))?: (.+)$/;
  for (const p of pessoas) {
    if (!p.obs || !p.obs.includes("\n") && !linhaAuto.test(p.obs)) continue;
    const ficam: string[] = [];
    for (const l of p.obs.split("\n")) {
      const m = l.trim().match(linhaAuto);
      if (!m) {
        if (l.trim()) ficam.push(l.trim());
        continue;
      }
      const em = new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6] ?? "00"}-03:00`).toISOString();
      const site = m[7].includes("(pelo site)");
      p.historico = [...(p.historico ?? []), { em, texto: m[7].replace(" (pelo site)", "").trim(), ...(site ? { site: true } : {}) }];
    }
    p.obs = ficam.join(" ");
  }
  // Formato do site anterior: "[12/12 14:44] pela própria pessoa: pediu carona | [12/12 15:01] …".
  const linhaColchete = /^\[(\d{2})\/(\d{2}) (\d{2}):(\d{2})\] (.+)$/;
  for (const p of pessoas) {
    if (!p.obs || !p.obs.includes("[")) continue;
    const ficam: string[] = [];
    const base = Date.parse(p.criadoEm);
    const ano = Number.isFinite(base) ? new Date(base).getUTCFullYear() : new Date().getUTCFullYear();
    for (const parte of p.obs.split(" | ")) {
      const m = parte.trim().match(linhaColchete);
      let em = m ? new Date(`${ano}-${m[2]}-${m[1]}T${m[3]}:${m[4]}:00-03:00`) : null;
      if (m && em && Number.isFinite(base) && em.getTime() < base - 864e5) em = new Date(`${ano + 1}-${m[2]}-${m[1]}T${m[3]}:${m[4]}:00-03:00`);
      if (!m || !em || Number.isNaN(em.getTime())) {
        ficam.push(parte);
        continue;
      }
      p.historico = [...(p.historico ?? []), { em: em.toISOString(), texto: m[5].replace(/^pela própria pessoa: /, ""), site: true }];
    }
    p.obs = ficam.join(" | ");
  }
  // Cadastro de responsáveis: começa com os nomes que já estavam escritos.
  const responsaveis = (Array.isArray(b.responsaveis) ? b.responsaveis : []).filter((r) => r && typeof r === "object" && typeof r.nome === "string");
  const conhecido = (n: string) => responsaveis.some((r) => r.nome.trim().toLowerCase() === n.trim().toLowerCase());
  for (const n of [...config.dias.map((d) => d.responsavel), ...pessoas.map((p) => p.contato)])
    // 12.50: id fixo pelo nome (antes era aleatório a cada leitura, o que quebrava o "Desfazer").
    if (n && n.trim() && !conhecido(n))
      responsaveis.push({ id: "r" + createHash("sha1").update(n.trim().toLowerCase()).digest("hex").slice(0, 10), nome: n.trim(), whatsapp: "" });
  const logistica: Db["logistica"] = {};
  if (b.logistica && typeof b.logistica === "object" && !Array.isArray(b.logistica))
    for (const [dia, l] of Object.entries(b.logistica as Record<string, unknown>)) {
      if (!l || typeof l !== "object") continue;
      const caronas = (l as { caronas?: unknown }).caronas;
      const carros = (l as { carros?: unknown }).carros;
      logistica[dia] = {
        ...(l as Db["logistica"][string]),
        caronas: caronas && typeof caronas === "object" && !Array.isArray(caronas) ? (caronas as Record<string, string>) : {},
        carros: carros && typeof carros === "object" && !Array.isArray(carros) ? (carros as Db["logistica"][string]["carros"]) : {},
      };
    }
  const manuais: DoadorManual[] = (Array.isArray(b.manuais) ? b.manuais : [])
    .filter((m): m is DoadorManual => !!m && typeof m === "object" && typeof (m as DoadorManual).id === "string" && typeof (m as DoadorManual).nome === "string" && !!(m as DoadorManual).nome.trim())
    .map((m) => ({
      id: m.id,
      nome: m.nome.trim().slice(0, 60),
      ...(typeof m.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.data) ? { data: m.data } : {}),
      criadoEm: typeof m.criadoEm === "string" ? m.criadoEm : new Date().toISOString(),
      ...(typeof m.criadoPor === "string" ? { criadoPor: m.criadoPor } : {}),
    }));
  const fora = Number(b.foraDoSite);
  return {
    versao: typeof b.versao === "number" ? b.versao : 1,
    config,
    pessoas,
    logistica,
    responsaveis,
    ...(manuais.length ? { manuais } : {}),
    ...(b.foraDoSite !== undefined && Number.isFinite(fora) && fora >= 0 ? { foraDoSite: Math.min(9999, Math.round(fora)) } : {}),
  };
}

class ErroConflito extends Error {}

type Lido = { db: Db; etag: string | null; existe: boolean };

/**
 * A leitura vem comprimida e, por isso, com ETag "fraco" (W/"abc"); a escrita condicional só aceita o forte ("abc").
 */
const etagForte = (etag: string | null | undefined) => (etag ? etag.replace(/^W\//, "") : null);

async function ler(): Promise<Lido> {
  if (usaBlob()) {
    const { get } = await import("@vercel/blob");
    const r = await get(CAMINHO, { access: "private", useCache: false });
    if (!r || r.statusCode !== 200) return { db: dbInicial(), etag: null, existe: false };
    const texto = await new Response(r.stream).text();
    return { db: normalizarDb(JSON.parse(texto)), etag: etagForte(r.blob.etag), existe: true };
  }
  try {
    return { db: normalizarDb(JSON.parse(await fs.readFile(ARQ_DB, "utf8"))), etag: null, existe: true };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { db: dbInicial(), etag: null, existe: false };
    throw e;
  }
}

export async function lerDb(): Promise<Db> {
  return (await ler()).db;
}

/**
 * Para as páginas públicas (home, doar, carona): reaproveita a leitura por até 20 s,
 * para um pico de visitas não virar uma leitura do banco por visita. Só leitura.
 */
// Fica no globalThis porque páginas e rotas podem carregar este módulo em cópias separadas:
// assim uma gravação feita por uma rota limpa a memória que a página usa (no mesmo servidor).
const cofre = globalThis as { __ajudaMemoria?: { db: Db; ate: number } | null };
export async function lerDbPublico(): Promise<Db> {
  const m = cofre.__ajudaMemoria;
  if (m && m.ate > Date.now()) return m.db;
  const db = await lerDb();
  cofre.__ajudaMemoria = { db, ate: Date.now() + 20_000 };
  return db;
}

async function gravar(db: Db, lido: Lido) {
  db.versao = (db.versao ?? 0) + 1;
  cofre.__ajudaMemoria = null;
  if (usaBlob()) {
    const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
    try {
      await put(CAMINHO, JSON.stringify(db), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        // Sem etag = primeira gravação: falha se alguém já criou o arquivo.
        ...(lido.etag ? { allowOverwrite: true, ifMatch: lido.etag } : { allowOverwrite: false }),
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) throw new ErroConflito();
      if (!lido.etag && e instanceof Error && /already exists/i.test(e.message)) throw new ErroConflito();
      throw e;
    }
    return;
  }
  await fs.mkdir(PASTA, { recursive: true });
  const tmp = `${ARQ_DB}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, ARQ_DB);
}

const filas = globalThis as { __ajudaFila?: Promise<unknown> };

/**
 * Lê, altera e grava. Duas proteções contra gravações simultâneas:
 * 1) dentro do mesmo servidor, uma fila: uma gravação por vez (várias pessoas se cadastrando no mesmo instante
 *    esperam a vez, em vez de disputarem);
 * 2) entre servidores diferentes, o ETag: se outra gravação entrou no meio, lê de novo e refaz a alteração.
 */
async function comRetentativa<T>(operacao: (lido: Lido) => Promise<{ db: Db; resultado: T; gravar?: boolean }>): Promise<{ db: Db; resultado: T }> {
  const tentar = async () => {
    for (let i = 0; ; i++) {
      const lido = await ler();
      const r = await operacao(lido);
      // 12.50: ação recusada (erro de validação) não grava o banco.
      if (r.gravar === false) return r;
      try {
        await gravar(r.db, lido);
        return r;
      } catch (e) {
        if (!(e instanceof ErroConflito) || i >= 12) {
          if (e instanceof ErroConflito) throw new Error("Muita gente salvando ao mesmo tempo. Tente de novo.");
          throw e;
        }
        await new Promise((ok) => setTimeout(ok, 40 + Math.random() * 120 * (i + 1)));
      }
    }
  };
  const p = (filas.__ajudaFila ?? Promise.resolve()).then(tentar, tentar);
  filas.__ajudaFila = p.catch(() => undefined);
  return p;
}

/** Lê, altera e grava o banco (seguro contra gravações simultâneas). `fn` pode rodar mais de uma vez. */
export async function alterarDb<T>(
  fn: (db: Db) => T | Promise<T>,
  // 12.50: quando a função recusa (erro de validação) ou não muda nada, não grava.
  // 12.51: pode ser assíncrona (por exemplo, gravar a foto dentro da fila, antes do banco).
  gravarSe: (resultado: T, db: Db) => boolean | Promise<boolean> = () => true,
): Promise<{ db: Db; resultado: T }> {
  return comRetentativa(async ({ db }) => {
    const resultado = await fn(db);
    return { db, resultado, gravar: await gravarSe(resultado, db) };
  });
}

/** Troca o banco inteiro (restaurar/importar). */
export async function substituirDb(db: Db) {
  const novo = normalizarDb(db);
  await comRetentativa(async () => ({ db: structuredClone(novo), resultado: undefined }));
}

// ---------- Cópias de segurança ----------

const ID_NOVO = /^[0-9]{8}T[0-9]{6}Z\.[0-9]{1,5}\.[A-Za-z0-9_-]{0,200}\.[a-z0-9]{6,12}$/;
const ID_ANTIGO = /^db-[0-9a-z-]{8,60}$/;
/** Guardam o estado de antes de uma restauração ou importação: a poda nunca apaga. */
const PROTEGIDA = /^Antes de (restaurar|importar)/;

function idDaCopia(meta: { criadaEm: string; pessoas: number; motivo: string }) {
  const quando = meta.criadaEm.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const motivo = Buffer.from(meta.motivo.slice(0, 120)).toString("base64url");
  return `${quando}.${Math.min(99999, meta.pessoas)}.${motivo}.${novoId()}`;
}

function metaDoId(id: string): Copia | null {
  if (!ID_NOVO.test(id)) return null;
  const [quando, pessoas, motivo] = id.split(".");
  const iso = `${quando.slice(0, 4)}-${quando.slice(4, 6)}-${quando.slice(6, 8)}T${quando.slice(9, 11)}:${quando.slice(11, 13)}:${quando.slice(13, 15)}.000Z`;
  return { id, criadaEm: iso, pessoas: Number(pessoas), motivo: Buffer.from(motivo, "base64url").toString("utf8") || "Cópia" };
}

type CopiaListada = Copia & { url: string };

async function listarTudo(): Promise<CopiaListada[]> {
  const lista: CopiaListada[] = [];
  if (usaBlob()) {
    const { list } = await import("@vercel/blob");
    for (const pasta of [PASTA_COPIAS, PASTA_COPIAS_ANTIGAS]) {
      let cursor: string | undefined;
      do {
        const r = await list({ prefix: pasta, limit: 1000, cursor });
        for (const b of r.blobs) {
          const id = b.pathname.slice(pasta.length).replace(/\.json$/, "");
          if (pasta === PASTA_COPIAS) {
            const meta = metaDoId(id);
            if (meta) lista.push({ ...meta, url: b.url });
          } else if (ID_ANTIGO.test(id)) {
            // do site anterior: não sabemos quantas pessoas tinha (-1 = não mostrar)
            lista.push({ id, criadaEm: new Date(b.uploadedAt).toISOString(), motivo: "Cópia do site anterior", pessoas: -1, url: b.url });
          }
        }
        cursor = r.hasMore ? r.cursor : undefined;
      } while (cursor);
    }
  } else {
    const nomes = await fs.readdir(PASTA_COPIAS_LOCAL).catch(() => [] as string[]);
    for (const n of nomes) {
      const meta = metaDoId(n.replace(/\.json$/, ""));
      if (meta) lista.push({ ...meta, url: "" });
    }
  }
  return lista.sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
}

export async function listarCopias(): Promise<Copia[]> {
  return (await listarTudo()).map(({ id, criadaEm, motivo, pessoas }) => ({ id, criadaEm, motivo, pessoas }));
}

/** Apaga as cópias novas mais antigas, deixando as 60 mais recentes. Não mexe nas protegidas nem nas do site anterior. */
async function podarCopias() {
  const comuns = (await listarTudo()).filter((c) => ID_NOVO.test(c.id) && !PROTEGIDA.test(c.motivo));
  const velhas = comuns.slice(MAX_COPIAS);
  if (velhas.length === 0) return;
  if (usaBlob()) {
    const { del } = await import("@vercel/blob");
    await del(velhas.map((c) => c.url));
  } else {
    await Promise.all(velhas.map((c) => fs.unlink(path.join(PASTA_COPIAS_LOCAL, `${c.id}.json`)).catch(() => undefined)));
  }
}

export async function criarCopia(motivo: string): Promise<Copia> {
  const db = await lerDb();
  const meta = { criadaEm: new Date().toISOString().replace(/\.\d{3}Z$/, ".000Z"), motivo, pessoas: db.pessoas.length };
  const id = idDaCopia(meta);
  const conteudo = JSON.stringify(db);
  if (usaBlob()) {
    const { put } = await import("@vercel/blob");
    await put(`${PASTA_COPIAS}${id}.json`, conteudo, { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false });
  } else {
    await fs.mkdir(PASTA_COPIAS_LOCAL, { recursive: true });
    await fs.writeFile(path.join(PASTA_COPIAS_LOCAL, `${id}.json`), conteudo);
  }
  await podarCopias().catch((e) => console.error("[copias] poda falhou", e));
  return { id, ...meta, motivo: motivo.slice(0, 120) };
}

export async function lerCopia(id: string): Promise<Db | null> {
  const antiga = ID_ANTIGO.test(id);
  if (!antiga && !ID_NOVO.test(id)) return null;
  let texto: string | null = null;
  if (usaBlob()) {
    const { get } = await import("@vercel/blob");
    const r = await get(`${antiga ? PASTA_COPIAS_ANTIGAS : PASTA_COPIAS}${id}.json`, { access: "private", useCache: false });
    if (r && r.statusCode === 200) texto = await new Response(r.stream).text();
  } else if (!antiga) {
    texto = await fs.readFile(path.join(PASTA_COPIAS_LOCAL, `${id}.json`), "utf8").catch(() => null);
  }
  if (!texto) return null;
  try {
    return normalizarDb(JSON.parse(texto));
  } catch {
    return null;
  }
}

// ---------- Arquivos auxiliares (foto do motorista, histórico, fotos do "Desfazer") ----------
// Ficam fora do banco, para ele não pesar: no Blob (produção) ou em .data/ (desenvolvimento).

async function lerTextoAux(caminho: string): Promise<{ texto: string | null; etag: string | null }> {
  if (usaBlob()) {
    const { get } = await import("@vercel/blob");
    const r = await get(`${RAIZ}/${caminho}`, { access: "private", useCache: false });
    if (!r || r.statusCode !== 200) return { texto: null, etag: null };
    return { texto: await new Response(r.stream).text(), etag: etagForte(r.blob.etag) };
  }
  try {
    return { texto: await fs.readFile(path.join(PASTA, caminho), "utf8"), etag: null };
  } catch {
    return { texto: null, etag: null };
  }
}

/** Grava (com `etag`, só se ninguém mexeu desde a leitura; null = criar). Lança ErroConflito se perdeu a corrida. */
async function gravarTextoAux(caminho: string, texto: string, contentType: string, etag?: string | null) {
  if (usaBlob()) {
    const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
    try {
      await put(`${RAIZ}/${caminho}`, texto, {
        access: "private",
        contentType,
        addRandomSuffix: false,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : etag === null ? { allowOverwrite: false } : { allowOverwrite: true }),
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) throw new ErroConflito();
      if (etag === null && e instanceof Error && /already exists/i.test(e.message)) throw new ErroConflito();
      throw e;
    }
    return;
  }
  const arq = path.join(PASTA, caminho);
  await fs.mkdir(path.dirname(arq), { recursive: true });
  const tmp = `${arq}.${process.pid}.tmp`;
  await fs.writeFile(tmp, texto);
  await fs.rename(tmp, arq);
}

async function apagarAux(caminho: string) {
  if (usaBlob()) {
    const { del } = await import("@vercel/blob");
    await del(`${RAIZ}/${caminho}`).catch(() => undefined);
    return;
  }
  await fs.rm(path.join(PASTA, caminho), { force: true });
}

// Foto do motorista (12.45): fora do banco, só a data fica na pessoa.
const idSeguro = (id: string) => id.replace(/[^a-z0-9_-]/gi, "");

/** Aceita só JPEG pequeno em data URL (o aparelho já reduz para 320 px). */
export function validarRetrato(v: unknown): string | null {
  if (typeof v !== "string" || !v.startsWith("data:image/jpeg;base64,") || v.length > 160_000) return null;
  return /^[A-Za-z0-9+/=]+$/.test(v.slice(23)) ? v : null;
}

export async function gravarRetrato(id: string, dataUrl: string | null) {
  const caminho = `retratos/${idSeguro(id)}.txt`;
  if (dataUrl) await gravarTextoAux(caminho, dataUrl, "text/plain");
  else await apagarAux(caminho);
}

export async function lerRetrato(id: string): Promise<string | null> {
  return (await lerTextoAux(`retratos/${idSeguro(id)}.txt`)).texto;
}

// Foto do momento da doação ("Compartilhe seu momento"): JPEG reduzido no aparelho (até ~1280 px), fora do banco.
const MAX_MOMENTO = 480_000;
export function validarFotoMomento(v: unknown): string | null {
  if (typeof v !== "string" || !v.startsWith("data:image/jpeg;base64,") || v.length > MAX_MOMENTO) return null;
  return /^[A-Za-z0-9+/=]+$/.test(v.slice(23)) ? v : null;
}
export async function gravarMomento(pid: string, dataUrl: string | null) {
  const caminho = `momentos/${idSeguro(pid)}.txt`;
  if (dataUrl) await gravarTextoAux(caminho, dataUrl, "text/plain");
  else await apagarAux(caminho);
}
export async function lerMomento(pid: string): Promise<string | null> {
  return (await lerTextoAux(`momentos/${idSeguro(pid)}.txt`)).texto;
}

// Histórico geral e "Desfazer" (12.44)
const ARQ_HIST = "historico.json";
const PASTA_FOTOS = "desfazer";
const MAX_HIST = 300;
const MAX_FOTOS = 30;

/** Impressão digital do conteúdo do banco (sem o contador de versão). */
export function marcaDoDb(db: Db) {
  // Mesmo formato de quando é lido de volta (ordem dos campos, campos vazios), para comparar com o que está gravado.
  const lido = normalizarDb(JSON.parse(JSON.stringify(db)));
  // 12.52: trocar a foto (que não entra no histórico) não impede o "Desfazer" de outra mudança.
  const pessoas = lido.pessoas.map((p) => ({ ...p, retrato: undefined, momento: undefined }));
  return createHash("sha1").update(JSON.stringify({ ...lido, pessoas, versao: 0 })).digest("hex");
}

export async function listarHistorico(): Promise<EntradaHistorico[]> {
  const { texto } = await lerTextoAux(ARQ_HIST);
  try {
    const v = texto ? JSON.parse(texto) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Lê, altera e grava a lista do histórico (com ETag: duas gestoras salvando juntas não perdem linhas). */
async function atualizarHistorico(fn: (lista: EntradaHistorico[]) => EntradaHistorico[]) {
  for (let i = 0; i < 8; i++) {
    const { texto, etag } = await lerTextoAux(ARQ_HIST);
    let lista: EntradaHistorico[] = [];
    try {
      const v = texto ? JSON.parse(texto) : [];
      if (Array.isArray(v)) lista = v;
    } catch {
      /* histórico estragado: recomeça */
    }
    try {
      await gravarTextoAux(ARQ_HIST, JSON.stringify(fn(lista).slice(0, MAX_HIST)), "application/json", usaBlob() ? (texto === null ? null : etag) : undefined);
      return;
    } catch (e) {
      if (!(e instanceof ErroConflito)) throw e;
      await new Promise((ok) => setTimeout(ok, 30 + Math.random() * 90));
    }
  }
  throw new Error("histórico ocupado");
}

async function guardarFoto(id: string, db: Db) {
  await gravarTextoAux(`${PASTA_FOTOS}/${id}.json`, JSON.stringify(db), "application/json");
  // Guarda só as MAX_FOTOS mais recentes.
  if (usaBlob()) {
    const { list, del } = await import("@vercel/blob");
    const r = await list({ prefix: `${RAIZ}/${PASTA_FOTOS}/`, limit: 1000 });
    const velhas = r.blobs.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt)).slice(MAX_FOTOS);
    if (velhas.length) await del(velhas.map((b) => b.url));
    return;
  }
  const pasta = path.join(PASTA, PASTA_FOTOS);
  const nomes = (await fs.readdir(pasta)).filter((n) => n.endsWith(".json"));
  if (nomes.length > MAX_FOTOS) {
    const comData = await Promise.all(nomes.map(async (n) => ({ n, t: (await fs.stat(path.join(pasta, n))).mtimeMs })));
    comData.sort((a, b) => b.t - a.t);
    for (const { n } of comData.slice(MAX_FOTOS)) await fs.rm(path.join(pasta, n), { force: true });
  }
}

async function lerFoto(id: string): Promise<Db | null> {
  if (!/^[a-z0-9]+$/i.test(id)) return null;
  const { texto } = await lerTextoAux(`${PASTA_FOTOS}/${id}.json`);
  try {
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

/**
 * Como alterarDb, mas registra no histórico com a foto de antes (para desfazer).
 * `descrever` recebe o banco antes e depois; devolve o texto da linha (ou "" para não registrar).
 */
export async function alterarDbComHistorico<T>(
  fn: (db: Db) => T | Promise<T>,
  info: { usuario: string; tipo: string; descrever: (antes: Db, depois: Db, resultado: T) => string },
): Promise<{ db: Db; resultado: T; entrada: EntradaHistorico | null }> {
  let antes: Db | null = null;
  const { db, resultado } = await comRetentativa(async ({ db }) => {
    antes = structuredClone(db);
    return { db, resultado: await fn(db) };
  });
  let entrada: EntradaHistorico | null = null;
  try {
    const texto = info.descrever(antes!, db, resultado);
    if (texto) {
      entrada = { id: novoId("h"), em: new Date().toISOString(), usuario: info.usuario, tipo: info.tipo, texto, marca: marcaDoDb(db) };
      await guardarFoto(entrada.id, antes!);
      const nova = entrada;
      await atualizarHistorico((l) => [nova, ...l]);
    }
  } catch (e) {
    // O histórico nunca impede a alteração.
    console.error("[gestao] histórico falhou", e);
    entrada = null;
  }
  return { db, resultado, entrada };
}

export class ErroDesfazer extends Error {}

/** Volta o banco para antes da alteração `id`, se nada mudou depois dela. */
export async function desfazer(id: string, usuario: string): Promise<{ db: Db; entrada: EntradaHistorico }> {
  const lista = await listarHistorico();
  const e = lista.find((x) => x.id === id);
  if (!e) throw new ErroDesfazer("Essa alteração não está mais no histórico.");
  if (e.desfeitaEm) throw new ErroDesfazer("Essa alteração já foi desfeita.");
  const foto = await lerFoto(id);
  if (!foto) throw new ErroDesfazer("Essa alteração é antiga demais para desfazer.");
  const { db } = await comRetentativa(async ({ db: atual }) => {
    if (marcaDoDb(atual) !== e.marca)
      throw new ErroDesfazer("Houve outras mudanças depois dessa (na gestão ou pelo site). Desfaça as mais recentes primeiro.");
    const volta = normalizarDb(foto);
    volta.versao = atual.versao; // o contador continua subindo
    // A foto fica a de agora (ela não faz parte do que se desfaz).
    const fotoAgora = new Map(atual.pessoas.map((p) => [p.id, p]));
    for (const p of volta.pessoas) {
      const agora = fotoAgora.get(p.id);
      if (!agora) continue;
      if (agora.retrato) p.retrato = agora.retrato;
      else delete p.retrato;
      // O momento da doação também não faz parte do que se desfaz (a foto já foi gravada à parte).
      if (agora.momento) p.momento = agora.momento;
      else delete p.momento;
    }
    return { db: volta, resultado: undefined };
  });
  const em = new Date().toISOString();
  const nova: EntradaHistorico = { id: novoId("h"), em, usuario, tipo: "desfazer", texto: `Desfeito: ${e.texto}`, marca: marcaDoDb(db) };
  await atualizarHistorico((l) => [nova, ...l.map((x) => (x.id === id ? { ...x, desfeitaEm: em } : x))]);
  return { db, entrada: nova };
}
