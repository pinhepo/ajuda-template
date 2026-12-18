// Utilitários de data, telefone e horário.
import { SAIDA_PADRAO } from "./campanha";
export { NOME_PACIENTE, PONTO_PADRAO, SAIDA_PADRAO } from "./campanha";


const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function partes(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(a, (m || 1) - 1, d || 1));
  return { d: d || 1, m: (m || 1) - 1, semana: data.getUTCDay() };
}
const valida = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso));

export const diaDaSemana = (iso: string) => (valida(iso) ? SEMANA[partes(iso).semana] : "");
export function ddmm(iso: string) {
  if (!valida(iso)) return iso;
  const p = partes(iso);
  return `${String(p.d).padStart(2, "0")}/${String(p.m + 1).padStart(2, "0")}`;
}
export function curta(iso: string) {
  if (!valida(iso)) return iso;
  const p = partes(iso);
  return `${SEMANA_CURTA[p.semana]} ${String(p.d).padStart(2, "0")}/${MES_CURTO[p.m]}`;
}
export const nomeDoMes = (iso: string) => MES[(Number(iso.split("-")[1]) || 1) - 1];

export const soDigitos = (v: string) => v.replace(/\D/g, "");
export function normalizarFone(v: string) {
  let d = soDigitos(v);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  return d;
}
export function mascaraFone(v: string) {
  const d = normalizarFone(v);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}
export function linkWhats(numero: string, texto?: string) {
  let d = soDigitos(numero);
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}
/** Link para ligar (tel:), com o 55 na frente. */
export function linkTel(numero: string) {
  let d = soDigitos(numero);
  if (d.length <= 11) d = `55${d}`;
  return `tel:+${d}`;
}
export const hojeSP = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Primeiro dia que ainda aceita cadastro: hoje até 13h (as caronas saem à tarde), depois só amanhã em diante. */
export function primeiroDiaAberto(agora = new Date()) {
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(agora));
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
  if (hora < 13) return hoje;
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? "";

/** Minutos desde a meia-noite de um horário como "14h30" (ou null se não der para entender). */
function emMinutos(hora: string): number | null {
  const m = hora.match(/^(\d{1,2})h(\d{2})?$/);
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null;
}
const BASE = emMinutos(SAIDA_PADRAO) ?? 14 * 60 + 30;
const doMinuto = (t: number) => `${Math.floor(t / 60)}h${t % 60 ? String(t % 60).padStart(2, "0") : ""}`;
/** Horários de saída oferecidos: o sugerido e mais ou menos meia hora, de 15 em 15 minutos. */
export const HORAS_SAIDA = [-30, -15, 0, 15, 30].map((d) => doMinuto(BASE + d));

/** Horário livre digitado ("14:30", "14 30", "14h30", "14") → "14h30" / "14h". Vazio se não der para entender. */
export function normalizarHora(v: unknown): string {
  if (typeof v !== "string") return "";
  const t = v.trim().toLowerCase().replace(/\s+/g, "");
  const m = t.match(/^(\d{1,2})(?:[h:.]?(\d{2}))?h?$/);
  if (!m) return "";
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return "";
  return `${h}h${min ? String(min).padStart(2, "0") : ""}`;
}

/** Lê o mapa dia → horário vindo de um formulário (só dias que existem, horários normalizados). */
export function lerHorarios(v: unknown, diasValidos: Set<string>): Record<string, string> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const r: Record<string, string> = {};
  for (const [k, h] of Object.entries(v as Record<string, unknown>)) {
    const hora = normalizarHora(h);
    if (diasValidos.has(k) && hora) r[k] = hora;
  }
  return Object.keys(r).length ? r : undefined;
}

/** Mais de 30 min antes ou depois do horário sugerido: a gestão confere com a pessoa. */
export function foraDaJanela(hora: string) {
  const min = emMinutos(hora);
  return min !== null && Math.abs(min - BASE) > 30;
}

/** Acrescenta um evento ao histórico da pessoa. */
export function registrar(p: { historico?: { em: string; texto: string; site?: boolean }[] }, texto: string, site = false) {
  p.historico = [...(p.historico ?? []), { em: new Date().toISOString(), texto, ...(site ? { site: true } : {}) }].slice(-50);
}

/** Nome curto do ponto de encontro: o que vem antes dos dois-pontos. */
export const pontoCurto = (ponto: string) => (ponto.includes(":") ? ponto.slice(0, ponto.indexOf(":")).trim() : ponto);
