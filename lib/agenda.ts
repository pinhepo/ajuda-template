/** Arquivo de agenda (.ics) de um evento de dia inteiro. Roda no navegador. */
import { NOME_DO_SITE } from "./campanha";

const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const dobrar = (linha: string) => {
  // linhas de .ics passam de 75 caracteres em continuação (começam com espaço)
  const partes: string[] = [];
  let resto = linha;
  while (resto.length > 74) {
    partes.push(resto.slice(0, 74));
    resto = " " + resto.slice(74);
  }
  partes.push(resto);
  return partes.join("\r\n");
};

export function gerarIcs(e: { data: string; titulo: string; local: string; descricao: string; id: string }): string {
  const ymd = e.data.replace(/-/g, "");
  const seguinte = new Date(Date.parse(e.data) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
  const agora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${NOME_DO_SITE.normalize("NFD").replace(/[\u0300-\u036f]/g, "")}//PT`,
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${e.id}@ajuda-template`,
    `DTSTAMP:${agora}`,
    `DTSTART;VALUE=DATE:${ymd}`,
    `DTEND;VALUE=DATE:${seguinte}`,
    `SUMMARY:${esc(e.titulo)}`,
    `LOCATION:${esc(e.local)}`,
    `DESCRIPTION:${esc(e.descricao)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map(dobrar)
    .join("\r\n");
}

/** Baixa o arquivo; no celular abre a agenda para a pessoa salvar o evento. */
export function baixarIcs(nomeArquivo: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
