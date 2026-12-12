import { createHash, randomBytes } from "node:crypto";

/**
 * Link pessoal de cada inscrição: um segredo aleatório de 144 bits na URL.
 * Só o hash fica guardado, então nem o banco nem as cópias de segurança permitem se passar por alguém.
 */
export const hashDoToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function novoAcesso(): { token: string; hash: string } {
  const token = randomBytes(18).toString("base64url");
  return { token, hash: hashDoToken(token) };
}

/** Evita processar lixo: um token válido tem exatamente 24 caracteres base64url. */
export const tokenPlausivel = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{24}$/.test(t);
