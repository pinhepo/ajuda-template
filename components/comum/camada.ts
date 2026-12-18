"use client";
// 12.50: janelas umas sobre as outras. Só a de cima responde ao Esc, e a página só volta a rolar
// quando a última janela fecha.
import { useEffect, useRef } from "react";

const pilha: symbol[] = [];

export function useCamada(aoEsc: () => void, ativa = true) {
  const ref = useRef(aoEsc);
  ref.current = aoEsc;
  useEffect(() => {
    if (!ativa) return;
    const eu = Symbol("camada");
    pilha.push(eu);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || pilha[pilha.length - 1] !== eu) return;
      e.preventDefault();
      ref.current();
    };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      pilha.splice(pilha.indexOf(eu), 1);
      if (pilha.length === 0) document.body.style.overflow = "";
    };
  }, [ativa]);
}
