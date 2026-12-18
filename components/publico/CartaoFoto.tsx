"use client";
// "Card para postar": a foto numa imagem pronta (story ou feed), para baixar ou compartilhar.
import { useEffect, useRef, useState } from "react";
import Folha from "./Folha";
import { TAMANHO, type Formato } from "@/lib/cartao";
import { abrirFoto, carregarFontes, desenharCartaoFoto, gerarCartaoFoto } from "@/lib/cartaoFoto";
import { DOACAO, PELO_PACIENTE } from "@/lib/campanha";

export default function CartaoFoto({ src, nome, frase, aoFechar }: { src: string; nome: string | null; frase: string; aoFechar: () => void }) {
  const [formato, setFormato] = useState<Formato>("story");
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let vivo = true;
    setPronto(false);
    setErro("");
    Promise.all([abrirFoto(src), carregarFontes()])
      .then(([foto, fontes]) => {
        const c = tela.current;
        if (!vivo || !c) return;
        desenharCartaoFoto(c.getContext("2d")!, { formato, nome, frase, foto, fontes });
        setPronto(true);
      })
      .catch(() => vivo && setErro("Não deu para montar o card agora. Tente de novo."));
    return () => {
      vivo = false;
    };
  }, [src, nome, frase, formato]);

  const arquivo = async () => new File([await gerarCartaoFoto(src, { formato, nome, frase })], `obrigado-${formato}.png`, { type: "image/png" });

  async function baixar() {
    setOcupado(true);
    setAviso("");
    try {
      const f = await arquivo();
      const url = URL.createObjectURL(f);
      const a = document.createElement("a");
      a.href = url;
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setAviso("Imagem salva. É só postar!");
    } catch {
      setErro("Não deu para gerar a imagem agora.");
    } finally {
      setOcupado(false);
    }
  }

  async function compartilhar() {
    setOcupado(true);
    setAviso("");
    try {
      const f = await arquivo();
      const dados = { files: [f], text: `${nome ? `${nome} doou` : "Doei"} ${DOACAO} ${PELO_PACIENTE}. Venha você também: ${window.location.origin}/doar` };
      if (navigator.canShare?.(dados)) await navigator.share(dados);
      else {
        await baixar();
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setErro("Não deu para compartilhar agora. Baixe a imagem.");
    } finally {
      setOcupado(false);
    }
  }

  const { w, h } = TAMANHO[formato];
  return (
    <Folha
      titulo="Card para postar"
      aoFechar={aoFechar}
      rodape={
        <div className="cartao-foto-botoes">
          <button type="button" className="botao" disabled={!pronto || ocupado} onClick={compartilhar}>
            Compartilhar <span aria-hidden="true">↗</span>
          </button>
          <button type="button" className="botao botao-claro" disabled={!pronto || ocupado} onClick={baixar}>
            Baixar imagem
          </button>
        </div>
      }
    >
      <div className="cartao-foto-formatos" role="group" aria-label="Formato">
        {(["story", "feed"] as Formato[]).map((f) => (
          <button key={f} type="button" className={`botao botao-mini${formato === f ? "" : " botao-claro"}`} aria-pressed={formato === f} onClick={() => setFormato(f)}>
            {f === "story" ? "Story / Status (9:16)" : "Feed (4:5)"}
          </button>
        ))}
      </div>
      <div className={`cartao-foto-previa ${formato}`}>
        <canvas ref={tela} width={w} height={h} aria-label="Prévia do card" />
        {!pronto && !erro && <span className="cartao-foto-carregando">Montando…</span>}
      </div>
      {aviso && (
        <p className="nota" role="status">
          {aviso}
        </p>
      )}
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}
    </Folha>
  );
}
