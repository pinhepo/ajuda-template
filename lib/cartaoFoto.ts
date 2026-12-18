// Card de imagem de uma foto da galeria, para postar (story 9:16 ou feed 4:5). Desenhado no navegador,
// com as fontes do site, no mesmo estilo do card de agradecimento. Função pura: a prévia e o arquivo saem do mesmo desenho.
import { TAMANHO, type Formato } from "./cartao";
import { DOACAO, MARCA, PACIENTE, PELO_PACIENTE, SITE_CURTO } from "./campanha";

export interface FontesCartao {
  titulo: string;
  texto: string;
  mono: string;
}

export interface DadosCartaoFoto {
  formato: Formato;
  /** Primeiro nome, ou null quando a pessoa não quer aparecer. */
  nome: string | null;
  frase: string;
  foto: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number };
  fontes: FontesCartao;
}

const PAPEL = "#efe9dd";
const FOLHA = "#fbf8f1";
const TINTA = "#17130f";
const CINZA = "#6f685c";
const TOMATE = "#e2492b";

// Story: o Instagram cobre o topo e o pé, então o conteúdo fica entre ~y 250 e ~y 1600.
const LEIAUTE = {
  story: { selo: 163, quadro: { y: 270, h: 760 }, titulo: 1150, tituloAlt: 124, frase: 1370, botao: 1560, botaoAlt: 100 },
  feed: { selo: 84, quadro: { y: 130, h: 600 }, titulo: 840, tituloAlt: 96, frase: 1030, botao: 1215, botaoAlt: 96 },
} as const;

/** Carrega as fontes do site (as variáveis CSS do next/font) antes de desenhar. */
export async function carregarFontes(): Promise<FontesCartao> {
  const css = getComputedStyle(document.documentElement);
  const f = {
    titulo: `${css.getPropertyValue("--f-titulo").trim() || "Impact"}, Impact, sans-serif`,
    texto: `${css.getPropertyValue("--f-texto").trim() || "system-ui"}, system-ui, sans-serif`,
    mono: `${css.getPropertyValue("--f-mono").trim() || "monospace"}, ui-monospace, monospace`,
  };
  await Promise.all([
    document.fonts.load(`400 80px ${f.titulo}`, "OBRIGADO"),
    document.fonts.load(`500 40px ${f.texto}`, DOACAO),
    document.fonts.load(`700 40px ${f.texto}`, DOACAO),
    document.fonts.load(`700 30px ${f.mono}`, "ajude"),
  ]).catch(() => undefined);
  return f;
}

/** Abre a imagem da foto (mesmo endereço do site, então o canvas continua exportável). */
export function abrirFoto(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => falha(new Error("Não deu para abrir a foto."));
    i.src = src;
  });
}

const espacado = (ctx: CanvasRenderingContext2D, px: number) => {
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${px}px`;
};

function coracao(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.6, cy - s * 0.1, cx - s * 0.9, cy - s * 1.1, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.9, cy - s * 1.1, cx + s * 1.6, cy - s * 0.1, cx, cy + s * 0.9);
  ctx.closePath();
}

/** Quebra o texto em linhas que cabem em `largura`; devolve no máximo `maxLinhas` (com reticências se cortou). */
function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number, maxLinhas: number) {
  const palavras = texto.split(" ");
  const linhas: string[] = [];
  let atual = "";
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width > largura && atual) {
      linhas.push(atual);
      atual = p;
    } else atual = teste;
  }
  if (atual) linhas.push(atual);
  if (linhas.length > maxLinhas) {
    const cortadas = linhas.slice(0, maxLinhas);
    cortadas[maxLinhas - 1] = cortadas[maxLinhas - 1].replace(/[\s.,;:!?]*$/, "") + "…";
    return cortadas;
  }
  return linhas;
}

/** Reduz o tamanho da letra até o texto caber na largura. */
function caber(ctx: CanvasRenderingContext2D, texto: string, fonte: (px: number) => string, maximo: number, largura: number) {
  let px = maximo;
  ctx.font = fonte(px);
  while (px > 40 && ctx.measureText(texto).width > largura) {
    px -= 4;
    ctx.font = fonte(px);
  }
  return px;
}

export function desenharCartaoFoto(ctx: CanvasRenderingContext2D, c: DadosCartaoFoto) {
  const { w: W, h: H } = TAMANHO[c.formato];
  const L = LEIAUTE[c.formato];
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.shadowColor = "transparent";
  espacado(ctx, 0);

  // papel, mais claro no meio
  ctx.fillStyle = PAPEL;
  ctx.fillRect(0, 0, W, H);
  const luz = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.65);
  luz.addColorStop(0, "rgba(251,248,241,0.95)");
  luz.addColorStop(1, "rgba(251,248,241,0)");
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, W, H);

  // selo
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  espacado(ctx, 5);
  ctx.font = `700 30px ${c.fontes.mono}`;
  ctx.fillStyle = TINTA;
  ctx.fillText(MARCA.toUpperCase(), W / 2 + 14, L.selo);
  ctx.fillStyle = TOMATE;
  ctx.beginPath();
  ctx.arc(W / 2 - ctx.measureText(MARCA.toUpperCase()).width / 2 - 14, L.selo - 10, 8, 0, Math.PI * 2);
  ctx.fill();
  espacado(ctx, 0);

  // foto numa moldura de papel, levemente torta, com sombra
  const qx = 72;
  const qw = W - qx * 2;
  const { y: qy, h: qh } = L.quadro;
  const borda = 18;
  ctx.save();
  ctx.translate(W / 2, qy + qh / 2);
  ctx.rotate((-1.4 * Math.PI) / 180);
  ctx.shadowColor = "rgba(23,19,15,0.28)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 22;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(-qw / 2, -qh / 2, qw, qh, 38);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.beginPath();
  ctx.roundRect(-qw / 2 + borda, -qh / 2 + borda, qw - borda * 2, qh - borda * 2, 26);
  ctx.clip();
  const iw = c.foto.naturalWidth ?? c.foto.width;
  const ih = c.foto.naturalHeight ?? c.foto.height;
  const fw = qw - borda * 2;
  const fh = qh - borda * 2;
  const k = Math.max(fw / iw, fh / ih);
  const sw = fw / k;
  const sh = fh / k;
  // corte centrado na horizontal e um pouco acima do meio na vertical (rostos costumam ficar ali)
  const sx = (iw - sw) / 2;
  const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * 0.35));
  ctx.drawImage(c.foto, sx, sy, sw, sh, -fw / 2, -fh / 2, fw, fh);
  ctx.restore();

  // coração no canto da moldura
  const hx = W - qx - 34;
  const hy = qy + qh - 20;
  ctx.save();
  ctx.shadowColor = "rgba(23,19,15,0.3)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = TOMATE;
  ctx.beginPath();
  ctx.arc(hx, hy, 82, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#ffffff";
  coracao(ctx, hx, hy + 2, 36);
  ctx.fill();
  ctx.restore();

  // título: "ANA DOOU" / "PLAQUETAS PELA MARIA"
  const titulo = (px: number) => `400 ${px}px ${c.fontes.titulo}`;
  const linha1 = c.nome ? `${c.nome.toLocaleUpperCase("pt-BR")} DOOU` : "ALGUÉM DOOU";
  const linha2a = `${DOACAO} ${PELO_PACIENTE.split(" ")[0]} `.toLocaleUpperCase("pt-BR");
  const linha2b = PACIENTE.toLocaleUpperCase("pt-BR");
  ctx.textAlign = "center";
  const maxW = W - 150;
  const p1 = caber(ctx, linha1, titulo, L.tituloAlt, maxW);
  ctx.fillStyle = TINTA;
  ctx.fillText(linha1, W / 2, L.titulo);
  const p2 = caber(ctx, linha2a + linha2b, titulo, L.tituloAlt, maxW);
  ctx.font = titulo(p2);
  const wa = ctx.measureText(linha2a).width;
  const wb = ctx.measureText(linha2b).width;
  const x0 = W / 2 - (wa + wb) / 2;
  ctx.textAlign = "left";
  ctx.fillStyle = TINTA;
  ctx.fillText(linha2a, x0, L.titulo + Math.max(p1, p2) * 1.02);
  ctx.fillStyle = TOMATE;
  ctx.fillText(linha2b, x0 + wa, L.titulo + Math.max(p1, p2) * 1.02);

  // frase
  ctx.textAlign = "center";
  if (c.frase) {
    ctx.fillStyle = CINZA;
    ctx.font = `500 italic 44px ${c.fontes.texto}`;
    const linhas = quebrar(ctx, `“${c.frase}”`, W - 190, c.formato === "story" ? 3 : 2);
    linhas.forEach((l, i) => ctx.fillText(l, W / 2, L.frase + i * 58));
  }

  // chamada
  const bw = 700;
  const bh = L.botaoAlt;
  ctx.fillStyle = TINTA;
  ctx.beginPath();
  ctx.roundRect(W / 2 - bw / 2, L.botao - bh / 2, bw, bh, bh / 2);
  ctx.fill();
  ctx.fillStyle = FOLHA;
  espacado(ctx, 3);
  ctx.font = `700 34px ${c.fontes.mono}`;
  ctx.fillText(`DOE TAMBÉM · ${SITE_CURTO}`.toLocaleUpperCase("pt-BR"), W / 2 + 2, L.botao + 12);
  espacado(ctx, 0);
  ctx.restore();
}

/** Desenha o card num canvas novo e devolve o PNG. */
export async function gerarCartaoFoto(src: string, d: { formato: Formato; nome: string | null; frase: string }): Promise<Blob> {
  const [foto, fontes] = await Promise.all([abrirFoto(src), carregarFontes()]);
  const { w, h } = TAMANHO[d.formato];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  desenharCartaoFoto(canvas.getContext("2d")!, { ...d, foto, fontes });
  return await new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Não deu para gerar a imagem."))), "image/png"));
}
