"use client";

// Campo de horário: digita livre ("14:30", "14 30", "14") ou escolhe numa lista.
// Substitui o <datalist>, que não abre dentro de janelas (dialog) e em alguns navegadores.
import { useEffect, useId, useRef, useState } from "react";
import { HORAS_SAIDA, SAIDA_PADRAO, foraDaJanela, normalizarHora } from "@/lib/util";

export default function CampoHora({
  valor,
  aoMudar,
  placeholder = SAIDA_PADRAO,
  rotulo,
  id,
  avisoFora = true,
}: {
  valor: string;
  aoMudar: (v: string) => void;
  placeholder?: string;
  rotulo?: string;
  id?: string;
  avisoFora?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLSpanElement>(null);
  const listaId = useId();
  const fora = foraDaJanela(normalizarHora(valor));

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setAberto(false);
      }
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla, true);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla, true);
    };
  }, [aberto]);

  return (
    <span className={`campo-hora${aberto ? " aberto" : ""}`} ref={caixa}>
      <input
        id={id}
        type="text"
        inputMode="text"
        autoComplete="off"
        value={valor}
        placeholder={placeholder}
        aria-label={rotulo}
        aria-expanded={aberto}
        aria-controls={listaId}
        role="combobox"
        className={fora ? "fora" : ""}
        onChange={(e) => aoMudar(e.target.value)}
        onBlur={(e) => {
          const n = normalizarHora(e.target.value);
          if (n !== e.target.value) aoMudar(n);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAberto(true);
          }
        }}
      />
      <button type="button" className="campo-hora-seta" tabIndex={-1} aria-label="Escolher horário" onClick={() => setAberto((v) => !v)}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {aberto && (
        <span className="campo-hora-lista" id={listaId} role="listbox">
          {HORAS_SAIDA.map((h) => (
            <button
              key={h}
              type="button"
              role="option"
              aria-selected={normalizarHora(valor) === h}
              className={normalizarHora(valor) === h ? "on" : ""}
              onClick={() => {
                aoMudar(h);
                setAberto(false);
              }}
            >
              {h}
            </button>
          ))}
          <small>ou digite outro horário</small>
        </span>
      )}
      {avisoFora && fora && <small className="campo-hora-fora">Longe das {SAIDA_PADRAO}: confirme com a pessoa.</small>}
    </span>
  );
}
