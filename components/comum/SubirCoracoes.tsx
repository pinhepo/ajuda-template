"use client";
// Comemoração das telas de confirmação: uma revoada de corações subindo do pé da tela.
// Só enfeite: não bloqueia toque, some sozinha em ~5 s e não aparece com "reduzir movimento".
import { useEffect, useState } from "react";

const CORES = ["#e2300e", "#f0563a", "#c42a12", "#ff8a70", "#e24a2e"];
const QUANTOS = 30;

type Coracao = { x: number; tam: number; dur: number; atraso: number; balanco: number; giro: number; cor: string };

function sortear(): Coracao[] {
  return Array.from({ length: QUANTOS }, (_, i) => ({
    x: ((i + Math.random()) / QUANTOS) * 100, // espalhados por toda a largura
    tam: 14 + Math.random() * 22,
    dur: 2.6 + Math.random() * 1.8,
    atraso: Math.random() * 1.3,
    balanco: (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 26),
    giro: (Math.random() - 0.5) * 40,
    cor: CORES[i % CORES.length],
  }));
}

export default function SubirCoracoes() {
  const [coracoes, setCoracoes] = useState<Coracao[] | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setCoracoes(sortear());
    const t = window.setTimeout(() => setCoracoes(null), 5600);
    return () => window.clearTimeout(t);
  }, []);

  if (!coracoes) return null;
  return (
    <div className="subir-coracoes" aria-hidden="true">
      {coracoes.map((c, i) => (
        <span
          key={i}
          className="subir-coracao"
          style={
            {
              left: `${c.x}%`,
              width: c.tam,
              height: c.tam,
              color: c.cor,
              animationDuration: `${c.dur}s`,
              animationDelay: `${c.atraso}s`,
              "--balanco": `${c.balanco}px`,
              "--giro": `${c.giro}deg`,
            } as React.CSSProperties
          }
        >
          <svg viewBox="0 0 24 24" style={{ animationDuration: `${c.dur / 2}s`, animationDelay: `${c.atraso}s` }}>
            <path d="M12 21.2c-.3 0-.6-.1-.8-.3C6.3 16.8 2.5 13.4 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.3 5.1 5.3 0 4.5-3.8 7.9-8.7 12-.2.2-.5.3-.8.3z" />
          </svg>
        </span>
      ))}
    </div>
  );
}
