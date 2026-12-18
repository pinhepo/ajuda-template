// Galeria "Compartilhe seu momento": o que aparece em /obrigado (só fotos aprovadas pela gestão).
import type { Db, Momento, Pessoa } from "./tipos";
import { ddmm, primeiroNome } from "./util";

export interface FotoGaleria {
  pid: string;
  /** Primeiro nome, ou null quando a pessoa pediu para não aparecer. */
  nome: string | null;
  frase: string;
  /** Dia em que doou (AAAA-MM-DD), se a pessoa tem dia marcado. */
  dia: string | null;
  v: string;
  l: number;
  a: number;
}

export const FRASE_MAX = 140;

export const urlMomento = (m: Momento) => `/api/momento/${m.pid}?v=${encodeURIComponent(m.enviadoEm)}`;

export function nomeNaGaleria(p: Pessoa, m: Momento) {
  return m.nome === "primeiro" ? primeiroNome(p.nome) || null : null;
}

/** Fotos aprovadas, da mais nova para a mais antiga. */
export function fotosDaGaleria(db: Db): FotoGaleria[] {
  const lista: { f: FotoGaleria; ordem: string }[] = [];
  for (const p of db.pessoas) {
    const m = p.momento;
    // Quem desmarcou a doação (ou a gestão desmarcou) sai da galeria sem perder a foto.
    if (!m || m.status !== "aprovado" || !p.doou) continue;
    const dia = p.diaMarcado ? (db.config.dias.find((d) => d.id === p.diaMarcado)?.data ?? null) : null;
    lista.push({ f: { pid: m.pid, nome: nomeNaGaleria(p, m), frase: m.frase, dia, v: m.enviadoEm, l: m.l ?? 4, a: m.a ?? 5 }, ordem: m.moderadoEm ?? m.enviadoEm });
  }
  return lista.sort((a, b) => b.ordem.localeCompare(a.ordem)).map((x) => x.f);
}

export const rotuloDia = (dia: string | null) => (dia ? ddmm(dia) : "");

/** Limpa a frase digitada: sem quebras, espaços repetidos nem excesso. */
export const limparFrase = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, FRASE_MAX) : "");

// ---------- Mural de nomes ----------

/** Quem doou e já foi cadastrado à mão, mais quem marcou no site e não pediu para ficar de fora. */
export function nomesDoMural(db: Db): string[] {
  const nomes: string[] = [];
  for (const m of db.manuais ?? []) nomes.push(m.nome.trim());
  for (const p of db.pessoas) {
    if (!p.doou || p.soMotorista || p.nomeNoAgradecimento === false) continue;
    // Quem mandou foto pedindo "sem nome" também fica sem nome aqui.
    if (p.momento?.nome === "anonimo") continue;
    const n = primeiroNome(p.nome);
    if (n) nomes.push(n);
  }
  return nomes.sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
}

/** Quantas pessoas já doaram: as marcadas no site + as de fora (o maior entre o total informado e os nomes cadastrados). */
export function totalDoaram(db: Db) {
  const site = db.pessoas.filter((p) => p.doou && !p.soMotorista).length;
  return site + Math.max(db.foraDoSite ?? 0, db.manuais?.length ?? 0);
}
