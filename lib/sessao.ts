import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { algumaSenhaDaGestao } from "./auth";

/**
 * Sessão de "Minha doação": um cookie assinado (HMAC) que guarda só o id do cadastro e a validade.
 * O segredo vem de SESSAO_SEGREDO (opcional, mínimo de 32 caracteres) ou da senha da gestão. Sem nenhum dos dois a entrada fica desligada: nunca há segredo padrão.
 * Trocar o segredo derruba todas as sessões.
 */
const COOKIE = "lht_minha";
const DURACAO_S = 60 * 60 * 24 * 60;

/**
 * Se SESSAO_SEGREDO (≥ 32 caracteres) não existir, o segredo é derivado da senha da gestão: quem sabe essa senha
 * já tem acesso total aos dados, então isso não abre nenhuma porta nova e poupa um passo de configuração.
 */
const segredo = () => {
  const s = (process.env.SESSAO_SEGREDO ?? "").trim();
  if (s.length >= 32) return s;
  const base = algumaSenhaDaGestao();
  return base ? createHmac("sha256", "lht-sessao-v1").update(base).digest("hex") : "";
};

export const sessaoDisponivel = () => Boolean(segredo());

const assinar = (id: string, expira: number, chave: string) =>
  createHmac("sha256", chave).update(`minha:${id}:${expira}`).digest("base64url");

const iguais = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Código de 4 dígitos (futuro): guarda só o hash, preso ao cadastro. Hoje nenhum cadastro tem código. */
export const hashDoCodigo = (id: string, codigo: string) => createHmac("sha256", segredo() || "sem-segredo").update(`pin:${id}:${codigo}`).digest("hex");

export async function abrirSessaoMinha(id: string) {
  const chave = segredo();
  if (!chave) return;
  const expira = Math.floor(Date.now() / 1000) + DURACAO_S;
  (await cookies()).set(COOKIE, `${id}.${expira}.${assinar(id, expira, chave)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_S,
  });
}

export async function fecharSessaoMinha() {
  (await cookies()).delete(COOKIE);
}

/** Id do cadastro de quem está com a sessão aberta, ou null. */
export async function pessoaDaSessao(): Promise<string | null> {
  const chave = segredo();
  if (!chave) return null;
  const [id, exp, assinatura] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  const expira = Number(exp);
  if (!id || !assinatura || !Number.isFinite(expira) || expira < Date.now() / 1000) return null;
  return iguais(assinatura, assinar(id, expira, chave)) ? id : null;
}
