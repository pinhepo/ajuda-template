"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

export function Topo({ titulo, passo, total, voltar }: { titulo: string; passo?: number; total?: number; voltar?: () => void }) {
  return (
    <header className="fluxo-topo">
      {voltar ? (
        <button type="button" className="fluxo-voltar" onClick={voltar} aria-label="Voltar">
          ←
        </button>
      ) : (
        <Link href="/" className="fluxo-voltar" aria-label="Voltar ao início">
          ←
        </Link>
      )}
      <span className="rotulo">{titulo}</span>
      {passo !== undefined && total ? (
        <span className="fluxo-passo">
          {passo}/{total}
        </span>
      ) : (
        <span />
      )}
      {passo !== undefined && total ? (
        <i className="fluxo-barra" style={{ width: `${(passo / total) * 100}%` }} aria-hidden="true" />
      ) : null}
    </header>
  );
}

export function Opcao({
  on,
  titulo,
  detalhe,
  onClick,
}: {
  on: boolean;
  titulo: string;
  detalhe?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`opcao${on ? " on" : ""}`} onClick={onClick} aria-pressed={on}>
      <b>{titulo}</b>
      {detalhe && <small>{detalhe}</small>}
    </button>
  );
}

export function Vagas({ valor, aoMudar }: { valor: number; aoMudar: (n: number) => void }) {
  return (
    <div className="campo">
      <span id="rotulo-vagas">Quantas pessoas cabem além de você?</span>
      <div className="passo" role="group" aria-labelledby="rotulo-vagas">
        <button type="button" onClick={() => aoMudar(Math.max(1, valor - 1))} aria-label="Menos uma vaga">
          −
        </button>
        <output aria-live="polite">{valor}</output>
        <button type="button" onClick={() => aoMudar(Math.min(8, valor + 1))} aria-label="Mais uma vaga">
          +
        </button>
      </div>
    </div>
  );
}

/** "Não sei os dias certos": a organização combina os dias com a pessoa (12.43). */
export function Combinar({ valor, aoMudar }: { valor: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="confirma-volta combinar">
      <input type="checkbox" checked={valor} onChange={(e) => aoMudar(e.target.checked)} />
      <span>Não sei os dias certos: a organização combina comigo.</span>
    </label>
  );
}

/** O passo fica no endereço (#passo-2, #passo-3…): o "voltar" do celular volta um passo, em vez de sair do cadastro. */
const passoDoEndereco = () => {
  const m = /^#passo-(\d+)$/.exec(window.location.hash);
  return m ? Math.max(0, Number(m[1]) - 1) : 0;
};

/**
 * Etapa do cadastro ligada ao endereço. "Voltar" e "avançar" do navegador andam pelos passos;
 * `aoNavegar` roda quando o navegador troca de passo (para limpar o aviso de erro).
 */
export function usePassoNoEndereco(aoNavegar?: () => void) {
  const [passo, setPasso] = useState(0);
  const aviso = useRef(aoNavegar);
  aviso.current = aoNavegar;
  useEffect(() => {
    const aoMudar = () => {
      aviso.current?.();
      setPasso(passoDoEndereco());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", aoMudar);
    return () => window.removeEventListener("popstate", aoMudar);
  }, []);
  const avancar = useCallback(() => {
    window.history.pushState(null, "", `#passo-${passo + 2}`);
    setPasso(passo + 1);
    window.scrollTo({ top: 0 });
  }, [passo]);
  const voltar = useCallback(() => {
    // Se este passo entrou no histórico, volta por ele (o "avançar" do navegador continua valendo).
    if (passoDoEndereco() === passo) window.history.back();
    else setPasso(Math.max(0, passo - 1));
  }, [passo]);
  /** Depois de restaurar o rascunho: volta para a etapa do endereço. `ate` limita (ex.: o dia salvo deixou de existir). */
  const retomar = useCallback((ate?: number) => {
    const n = passoDoEndereco();
    setPasso(ate !== undefined ? Math.min(n, ate) : n);
  }, []);
  return { passo, avancar, voltar, retomar };
}

/** Enter num campo de texto pula para o próximo campo, em vez de enviar a etapa. */
export function enterVaiPara(proximo: () => HTMLElement | null) {
  return (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    proximo()?.focus();
  };
}
