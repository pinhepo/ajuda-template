import { diaNumero, diaSemana, formatarWhats, rotuloPeriodo } from "./format";
import { resumoDoDia } from "./regras";
import type { DB, Pessoa } from "./types";

const VIAS: Record<Pessoa["via"], string> = { site: "Site", planilha: "Planilha", gestao: "Gestão" };

const transporte = (p: Pessoa) =>
  p.soMotorista ? "Só dirige (não doa)" : p.precisaCarona ? "Precisa de carona" : p.daCarona ? "Dá carona" : p.aDefinir ? "A definir" : p.temCarro ? "Carro próprio" : "Por conta própria";

/** Texto seguro para uma célula: aspas dobradas e nada que o Excel execute como fórmula. */
function celula(v: string | number) {
  let t = String(v ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

/** Planilha com todo mundo, pronta para abrir no Excel ou no Google Planilhas (separador ";"). */
export function paraCsv(db: DB): string {
  const dias = new Map(db.config.dias.map((d) => [d.id, d]));
  const rotuloDia = (id: string) => {
    const d = dias.get(id);
    return d ? `${diaNumero(d.data)} (${diaSemana(d.data)})` : "";
  };
  const vaiCom = new Map<string, string>();
  for (const d of db.config.dias) {
    for (const [id, motorista] of Object.entries(resumoDoDia(db, d.id).vaiCom)) vaiCom.set(id, motorista.nome);
  }

  const cabecalho = [
    "Nome",
    "WhatsApp",
    "Papel",
    "Dia marcado",
    "Dirige em (✓ = confirmou)",
    "Confirmou",
    "Doou",
    "Transporte",
    "Vai com",
    "Vagas no carro",
    "Sai de",
    "Turno",
    "Horário",
    "Outros dias em que pode",
    "Responsável pelo contato",
    "Observação",
    "Origem do cadastro",
    "Cadastrado em",
  ];
  const linhas = [...db.pessoas]
    .sort((a, b) => (dias.get(a.diaMarcado ?? "")?.data ?? "9").localeCompare(dias.get(b.diaMarcado ?? "")?.data ?? "9") || a.nome.localeCompare(b.nome, "pt-BR"))
    .map((p) => [
      p.nome,
      p.whatsapp ? formatarWhats(p.whatsapp) : "",
      p.soMotorista ? "Motorista (não doa)" : "Doador",
      p.diaMarcado ? rotuloDia(p.diaMarcado) : p.soMotorista ? "" : "Reserva",
      db.config.dias
        .filter((d) => p.diasDirige.includes(d.id))
        .map((d) => `${rotuloDia(d.id)}${p.diasConfirmados.includes(d.id) ? " ✓" : ""}`)
        .join(", "),
      p.soMotorista ? "" : p.confirmado ? "Sim" : "Não",
      p.soMotorista ? "" : p.doou ? "Sim" : "Não",
      transporte(p),
      vaiCom.get(p.id) ?? "",
      p.daCarona ? p.vagas : "",
      p.origem,
      rotuloPeriodo(p.horario),
      p.horarioObs,
      p.dias
        .filter((id) => id !== p.diaMarcado && !p.diasDirige.includes(id))
        .map(rotuloDia)
        .filter(Boolean)
        .join(", "),
      p.contato,
      p.obs,
      VIAS[p.via] ?? p.via,
      p.criadoEm ? new Date(p.criadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "",
    ]);
  // BOM para o Excel reconhecer os acentos
  return `﻿${[cabecalho, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n")}\r\n`;
}
