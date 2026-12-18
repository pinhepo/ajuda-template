"use client";

// WhatsApp oficial na gestão: o que o painel mostra e pede quando as chaves da Meta estão na Vercel.
// Contexto (conectado? como atualizar o banco), botão "enviar pela API", respostas recebidas e a aba de Configurações.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Db, MensagemZap, Pessoa } from "@/lib/tipos";
import { linkWhats, mascaraFone, primeiroNome } from "@/lib/util";
import type { Agir } from "./comum";
import { confirmar } from "./confirmar";

export const ZapContexto = createContext<{ conectado: boolean; receberDb: (d: Db) => void }>({ conectado: false, receberDb: () => {} });
export const useZap = () => useContext(ZapContexto);

async function pedir(corpo: Record<string, unknown>) {
  const r = await fetch("/api/gestao/zap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  const j = (await r.json().catch(() => ({}))) as { erro?: string; enviados?: number; falhas?: number; primeiroErro?: string | null; db?: Db; ok?: boolean };
  return { ok: r.ok, ...j };
}

/** Botão "Enviar pelo WhatsApp oficial". Some quando as chaves não estão ligadas. */
export function EnvioAutomatico({ corpo, quantos, rotulo, aviso }: { corpo: Record<string, unknown>; quantos: number; rotulo: string; aviso: string }) {
  const { conectado, receberDb } = useZap();
  const [enviando, setEnviando] = useState(false);
  const [saida, setSaida] = useState("");
  if (!conectado || quantos <= 0) return null;

  async function enviar() {
    const sim = await confirmar({
      titulo: `Enviar ${quantos} ${quantos === 1 ? "mensagem" : "mensagens"} pelo WhatsApp oficial?`,
      texto: aviso,
      botao: "Enviar agora",
    });
    if (!sim) return;
    setEnviando(true);
    setSaida("");
    try {
      const r = await pedir(corpo);
      if (!r.ok) setSaida(r.erro || "Não deu para enviar agora.");
      else {
        if (r.db) receberDb(r.db);
        const f = r.falhas ?? 0;
        setSaida(`${r.enviados ?? 0} enviada${r.enviados === 1 ? "" : "s"}${f ? `, ${f} com falha${r.primeiroErro ? `: ${r.primeiroErro}` : ""}. Quem falhou continua na fila manual.` : "."}`);
      }
    } catch {
      setSaida("Sem conexão. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="g-zap-envio">
      <button type="button" className="botao botao-mini" disabled={enviando} onClick={enviar}>
        {enviando ? "Enviando…" : rotulo}
      </button>
      {saida && <span role="status">{saida}</span>}
    </div>
  );
}

// ---------- respostas ----------

const fuso = "America/Sao_Paulo";
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const comRespostaNova = (db: Db): Pessoa[] => db.pessoas.filter((p) => p.respostas?.some((r) => !r.lida));

/** Faixa "N pessoas responderam" + janela com o que cada uma escreveu. */
export function RespostasZap({ db, agir }: { db: Db; agir: Agir }) {
  const [aberta, setAberta] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (aberta) ref.current?.showModal();
  }, [aberta]);
  const gente = comRespostaNova(db);
  if (gente.length === 0 && !aberta) return null;
  return (
    <>
      {gente.length > 0 && (
        <div className="g-novos-cad" role="status">
          <span>
            <b>{gente.length}</b> {gente.length === 1 ? "pessoa respondeu" : "pessoas responderam"} no WhatsApp da campanha
          </span>
          <button type="button" className="botao botao-mini" onClick={() => setAberta(true)}>
            Ver respostas
          </button>
        </div>
      )}
      {aberta && (
        <dialog ref={ref} className="g-dialogo g-mensagem" onClose={() => setAberta(false)}>
          <form className="g-resp" onSubmit={(e) => e.preventDefault()}>
            <header>
              <h2>Respostas no WhatsApp</h2>
              <button type="button" className="g-link" onClick={() => ref.current?.close()}>
                Fechar ×
              </button>
            </header>
            {gente.length === 0 && <p>Nenhuma resposta nova.</p>}
            <ul className="g-resp-lista">
              {gente.map((p) => (
                <li key={p.id}>
                  <div>
                    <strong>{p.nome}</strong> <small>{mascaraFone(p.whatsapp)}</small>
                    {p.semZap && <em> · pediu para parar</em>}
                  </div>
                  {p.respostas
                    ?.filter((r) => !r.lida)
                    .map((r) => (
                      <p key={r.id} className="g-resp-texto">
                        “{r.texto}” <small>{hora(r.em)}</small>
                      </p>
                    ))}
                  <a className="botao botao-mini botao-claro" href={linkWhats(p.whatsapp, `Oi, ${primeiroNome(p.nome)}! `)} target="_blank" rel="noopener noreferrer">
                    Responder no WhatsApp ↗
                  </a>
                </li>
              ))}
            </ul>
            {gente.length > 0 && (
              <footer>
                <button type="button" className="botao botao-mini" onClick={() => void agir({ tipo: "zap.lida", ids: gente.map((p) => p.id) })}>
                  Marcar tudo como lido
                </button>
              </footer>
            )}
          </form>
        </dialog>
      )}
    </>
  );
}

// ---------- Configurações → WhatsApp automático ----------

const ESTADOS: MensagemZap["estado"][] = ["enviada", "entregue", "lida", "falhou"];

export function ConfigZap({ db, agir, ocupado }: { db: Db; agir: Agir; ocupado: boolean }) {
  const { conectado } = useZap();
  const z = db.config.zap ?? { cadastro: false, lembrete: false };
  const [numero, setNumero] = useState("");
  const [teste, setTeste] = useState("");
  const [testando, setTestando] = useState(false);
  const contagem = Object.fromEntries(ESTADOS.map((e) => [e, 0])) as Record<MensagemZap["estado"], number>;
  for (const p of db.pessoas) for (const m of p.mensagens ?? []) contagem[m.estado]++;
  const total = ESTADOS.reduce((s, e) => s + contagem[e], 0);
  const semZap = db.pessoas.filter((p) => p.semZap).length;

  async function testar() {
    setTestando(true);
    setTeste("");
    try {
      const r = await pedir({ tipo: "teste", numero });
      setTeste(r.ok ? "Enviada. Confira no WhatsApp desse número." : r.erro || "Não deu para enviar.");
    } catch {
      setTeste("Sem conexão. Tente de novo.");
    } finally {
      setTestando(false);
    }
  }

  return (
    <section className="g-config g-config-uma g-zap">
      <h3>WhatsApp automático (API oficial)</h3>
      <p className={conectado ? "g-ok" : "g-mudo"}>
        {conectado ? "Conectado à Meta." : "Ainda não conectado: faltam as chaves da Meta na Vercel (passo a passo em docs/WHATSAPP-OFICIAL.md). Enquanto isso, a fila manual de confirmação continua funcionando."}
      </p>
      <label className="g-marca-simples">
        <input type="checkbox" disabled={!conectado || ocupado} checked={z.cadastro} onChange={(e) => void agir({ tipo: "zap.config", cadastro: e.target.checked, lembrete: z.lembrete })} />
        Confirmar o cadastro sozinho, assim que a pessoa se cadastra
      </label>
      <label className="g-marca-simples">
        <input type="checkbox" disabled={!conectado || ocupado} checked={z.lembrete} onChange={(e) => void agir({ tipo: "zap.config", cadastro: z.cadastro, lembrete: e.target.checked })} />
        Mandar o lembrete na véspera da doação (todo dia, às 17h)
      </label>
      <p className="g-mudo">Quem falhar continua na fila manual de “Confirmar cadastros novos”. Quem responder “parar” deixa de receber mensagens automáticas.</p>

      <h4>Mensagem de teste</h4>
      <div className="g-zap-teste">
        <input type="tel" inputMode="tel" placeholder="Seu WhatsApp com DDD" value={numero} onChange={(e) => setNumero(e.target.value)} disabled={!conectado} />
        <button type="button" className="botao botao-mini" disabled={!conectado || testando || numero.replace(/\D/g, "").length < 10} onClick={testar}>
          {testando ? "Enviando…" : "Enviar teste"}
        </button>
      </div>
      {teste && <p role="status">{teste}</p>}

      <h4>Resumo</h4>
      <p className="g-mudo">
        {total === 0
          ? "Nenhuma mensagem automática enviada ainda."
          : `${total} mensagens: ${contagem.enviada} enviadas, ${contagem.entregue} entregues, ${contagem.lida} lidas, ${contagem.falhou} com falha.`}
        {semZap > 0 && ` ${semZap} ${semZap === 1 ? "pessoa pediu" : "pessoas pediram"} para parar.`}
      </p>
    </section>
  );
}
