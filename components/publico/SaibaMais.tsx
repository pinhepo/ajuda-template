"use client";
import { useState } from "react";
import { useCamada } from "@/components/comum/camada";
import type { InfoPublica } from "@/lib/publico";
import { ddmm, SAIDA_PADRAO } from "@/lib/util";
import FaleComOrganizacao from "./FaleComOrganizacao";
import Requisitos, { DigaNaRecepcao, TITULOS_COBERTOS } from "./Requisitos";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL } from "@/lib/campanha";

/** Balãozinho fixo embaixo + folha com "O que preciso saber para doar". */
export default function SaibaMais({ info, sempreAberto = false }: { info: InfoPublica; sempreAberto?: boolean }) {
  const [aberto, setAberto] = useState(false);
  useCamada(() => setAberto(false), aberto);

  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(info.endereco)}`;
  const conteudo = (
    <div className="saiba-conteudo">
      {/* Exigências primeiro: é o que mais importa antes de marcar o dia */}
      <Requisitos contato={info.contato} />
      <DigaNaRecepcao />
      <section>
        <span className="rotulo">Quando</span>
        <p className="saiba-grande">
          {info.primeiroDia && info.ultimoDia ? `${ddmm(info.primeiroDia)} a ${ddmm(info.ultimoDia)}` : "Datas em breve"}
        </p>
        <p>{info.horario}</p>
      </section>
      <section>
        <span className="rotulo">Onde</span>
        <p className="saiba-grande">{info.local}</p>
        <p>
          {info.endereco} ·{" "}
          <a href={mapa} target="_blank" rel="noopener noreferrer">
            abrir no mapa ↗
          </a>
        </p>
        <p className="nota">{info.contato}</p>
      </section>
      {CARONAS_ATIVAS && (
      <section>
        <span className="rotulo">Carona</span>
        <p>
          As caronas saem sempre de <b>{CIDADE_DE_SAIDA}, por volta das {SAIDA_PADRAO}</b>. Ponto de encontro: {info.ponto}. Quem mora em {CIDADE_DO_LOCAL} vai por conta. Na véspera a organização
          confirma tudo pelo WhatsApp.
        </p>
      </section>
      )}
      {/* Orientações da gestão, sem repetir as que o bloco de exigências já mostra */}
      {info.orientacoes.filter((o) => !TITULOS_COBERTOS.includes(o.titulo.trim().toLowerCase())).map((o) => (
        <section key={o.titulo}>
          <span className="rotulo">{o.titulo}</span>
          <p>{o.texto}</p>
        </section>
      ))}
      <p className="nota">As regras finais são as da triagem do hemocentro. Na dúvida, ligue antes de ir.</p>
      <FaleComOrganizacao numero={info.whatsappOrganizacao} />
    </div>
  );

  if (sempreAberto) return conteudo;
  return (
    <>
      <button type="button" className="balao" onClick={() => setAberto(true)} aria-haspopup="dialog">
        <span aria-hidden="true">?</span> O que preciso saber para doar
      </button>
      {aberto && (
        <div className="folha-fundo" onClick={() => setAberto(false)}>
          <div className="folha" role="dialog" aria-modal="true" aria-label="O que preciso saber para doar" onClick={(e) => e.stopPropagation()}>
            <div className="folha-alca" aria-hidden="true" />
            <header>
              <h2>Antes de doar</h2>
              <button type="button" className="folha-fechar" onClick={() => setAberto(false)} aria-label="Fechar">
                ×
              </button>
            </header>
            {conteudo}
          </div>
        </div>
      )}
    </>
  );
}
