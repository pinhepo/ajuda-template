"use client";
// "Compartilhe seu momento": fila de fotos que as pessoas mandaram. Só vai à galeria pública o que for aprovado aqui.
import { useState } from "react";
import CartaoFoto from "@/components/publico/CartaoFoto";
import { urlMomento } from "@/lib/galeria";
import type { Db, Pessoa } from "@/lib/tipos";
import { curta, primeiroNome } from "@/lib/util";

type Acao = "aprovar" | "recusar" | "pendente" | "apagar";

export const fotosPendentes = (db: Db) => db.pessoas.filter((p) => p.momento?.status === "pendente").length;

export default function FotosMomento({ db, receberDb }: { db: Db; receberDb: (db: Db) => void }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [cardDe, setCardDe] = useState<string | null>(null);
  const todas = db.pessoas.filter((p): p is Pessoa & { momento: NonNullable<Pessoa["momento"]> } => !!p.momento);
  const grupo = (s: "pendente" | "aprovado" | "recusado") => todas.filter((p) => p.momento.status === s).sort((a, b) => b.momento.enviadoEm.localeCompare(a.momento.enviadoEm));
  const pendentes = grupo("pendente");
  const aprovadas = grupo("aprovado");
  const recusadas = grupo("recusado");

  async function agir(p: Pessoa, acao: Acao) {
    if (acao === "apagar" && !window.confirm(`Apagar a foto de ${primeiroNome(p.nome)}? Ela some da galeria e do servidor.`)) return;
    setOcupado(p.id);
    setErro("");
    try {
      const r = await fetch("/api/gestao/momento", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pessoaId: p.id, acao }) });
      if (r.status === 401) {
        window.location.reload();
        return;
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para salvar agora.");
      receberDb(j.db);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para salvar agora.");
    } finally {
      setOcupado(null);
    }
  }

  const cartao = (p: (typeof todas)[number], botoes: { acao: Acao; rotulo: string; claro?: boolean; perigo?: boolean }[]) => {
    const m = p.momento;
    const dia = p.diaMarcado ? db.config.dias.find((d) => d.id === p.diaMarcado)?.data : null;
    return (
      <li key={p.id} className="g-foto">
        <a href={urlMomento(m)} target="_blank" rel="noreferrer" className="g-foto-img" aria-label={`Abrir a foto de ${primeiroNome(p.nome)}`}>
          <img src={urlMomento(m)} alt="" loading="lazy" />
        </a>
        <div className="g-foto-info">
          <b>{p.nome}</b>
          <small>
            {dia ? `Doou em ${curta(dia)} · ` : ""}
            aparece como {m.nome === "primeiro" ? `“${primeiroNome(p.nome)}”` : "sem nome"}
          </small>
          {m.frase && <p>“{m.frase}”</p>}
          <span className="g-foto-acoes">
            {m.status === "aprovado" && (
              <button type="button" className="botao botao-mini" onClick={() => setCardDe(p.id)}>
                Card para postar
              </button>
            )}
            {botoes.map((b) => (
              <button key={b.acao} type="button" className={b.perigo ? "g-link perigo" : `botao botao-mini${b.claro ? " botao-claro" : ""}`} disabled={ocupado !== null} onClick={() => agir(p, b.acao)}>
                {ocupado === p.id ? "…" : b.rotulo}
              </button>
            ))}
          </span>
          {m.moderadoPor && m.status !== "pendente" && <small>{m.status === "aprovado" ? "Aprovada" : "Recusada"} por {m.moderadoPor}</small>}
        </div>
      </li>
    );
  };

  return (
    <section className="g-fotos">
      <h2 className="g-titulo">Fotos da galeria</h2>
      <p className="g-mudo">
        Quem já doou pode mandar uma foto em “Minha doação”. Confira antes de aprovar: sem pacientes, funcionários ou crianças identificáveis. O que for aprovado aparece em{" "}
        <a href="/obrigado" target="_blank" rel="noreferrer">
          /obrigado
        </a>
        .
      </p>
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}
      {todas.length === 0 && <p className="g-mudo">Ainda não chegou nenhuma foto.</p>}
      {pendentes.length > 0 && (
        <>
          <h3 className="g-subtitulo">Para conferir · {pendentes.length}</h3>
          <ul className="g-fotos-lista">
            {pendentes.map((p) =>
              cartao(p, [
                { acao: "aprovar", rotulo: "Aprovar" },
                { acao: "recusar", rotulo: "Recusar", claro: true },
              ]),
            )}
          </ul>
        </>
      )}
      {aprovadas.length > 0 && (
        <>
          <h3 className="g-subtitulo">Na galeria · {aprovadas.length}</h3>
          <ul className="g-fotos-lista">
            {aprovadas.map((p) =>
              cartao(p, [
                { acao: "pendente", rotulo: "Tirar da galeria", claro: true },
                { acao: "apagar", rotulo: "Apagar", perigo: true },
              ]),
            )}
          </ul>
        </>
      )}
      {recusadas.length > 0 && (
        <>
          <h3 className="g-subtitulo">Recusadas · {recusadas.length}</h3>
          <ul className="g-fotos-lista">
            {recusadas.map((p) =>
              cartao(p, [
                { acao: "aprovar", rotulo: "Aprovar", claro: true },
                { acao: "apagar", rotulo: "Apagar", perigo: true },
              ]),
            )}
          </ul>
        </>
      )}
      {(() => {
        const p = todas.find((x) => x.id === cardDe);
        return p ? <CartaoFoto src={urlMomento(p.momento)} nome={p.momento.nome === "primeiro" ? primeiroNome(p.nome) : null} frase={p.momento.frase} aoFechar={() => setCardDe(null)} /> : null;
      })()}
    </section>
  );
}
