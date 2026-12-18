"use client";
// Mural de fotos com visualização em tela cheia: setas, teclado, arrastar para o lado e compartilhar.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCamada } from "@/components/comum/camada";
import CartaoFoto from "./CartaoFoto";
import type { FotoGaleria } from "@/lib/galeria";
import { curta } from "@/lib/util";
import { DOACAO, MARCA, O_PACIENTE, PELO_PACIENTE } from "@/lib/campanha";

const src = (f: FotoGaleria) => `/api/momento/${f.pid}?v=${encodeURIComponent(f.v)}`;
const legenda = (f: FotoGaleria) => (f.nome ? `${f.nome} doou ${DOACAO} ${PELO_PACIENTE}` : `Um doador ajudou ${O_PACIENTE}`);

export default function Galeria({ fotos, abrirPid }: { fotos: FotoGaleria[]; abrirPid: string | null }) {
  const [aberta, setAberta] = useState<number | null>(null);
  // Link de uma foto (?f=): a tela cheia abre depois que a página carrega (ela usa o `document`, que o servidor não tem).
  useEffect(() => {
    const i = abrirPid ? fotos.findIndex((f) => f.pid === abrirPid) : -1;
    if (i >= 0) setAberta(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <ul className="mural" aria-label="Fotos de quem doou">
        {fotos.map((f, i) => (
          <li key={f.pid} style={{ ["--i" as string]: Math.min(i, 14) }}>
            <button type="button" onClick={() => setAberta(i)} aria-label={`Ver a foto: ${legenda(f)}`}>
              <span className="mural-foto" style={{ aspectRatio: `${f.l} / ${f.a}` }}>
                <img src={src(f)} alt={legenda(f)} loading={i < 6 ? "eager" : "lazy"} decoding="async" width={f.l} height={f.a} />
              </span>
              <span className="mural-leg">
                <b>{f.nome ?? "Doador"}</b>
                {f.dia && <small>{curta(f.dia)}</small>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {aberta !== null && <TelaCheia fotos={fotos} indice={aberta} mudar={setAberta} fechar={() => setAberta(null)} />}
    </>
  );
}

function TelaCheia({ fotos, indice, mudar, fechar }: { fotos: FotoGaleria[]; indice: number; mudar: (i: number) => void; fechar: () => void }) {
  const f = fotos[indice];
  const [aviso, setAviso] = useState("");
  const [card, setCard] = useState(false);
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  useCamada(fechar);

  const ir = useCallback((passo: number) => mudar((indice + passo + fotos.length) % fotos.length), [indice, fotos.length, mudar]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [ir]);
  // Já deixa as fotos vizinhas carregadas.
  useEffect(() => {
    for (const j of [indice - 1, indice + 1]) {
      const v = fotos[(j + fotos.length) % fotos.length];
      if (v) new Image().src = src(v);
    }
    setAviso("");
  }, [indice, fotos]);
  // O link da foto aberta fica no endereço (dá para copiar da barra), sem recarregar a página.
  useEffect(() => {
    window.history.replaceState(null, "", `/obrigado?f=${f.pid}`);
    return () => window.history.replaceState(null, "", "/obrigado");
  }, [f.pid]);

  async function compartilhar() {
    const url = `${window.location.origin}/obrigado?f=${f.pid}`;
    const texto = `${legenda(f)}. Venha doar também:`;
    try {
      if (navigator.share) {
        await navigator.share({ title: MARCA, text: texto, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setAviso("Link copiado!");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setAviso("Não deu para compartilhar agora.");
    }
  }

  const caixa = createPortal(
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={legenda(f)}
      onClick={fechar}
      onPointerDown={(e) => {
        arrasto.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const a = arrasto.current;
        if (a && Math.abs(e.clientX - a.x) > Math.abs(e.clientY - a.y)) setDx(e.clientX - a.x);
      }}
      onPointerUp={(e) => {
        const a = arrasto.current;
        arrasto.current = null;
        setDx(0);
        if (a && Math.abs(e.clientX - a.x) > 60 && Math.abs(e.clientX - a.x) > Math.abs(e.clientY - a.y) * 1.5) ir(e.clientX < a.x ? 1 : -1);
      }}
      onPointerCancel={() => {
        arrasto.current = null;
        setDx(0);
      }}
    >
      <button type="button" className="lightbox-fechar" onClick={fechar} aria-label="Fechar">
        ×
      </button>
      {fotos.length > 1 && (
        <>
          <button type="button" className="lightbox-seta esq" aria-label="Foto anterior" onClick={(e) => { e.stopPropagation(); ir(-1); }}>
            ‹
          </button>
          <button type="button" className="lightbox-seta dir" aria-label="Próxima foto" onClick={(e) => { e.stopPropagation(); ir(1); }}>
            ›
          </button>
        </>
      )}
      <span className="lightbox-conta" aria-hidden="true">
        {indice + 1} / {fotos.length}
      </span>
      <figure className="lightbox-fig" style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? "none" : undefined }} onClick={(e) => e.stopPropagation()}>
        <img key={f.pid} src={src(f)} alt={legenda(f)} draggable={false} />
        <figcaption>
          <div>
            <b>{f.nome ?? "Doador"}</b>
            {f.dia && <small> · {curta(f.dia)}</small>}
            {f.frase && <p>{f.frase}</p>}
          </div>
          <span className="lightbox-acoes">
            <button type="button" className="botao botao-mini" onClick={compartilhar}>
              Compartilhar
            </button>
            <button type="button" className="botao botao-mini botao-claro" onClick={() => setCard(true)}>
              Card para postar
            </button>
          </span>
          {aviso && (
            <small className="lightbox-aviso" role="status">
              {aviso}
            </small>
          )}
        </figcaption>
      </figure>
    </div>,
    document.body,
  );
  return (
    <>
      {caixa}
      {card && <CartaoFoto src={src(f)} nome={f.nome} frase={f.frase} aoFechar={() => setCard(false)} />}
    </>
  );
}
