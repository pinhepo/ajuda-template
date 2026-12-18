import "server-only";
import { lerDbPublico } from "./db";
import { diasPublicos, type DiaPublico } from "./regras";
import type { Orientacao } from "./tipos";
import { PONTO_PADRAO, primeiroDiaAberto } from "./util";

export interface InfoPublica {
  local: string;
  endereco: string;
  horario: string;
  contato: string;
  /** Ponto de encontro das caronas na cidade de saída ("Nome curto: endereço"). */
  ponto: string;
  whatsappOrganizacao: string;
  orientacoes: Orientacao[];
  dias: DiaPublico[];
  primeiroDia: string | null;
  ultimoDia: string | null;
  /** Recado para quem vai de carona (Configurações → Caronas, 12.44). */
  recadoCarona?: string;
}

export async function infoPublica(): Promise<InfoPublica> {
  const db = await lerDbPublico();
  const dias = diasPublicos(db, primeiroDiaAberto());
  const todos = [...db.config.dias].sort((a, b) => a.data.localeCompare(b.data));
  const { local, endereco, horario, contato, orientacoes } = db.config;
  return {
    local,
    endereco,
    horario,
    contato,
    ponto: (db.config.pontoEncontro ?? "").trim() || PONTO_PADRAO,
    whatsappOrganizacao: db.config.whatsappOrganizacao ?? "",
    orientacoes,
    dias,
    primeiroDia: todos[0]?.data ?? null,
    ultimoDia: todos[todos.length - 1]?.data ?? null,
    recadoCarona: (db.config.recadoCarona ?? "").trim() || undefined,
  };
}
