import { NOME_PACIENTE, SAIDA_PADRAO, normalizarHora, pontoCurto } from "./util";
import { CIDADE_DE_SAIDA, DOACAO, MARCA, O_PACIENTE } from "./campanha";

// 12.45: arquivo .ics e links diretos para a agenda do Google e do Outlook/Hotmail.
// 12.51: um só evento (eventoDoacao) para a confirmação do cadastro e a "Minha doação",
// com a mesma hora e duração nos três formatos. O .ics vai em UTC (sem depender de VTIMEZONE).
export interface Evento {
  data: string; // AAAA-MM-DD
  hora: string; // "14:30"
  horas?: number;
  titulo: string;
  local: string;
  descricao: string;
}

const DURACAO = 4; // horas: ida, doação (~2h) e volta
const FUSO = -3; // Brasília, sem horário de verão desde 2019

// "14h30", "14h" ou "14:30" → "14:30"; "" se não for hora.
function horaHHMM(v?: string) {
  const h = normalizarHora(v ?? "");
  if (!h) return "";
  const [hh, mm] = h.split("h");
  return `${hh.padStart(2, "0")}:${(mm || "00").padStart(2, "0")}`;
}

export function eventoDoacao(o: {
  data: string;
  carona: boolean; // precisa de carona ou leva gente: sai da cidade de saída
  hora?: string; // hora de saída já conhecida (do motorista ou da carona fechada)
  local: string;
  endereco: string;
  ponto: string;
  motorista?: string; // "Nome · (11) 9…"
}): Evento {
  const hora = horaHHMM(o.hora) || (o.carona ? horaHHMM(SAIDA_PADRAO) : "14:00");
  return {
    data: o.data,
    hora,
    titulo: `Doação de ${DOACAO} para ${O_PACIENTE}`,
    local: o.carona ? `Saída: ${o.ponto}` : `${o.local}, ${o.endereco}`,
    descricao: [
      o.carona ? `Saída de ${CIDADE_DE_SAIDA} (${pontoCurto(o.ponto)}). Destino: ${o.local}, ${o.endereco}.` : "",
      o.motorista ? `Motorista: ${o.motorista}.` : "",
      `Na recepção, diga que a doação é para ${NOME_PACIENTE}.`,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

// Início e fim no horário de Brasília (AAAA-MM-DDTHH:MM:00) e em UTC (AAAAMMDDTHHMMSSZ).
function horario(e: Evento) {
  const [y, mo, d] = e.data.split("-").map(Number);
  const [h, m] = e.hora.split(":").map(Number);
  const ini = new Date(Date.UTC(y, mo - 1, d, h - FUSO, m));
  const fim = new Date(ini.getTime() + (e.horas ?? DURACAO) * 3600_000);
  const local = (t: Date) => new Date(t.getTime() + FUSO * 3600_000).toISOString().slice(0, 19);
  const utc = (t: Date) => t.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  return { ini: local(ini), fim: local(fim), iniUtc: utc(ini), fimUtc: utc(fim) };
}

export function arquivoAgenda(e: Evento) {
  const { iniUtc, fimUtc } = horario(e);
  const esc = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${MARCA}//PT-BR`,
    "BEGIN:VEVENT",
    `UID:doacao-${e.data.replace(/-/g, "")}@ajuda`,
    `DTSTAMP:${new Date().toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`,
    `DTSTART:${iniUtc}`,
    `DTEND:${fimUtc}`,
    `SUMMARY:${esc(e.titulo)}`,
    `LOCATION:${esc(e.local)}`,
    `DESCRIPTION:${esc(e.descricao)}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:Amanhã: doação de ${DOACAO} para ${O_PACIENTE}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

export function linkGoogle(e: Evento) {
  const { ini, fim } = horario(e);
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: e.titulo,
    dates: `${ini.replace(/[-:]/g, "")}/${fim.replace(/[-:]/g, "")}`,
    ctz: "America/Sao_Paulo",
    details: e.descricao,
    location: e.local,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
export function linkOutlook(e: Evento) {
  const { ini, fim } = horario(e);
  const q = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: e.titulo, startdt: `${ini}-03:00`, enddt: `${fim}-03:00`, body: e.descricao, location: e.local });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}
