"use client";
// Janela genérica do site (12.45): sobe de baixo no celular, fica no centro no computador.
// Tem "voltar" opcional (para telas dentro da janela) e fecha no ×, tocando fora ou com Esc.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useCamada } from "@/components/comum/camada";

export default function Folha({
  titulo,
  voltar,
  aoFechar,
  children,
  rodape,
}: {
  titulo: string;
  voltar?: () => void;
  aoFechar: () => void;
  children: React.ReactNode;
  rodape?: React.ReactNode;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    janela.current?.focus();
    return () => antes?.focus?.();
  }, []);
  useCamada(() => (voltar ? voltar() : aoFechar()));

  return createPortal(
    <div className="folha-fundo" onClick={aoFechar}>
      <div ref={janela} tabIndex={-1} className="folha folha-geral" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="folha-alca" aria-hidden="true" />
        <header>
          {voltar && (
            <button type="button" className="folha-voltar" onClick={voltar} aria-label="Voltar">
              ←
            </button>
          )}
          <h2>{titulo}</h2>
          <button type="button" className="folha-fechar" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="folha-corpo">{children}</div>
        {rodape && <div className="folha-rodape">{rodape}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Opção grande de uma lista dentro da janela (ícone, título e uma linha de apoio). */
export function OpcaoFolha({
  icone,
  titulo,
  detalhe,
  perigo,
  href,
  baixar,
  onClick,
}: {
  icone: React.ReactNode;
  titulo: string;
  detalhe?: string;
  perigo?: boolean;
  href?: string;
  baixar?: string;
  onClick?: () => void;
}) {
  const dentro = (
    <>
      <span className="opcao-folha-icone" aria-hidden="true">
        {icone}
      </span>
      <span className="opcao-folha-texto">
        <b>{titulo}</b>
        {detalhe && <small>{detalhe}</small>}
      </span>
      <span className="opcao-folha-seta" aria-hidden="true">
        {href ? "↗" : "›"}
      </span>
    </>
  );
  return href ? (
    <a className={`opcao-folha${perigo ? " perigo" : ""}`} href={href} target={baixar ? undefined : "_blank"} rel="noopener noreferrer" download={baixar} onClick={onClick}>
      {dentro}
    </a>
  ) : (
    <button type="button" className={`opcao-folha${perigo ? " perigo" : ""}`} onClick={onClick}>
      {dentro}
    </button>
  );
}
