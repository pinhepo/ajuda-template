"use client";

// Balão no canto depois de cada mudança na gestão: o que mudou + "Desfazer" (12.44).
import { useEffect, useRef } from "react";
import { Icone } from "./comum";

export interface Feito {
  id: string;
  texto: string;
  desfazer?: boolean;
  erro?: boolean;
}

const DURACAO = 9000;

function Aviso({ f, desfazer, fechar }: { f: Feito; desfazer: (id: string) => void; fechar: (id: string) => void }) {
  const saida = useRef(fechar);
  saida.current = fechar;
  useEffect(() => {
    const t = window.setTimeout(() => saida.current(f.id), f.erro ? DURACAO + 3000 : DURACAO);
    return () => window.clearTimeout(t);
  }, [f.id, f.erro]);
  return (
    <li className={`g-aviso${f.erro ? " erro" : ""}`} role={f.erro ? "alert" : "status"}>
      {!f.erro && <Icone nome="ok" tam={16} />}
      <span>{f.texto}</span>
      {f.desfazer && (
        <button type="button" className="g-aviso-desfazer" onClick={() => desfazer(f.id)}>
          <Icone nome="desfazer" tam={15} /> Desfazer
        </button>
      )}
      <button type="button" className="g-aviso-fechar" aria-label="Fechar aviso" onClick={() => fechar(f.id)}>
        ×
      </button>
      <i className="g-aviso-tempo" style={{ animationDuration: `${f.erro ? DURACAO + 3000 : DURACAO}ms` }} aria-hidden="true" />
    </li>
  );
}

export function Avisos({ feitos, desfazer, fechar }: { feitos: Feito[]; desfazer: (id: string) => void; fechar: (id: string) => void }) {
  if (feitos.length === 0) return null;
  return (
    <ol className="g-avisos" aria-live="polite">
      {feitos.map((f) => (
        <Aviso key={f.id} f={f} desfazer={desfazer} fechar={fechar} />
      ))}
    </ol>
  );
}
