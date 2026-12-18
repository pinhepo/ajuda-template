import { lerCopia, lerDb } from "@/lib/db";
import { ROTULO_CIDADE, ROTULO_FONTE, textoTransporte } from "@/lib/gestao";
import type { Db } from "@/lib/tipos";
import { curta, hojeSP, mascaraFone } from "@/lib/util";
import { exigirUsuario, naoAutorizado } from "../_servidor";
import { CIDADE_DE_SAIDA } from "@/lib/campanha";

export const dynamic = "force-dynamic";

function celula(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  // Evita que o Excel interprete o texto como fórmula.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const simNao = (b: boolean) => (b ? "sim" : "não");

function dataHora(iso: string | undefined) {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) return "";
  return new Date(t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

function csv(db: Db) {
  const diaPorId = new Map(db.config.dias.map((d) => [d.id, d.data]));
  const dias = (ids: string[]) =>
    ids
      .map((i) => diaPorId.get(i))
      .filter((d): d is string => !!d)
      .sort()
      .map(curta)
      .join(", ");
  const cab = [
    "Nome",
    "WhatsApp",
    "Papel",
    "Dia marcado",
    "Confirmou",
    "Doou",
    "Transporte",
    "Vagas no carro",
    "Cidade",
    "Sai de",
    `Sai de ${CIDADE_DE_SAIDA} às`,
    "Pode ir em",
    "Dirige em",
    "Confirmou que dirige em",
    "Responsável pelo contato",
    "Observação",
    "Origem do cadastro",
    "Cadastrado em",
    "Atualizado em",
  ];
  const pessoas = [...db.pessoas].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const linhas = pessoas.map((p) => [
    p.nome,
    p.whatsapp ? mascaraFone(p.whatsapp) : "",
    p.soMotorista ? "Só dirige" : "Doa",
    p.diaMarcado ? curta(diaPorId.get(p.diaMarcado) ?? p.diaMarcado) : p.soMotorista ? "" : "Sem dia",
    p.soMotorista ? "" : simNao(p.confirmado),
    p.soMotorista ? "" : simNao(p.doou),
    textoTransporte(p),
    p.daCarona ? p.vagas : "",
    p.cidade ? ROTULO_CIDADE[p.cidade] : "",
    p.origem,
    p.daCarona ? (p.horaSaida ?? "") : "",
    dias(p.dias),
    dias(p.diasDirige),
    dias(p.diasConfirmados),
    p.contato,
    p.obs,
    ROTULO_FONTE[p.fonte] ?? p.fonte,
    dataHora(p.criadoEm),
    dataHora(p.atualizadoEm),
  ]);
  return "\uFEFF" + [cab, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n";
}

function anexo(corpo: string, tipo: string, nome: string) {
  return new Response(corpo, {
    headers: {
      "content-type": tipo,
      "content-disposition": `attachment; filename="${nome}"`,
      "cache-control": "no-store",
    },
  });
}

export async function GET(req: Request) {
  if (!(await exigirUsuario())) return naoAutorizado();
  const url = new URL(req.url);
  const hoje = hojeSP();

  const copia = url.searchParams.get("copia");
  if (copia) {
    const db = await lerCopia(copia);
    if (!db) return Response.json({ erro: "Essa cópia não existe mais." }, { status: 404 });
    return anexo(JSON.stringify(db, null, 2), "application/json; charset=utf-8", `copia-${copia}.json`);
  }

  const db = await lerDb();
  if (url.searchParams.get("formato") === "json")
    return anexo(JSON.stringify(db, null, 2), "application/json; charset=utf-8", `copia-completa-${hoje}.json`);
  return anexo(csv(db), "text/csv; charset=utf-8", `pessoas-${hoje}.csv`);
}
