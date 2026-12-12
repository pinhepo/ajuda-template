"use client";

import Link from "next/link";
import { useId } from "react";
import { diaNumero, diaSemana, formatarWhats, soDigitos } from "@/lib/format";
import type { InfoPublica } from "@/lib/types";
import { CIDADE_DE_SAIDA, SAIDA_PADRAO } from "@/lib/campanha";

export const SAIDA = SAIDA_PADRAO;

/** Moldura de um passo: voltar, barra de progresso e título. */
export function Moldura({
  passo,
  total,
  aoVoltar,
  titulo,
  ajuda,
  avisoSaida,
  children,
}: {
  passo: number;
  total: number;
  aoVoltar?: () => void;
  titulo: string;
  ajuda?: string;
  /** mostra o aviso fixo das caronas da cidade de saída */
  avisoSaida?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="m-passo">
      <div className="m-progresso">
        {aoVoltar ? (
          <button type="button" className="m-voltar" onClick={aoVoltar} aria-label="Voltar">
            <span aria-hidden="true">←</span>
          </button>
        ) : (
          <Link className="m-voltar" href="/" aria-label="Voltar para o início">
            <span aria-hidden="true">←</span>
          </Link>
        )}
        <div className="m-barra" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={passo} aria-label={`Passo ${passo} de ${total}`}>
          <i style={{ width: `${(passo / total) * 100}%` }} />
        </div>
        <span className="m-passo-n">
          {passo}/{total}
        </span>
      </div>
      <h1 className="m-titulo">{titulo}</h1>
      {ajuda && <p className="m-ajuda">{ajuda}</p>}
      {avisoSaida && (
        <p className="m-aviso-saida">
          <b>As caronas saem de {CIDADE_DE_SAIDA} {SAIDA}.</b>
        </p>
      )}
      {children}
    </section>
  );
}

/** Opção grande de toque (uma por linha). */
export function Opcao({
  rotulo,
  detalhe,
  marcada,
  aoEscolher,
}: {
  rotulo: string;
  detalhe?: string;
  marcada?: boolean;
  aoEscolher: () => void;
}) {
  return (
    <button type="button" className={`m-opcao${marcada ? " on" : ""}`} aria-pressed={marcada} onClick={aoEscolher}>
      <span>
        <b>{rotulo}</b>
        {detalhe && <small>{detalhe}</small>}
      </span>
      <i aria-hidden="true">→</i>
    </button>
  );
}

export function CampoWhats({ valor, aoMudar, rotulo = "Seu WhatsApp" }: { valor: string; aoMudar: (v: string) => void; rotulo?: string }) {
  const id = useId();
  return (
    <label className="m-campo" htmlFor={id}>
      <span>{rotulo}</span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="(53) 99999-9999"
        value={valor}
        maxLength={15}
        onChange={(e) => aoMudar(formatarWhats(e.target.value))}
      />
    </label>
  );
}

export function CampoTexto({
  rotulo,
  valor,
  aoMudar,
  autoComplete,
  placeholder,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  autoComplete?: string;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <label className="m-campo" htmlFor={id}>
      <span>{rotulo}</span>
      <input id={id} type="text" autoComplete={autoComplete} placeholder={placeholder} value={valor} maxLength={80} onChange={(e) => aoMudar(e.target.value)} />
    </label>
  );
}

/** Campo escondido que robô preenche e gente não (o servidor finge sucesso). */
export function Isca({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  return (
    <div className="m-isca" aria-hidden="true">
      <label>
        Não preencha este campo
        <input type="text" name="site" tabIndex={-1} autoComplete="off" value={valor} onChange={(e) => aoMudar(e.target.value)} />
      </label>
    </div>
  );
}

/** Quantidade de vagas: − 3 +. */
export function Vagas({ valor, aoMudar }: { valor: number; aoMudar: (v: number) => void }) {
  return (
    <div className="m-vagas" role="group" aria-label="Vagas no carro">
      <button type="button" onClick={() => aoMudar(Math.max(1, valor - 1))} aria-label="Menos uma vaga" disabled={valor <= 1}>
        −
      </button>
      <output aria-live="polite">
        <b>{valor}</b>
        <small>{valor === 1 ? "vaga" : "vagas"}</small>
      </output>
      <button type="button" onClick={() => aoMudar(Math.min(8, valor + 1))} aria-label="Mais uma vaga" disabled={valor >= 8}>
        +
      </button>
    </div>
  );
}

type DiaChip = InfoPublica["dias"][number];

/** Grade de dias: quantas vagas faltam em cada um. Quem chama já tira os dias lotados e os que passaram. */
export function GradeDias({
  dias,
  escolhidos,
  alternar,
  legenda = "doadores",
}: {
  dias: DiaChip[];
  escolhidos: string[];
  alternar: (id: string) => void;
  /** "doadores": mostra quantos faltam; "marcados": quantos doadores já estão marcados */
  legenda?: "doadores" | "marcados";
}) {
  return (
    <ul className="m-grade-dias">
      {dias.map((d) => {
        const faltam = d.meta > 0 ? Math.max(0, d.meta - d.marcados) : 0;
        const on = escolhidos.includes(d.id);
        return (
          <li key={d.id}>
            <button type="button" className={`m-dia${on ? " on" : ""}`} aria-pressed={on} onClick={() => alternar(d.id)}>
              <small>{diaSemana(d.data).slice(0, 3)}</small>
              <b>{diaNumero(d.data)}</b>
              <em>
                {legenda === "marcados"
                  ? d.marcados === 0
                    ? "sem doadores"
                    : `${d.marcados} ${d.marcados === 1 ? "doador" : "doadores"}`
                  : faltam > 0
                    ? `faltam ${faltam}`
                    : "tem vaga"}
              </em>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export const validaWhats = (v: string) => soDigitos(v).length >= 10;
