// Cookies assinados (HMAC) para a gestão e para "Minha doação".
import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { campanha } from "@/campanha.config";

// Segredo que assina os cookies. Melhor definir SESSAO_SEGREDO (32+ caracteres) na Vercel; se faltar, o site deriva um da
// senha da gestão (trocar a senha da gestão derruba todas as sessões). Sem nenhum dos dois, em produção ninguém entra.
function segredo() {
  const s = process.env.SESSAO_SEGREDO;
  if (s && s.length >= 32) return s;
  const senha = usuariosGestao()[0]?.s;
  if (senha) return createHmac("sha256", "ajuda:segredo").update(senha).digest("hex");
  if (process.env.NODE_ENV === "production") throw new Error("Configure GESTAO_SENHA (10+ caracteres) na Vercel.");
  return "dev-local-segredo-nao-usar-em-producao";
}
export const COOKIE_GESTAO = "ajuda_gestao";
export const COOKIE_PESSOA = "ajuda_pessoa";

function assinar(valor: string) {
  const sig = createHmac("sha256", segredo()).update(valor).digest("base64url");
  return `${Buffer.from(valor).toString("base64url")}.${sig}`;
}
function verificar(token: string | undefined): string | null {
  if (!token) return null;
  const [corpo, sig] = token.split(".");
  if (!corpo || !sig) return null;
  const valor = Buffer.from(corpo, "base64url").toString();
  const esperado = createHmac("sha256", segredo()).update(valor).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return valor;
}

const opcoes = (dias: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * dias,
});

// ---------- Gestão ----------
/**
 * Contas da gestão = a lista "organizadores" de campanha.config.ts. As senhas ficam em variáveis de ambiente
 * (nunca no código): GESTAO_SENHA_<ID EM MAIÚSCULAS> vale só para aquela pessoa (ex.: GESTAO_SENHA_JOAO), e
 * GESTAO_SENHA vale para quem não tem senha própria. Senha com menos de 10 caracteres é ignorada.
 * Também aceita GESTAO_USUARIOS="usuario:senha,outro:senha" (útil em testes locais).
 */
const CONTAS = campanha.organizadores.map((o) => ({
  id: o.id.trim().toLowerCase(),
  nome: o.nome,
  env: `GESTAO_SENHA_${o.id.trim().toUpperCase().replace(/[^A-Z0-9]/g, "_")}`,
}));

/** Senha colada do WhatsApp costuma vir com espaço ou quebra de linha nas pontas. */
const limparSenha = (s: string) => s.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();

function usuariosGestao(): { id: string; u: string; s: string }[] {
  const lista: { id: string; u: string; s: string }[] = [];
  for (const c of CONTAS) {
    const propria = limparSenha(process.env[c.env] ?? "");
    const s = propria.length >= 10 ? propria : limparSenha(process.env.GESTAO_SENHA ?? "");
    if (s.length >= 10) lista.push({ id: c.id, u: c.nome, s });
  }
  for (const item of (process.env.GESTAO_USUARIOS || "").split(",").map((x) => x.trim())) {
    const i = item.indexOf(":");
    if (i <= 0) continue;
    const id = item.slice(0, i).toLowerCase();
    if (!lista.some((x) => x.id === id)) lista.push({ id, u: item.slice(0, i), s: item.slice(i + 1) });
  }
  return lista;
}

// Compara resumos, para o tempo de resposta não revelar o tamanho da senha nem qual usuário existe.
const resumo = (s: string) => createHmac("sha256", "ajuda:cmp").update(s).digest();
/** Marca da senha dentro do cookie: trocar a senha de alguém derruba as sessões dessa pessoa. */
const marcaDaSenha = (s: string) => createHmac("sha256", segredo()).update(`senha:${s}`).digest("base64url").slice(0, 16);

export function conferirSenha(usuario: string, senha: string) {
  const id = usuario.trim().toLowerCase();
  const digitada = resumo(limparSenha(senha));
  let achado: string | null = null;
  for (const x of usuariosGestao()) {
    const ok = timingSafeEqual(resumo(x.s), digitada) && (x.id === id || x.u.toLowerCase() === id);
    if (ok) achado = x.u;
  }
  return achado;
}
export async function entrarGestao(usuario: string) {
  const conta = usuariosGestao().find((x) => x.u === usuario);
  if (!conta) return;
  (await cookies()).set(COOKIE_GESTAO, assinar(`${usuario}|${Date.now()}|${marcaDaSenha(conta.s)}`), opcoes(14));
}
export async function sairGestao() {
  (await cookies()).delete(COOKIE_GESTAO);
}
export async function usuarioGestao(): Promise<string | null> {
  const v = verificar((await cookies()).get(COOKIE_GESTAO)?.value);
  if (!v) return null;
  const [usuario, quando, marca] = v.split("|");
  // Sessão vale 14 dias, só enquanto a conta existir e a senha for a mesma de quando a pessoa entrou.
  if (!quando || !marca || Date.now() - Number(quando) > 14 * 864e5) return null;
  const conta = usuariosGestao().find((x) => x.u === usuario);
  return conta && marcaDaSenha(conta.s) === marca ? usuario : null;
}

// ---------- Link pessoal (gerado pela gestão) ----------
/** Token do link pessoal: assinado, com a versão do link (gerar outro invalida este). */
export const tokenLink = (whatsapp: string, versao: number) => assinar(`link|${whatsapp}|${versao}`);
export function lerTokenLink(token: string): { whatsapp: string; versao: number } | null {
  const v = verificar(token);
  if (!v) return null;
  const [tipo, whatsapp, versao] = v.split("|");
  if (tipo !== "link" || !whatsapp || !versao) return null;
  return { whatsapp, versao: Number(versao) };
}

// ---------- Minha doação (entra com código ou link; o cookie guarda o WhatsApp) ----------
export async function entrarPessoa(whatsapp: string) {
  (await cookies()).set(COOKIE_PESSOA, assinar(`${whatsapp}|${Date.now()}`), opcoes(60));
}
export async function sairPessoa() {
  (await cookies()).delete(COOKIE_PESSOA);
}
export async function whatsappDaSessao(): Promise<string | null> {
  const v = verificar((await cookies()).get(COOKIE_PESSOA)?.value);
  if (!v) return null;
  // a validade vai dentro do valor assinado: um cookie copiado não vale para sempre
  const [whatsapp, quando] = v.split("|");
  if (!whatsapp || !quando || Date.now() - Number(quando) > 60 * 864e5) return null;
  return whatsapp;
}
