import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { campanha } from "@/campanha.config";

/**
 * Quem entra na gestão: a lista "organizadores" de campanha.config.ts.
 * As senhas ficam em variáveis de ambiente (nunca no código), por pessoa ou compartilhadas:
 *  - GESTAO_SENHA_<ID EM MAIÚSCULAS>  (ex.: GESTAO_SENHA_JOAO) vale só para essa pessoa;
 *  - GESTAO_SENHA vale para todos os organizadores que não têm senha própria.
 * Senha com menos de 10 caracteres é ignorada.
 */
const USUARIOS = campanha.organizadores.map((o) => ({
  id: o.id.trim().toLowerCase(),
  nome: o.nome,
  env: `GESTAO_SENHA_${o.id.trim().toUpperCase().replace(/[^A-Z0-9]/g, "_")}`,
}));

export type Usuario = { id: string; nome: string };

const COOKIE = "lht_gestao";
const DURACAO_S = 60 * 60 * 24 * 30;

const senhaDe = (u: (typeof USUARIOS)[number]) => {
  const propria = (process.env[u.env] ?? "").trim();
  const s = propria.length >= 10 ? propria : (process.env.GESTAO_SENHA ?? "").trim();
  return s.length >= 10 ? s : "";
};

/** Senha de qualquer organizador configurado (serve de base para o segredo das sessões, se faltar um). */
export const algumaSenhaDaGestao = () => USUARIOS.map(senhaDe).find(Boolean) ?? "";

export const gestaoConfigurada = () => USUARIOS.some((u) => senhaDe(u));

const assinar = (id: string, senha: string, expira: number) =>
  createHmac("sha256", `lht:${senha}`).update(`gestao:${id}:${expira}`).digest("base64url");

const iguais = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Compara os hashes para não vazar o tamanho da senha.
const resumo = (s: string) => createHmac("sha256", "lht:cmp").update(s).digest("hex");

/** Limpa o que costuma vir junto quando a senha é copiada de uma mensagem: espaços, quebras de linha e traços tipográficos. */
const limparSenha = (t: string) =>
  t
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .trim();

export function conferirLogin(usuario: string, senhaDigitada: string): Usuario | null {
  const senha = limparSenha(senhaDigitada);
  const id = usuario.trim().toLowerCase();
  let achado: Usuario | null = null;
  // percorre todas as contas sempre, para o tempo de resposta não revelar qual usuário existe
  for (const u of USUARIOS) {
    const certa = senhaDe(u);
    const ok = iguais(resumo(senha), resumo(certa || "\u0000sem-senha")) && Boolean(certa) && u.id === id;
    if (ok) achado = { id: u.id, nome: u.nome };
  }
  return achado;
}

export async function abrirSessao(usuario: Usuario) {
  const u = USUARIOS.find((x) => x.id === usuario.id)!;
  const expira = Math.floor(Date.now() / 1000) + DURACAO_S;
  (await cookies()).set(COOKIE, `${u.id}.${expira}.${assinar(u.id, senhaDe(u), expira)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_S,
  });
}

export async function fecharSessao() {
  (await cookies()).delete(COOKIE);
}

/** Quem está logado, ou null. Trocar a senha de uma conta derruba as sessões dela. */
export async function usuarioDaSessao(): Promise<Usuario | null> {
  const valor = (await cookies()).get(COOKIE)?.value ?? "";
  const [id, exp, assinatura] = valor.split(".");
  const u = USUARIOS.find((x) => x.id === id);
  const expira = Number(exp);
  if (!u || !assinatura || !Number.isFinite(expira) || expira < Date.now() / 1000) return null;
  const senha = senhaDe(u);
  if (!senha || !iguais(assinatura, assinar(u.id, senha, expira))) return null;
  return { id: u.id, nome: u.nome };
}
