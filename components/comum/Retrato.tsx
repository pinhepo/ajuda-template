"use client";
// Foto do motorista (12.45): escolhida no aparelho, cortada em quadrado e reduzida para 320 px (JPEG ~20 KB).
import { useEffect, useRef, useState } from "react";

export async function reduzirFoto(arquivo: File, lado = 320): Promise<string> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error("Não deu para abrir essa foto."));
      i.src = url;
    });
    const m = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = lado;
    const x = c.getContext("2d")!;
    x.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, lado, lado);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Foto do "Compartilhe seu momento": mantém a proporção, reduz para no máximo 1280 px e recomprime em JPEG
 * (o que tira também a localização e outros dados do arquivo original). Cabe em ~330 KB.
 */
export async function reduzirFotoMomento(arquivo: File): Promise<{ dados: string; l: number; a: number }> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error("Não deu para abrir essa foto."));
      i.src = url;
    });
    const maior = Math.max(img.naturalWidth, img.naturalHeight);
    if (!maior) throw new Error("Não deu para abrir essa foto.");
    for (const [lado, qualidade] of [[1280, 0.82], [1080, 0.76], [960, 0.7], [800, 0.66]] as const) {
      const f = Math.min(1, lado / maior);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * f));
      c.height = Math.max(1, Math.round(img.naturalHeight * f));
      const x = c.getContext("2d")!;
      x.fillStyle = "#fff";
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const dados = c.toDataURL("image/jpeg", qualidade);
      if (dados.length <= 440_000) return { dados, l: c.width, a: c.height };
    }
    throw new Error("Essa foto ficou grande demais. Tente outra.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto redonda; sem foto, a inicial do nome. */
export function Avatar({ src, nome, tam = 56 }: { src?: string | null; nome: string; tam?: number }) {
  const [quebrou, setQuebrou] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => setQuebrou(false), [src]);
  // A foto pode falhar antes de a página ficar pronta (o onError não chega): confere depois.
  useEffect(() => {
    const i = img.current;
    if (i && i.complete && i.naturalWidth === 0) setQuebrou(true);
  }, [src]);
  return (
    <span className="avatar" style={{ width: tam, height: tam, fontSize: tam * 0.42 }} aria-hidden="true">
      {src && !quebrou ? <img ref={img} src={src} alt="" onError={() => setQuebrou(true)} /> : nome.trim()[0]?.toUpperCase()}
    </span>
  );
}

/** Botão para pôr, trocar ou tirar a foto. `valor`: URL atual ou data URL nova; null = sem foto. */
export function EscolherFoto({ valor, nome, aoMudar, grande }: { valor: string | null; nome: string; aoMudar: (dataUrl: string | null) => void; grande?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState("");
  const entrada = (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      hidden
      onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        setErro("");
        try {
          aoMudar(await reduzirFoto(f));
        } catch (x) {
          setErro(x instanceof Error ? x.message : "Não deu para usar essa foto.");
        }
      }}
    />
  );
  // Site (12.46): foto grande no centro, tocar nela escolhe outra.
  if (grande)
    return (
      <div className="foto-grande">
        <button type="button" className="foto-grande-botao" aria-label={valor ? "Trocar foto" : "Pôr uma foto"} onClick={() => ref.current?.click()}>
          <Avatar src={valor} nome={nome || "?"} tam={104} />
          <span className="foto-grande-camera" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </span>
        </button>
        <span className="foto-grande-acoes">
          <button type="button" className="link-texto" onClick={() => ref.current?.click()}>
            {valor ? "Trocar foto" : "Pôr uma foto"}
          </button>
          {valor && (
            <>
              {" · "}
              <button type="button" className="link-texto" onClick={() => aoMudar(null)}>
                Tirar
              </button>
            </>
          )}
        </span>
        {erro && <p className="erro">{erro}</p>}
        {entrada}
      </div>
    );
  return (
    <div className="escolher-foto">
      <Avatar src={valor} nome={nome || "?"} tam={72} />
      <div>
        <button type="button" className="botao botao-claro botao-mini" onClick={() => ref.current?.click()}>
          {valor ? "Trocar foto" : "Pôr uma foto"}
        </button>
        {valor && (
          <button type="button" className="g-link" onClick={() => aoMudar(null)}>
            Tirar
          </button>
        )}
        {erro && <p className="erro">{erro}</p>}
      </div>
      {entrada}
    </div>
  );
}

/** Placa no formato que a pessoa reconhece: ABC-1234 ou ABC1D23 (Mercosul). */
export const formatarPlaca = (v: string) => {
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7);
  return /^[A-Z]{3}\d{4}$/.test(s) ? `${s.slice(0, 3)}-${s.slice(3)}` : s;
};
