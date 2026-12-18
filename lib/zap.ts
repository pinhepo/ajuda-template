// WhatsApp oficial (API de Nuvem da Meta): envio automático de confirmação do cadastro e de lembrete da véspera.
// Só servidor. Sem as chaves na Vercel, nada aqui faz nada: a fila manual ("Confirmar cadastros novos") continua igual.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { alterarDb, lerDb } from "./db";
import { checklistEmLinhas, linhasDeCarona, nomeDoDia, resumoDoDia, tipoCadastro, urlDoSite, diasDoMotorista } from "./gestao";
import { CIDADE_DE_SAIDA, DOACAO, MARCA, O_PACIENTE } from "./campanha";
import { moraNoDestino } from "./regras";
import type { Db, MensagemZap, Pessoa } from "./tipos";
import { hojeSP, primeiroNome, registrar, SAIDA_PADRAO } from "./util";
import { modelosZap } from "./zapModelos";

export const MODELOS = modelosZap({ campanha: MARCA, doacao: DOACAO, oPaciente: O_PACIENTE });

// ---------- chaves ----------

const env = (n: string) => (process.env[n] ?? "").trim();
export const zapConectado = () => Boolean(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_ID"));
const base = () => `${env("WHATSAPP_API_BASE") || "https://graph.facebook.com"}/${env("WHATSAPP_API_VERSION") || "v23.0"}`;

/** Liga/desliga que a gestão controla (e só vale com as chaves). */
export const zapLigado = (db: Db, o: "cadastro" | "lembrete") => zapConectado() && !!db.config.zap?.[o];

// ---------- envio ----------

/** Variável de modelo não aceita quebra de linha, tabulação nem 4+ espaços; e não pode ficar vazia. */
export const limparVariavel = (v: string) => v.replace(/[\r\n\t]+/g, " · ").replace(/ {4,}/g, "   ").replace(/(?: · ){2,}/g, " · ").trim().slice(0, 600) || "-";

export interface ResultadoEnvio {
  ok: boolean;
  id?: string;
  erro?: string;
}

/** A Meta recusa a mensagem se o texto final (modelo + variáveis) passa de 1024 caracteres: encurta a variável mais longa. */
export function caberNoLimite(nome: string, variaveis: string[], limite = 1000): string[] {
  const corpo = MODELOS.find((m) => m.nome === nome)?.corpo;
  if (!corpo) return variaveis;
  const v = variaveis.map(limparVariavel);
  const tamanho = () => corpo.replace(/\{\{(\d+)\}\}/g, (_, n) => v[Number(n) - 1] ?? "").length;
  for (let voltas = 0; voltas < 8 && tamanho() > limite; voltas++) {
    const i = v.reduce((m, x, k) => (x.length > v[m].length ? k : m), 0);
    const corte = Math.max(20, v[i].length - (tamanho() - limite) - 1);
    v[i] = v[i].slice(0, corte).replace(/[;,\s]+$/, "") + "…";
  }
  return v;
}

/** Manda um modelo aprovado para um número (só dígitos, com DDD). */
export async function enviarModelo(nome: string, whatsapp: string, variaveis: string[]): Promise<ResultadoEnvio> {
  if (!zapConectado()) return { ok: false, erro: "WhatsApp oficial não está conectado (faltam as chaves na Vercel)." };
  const para = whatsapp.startsWith("55") && whatsapp.length >= 12 ? whatsapp : `55${whatsapp}`;
  const corpo = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: para,
    type: "template",
    template: {
      name: nome,
      language: { code: "pt_BR" },
      components: [{ type: "body", parameters: caberNoLimite(nome, variaveis).map((t) => ({ type: "text", text: t })) }],
    },
  };
  const ctl = new AbortController();
  const limite = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(`${base()}/${env("WHATSAPP_PHONE_ID")}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "content-type": "application/json" },
      body: JSON.stringify(corpo),
      signal: ctl.signal,
      cache: "no-store",
    });
    const j = (await r.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { message?: string; code?: number; error_data?: { details?: string } } };
    if (r.ok && j.messages?.[0]?.id) return { ok: true, id: j.messages[0].id };
    const e = j.error;
    const texto = [e?.code ? `(${e.code})` : "", e?.error_data?.details || e?.message || `HTTP ${r.status}`].filter(Boolean).join(" ");
    return { ok: false, erro: texto.slice(0, 240) };
  } catch (e) {
    return { ok: false, erro: e instanceof Error && e.name === "AbortError" ? "A Meta demorou demais para responder." : "Não deu para falar com a Meta." };
  } finally {
    clearTimeout(limite);
  }
}

// ---------- o que mandar para cada pessoa ----------

const siteMinha = () => `${urlDoSite().replace(/^https?:\/\//, "")}/minha`;
const lugar = (db: Db) => [db.config.local.trim(), db.config.endereco.trim()].filter(Boolean).join(" · ") || "Banco de Sangue";

/** A carona de quem doa, em uma linha só (modelos "_carona"). Vazio = a pessoa não precisa de carona. */
export function caronaEmUmaLinha(db: Db, p: Pessoa, diaId: string): string {
  const dia = db.config.dias.find((d) => d.id === diaId);
  if (!dia) return "";
  const { linhaCarona } = linhasDeCarona(db, p, resumoDoDia(db, dia.id), false);
  const pedeCarona = p.precisaCarona && !moraNoDestino(p);
  const busca = !pedeCarona ? "" : p.pontoBusca ? `Buscar em: ${p.pontoBusca}.` : `Diga onde quer ser buscado em ${siteMinha()}.`;
  return [linhaCarona, busca].filter(Boolean).join(" ");
}

export interface Envio {
  modelo: string;
  variaveis: string[];
  /** Dia a que se refere (lembrete). */
  dia?: string;
}

/** Confirmação do cadastro novo: qual modelo e com quais valores. null = não há o que mandar. */
export function envioDoCadastro(db: Db, p: Pessoa, hoje: string): Envio | null {
  const nome = primeiroNome(p.nome);
  const tipo = tipoCadastro(p);
  if (tipo === "reserva") return { modelo: "cadastro_reserva", variaveis: [nome, siteMinha()] };
  if (tipo === "motorista") {
    const dias = diasDoMotorista(db, p, hoje);
    const quando = dias.length ? `${dias.map(nomeDoDia).join("; ")}. Saída de ${CIDADE_DE_SAIDA} por volta das ${SAIDA_PADRAO}.` : "eu combino os dias com você por aqui.";
    return { modelo: "cadastro_motorista", variaveis: [nome, quando, siteMinha()] };
  }
  const dia = db.config.dias.find((d) => d.id === p.diaMarcado);
  if (!dia) return null;
  const carona = caronaEmUmaLinha(db, p, dia.id);
  return carona
    ? { modelo: "cadastro_doador_carona", variaveis: [nome, nomeDoDia(dia), lugar(db), carona, siteMinha()], dia: dia.id }
    : { modelo: "cadastro_doador", variaveis: [nome, nomeDoDia(dia), lugar(db), siteMinha()], dia: dia.id };
}

/** Lembrete da véspera para quem doa no dia. */
export function envioDoLembrete(db: Db, p: Pessoa, diaId: string): Envio | null {
  const dia = db.config.dias.find((d) => d.id === diaId);
  if (!dia) return null;
  const itens = checklistEmLinhas(db)
    .split("\n")
    .map((l) => l.replace(/^- /, "").replace(/[;\s]+$/, ""))
    .filter(Boolean);
  // Cabe no máximo ~380 caracteres de checklist; o que passar vira "lista completa no site".
  let levar = "";
  for (const item of itens) {
    const novo = levar ? `${levar}; ${item}` : item;
    if (novo.length > 380) {
      levar += `; lista completa em ${urlDoSite().replace(/^https?:\/\//, "")}`;
      break;
    }
    levar = novo;
  }
  if (!levar) levar = "documento oficial com foto";
  const carona = caronaEmUmaLinha(db, p, dia.id);
  const nome = primeiroNome(p.nome);
  return carona
    ? { modelo: "lembrete_doacao_carona", variaveis: [nome, nomeDoDia(dia), lugar(db), carona, levar], dia: dia.id }
    : { modelo: "lembrete_doacao", variaveis: [nome, nomeDoDia(dia), lugar(db), levar], dia: dia.id };
}

/** Pode receber mensagem automática? (tem número, não cancelou, não doou, não pediu para parar) */
export const podeReceber = (p: Pessoa) => !!p.whatsapp && !p.cancelado && !p.doou && !p.semZap;

// ---------- aplicar o resultado no banco ----------

export interface Resultado {
  id: string;
  nome: string;
  ok: boolean;
  erro?: string;
}

type Tarefa = { pessoaId: string; envio: Envio; tipo: "cadastro" | "lembrete" };

/** Manda várias mensagens (poucas ao mesmo tempo) e grava tudo no banco de uma vez. */
export async function enviarLote(tarefas: Tarefa[]): Promise<Resultado[]> {
  const db = await lerDb();
  const feitos: { t: Tarefa; r: ResultadoEnvio }[] = [];
  const fila = [...tarefas];
  const nomes = new Map(db.pessoas.map((p) => [p.id, p]));
  const trabalhador = async () => {
    for (let t = fila.shift(); t; t = fila.shift()) {
      const p = nomes.get(t.pessoaId);
      if (!p || !podeReceber(p)) continue;
      feitos.push({ t, r: await enviarModelo(t.envio.modelo, p.whatsapp, t.envio.variaveis) });
    }
  };
  await Promise.all(Array.from({ length: 4 }, trabalhador));
  if (feitos.length === 0) return [];

  const agora = new Date().toISOString();
  await alterarDb((d) => {
    for (const { t, r } of feitos) {
      const p = d.pessoas.find((x) => x.id === t.pessoaId);
      if (!p) continue;
      const m: MensagemZap = { id: r.id ?? `falha-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, modelo: t.envio.modelo, em: agora, estado: r.ok ? "enviada" : "falhou", erro: r.erro, dia: t.envio.dia };
      p.mensagens = [...(p.mensagens ?? []), m].slice(-20);
      if (r.ok) {
        if (t.tipo === "cadastro") p.avisoCadastro = agora;
        else if (t.envio.dia) p.avisoDoacao = { ...(p.avisoDoacao ?? {}), [t.envio.dia]: agora };
        registrar(p, t.tipo === "cadastro" ? "WhatsApp automático: confirmação do cadastro enviada" : "WhatsApp automático: lembrete da véspera enviado");
      } else {
        registrar(p, `WhatsApp automático: não foi enviado (${r.erro ?? "erro"})`);
      }
    }
  });
  return feitos.map(({ t, r }) => ({ id: t.pessoaId, nome: nomes.get(t.pessoaId)?.nome ?? "", ok: r.ok, erro: r.erro }));
}

/** Confirmação do cadastro de uma pessoa recém-cadastrada. Nunca lança: quem chama não depende do resultado. */
export async function confirmarCadastroAgora(pessoaId: string): Promise<void> {
  try {
    const db = await lerDb();
    if (!zapLigado(db, "cadastro")) return;
    const p = db.pessoas.find((x) => x.id === pessoaId);
    if (!p || p.avisoCadastro || !podeReceber(p)) return;
    const envio = envioDoCadastro(db, p, hojeSP());
    if (envio) await enviarLote([{ pessoaId, envio, tipo: "cadastro" }]);
  } catch (e) {
    console.error("[zap] confirmação do cadastro", e);
  }
}

/** Todos os que ainda esperam a confirmação do cadastro (a fila da gestão), de uma vez. */
export async function confirmarCadastros(ids: string[]): Promise<Resultado[]> {
  const db = await lerDb();
  const hoje = hojeSP();
  const tarefas: Tarefa[] = [];
  for (const id of ids.slice(0, 300)) {
    const p = db.pessoas.find((x) => x.id === id);
    if (!p || p.avisoCadastro || !podeReceber(p)) continue;
    const envio = envioDoCadastro(db, p, hoje);
    if (envio) tarefas.push({ pessoaId: id, envio, tipo: "cadastro" });
  }
  return enviarLote(tarefas);
}

/** Lembrete de um dia para todos os doadores marcados que ainda não receberam. */
export async function lembrarDia(diaId: string): Promise<Resultado[]> {
  const db = await lerDb();
  const tarefas: Tarefa[] = [];
  for (const p of db.pessoas) {
    if (p.soMotorista || p.diaMarcado !== diaId || p.avisoDoacao?.[diaId] || !podeReceber(p)) continue;
    const envio = envioDoLembrete(db, p, diaId);
    if (envio) tarefas.push({ pessoaId: p.id, envio, tipo: "lembrete" });
  }
  return enviarLote(tarefas);
}

// ---------- webhook ----------

/** A Meta assina cada aviso com o segredo do app (X-Hub-Signature-256). */
export function assinaturaValida(bruto: string, cabecalho: string | null): boolean {
  const segredo = env("WHATSAPP_APP_SECRET");
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false;
  const esperado = createHmac("sha256", segredo).update(bruto).digest();
  const recebido = Buffer.from(cabecalho.slice(7), "hex");
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

/** O número que a Meta manda (55 + DDD + número, às vezes sem o 9) bate com o cadastro? */
export function mesmoFone(daMeta: string, cadastro: string): boolean {
  const a = daMeta.replace(/\D/g, "").replace(/^55/, "");
  const b = cadastro.replace(/\D/g, "");
  return a.length >= 10 && b.length >= 10 && a.slice(0, 2) === b.slice(0, 2) && a.slice(-8) === b.slice(-8);
}

const PALAVRAS_PARAR = new Set(["parar", "pare", "sair", "stop", "cancelar mensagens", "nao quero receber", "não quero receber"]);
const ESTADOS: Record<string, MensagemZap["estado"]> = { sent: "enviada", delivered: "entregue", read: "lida", failed: "falhou" };
const ORDEM = ["enviada", "entregue", "lida"];

interface AvisoMeta {
  entry?: { changes?: { value?: { statuses?: { id: string; status: string; errors?: { code?: number; title?: string; message?: string }[] }[]; messages?: { id: string; from: string; type: string; timestamp?: string; text?: { body?: string } }[] } }[] }[];
}

/** Atualiza estado das mensagens e guarda as respostas. Devolve quantas coisas mudaram. */
export async function processarAviso(corpo: AvisoMeta): Promise<number> {
  const estados: { id: string; estado: MensagemZap["estado"]; erro?: string }[] = [];
  const respostas: { id: string; de: string; texto: string; em: string }[] = [];
  for (const e of corpo.entry ?? [])
    for (const c of e.changes ?? []) {
      for (const s of c.value?.statuses ?? []) {
        const estado = ESTADOS[s.status];
        if (estado) estados.push({ id: s.id, estado, erro: s.errors?.[0] ? [s.errors[0].code ? `(${s.errors[0].code})` : "", s.errors[0].title || s.errors[0].message].filter(Boolean).join(" ").slice(0, 200) : undefined });
      }
      for (const m of c.value?.messages ?? []) {
        const em = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : new Date().toISOString();
        respostas.push({ id: m.id, de: m.from, texto: (m.type === "text" ? m.text?.body ?? "" : `[${m.type === "image" ? "imagem" : m.type === "audio" ? "áudio" : m.type}]`).slice(0, 500), em });
      }
    }
  if (!estados.length && !respostas.length) return 0;
  const { resultado } = await alterarDb(
    (db) => {
      let mudou = 0;
      for (const s of estados) {
        for (const p of db.pessoas) {
          const m = p.mensagens?.find((x) => x.id === s.id);
          if (!m) continue;
          // Não volta de "lida" para "entregue" (os avisos podem chegar fora de ordem). Falha sempre vale.
          if (s.estado === "falhou" || ORDEM.indexOf(s.estado) > ORDEM.indexOf(m.estado) || m.estado === "falhou") {
            m.estado = s.estado;
            if (s.erro) m.erro = s.erro;
            mudou++;
          }
          if (s.estado === "falhou") registrar(p, `WhatsApp automático: a Meta não conseguiu entregar (${s.erro ?? "erro"})`);
        }
      }
      for (const r of respostas) {
        const p = db.pessoas.find((x) => x.whatsapp && mesmoFone(r.de, x.whatsapp));
        if (!p || p.respostas?.some((x) => x.id === r.id)) continue;
        p.respostas = [...(p.respostas ?? []), { id: r.id, em: r.em, texto: r.texto }].slice(-10);
        if (PALAVRAS_PARAR.has(r.texto.trim().toLowerCase())) {
          p.semZap = true;
          registrar(p, "pediu para não receber mais mensagens automáticas (respondeu “parar”)");
        }
        mudou++;
      }
      return mudou;
    },
    (mudou) => mudou > 0,
  );
  return resultado;
}
