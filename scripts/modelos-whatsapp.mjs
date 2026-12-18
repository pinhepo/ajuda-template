// Cria (ou confere) na Meta os modelos de mensagem que o site usa no WhatsApp oficial.
//
//   Conferir o que já existe:   node --experimental-strip-types scripts/modelos-whatsapp.mjs
//   Criar os que faltam:        node --experimental-strip-types scripts/modelos-whatsapp.mjs --criar
//
// Variáveis de ambiente (as mesmas da Vercel; nunca imprima os valores):
//   WHATSAPP_TOKEN    token do usuário do sistema (permissões whatsapp_business_management e whatsapp_business_messaging)
//   WHATSAPP_WABA_ID  id da conta do WhatsApp Business (WABA)
// Opcionais: WHATSAPP_API_VERSION (padrão v23.0), WHATSAPP_API_BASE (para testes locais).
import { campanha as c } from "../campanha.config.ts";
import { modelosZap } from "../lib/zapModelos.ts";

// Os mesmos textos que o site monta a partir do campanha.config.ts (lib/campanha.ts).
const oPaciente = `${c.paciente.artigo === "o" ? "o" : "a"} ${c.paciente.nome.trim()}`;
const TEXTOS = { campanha: c.nomeDoSite.trim() || `Ajude ${oPaciente}`, doacao: c.doacao.trim() || "sangue", oPaciente };

const token = (process.env.WHATSAPP_TOKEN ?? "").trim();
const waba = (process.env.WHATSAPP_WABA_ID ?? "").trim();
const base = `${(process.env.WHATSAPP_API_BASE ?? "https://graph.facebook.com").trim()}/${(process.env.WHATSAPP_API_VERSION ?? "v23.0").trim()}`;
const criar = process.argv.includes("--criar");

if (!token || !waba) {
  console.error("Faltam WHATSAPP_TOKEN e/ou WHATSAPP_WABA_ID no ambiente.");
  process.exit(1);
}

const chamar = async (caminho, opcoes = {}) => {
  const r = await fetch(`${base}/${caminho}`, { ...opcoes, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.error_user_msg || j?.error?.message || `HTTP ${r.status}`);
  return j;
};

const existentes = new Map();
let proximo = `${waba}/message_templates?fields=name,status,category,language&limit=100`;
while (proximo) {
  const j = await chamar(proximo);
  for (const t of j.data ?? []) existentes.set(`${t.name}/${t.language}`, t);
  proximo = j.paging?.next ? j.paging.next.replace(`${base}/`, "") : "";
}

for (const m of modelosZap(TEXTOS)) {
  const ja = existentes.get(`${m.nome}/${m.idioma}`);
  if (ja) {
    console.log(`${m.nome}: já existe (${ja.status}, ${ja.category})`);
    continue;
  }
  if (!criar) {
    console.log(`${m.nome}: falta criar (rode com --criar)`);
    continue;
  }
  try {
    const r = await chamar(`${waba}/message_templates`, {
      method: "POST",
      body: JSON.stringify({
        name: m.nome,
        language: m.idioma,
        category: m.categoria,
        components: [{ type: "BODY", text: m.corpo, example: { body_text: [m.exemplos] } }],
      }),
    });
    console.log(`${m.nome}: criado (${r.status ?? "em análise"})`);
  } catch (e) {
    console.log(`${m.nome}: ERRO ao criar (${e instanceof Error ? e.message : e})`);
  }
}
