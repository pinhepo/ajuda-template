"use client";
// Botão "Quero dar carona" da tela inicial: um link comum, com a mesma passagem suave (o véu da cor do papel)
// que as outras telas usam (ver components/comum/Transicao.tsx).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";

const COR_PAPEL = "#efe9dd"; // var(--papel)

export default function BotaoCarona() {
  const router = useRouter();
  const indo = useRef(false);

  const aoClicar = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    if (indo.current) return;
    indo.current = true;
    router.prefetch("/carona");
    window.dispatchEvent(new CustomEvent("transicao:cobrir", { detail: { cor: COR_PAPEL } }));
    window.setTimeout(() => router.push("/carona"), 240);
  };

  return (
    <Link href="/carona" className="botao-sec" onClick={aoClicar}>
      <b>Quero dar carona</b>
      <small>Mesmo sem doar</small>
    </Link>
  );
}
