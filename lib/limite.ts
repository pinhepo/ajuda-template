import "server-only";
// Limite simples de tentativas por IP (em memória). Não substitui um limitador compartilhado
// (ex.: Upstash) quando há várias instâncias, mas já freia robôs testando números ou senhas.
const janelas = new Map<string, number[]>();

function ipDe(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "").trim();
}

const LOCAL = /^(::1|127\.|::ffff:127\.|localhost$)/;

/** true = passou do limite. Na própria máquina (desenvolvimento) não limita. */
export function excedeu(req: Request, chave: string, maximo: number, janelaMs: number) {
  const ip = ipDe(req);
  if (!ip || LOCAL.test(ip)) return false;
  const k = `${chave}:${ip}`;
  const agora = Date.now();
  const lista = (janelas.get(k) ?? []).filter((t) => agora - t < janelaMs);
  lista.push(agora);
  janelas.set(k, lista);
  if (janelas.size > 5000) for (const [kk, v] of janelas) if (!v.some((t) => agora - t < janelaMs)) janelas.delete(kk);
  return lista.length > maximo;
}
