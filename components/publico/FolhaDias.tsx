"use client";
// Janela (folha que sobe de baixo no celular, centralizada no computador) para escolher dias.
// A mesma para a data de doar (um dia, com "faltam X") e para os dias de carona (vários, sem contagem).
// O que é marcado aqui é rascunho: só vale ao tocar em "Pronto". Fechar no ×, tocar fora ou Esc descarta.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCamada } from "@/components/comum/camada";
import type { DiaPublico } from "@/lib/regras";
import SeletorDias from "./SeletorDias";

export default function FolhaDias({
  titulo,
  dica,
  dias,
  marcados,
  modo,
  unico = false,
  carona = false,
  aoConfirmar,
  aoFechar,
}: {
  titulo: string;
  dica: string;
  dias: DiaPublico[];
  marcados: string[];
  modo: "doar" | "carona";
  unico?: boolean;
  carona?: boolean;
  aoConfirmar: (ids: string[]) => void;
  aoFechar: () => void;
}) {
  const [rascunho, setRascunho] = useState<string[]>(marcados);
  const janela = useRef<HTMLDivElement>(null);

  // Acessibilidade: ao abrir, o foco vai para a janela (leitor de tela anuncia o título);
  // ao fechar, volta para o botão que abriu.
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    janela.current?.focus();
    return () => antes?.focus?.();
  }, []);

  useCamada(aoFechar);

  const rotulo = unico
    ? "Pronto"
    : rascunho.length === 0
      ? "Pronto"
      : `Pronto · ${rascunho.length} ${rascunho.length === 1 ? "dia" : "dias"}`;

  return createPortal(
    <div className="folha-fundo" onClick={aoFechar}>
      <div ref={janela} tabIndex={-1} className="folha folha-dias" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="folha-alca" aria-hidden="true" />
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="folha-fechar" onClick={aoFechar} aria-label="Fechar sem mudar">
            ×
          </button>
        </header>
        <p className="nota">{dica}</p>
        <div className="dias-carona-grade">
          <SeletorDias dias={dias} marcados={rascunho} aoMudar={setRascunho} modo={modo} unico={unico} carona={carona} />
        </div>
        <div className="folha-rodape">
          <button type="button" className="botao" disabled={unico && rascunho.length === 0} onClick={() => aoConfirmar(rascunho)}>
            {rotulo}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
