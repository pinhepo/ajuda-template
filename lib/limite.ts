/**
 * Limite de tentativas por origem, na memória da instância. Não é à prova de tudo (cada instância conta sozinha),
 * mas segura quem tenta adivinhar números em sequência.
 */
const ocorrencias = new Map<string, number[]>();

export function dentroDoLimite(chave: string, max: number, janelaMs: number): boolean {
  const agora = Date.now();
  const recentes = (ocorrencias.get(chave) ?? []).filter((t) => agora - t < janelaMs);
  if (recentes.length >= max) {
    ocorrencias.set(chave, recentes);
    return false;
  }
  recentes.push(agora);
  ocorrencias.set(chave, recentes);
  if (ocorrencias.size > 5000) ocorrencias.clear();
  return true;
}

export const origemDe = (req: Request) =>
  (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "desconhecida";
