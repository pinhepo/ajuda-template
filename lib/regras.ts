import { hojeSP, registrar } from "./util";
// Regras de negócio compartilhadas entre site público, "Minha doação" e gestão.
import type { Db, Dia, Pessoa, Veiculo } from "./tipos";

/** Veículo vindo de formulário (12.45): modelo/cor e placa, ambos opcionais. */
export function lerVeiculo(bruto: unknown): Veiculo | undefined {
  if (!bruto || typeof bruto !== "object") return undefined;
  const v = bruto as Partial<Veiculo>;
  const modelo = typeof v.modelo === "string" ? v.modelo.trim().replace(/\s+/g, " ").slice(0, 40) : "";
  const placa = typeof v.placa === "string" ? v.placa.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 8) : "";
  return modelo || placa ? { modelo, placa } : undefined;
}

export const doadoresDoDia = (db: Db, diaId: string) =>
  db.pessoas.filter((p) => p.diaMarcado === diaId && !p.soMotorista);

export const ofereceCarona = (p: Pessoa) => p.daCarona && p.vagas > 0;

/** Lugares do carro nesse dia: o do dia (12.43), senão o padrão da pessoa. */
export const vagasNoDia = (p: Pessoa, dia: string) => Math.max(0, p.vagasDia?.[dia] ?? p.vagas);

const semAcento = (v: string) => (v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Mora na cidade do hemocentro: não precisa de carona. */
export function moraNoDestino(p: Pessoa) {
  return p.cidade === "destino" || (!p.cidade && semAcento(p.origem) === "destino");
}

/** Sai da cidade de saída? Só quem sai de lá leva gente nas caronas da campanha (cadastros antigos sem cidade contam como a cidade de saída). */
export const saiDaCidadeDeSaida = (p: Pessoa) => (p.cidade ? p.cidade === "saida" : !moraNoDestino(p));

/** Motorista fixo (ex.: Transporte Municipal): vai em todos os dias da campanha, menos os marcados como fora. */
export const fixoNoDia = (p: Pessoa, dia: string) => p.disponibilidade === "fixo" && !(p.diasFora ?? []).includes(dia);

/**
 * Dias em que a pessoa DISSE que pode dirigir (disponível, sem compromisso).
 * Quem só dirige guarda isso em `dias` (como a gestão já fazia); quem também doa, em `diasPodeDirigir`.
 * Ser chamado de fato para dirigir = `diasDirige`.
 */
export const podeDirigir = (p: Pessoa): string[] => (p.soMotorista ? p.dias : (p.diasPodeDirigir ?? []));

export interface DiaPublico {
  id: string;
  data: string;
  meta: number;
  marcados: number;
  cheio: boolean;
  /** Não aceita mais quem precisa de carona (limite de caronas, 12.43). */
  semCarona?: boolean;
}

export function diasPublicos(db: Db, hoje: string): DiaPublico[] {
  return db.config.dias
    .filter((d) => d.data >= hoje)
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((d) => {
      const marcados = doadoresDoDia(db, d.id).length;
      return { id: d.id, data: d.data, meta: d.meta, marcados, cheio: d.meta > 0 && marcados >= d.meta, semCarona: caronaDoDia(db, d.id).cheio || prazoCaronaPassou(db, d.id) };
    });
}

/** Escolhe, entre os dias marcados pela pessoa, o que mais precisa de gente (empate: o mais cedo). */
export function escolherDia(db: Db, dias: string[], hoje: string): Dia | null {
  const abertos = diasPublicos(db, hoje).filter((d) => dias.includes(d.id) && !d.cheio);
  if (abertos.length === 0) return null;
  abertos.sort((a, b) => b.meta - b.marcados - (a.meta - a.marcados) || a.data.localeCompare(b.data));
  return db.config.dias.find((d) => d.id === abertos[0].id) ?? null;
}

export function acharPorWhatsapp(db: Db, whatsapp: string) {
  return db.pessoas.filter((p) => p.whatsapp && p.whatsapp === whatsapp);
}

/** Tira a pessoa do carro em que ia como passageira (num dia ou em todos). */
export function sairDaCarona(db: Db, pessoaId: string, diaId?: string) {
  for (const [id, log] of Object.entries(db.logistica)) {
    if (diaId && id !== diaId) continue;
    delete log.caronas[pessoaId];
  }
}

const unicos = (lista: string[]) => [...new Set(lista)];
const ddmmCurto = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso);

/** Leva carro neste dia: no dia em que doa (se dá carona) ou escalado como motorista. */
export const dirigeNoDia = (p: Pessoa | undefined, dia: string) =>
  !!p &&
  ofereceCarona(p) &&
  vagasNoDia(p, dia) > 0 &&
  (p.diaMarcado === dia ? !p.precisaCarona && !p.vaiPorConta && saiDaCidadeDeSaida(p) : p.diasDirige.includes(dia) || fixoNoDia(p, dia));

/**
 * 12.52: a pessoa passa a doar num dia em que já levava o carro (escalada ou fixa).
 * Ela continua levando o carro nesse dia: deixa de "ir por conta" ou de "pedir carona" no dia da doação.
 * Chamar ANTES de trocar `diaMarcado`.
 */
export function marcarDiaEmQueDirige(p: Pessoa, novo: string) {
  if (p.diaMarcado === novo || !dirigeNoDia(p, novo)) return false;
  delete p.vaiPorConta;
  if (p.precisaCarona) {
    p.precisaCarona = false;
    delete p.caronaDesde;
  }
  return true;
}

export interface CaronaDoDia {
  ativo: boolean;
  /** Lugares nos carros do dia (fixos, chamados e quem doa e leva o carro). */
  lugares: number;
  /** Carona certa: base + lugares. */
  certa: number;
  /** Máximo de pedidos aceitos (com espera). 0 quando o limite está desligado. */
  teto: number;
  /** Quem pediu carona nesse dia, em ordem (quem já está num carro primeiro, depois por ordem de pedido). */
  pedidos: string[];
  /** Quem passou da carona certa: fica em "espera de carona". */
  espera: string[];
  /** Chegou no máximo: o dia não aceita mais quem precisa de carona. */
  cheio: boolean;
}

/** Limite de caronas do dia (12.43). Desligado: ninguém espera e o dia nunca fecha por carona. */
export function caronaDoDia(db: Db, diaId: string): CaronaDoDia {
  const lim = db.config.limiteCarona;
  const log = db.logistica[diaId];
  const ordem = (p: Pessoa) => p.caronaDesde ?? p.criadoEm ?? "";
  const pedem = doadoresDoDia(db, diaId)
    .filter((p) => p.precisaCarona && !moraNoDestino(p))
    .sort((a, b) => Number(!!log?.caronas[b.id]) - Number(!!log?.caronas[a.id]) || ordem(a).localeCompare(ordem(b)));
  const lugares = db.pessoas.filter((p) => dirigeNoDia(p, diaId)).reduce((s, p) => s + vagasNoDia(p, diaId), 0);
  const pedidos = pedem.map((p) => p.id);
  if (!lim?.ativo) return { ativo: false, lugares, certa: lugares, teto: 0, pedidos, espera: [], cheio: false };
  const certa = Math.max(0, lim.base) + lugares;
  const teto = Math.max(lim.maximo, certa);
  return { ativo: true, lugares, certa, teto, pedidos, espera: pedidos.slice(certa), cheio: pedidos.length >= teto };
}

/** Prazo para pedir carona (12.44): até a véspera, na hora escolhida (ex.: "18h"). */
export function prazoCaronaPassou(db: Db, diaId: string, agora = new Date()) {
  const p = db.config.prazoCarona;
  const dia = db.config.dias.find((d) => d.id === diaId);
  if (!p?.ativo || !dia) return false;
  const [h, m] = (p.hora.match(/\d+/g) ?? ["18"]).map(Number);
  // Hora de Brasília (UTC−3, sem horário de verão desde 2019).
  const limite = Date.parse(`${dia.data}T00:00:00-03:00`) - 864e5 + ((h || 0) * 60 + (m || 0)) * 6e4;
  return agora.getTime() >= limite;
}

/** Pode entrar mais alguém que precisa de carona nesse dia? (quem já está nele não conta de novo) */
export const aceitaCarona = (db: Db, diaId: string, pessoaId?: string) => {
  const c = caronaDoDia(db, diaId);
  if (pessoaId && c.pedidos.includes(pessoaId)) return true;
  return !c.cheio && !prazoCaronaPassou(db, diaId);
};

/** No dia da própria doação, vai de carro? (Quem precisa de carona pode ter carro só para outros dias.) */
/** 12.50: dias (ids) que ainda vêm, conferindo pela data do dia (ids podem não ser datas). */
export function diasFuturos(db: Db, ids: string[], hoje = hojeSP()) {
  return ids.filter((id) => (db.config.dias.find((d) => d.id === id)?.data ?? "") >= hoje);
}
export const levaCarroNaDoacao = (p: Pessoa) => ofereceCarona(p) && !p.precisaCarona && !p.vaiPorConta;

/**
 * Deixa pessoas e logística coerentes depois de QUALQUER alteração (site ou gestão):
 * dias inexistentes saem; carona só fica se o passageiro doa no dia e o carro ainda existe
 * e tem lugar. Quem perde a carona sem ter mudado nada ganha o aviso `caronaCaiu`.
 */
export function consertar(db: Db, hoje = hojeSP()) {
  const existe = new Set(db.config.dias.map((d) => d.id));
  // 12.52: dias que já passaram ficam como estão (não reescreve carro de quem já doou nem dá aviso falso).
  const passou = new Set(db.config.dias.filter((d) => d.data && d.data < hoje).map((d) => d.id));
  for (const p of db.pessoas) {
    if (p.diaMarcado && (!existe.has(p.diaMarcado) || p.soMotorista)) {
      p.diaMarcado = null;
      p.confirmado = false;
    }
    if (p.diaMarcado) p.cancelado = false;
    if (!p.doou) delete p.doouPeloSite;
    p.dias = unicos(p.dias.filter((d) => existe.has(d)));
    p.diasDirige = unicos(p.diasDirige.filter((d) => existe.has(d) && d !== p.diaMarcado));
    if (p.diasPodeDirigir) p.diasPodeDirigir = unicos(p.diasPodeDirigir.filter((d) => existe.has(d)));
    p.diasConfirmados = unicos(p.diasConfirmados.filter((d) => p.diasDirige.includes(d)));
  }
  const porId = new Map(db.pessoas.map((p) => [p.id, p]));
  const caiu = (passageiro: Pessoa, dia: string, motivo: string) => {
    passageiro.caronaCaiu = dia;
    registrar(passageiro, `carona de ${ddmmCurto(dia)} caiu (${motivo})`);
  };

  for (const dia of Object.keys(db.logistica)) {
    if (!existe.has(dia)) {
      delete db.logistica[dia];
      continue;
    }
    const log = db.logistica[dia];
    log.caronas ??= {};
    log.carros ??= {};
    if (passou.has(dia)) continue;
    const lotacao: Record<string, number> = {};
    for (const [pid, mid] of Object.entries(log.caronas)) {
      const passageiro = porId.get(pid);
      const motorista = porId.get(mid);
      const passageiroOk = !!passageiro && passageiro.diaMarcado === dia && !passageiro.soMotorista && pid !== mid;
      if (!passageiroOk || dirigeNoDia(passageiro, dia)) {
        delete log.caronas[pid];
        continue;
      }
      if (!dirigeNoDia(motorista, dia)) {
        delete log.caronas[pid];
        if (passageiro.precisaCarona) caiu(passageiro, dia, `${motorista?.nome ?? "o motorista"} não vai levar carro`);
        continue;
      }
      lotacao[mid] = (lotacao[mid] ?? 0) + 1;
      if (lotacao[mid] > vagasNoDia(motorista!, dia)) {
        delete log.caronas[pid];
        if (passageiro.precisaCarona) caiu(passageiro, dia, `o carro de ${motorista!.nome} ficou com menos lugares`);
      }
    }
    for (const mid of Object.keys(log.carros)) if (!dirigeNoDia(porId.get(mid), dia)) delete log.carros[mid];
    if (Object.keys(log.caronas).length === 0 && Object.keys(log.carros).length === 0) delete db.logistica[dia];
  }
  // O aviso some quando a pessoa ganha outro carro, troca de dia ou não precisa mais de carona.
  for (const p of db.pessoas) {
    if (!p.caronaCaiu) continue;
    const temCarro = !!db.logistica[p.caronaCaiu]?.caronas[p.id];
    if (temCarro || p.diaMarcado !== p.caronaCaiu || !p.precisaCarona) delete p.caronaCaiu;
  }
}
