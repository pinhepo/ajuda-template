"use client";
// Dias em que a pessoa pode levar gente + horário de saída da cidade de saída em cada um.
// Usado em "Quero dar carona", no Doar (caronas em outros dias) e em "Minha doação".
import { useState } from "react";
import CampoHora from "@/components/comum/CampoHora";
import type { DiaPublico } from "@/lib/regras";
import { ddmm, diaDaSemana, SAIDA_PADRAO } from "@/lib/util";
import SeletorDias from "./SeletorDias";

export default function DiasComHora({
  dias,
  marcados,
  horarios,
  aoMudar,
  padrao = "",
  legenda = "Dias em que você pode levar",
}: {
  dias: DiaPublico[];
  marcados: string[];
  horarios: Record<string, string>;
  aoMudar: (marcados: string[], horarios: Record<string, string>) => void;
  /** Horário que entra sozinho quando a pessoa marca um dia novo. */
  padrao?: string;
  legenda?: string;
}) {
  const [escolhendo, setEscolhendo] = useState(marcados.length === 0);
  const escolhidos = dias.filter((d) => marcados.includes(d.id));
  const marcar = (ids: string[]) => {
    const h = { ...horarios };
    for (const id of ids) if (!marcados.includes(id) && !h[id] && padrao) h[id] = padrao;
    for (const id of Object.keys(h)) if (!ids.includes(id)) delete h[id];
    aoMudar(ids, h);
  };
  return (
    <fieldset className="campo dias-com-hora">
      <legend>{legenda}</legend>
      {escolhidos.length > 0 && (
        <ul className="dias-horas-lista">
          {escolhidos.map((d) => (
            <li key={d.id}>
              <span className="dh-dia">
                <small>{diaDaSemana(d.data).slice(0, 3)}</small>
                <b>{ddmm(d.data)}</b>
              </span>
              <span className="dh-hora">
                <small>Sai às</small>
                <CampoHora
                  valor={horarios[d.id] ?? ""}
                  rotulo={`Horário de saída em ${ddmm(d.data)}`}
                  avisoFora={false}
                  aoMudar={(v) => aoMudar(marcados, { ...horarios, [d.id]: v })}
                />
              </span>
              <button type="button" className="tirar" aria-label={`Tirar ${ddmm(d.data)}`} onClick={() => marcar(marcados.filter((x) => x !== d.id))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {escolhidos.length > 0 && <p className="nota">Horário sugerido: {SAIDA_PADRAO}. Dá para mudar em cada dia.</p>}
      {escolhendo ? (
        <>
          <p className="nota">Pode marcar dias que já bateram a meta: quem já está marcado também precisa de carona.</p>
          <SeletorDias dias={dias} marcados={marcados} aoMudar={marcar} modo="carona" />
          {marcados.length > 0 && (
            <button type="button" className="link-acao" onClick={() => setEscolhendo(false)}>
              Pronto, escolhi os dias
            </button>
          )}
        </>
      ) : (
        <button type="button" className="link-acao" onClick={() => setEscolhendo(true)}>
          + Adicionar dia
        </button>
      )}
    </fieldset>
  );
}
