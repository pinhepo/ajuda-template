"use client";

import { useRef } from "react";
import FaleComOrganizacao from "@/components/FaleComOrganizacao";
import { diaNumero, linkMapa } from "@/lib/format";
import type { InfoPublica } from "@/lib/types";
import { SAIDA } from "./passos";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL } from "@/lib/campanha";

/** Balãozinho fixo embaixo da tela que abre uma folha de baixo para cima com o que a pessoa precisa saber. */
export default function FolhaSaber({ info }: { info: InfoPublica }) {
  const folha = useRef<HTMLDialogElement>(null);
  const mapa = linkMapa(info.endereco);

  return (
    <>
      <button type="button" className="m-balao" onClick={() => folha.current?.showModal()} aria-haspopup="dialog">
        <span aria-hidden="true">?</span> O que preciso saber para doar
      </button>

      <dialog
        ref={folha}
        className="m-folha"
        aria-label="O que preciso saber para doar"
        onClick={(e) => {
          if (e.target === folha.current) folha.current?.close();
        }}
      >
        <div className="m-folha-miolo">
          <header>
            <h2>O que preciso saber para doar</h2>
            <button type="button" className="m-fechar" onClick={() => folha.current?.close()} aria-label="Fechar">
              ×
            </button>
          </header>

          <div className="m-bloco">
            <span className="m-rotulo">Quando</span>
            {info.inicio && (
              <p>
                <b>
                  {diaNumero(info.inicio)} a {diaNumero(info.fim)}
                </b>
              </p>
            )}
            {info.horario && <p className="m-pequeno">{info.horario}</p>}
          </div>

          <div className="m-bloco">
            <span className="m-rotulo">Onde</span>
            <p>
              <b>{info.local}</b>
            </p>
            {info.endereco && <p className="m-pequeno">{info.endereco}</p>}
            {mapa && (
              <a className="m-link" href={mapa} target="_blank" rel="noopener noreferrer">
                Abrir no mapa ↗
              </a>
            )}
            {info.contato && <p className="m-pequeno">{info.contato}</p>}
          </div>

          {CARONAS_ATIVAS && (
            <div className="m-bloco">
              <span className="m-rotulo">Carona</span>
              <p>
                As caronas saem de <b>{CIDADE_DE_SAIDA} {SAIDA}</b>. Quem precisa escolhe {CIDADE_DE_SAIDA} no cadastro; quem tem vaga no carro usa “Quero dar carona”. Quem é de {CIDADE_DO_LOCAL || "perto do local"} ou de outra cidade vai por conta.
              </p>
            </div>
          )}

          {info.blocos.map((b) => (
            <div className="m-bloco" key={b.titulo}>
              <span className="m-rotulo">{b.titulo}</span>
              <p>{b.texto}</p>
            </div>
          ))}
          <p className="m-pequeno">As regras finais são as da triagem do hemocentro. Na dúvida, ligue antes de ir.</p>
          <FaleComOrganizacao numero={info.whatsappOrganizacao} />
        </div>
      </dialog>
    </>
  );
}
