import type { Periodo } from "./types";

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function partes(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(a, (m || 1) - 1, d || 1));
  return { d: d || 1, m: (m || 1) - 1, semana: dt.getUTCDay() };
}

export const dataValida = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso));

/** "sáb 14/dez" */
export function diaCurto(iso: string) {
  if (!dataValida(iso)) return iso;
  const p = partes(iso);
  return `${SEMANA_CURTA[p.semana]} ${String(p.d).padStart(2, "0")}/${MESES[p.m]}`;
}

export function diaSemana(iso: string) {
  return dataValida(iso) ? SEMANA[partes(iso).semana] : "";
}

/** "14/12" */
export function diaNumero(iso: string) {
  if (!dataValida(iso)) return iso;
  const p = partes(iso);
  return `${String(p.d).padStart(2, "0")}/${String(p.m + 1).padStart(2, "0")}`;
}

export const soDigitos = (s: string) => s.replace(/\D/g, "");

/** (11) 91234-5678 */
export function formatarWhats(digitos: string) {
  let d = soDigitos(digitos);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

/** Abre a conversa; com `texto`, a mensagem já vem escrita (a pessoa ainda precisa apertar enviar). */
export function linkWhats(digitos: string, texto?: string) {
  let d = soDigitos(digitos);
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

export const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: "manha", rotulo: "Manhã" },
  { valor: "tarde", rotulo: "Tarde" },
  { valor: "qualquer", rotulo: "Tanto faz" },
];

export const rotuloPeriodo = (p: Periodo) => PERIODOS.find((x) => x.valor === p)?.rotulo ?? "Tanto faz";

/** Data de hoje (AAAA-MM-DD) no fuso de Brasília. */
export function hojeIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function mesLongo(iso: string) {
  return MESES_LONGOS[(Number(iso.split("-")[1]) || 1) - 1];
}

/** "quinta, 17 de dezembro" */
export function diaExtenso(iso: string) {
  if (!dataValida(iso)) return iso;
  return `${diaSemana(iso)}, ${partes(iso).d} de ${mesLongo(iso)}`;
}

/** Link do Google Maps para um endereço (vazio se não houver endereço). */
export const linkMapa = (endereco: string) =>
  endereco ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}` : "";

/** Máscara de WhatsApp enquanto digita: (53) 99999-9999 */
export const mascaraWhats = (valor: string) => formatarWhats(valor);
