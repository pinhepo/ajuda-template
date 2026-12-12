"use client";

import Link from "next/link";
import { baixarIcs, gerarIcs } from "@/lib/agenda";
import { diaExtenso, diaNumero, linkMapa, linkWhats } from "@/lib/format";
import type { MinhaDoacao } from "@/lib/types";
import { SAIDA } from "./passos";
import { CIDADE_DE_SAIDA, DOACAO, NOME_DO_SITE, PACIENTE } from "@/lib/campanha";

export const LEVAR = [
  "Um documento oficial com foto.",
  "Durma bem na noite anterior (pelo menos 6 horas).",
  "Não vá em jejum: coma normalmente, sem comida gordurosa, e beba bastante água.",
  "Sem bebida alcoólica nas 12 horas antes.",
];

/** Texto da carona, do jeito que a pessoa vai. */
export function ComoVai({ p }: { p: MinhaDoacao }) {
  if (p.transporte === "carona") {
    return p.carona?.motorista ? (
      <>
        <p>
          Você vai com <b>{p.carona.motorista.nome}</b>.
        </p>
        <p className="m-pequeno">Saída de {CIDADE_DE_SAIDA} {p.carona.saida}.</p>
      </>
    ) : (
      <>
        <p>
          Você precisa de <b>carona</b>. A organização está procurando um motorista e avisa pelo WhatsApp.
        </p>
        <p className="m-pequeno">As caronas saem de {CIDADE_DE_SAIDA} {SAIDA}.</p>
      </>
    );
  }
  if (p.transporte === "levando") {
    return (
      <>
        <p>
          Você vai de carro e <b>leva gente</b>: {p.vagas} {p.vagas === 1 ? "vaga" : "vagas"}.
        </p>
        <p className="m-pequeno">Saída de {CIDADE_DE_SAIDA} {SAIDA}.</p>
      </>
    );
  }
  return <p>Você vai <b>por conta própria</b>.</p>;
}

export function SalvarNaAgenda({ p, classe = "m-botao m-botao-claro" }: { p: MinhaDoacao; classe?: string }) {
  if (!p.diaMarcado) return null;
  const dia = p.diaMarcado;
  const salvar = () =>
    baixarIcs(
      `doacao-${dia.data}.ics`,
      gerarIcs({
        id: `doacao-${dia.id}`,
        data: dia.data,
        titulo: `Doar ${DOACAO} para ${PACIENTE}`,
        local: [p.local, p.endereco].filter(Boolean).join(", "),
        descricao: [
          `${NOME_DO_SITE}.`,
          p.recepcao,
          p.transporte === "conta" ? "" : `Saída de ${CIDADE_DE_SAIDA} ${SAIDA}.`,
          `Leve: ${LEVAR[0]}`,
        ]
          .filter(Boolean)
          .join(" "),
      }),
    );
  return (
    <button type="button" className={classe} onClick={salvar}>
      Salvar na agenda
    </button>
  );
}

export function Local({ p }: { p: Pick<MinhaDoacao, "local" | "endereco"> }) {
  const mapa = linkMapa(p.endereco);
  return (
    <div className="m-bloco">
      <span className="m-rotulo">Onde</span>
      <p>
        <b>{p.local}</b>
      </p>
      {p.endereco && <p className="m-pequeno">{p.endereco}</p>}
      {mapa && (
        <a className="m-link" href={mapa} target="_blank" rel="noopener noreferrer">
          Abrir no mapa ↗
        </a>
      )}
    </div>
  );
}

/** Tela de confirmação depois do cadastro. */
export default function Pronto({ p, tipo, junto }: { p: MinhaDoacao; tipo: "doar" | "carona"; junto?: boolean }) {
  if (tipo === "carona") {
    return (
      <section className="m-passo m-pronto">
        <p className="m-selo">Pronto!</p>
        <h1 className="m-titulo">Obrigado por levar gente</h1>
        {junto && <p className="m-ajuda">Esse WhatsApp já tinha cadastro: juntei os dias e as vagas ao que já estava lá.</p>}
        <div className="m-bloco">
          <span className="m-rotulo">Seu carro</span>
          <p>
            <b>{p.vagas}</b> {p.vagas === 1 ? "vaga" : "vagas"} · saída de {CIDADE_DE_SAIDA} {SAIDA}
          </p>
        </div>
        <div className="m-bloco">
          <span className="m-rotulo">Dias em que você leva</span>
          <p>{p.carros.length > 0 ? p.carros.map((c) => diaNumero(c.dia.data)).join(" · ") : "—"}</p>
        </div>
        <p className="m-ajuda">A organização combina quem vai com você e avisa pelo WhatsApp. Em “Minha doação” você vê quem vai em cada dia.</p>
        <Link className="m-botao" href="/minha">
          Ver minha doação
        </Link>
      </section>
    );
  }

  return (
    <section className="m-passo m-pronto">
      <p className="m-selo">Pronto!</p>
      {p.diaMarcado ? (
        <>
          <p className="m-rotulo">Seu dia marcado</p>
          <h1 className="m-dia-grande">{diaExtenso(p.diaMarcado.data)}</h1>
        </>
      ) : (
        <>
          <h1 className="m-titulo">Você está na lista</h1>
          <p className="m-ajuda">Ainda sem dia. Quando souber, escolha em “Minha doação”.</p>
        </>
      )}
      <Local p={p} />
      <div className="m-bloco">
        <span className="m-rotulo">Como você vai</span>
        <ComoVai p={p} />
      </div>
      <div className="m-bloco">
        <span className="m-rotulo">O que levar</span>
        <ul className="m-lista">
          {LEVAR.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {p.recepcao && <p className="m-pequeno">Na recepção: {p.recepcao}</p>}
      </div>
      <p className="m-ajuda">Na véspera, alguém da organização confirma com você pelo WhatsApp.</p>
      <div className="m-acoes">
        <SalvarNaAgenda p={p} />
        <Link className="m-botao" href="/minha">
          Ver minha doação
        </Link>
      </div>
    </section>
  );
}

export { linkWhats };
