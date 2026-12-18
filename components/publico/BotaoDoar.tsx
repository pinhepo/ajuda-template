"use client";
// Botão "Doar" da tela inicial: o coração 3D infla até cobrir a tela, um véu da mesma cor
// assume e a página de Doar abre por baixo dele (ver components/comum/Transicao.tsx).
// Com "reduzir movimento", Ctrl/Cmd-clique ou sem o coração na tela, é um link comum.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";

export default function BotaoDoar() {
  const router = useRouter();
  const indo = useRef(false);

  const aoClicar = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    if (indo.current) return;
    indo.current = true;
    router.prefetch("/doar");
    const canvas = document.querySelector<HTMLCanvasElement>(".coracao3d-macio.pronto canvas");
    const r = canvas?.getBoundingClientRect();
    const visivel = !!r && r.bottom > 40 && r.top < window.innerHeight - 40;
    if (visivel) window.dispatchEvent(new Event("coracao:inflar"));
    window.setTimeout(
      () => {
        const cor = (window as unknown as { __corCoracao?: string }).__corCoracao;
        window.dispatchEvent(new CustomEvent("transicao:cobrir", { detail: { cor } }));
      },
      visivel ? 560 : 0,
    );
    window.setTimeout(() => router.push("/doar"), visivel ? 760 : 240);
  };

  return (
    <Link href="/doar" className="botao botao-doar" onClick={aoClicar}>
      Doar
      {/* Ícone desenhado (o caractere ♥ saía torto na fonte dos títulos) */}
      <svg className="botao-doar-coracao" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 21.2c-.3 0-.6-.1-.8-.3C6.3 16.8 2.5 13.4 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4.9 4.4 2.4 1-1.5 2.6-2.4 4.4-2.4 2.8 0 5.1 2.3 5.1 5.3 0 4.5-3.8 7.9-8.7 12-.2.2-.5.3-.8.3z" />
      </svg>
    </Link>
  );
}
