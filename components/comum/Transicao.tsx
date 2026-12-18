"use client";
// Véu de transição entre telas (fica no layout raiz, então sobrevive à troca de página).
// Alguém dispara "transicao:cobrir" (com a cor); o véu cobre a tela e, quando a rota muda,
// se dissolve mostrando a página nova. Se a troca não acontecer em 5 s, some sozinho.
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Estado = "fora" | "cobrindo" | "saindo";

export default function Transicao() {
  const caminho = usePathname();
  const [estado, setEstado] = useState<Estado>("fora");
  const [cor, setCor] = useState("#d8381a");
  const deOnde = useRef<string | null>(null);

  useEffect(() => {
    const cobrir = (e: Event) => {
      const c = (e as CustomEvent<{ cor?: string }>).detail?.cor;
      if (c) setCor(c);
      deOnde.current = caminho;
      setEstado("cobrindo");
    };
    window.addEventListener("transicao:cobrir", cobrir);
    return () => window.removeEventListener("transicao:cobrir", cobrir);
  }, [caminho]);

  useEffect(() => {
    if (estado === "cobrindo" && deOnde.current !== caminho) {
      setEstado("saindo");
      return;
    }
    if (estado === "cobrindo") {
      const t = window.setTimeout(() => setEstado("saindo"), 5000);
      return () => window.clearTimeout(t);
    }
    if (estado === "saindo") {
      const t = window.setTimeout(() => setEstado("fora"), 650);
      return () => window.clearTimeout(t);
    }
  }, [estado, caminho]);

  if (estado === "fora") return null;
  return <div className={`transicao-veu ${estado}`} style={{ backgroundColor: cor }} aria-hidden="true" />;
}
