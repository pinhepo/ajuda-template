import { CIDADE_DO_LOCAL, DOACAO, LOCAL_NOME, MARCA, PELO_PACIENTE, SITE_CURTO } from "./campanha";
// Card animado de agradecimento (para postar nas redes): desenha num <canvas> o quadro do instante `t`.
// É uma função pura do tempo: a mesma serve para a prévia, para gravar o vídeo e para exportar uma imagem.
//
// A cena é uma nuvem de cartões flutuando em névoa, com a câmera avançando por dentro dela: os cartões com
// nome passam perto, um depois do outro; no fim todos se juntam num coração em mosaico e entra a chamada.

export type Formato = "story" | "feed";

export interface Cartao {
  formato: Formato;
  /** Primeiros nomes que passam em destaque (não precisa ser todo mundo). */
  nomes: string[];
  /** Quantas pessoas já doaram: é o número que aparece e o tamanho do coração do final. */
  jaDoaram: number;
  /** Mostra "+" na frente do número ("+90"). */
  mais: boolean;
  /** Quantas pessoas estão na lista para doar; 0 esconde. */
  naLista: number;
  /** Pilhas de fontes do site (vêm das variáveis CSS do next/font). */
  fontes: { titulo: string; texto: string; mono: string };
}

export const TAMANHO: Record<Formato, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  feed: { w: 1080, h: 1350 },
};

const PAPEL = "#efe9dd";
const FOLHA = "#fbf8f1";
const TINTA = "#17130f";
const CINZA = "#6f685c";
const TOMATE = "#e2492b";
const AMARELO = "#d9a23a";
const FORTES = [TOMATE, TINTA, "#2f7353", AMARELO, "#2f5d73", "#b8361d"];
const CLARAS = ["#f1cfc4", "#e3d3ad", "#c9ddd0", "#cfdde6", FOLHA];
/** Cores do mosaico do coração: puxa para o vermelho, para ler como coração de longe. */
const DO_CORACAO = [TOMATE, TOMATE, TOMATE, "#b8361d", "#b8361d", TINTA, "#2f7353", AMARELO, "#2f5d73", "#ef7a5f"];
const tintaSobre = (cor: string) => (cor === AMARELO || CLARAS.includes(cor) ? TINTA : FOLHA);

/** Posições (frações da altura) de cada formato. No story, tudo fica fora das faixas que o Instagram cobre. */
const LEIAUTE = {
  story: {
    selo: 0.085,
    coracaoIntro: [0.36, 165], coracaoTopo: [0.148, 46],
    tituloIntro: [0.545, 236], tituloTopo: [0.222, 104],
    subIntro: 0.6,
    numero: [0.775, 168], rotulo: 0.812,
    cartaoNome: [380, 460], faixas: [-380, -40, 290],
    fimCoracao: [0.3, 300], fimNumeros: [0.535, 128], fimTexto: [0.69, 200], fimLinha: 0.735, fimBotao: 0.795,
  },
  feed: {
    selo: 0.058,
    coracaoIntro: [0.33, 125], coracaoTopo: [0.118, 38],
    tituloIntro: [0.55, 200], tituloTopo: [0.2, 88],
    subIntro: 0.625,
    numero: [0.875, 136], rotulo: 0.922,
    cartaoNome: [330, 400], faixas: [-260, -20, 205],
    fimCoracao: [0.265, 212], fimNumeros: [0.545, 104], fimTexto: [0.735, 156], fimLinha: 0.79, fimBotao: 0.87,
  },
} as const;

const T_INTRO = 2.6;
const T_FIM = 6.2;
/** Velocidade da câmera no mergulho e distância entre um nome e o seguinte (a distância 1 mostra o cartão no tamanho natural). */
const VELOCIDADE = 0.85;
const ENTRE_NOMES = 0.36;
/** Profundidade do laço dos cartões de fundo: quem passa pela câmera volta lá no fundo, já dentro da névoa. */
const FUNDO = 6.5;

// ---------- matemática da animação ----------
const lim = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const suave = (x: number) => {
  const k = lim(x);
  return k * k * (3 - 2 * k);
};
const saida = (x: number) => 1 - Math.pow(1 - lim(x), 3);
const mola = (x: number) => {
  const k = lim(x);
  const c = 1.70158 * 1.4;
  return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
};
/** Batida de coração: duas pulsadas curtas por ciclo. */
const batida = (t: number) => {
  const f = (t * 1.15) % 1;
  const p = (c: number) => Math.exp(-Math.pow((f - c) / 0.06, 2));
  return p(0.1) + 0.6 * p(0.3);
};

// ---------- coração ----------
/** Contorno do coração (curva clássica), em coordenadas de -1 a 1, y para baixo. */
const CONTORNO: [number, number][] = Array.from({ length: 96 }, (_, i) => {
  const a = (i / 96) * Math.PI * 2;
  const x = 16 * Math.pow(Math.sin(a), 3);
  const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
  return [x / 16, -(y + 2.5) / 16];
});

function dentro(x: number, y: number, escala = 1) {
  let d = false;
  for (let i = 0, j = CONTORNO.length - 1; i < CONTORNO.length; j = i++) {
    const [xi, yi] = [CONTORNO[i][0] * escala, CONTORNO[i][1] * escala];
    const [xj, yj] = [CONTORNO[j][0] * escala, CONTORNO[j][1] * escala];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

/**
 * Pelo menos `minimo` pontos espalhados (em colmeia) dentro do coração, de cima para baixo.
 * A colmeia é simétrica em relação ao meio e começa pela ponta de baixo, para o desenho ler como coração.
 */
function pontosDoCoracao(minimo: number): { pontos: [number, number][]; passo: number } {
  let passo = 0.5;
  for (let k = 0; k < 240; k++) {
    const pontos: [number, number][] = [];
    for (let linha = 0, y = 0.86 - passo * 0.35; y >= -1.0; linha++, y -= passo * 0.87) {
      const desloca = linha % 2 ? passo / 2 : 0;
      for (let c = -12; c <= 12; c++) {
        const x = c * passo + desloca;
        if (Math.abs(x) <= 1.1 && dentro(x, y, 0.95) && dentro(x, y + passo * 0.3, 1) && dentro(x, y - passo * 0.3, 1)) pontos.push([x, y]);
      }
    }
    if (pontos.length >= minimo) return { pontos: pontos.sort((a, b) => a[1] - b[1] || a[0] - b[0]), passo };
    passo *= 0.975;
  }
  return { pontos: [[0, 0]], passo: 0.3 };
}

function coracao(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, alfa = 1, sombra = true) {
  if (alfa <= 0 || s <= 0) return;
  ctx.save();
  ctx.globalAlpha = alfa;
  if (sombra) {
    ctx.fillStyle = "rgba(23,19,15,0.10)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 1.08, s * 0.62, s * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  CONTORNO.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * s, cy + y * s) : ctx.moveTo(cx + x * s, cy + y * s)));
  ctx.closePath();
  const g = ctx.createRadialGradient(cx - s * 0.35, cy - s * 0.45, s * 0.05, cx, cy, s * 1.25);
  g.addColorStop(0, "#ff8468");
  g.addColorStop(0.45, TOMATE);
  g.addColorStop(1, "#c2371f");
  ctx.fillStyle = g;
  ctx.fill();
  // brilho
  ctx.globalAlpha = alfa * 0.28;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.ellipse(cx - s * 0.47, cy - s * 0.47, s * 0.2, s * 0.11, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------- texto ----------
function espacado(ctx: CanvasRenderingContext2D, px: number) {
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${px}px`;
}

/** Diminui a fonte até o texto caber na largura. */
function caber(ctx: CanvasRenderingContext2D, texto: string, peso: number, tamanho: number, familia: string, largura: number) {
  let t = tamanho;
  ctx.font = `${peso} ${t}px ${familia}`;
  while (t > 10 && ctx.measureText(texto).width > largura) {
    t *= 0.94;
    ctx.font = `${peso} ${t}px ${familia}`;
  }
  return t;
}

// ---------- cena ----------
/** Número "aleatório" fixo de 0 a 1 para o cartão `i` (o vídeo sai igual toda vez). */
function sorte(i: number, k: number) {
  let x = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b);
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d);
  x ^= x >>> 12;
  x = Math.imul(x, 0x297a2d39);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

interface Peca {
  /** Posição no mundo: x e y em pixels do tamanho natural, z em distâncias. */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  cor: string;
  corCoracao: string;
  nome?: string;
  /** 0 = liso, 1 = coração, 2 = gota. */
  simbolo: number;
}

interface Cena {
  pecas: Peca[];
  /** Quantas peças entram no coração do final (as outras somem na névoa). */
  noCoracao: number;
  vagas: [number, number][];
  passo: number;
  saida: number;
  total: number;
  camera: (t: number) => number;
}

const cenas = new WeakMap<Cartao, Cena>();

function cena(c: Cartao): Cena {
  const pronta = cenas.get(c);
  if (pronta) return pronta;
  const { w: W, h: H } = TAMANHO[c.formato];
  const L = LEIAUTE[c.formato];
  const n = c.nomes.length;
  const mergulho = Math.max(4, n * (ENTRE_NOMES / VELOCIDADE) + 2.2);
  const saidaEm = T_INTRO + mergulho;
  const total = saidaEm + T_FIM;

  // a câmera anda devagar na abertura, acelera no mergulho e freia para o final
  const andar = (t: number) => 0.1 + (VELOCIDADE - 0.1) * suave((t - (T_INTRO - 0.8)) / 1.2) * (1 - suave((t - saidaEm + 0.3) / 1.2));
  const QPS = 30;
  const tabela = new Float32Array(Math.ceil(total * QPS) + 3);
  for (let i = 1; i < tabela.length; i++) tabela[i] = tabela[i - 1] + andar((i - 0.5) / QPS) / QPS;
  const camera = (t: number) => {
    const f = lim(t / total) * total * QPS;
    const i = Math.min(tabela.length - 2, Math.floor(f));
    return mix(tabela[i], tabela[i + 1], f - i);
  };

  const noCoracao = Math.round(Math.max(24, Math.min(120, c.jaDoaram || n)));
  const deFundo = Math.max(52, noCoracao - n);
  const pecas: Peca[] = [];

  // quem tem nome passa perto da câmera, alternando os lados e as alturas
  const primeiro = camera(T_INTRO + 0.3) + 1.7;
  for (let k = 0; k < n; k++) {
    const lado = k % 2 ? 1 : -1;
    pecas.push({
      x: lado * (215 + sorte(k, 1) * 45),
      y: L.faixas[(Math.floor(k / 2) + (k % 2)) % 3] + (sorte(k, 2) - 0.5) * 70,
      z: primeiro + k * ENTRE_NOMES,
      w: L.cartaoNome[0],
      h: L.cartaoNome[1],
      cor: FORTES[k % FORTES.length],
      corCoracao: DO_CORACAO[Math.floor(sorte(k, 3) * DO_CORACAO.length)],
      nome: c.nomes[k],
      simbolo: 1,
    });
  }
  // o resto é a multidão: cartões sem nome, em volta do caminho da câmera
  for (let i = 0; i < deFundo; i++) {
    const a = sorte(i, 11) * Math.PI * 2;
    const r = 330 + Math.pow(sorte(i, 12), 0.8) * 720;
    const lado = 150 + sorte(i, 13) * 150;
    const formato = [0.75, 1, 1.33][Math.floor(sorte(i, 14) * 3)];
    const clara = sorte(i, 15) < 0.3;
    const cor = clara ? CLARAS[Math.floor(sorte(i, 16) * CLARAS.length)] : FORTES[Math.floor(sorte(i, 16) * FORTES.length)];
    pecas.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r * (H / W) * 0.82,
      z: ((i + sorte(i, 17)) / deFundo) * FUNDO,
      w: formato > 1 ? lado * formato : lado,
      h: formato < 1 ? lado / formato : lado,
      cor,
      corCoracao: DO_CORACAO[Math.floor(sorte(i, 18) * DO_CORACAO.length)],
      simbolo: sorte(i, 19) < 0.6 ? 1 : sorte(i, 19) < 0.82 ? 2 : 0,
    });
  }

  const { pontos, passo } = pontosDoCoracao(noCoracao + Math.max(3, Math.round(noCoracao * 0.1)));
  const feita: Cena = { pecas, noCoracao: Math.min(noCoracao, pecas.length, pontos.length), vagas: pontos, passo, saida: saidaEm, total, camera };
  cenas.set(c, feita);
  return feita;
}

export function duracao(c: Cartao) {
  return cena(c).total;
}

/** Instante bom para uma imagem parada: o coração já formado, com os números e a chamada. */
export function instanteDaImagem(c: Cartao) {
  return cena(c).total;
}

// ---------- desenho das peças ----------
function coracaoPlano(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  CONTORNO.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * s, cy + y * s) : ctx.moveTo(cx + x * s, cy + y * s)));
  ctx.closePath();
  ctx.fill();
}

function gota(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 1.15);
  ctx.bezierCurveTo(cx + s * 0.25, cy - s * 0.55, cx + s * 0.8, cy - s * 0.1, cx + s * 0.8, cy + s * 0.35);
  ctx.arc(cx, cy + s * 0.35, s * 0.8, 0, Math.PI);
  ctx.bezierCurveTo(cx - s * 0.8, cy - s * 0.1, cx - s * 0.25, cy - s * 0.55, cx, cy - s * 1.15);
  ctx.closePath();
  ctx.fill();
}

/**
 * Um cartão da nuvem, centrado em (x, y). `juntar` vai de 0 (cartão solto) a 1 (quadradinho do mosaico do coração):
 * no caminho ele perde o conteúdo e troca para a cor que tem no coração.
 */
function peca(ctx: CanvasRenderingContext2D, c: Cartao, p: Peca, x: number, y: number, w: number, h: number, alfa: number, juntar: number) {
  if (alfa <= 0.004 || w < 1.5) return;
  ctx.save();
  ctx.globalAlpha = alfa;
  const x0 = x - w / 2;
  const y0 = y - h / 2;
  if (w > 46 && alfa > 0.35) {
    ctx.shadowColor = `rgba(23,19,15,${0.2 * alfa})`;
    ctx.shadowBlur = Math.min(46, w * 0.09);
    ctx.shadowOffsetY = Math.min(22, w * 0.04);
  }
  ctx.fillStyle = p.cor;
  ctx.fillRect(x0, y0, w, h);
  ctx.shadowColor = "transparent";
  if (juntar > 0) {
    ctx.globalAlpha = alfa * juntar;
    ctx.fillStyle = p.corCoracao;
    ctx.fillRect(x0, y0, w, h);
    ctx.globalAlpha = alfa;
  }
  // luz vindo de cima, para o cartão não ficar chapado
  if (w > 24) {
    const g = ctx.createLinearGradient(x0, y0, x0 + w * 0.6, y0 + h);
    g.addColorStop(0, "rgba(255,255,255,0.16)");
    g.addColorStop(0.6, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
  }
  const conteudo = alfa * (1 - suave(juntar / 0.5));
  if (conteudo > 0.01 && w > 26) {
    const cor = p.nome ? tintaSobre(p.cor) : CLARAS.includes(p.cor) ? TOMATE : tintaSobre(p.cor);
    ctx.globalAlpha = conteudo;
    ctx.fillStyle = cor;
    if (p.nome) {
      const k = w / p.w;
      ctx.textBaseline = "alphabetic";
      if (w > 150) {
        ctx.textAlign = "left";
        espacado(ctx, 3 * k);
        ctx.font = `700 ${21 * k}px ${c.fontes.mono}`;
        ctx.globalAlpha = conteudo * 0.82;
        ctx.fillText("DOOU PLAQUETAS", x0 + 30 * k, y0 + 54 * k);
        ctx.globalAlpha = conteudo;
      }
      coracaoPlano(ctx, x0 + w - 52 * k, y0 + 46 * k, 20 * k);
      espacado(ctx, 0);
      ctx.textAlign = "left";
      const nome = p.nome.toLocaleUpperCase("pt-BR");
      const t = caber(ctx, nome, 400, p.h * 0.3 * k, c.fontes.titulo, w - 60 * k);
      ctx.fillText(nome, x0 + 30 * k, y0 + h - 36 * k - t * 0.02);
    } else if (p.simbolo === 1) coracaoPlano(ctx, x, y + Math.min(w, h) * 0.03, Math.min(w, h) * 0.2);
    else if (p.simbolo === 2) gota(ctx, x, y + Math.min(w, h) * 0.04, Math.min(w, h) * 0.16);
  }
  ctx.restore();
}

/** Faixa de névoa (cor do papel) que cobre a nuvem atrás de um texto. `de` e `ate` são alturas em pixels; some em `ate`. */
function nevoa(ctx: CanvasRenderingContext2D, W: number, de: number, ate: number, alfa: number) {
  if (alfa <= 0) return;
  const g = ctx.createLinearGradient(0, de, 0, ate);
  g.addColorStop(0, `rgba(239,233,221,${0.98 * alfa})`);
  g.addColorStop(0.68, `rgba(239,233,221,${0.93 * alfa})`);
  g.addColorStop(1, "rgba(239,233,221,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.min(de, ate), W, Math.abs(ate - de));
}

// ---------- quadro ----------
export function desenhar(ctx: CanvasRenderingContext2D, c: Cartao, t: number) {
  const { w: W, h: H } = TAMANHO[c.formato];
  const L = LEIAUTE[c.formato];
  const S = cena(c);
  t = Math.max(0, Math.min(S.total, t));
  const fim = t - S.saida; // segundos dentro do final (negativo antes dele)
  const numero = `${c.mais ? "+" : ""}${c.jaDoaram}`;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.shadowColor = "transparent";
  espacado(ctx, 0);

  // papel, mais claro no meio (é para lá que a névoa leva o olho)
  ctx.fillStyle = PAPEL;
  ctx.fillRect(0, 0, W, H);
  const luz = ctx.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, H * 0.62);
  luz.addColorStop(0, "rgba(251,248,241,0.95)");
  luz.addColorStop(1, "rgba(251,248,241,0)");
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, W, H);

  // ----- nuvem de cartões -----
  const cam = S.camera(t);
  const camX = Math.sin(t * 0.5) * 70;
  const camY = Math.sin(t * 0.37 + 1) * 46;
  const cx = W / 2;
  const cy = H * 0.455;
  const [hy, hr] = [H * L.fimCoracao[0], L.fimCoracao[1]];
  const lado = S.passo * hr * 0.86;
  const visiveis: { p: Peca; x: number; y: number; w: number; h: number; a: number; j: number; dz: number }[] = [];
  S.pecas.forEach((p, i) => {
    let dz: number;
    let a: number;
    if (p.nome) {
      dz = p.z - cam;
      a = dz < 0.6 || dz > 6 ? 0 : suave((dz - 0.64) / 0.13) * Math.pow(1 - suave((dz - 2.3) / 3.2), 1.2);
    } else {
      dz = ((((p.z - cam) % FUNDO) + FUNDO) % FUNDO) + 0.3;
      a = suave((dz - 0.3) / 0.4) * Math.pow(1 - suave((dz - 1.9) / (FUNDO - 2)), 1.25);
    }
    let s = 1 / Math.max(0.3, dz);
    // no final, quem está colado na câmera encolhe antes de ir para o coração (senão cobre a tela inteira)
    if (fim > 0 && i < S.noCoracao) s = mix(s, Math.min(s, 0.9), suave(fim / 0.3));
    let x = cx + (p.x - camX) * s;
    let y = cy + (p.y - camY) * s;
    let w = p.w * s;
    let h = p.h * s;
    let j = 0;
    if (fim > 0) {
      if (i < S.noCoracao) {
        // vai para a sua vaga no coração
        j = suave((fim - 0.25 - (i / S.noCoracao) * 1.0) / 1.5);
        const [vx, vy] = S.vagas[i];
        const pulso = 1 + 0.05 * batida(t) * suave((fim - 2.8) / 0.6);
        x = mix(x, W / 2 + vx * hr * pulso, j);
        y = mix(y, hy + vy * hr * pulso - Math.sin(j * Math.PI) * 60, j);
        w = mix(w, lado * pulso, j);
        h = mix(h, lado * pulso, j);
        a = mix(a, 1, suave(j / 0.5));
      } else a *= 1 - suave(fim / 1.1);
    }
    if (a > 0.004) visiveis.push({ p, x, y, w, h, a, j, dz: j > 0.5 ? -1 : dz });
  });
  visiveis.sort((u, v) => v.dz - u.dz);
  for (const v of visiveis) peca(ctx, c, v.p, v.x, v.y, v.w, v.h, v.a, v.j);

  // vagas que ainda faltam no coração: tracejadas, pulsando
  if (fim > 2.3) {
    for (let i = S.noCoracao; i < S.vagas.length; i++) {
      const k = saida((fim - 2.3 - (i - S.noCoracao) * 0.05) / 0.5);
      if (k <= 0) continue;
      const [vx, vy] = S.vagas[i];
      const q = lado * (0.9 + 0.06 * Math.sin(t * 5 + i));
      ctx.save();
      ctx.globalAlpha = k * (0.75 + 0.25 * Math.sin(t * 5 + i * 1.7));
      ctx.strokeStyle = TOMATE;
      ctx.lineWidth = Math.max(3, lado * 0.1);
      ctx.setLineDash([lado * 0.2, lado * 0.14]);
      ctx.strokeRect(W / 2 + vx * hr - q / 2, hy + vy * hr - q / 2, q, q);
      ctx.restore();
    }
  }

  // ----- névoa atrás dos textos -----
  const abre = 1 - suave((t - (T_INTRO - 0.7)) / 0.9); // 1 na abertura, 0 no mergulho
  const noMergulho = suave((t - T_INTRO + 0.2) / 0.6) * (1 - suave(fim / 0.6));
  nevoa(ctx, W, 0, H * (L.tituloTopo[0] + 0.13), 1 - suave((fim - 0.2) / 0.8) * 0.45);
  nevoa(ctx, W, H, H * (L.numero[0] - 0.27), noMergulho);
  if (abre > 0) {
    const meio = H * mix(L.coracaoIntro[0], L.subIntro, 0.55);
    const halo = ctx.createRadialGradient(W / 2, meio, 0, W / 2, meio, W * 0.78);
    halo.addColorStop(0, `rgba(239,233,221,${0.95 * abre})`);
    halo.addColorStop(0.6, `rgba(239,233,221,${0.8 * abre})`);
    halo.addColorStop(1, "rgba(239,233,221,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
  }
  if (fim > 0) nevoa(ctx, W, H, H * (L.fimNumeros[0] - 0.12), suave(fim / 1.2));

  // ----- selo -----
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = TINTA;
  espacado(ctx, 7);
  ctx.font = `700 26px ${c.fontes.mono}`;
  const selo = MARCA.toUpperCase();
  const largo = ctx.measureText(selo).width;
  ctx.fillText(selo, W / 2 + 14, H * L.selo);
  ctx.fillStyle = TOMATE;
  ctx.beginPath();
  ctx.arc(W / 2 + 14 - largo / 2 - 20, H * L.selo - 9, 8, 0, Math.PI * 2);
  ctx.fill();
  espacado(ctx, 0);

  // ----- coração + OBRIGADO!: grandes na abertura, sobem para o topo no mergulho e saem no final -----
  const k = suave((t - (T_INTRO - 0.7)) / 0.9);
  const some = 1 - suave(fim / 0.7);
  if (some > 0) {
    const cyC = H * mix(L.coracaoIntro[0], L.coracaoTopo[0], k);
    const cs = mix(L.coracaoIntro[1], L.coracaoTopo[1], k) * mola(t / 0.7) * (1 + 0.07 * batida(t));
    coracao(ctx, W / 2, cyC, cs, some, false);

    const ty = H * mix(L.tituloIntro[0], L.tituloTopo[0], k);
    const tt = mix(L.tituloIntro[1], L.tituloTopo[1], k);
    ctx.textAlign = "left";
    ctx.font = `400 ${tt}px ${c.fontes.titulo}`;
    const letras = "OBRIGADO!".split("");
    const larguras = letras.map((l) => ctx.measureText(l).width);
    let x = W / 2 - larguras.reduce((a, b) => a + b, 0) / 2;
    letras.forEach((l, i) => {
      const e = mola((t - 0.35 - i * 0.055) / 0.5);
      ctx.globalAlpha = lim((t - 0.35 - i * 0.055) / 0.2) * some;
      ctx.fillStyle = l === "!" ? TOMATE : TINTA;
      ctx.fillText(l, x, ty + (1 - e) * tt * 0.5);
      x += larguras[i];
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";

    const aSub = saida((t - 1.0) / 0.5) * (1 - suave(k / 0.4));
    if (aSub > 0) {
      ctx.globalAlpha = aSub;
      ctx.fillStyle = TINTA;
      caber(ctx, `a quem já doou ${DOACAO}`, 600, 50, c.fontes.texto, W * 0.84);
      ctx.fillText(`a quem já doou ${DOACAO}`, W / 2, H * L.subIntro);
      ctx.fillStyle = CINZA;
      ctx.font = `500 40px ${c.fontes.texto}`;
      ctx.fillText(`${PELO_PACIENTE}, no ${LOCAL_NOME}`, W / 2, H * L.subIntro + 62);
      ctx.globalAlpha = 1;
    }
  }

  // ----- contador do mergulho -----
  if (noMergulho > 0 && c.jaDoaram > 0) {
    const conta = Math.round(c.jaDoaram * saida((t - T_INTRO + 0.4) / Math.max(1.5, (S.saida - T_INTRO) * 0.8)));
    ctx.globalAlpha = noMergulho;
    ctx.fillStyle = TINTA;
    ctx.font = `400 ${L.numero[1]}px ${c.fontes.titulo}`;
    ctx.fillText(`${c.mais && conta >= c.jaDoaram ? "+" : ""}${conta}`, W / 2, H * L.numero[0]);
    ctx.font = `600 44px ${c.fontes.texto}`;
    ctx.fillText(c.jaDoaram === 1 ? `pessoa já doou ${DOACAO}` : `pessoas já doaram ${DOACAO}`, W / 2, H * L.rotulo);
    ctx.globalAlpha = 1;
  }

  // ----- final: números, FALTA VOCÊ. e o endereço -----
  if (fim > 1.7) {
    const colunas: { valor: number; prefixo: string; rotulo: string }[] = [];
    if (c.jaDoaram > 0) colunas.push({ valor: c.jaDoaram, prefixo: c.mais ? "+" : "", rotulo: "JÁ DOARAM" });
    if (c.naLista > 0) colunas.push({ valor: c.naLista, prefixo: "", rotulo: "NA LISTA PARA DOAR" });
    colunas.forEach((col, i) => {
      const e = saida((fim - 1.7 - i * 0.25) / 0.6);
      if (e <= 0) return;
      const x = colunas.length === 1 ? W / 2 : W * (i ? 0.72 : 0.28);
      const y = H * L.fimNumeros[0] + (1 - e) * 40;
      ctx.globalAlpha = e;
      ctx.fillStyle = i ? TINTA : TOMATE;
      ctx.font = `400 ${L.fimNumeros[1]}px ${c.fontes.titulo}`;
      ctx.fillText(`${col.prefixo}${Math.round(col.valor * e)}`, x, y);
      ctx.fillStyle = TINTA;
      espacado(ctx, 4);
      ctx.font = `700 25px ${c.fontes.mono}`;
      ctx.fillText(col.rotulo, x + 2, y + 50);
      espacado(ctx, 0);
    });
    if (colunas.length === 2) {
      const e = saida((fim - 1.9) / 0.5);
      ctx.globalAlpha = e * 0.25;
      ctx.fillStyle = TINTA;
      ctx.fillRect(W / 2 - 1.5, H * L.fimNumeros[0] - L.fimNumeros[1] * 0.78, 3, L.fimNumeros[1] * 0.78 + 56);
    }
    ctx.globalAlpha = 1;

    const e1 = mola((fim - 2.9) / 0.55);
    const a1 = lim((fim - 2.9) / 0.22);
    if (a1 > 0) {
      const tam = L.fimTexto[1];
      ctx.font = `400 ${tam}px ${c.fontes.titulo}`;
      const a = "FALTA ";
      const b = "VOCÊ.";
      const total = ctx.measureText(a + b).width;
      const x0 = W / 2 - total / 2;
      const y = H * L.fimTexto[0] + (1 - e1) * 70;
      ctx.textAlign = "left";
      ctx.globalAlpha = a1;
      ctx.fillStyle = TINTA;
      ctx.fillText(a, x0, y);
      ctx.fillStyle = TOMATE;
      ctx.fillText(b, x0 + ctx.measureText(a).width, y);
      ctx.textAlign = "center";
    }
    const a2 = saida((fim - 3.4) / 0.5);
    if (a2 > 0) {
      ctx.globalAlpha = a2;
      ctx.fillStyle = TINTA;
      caber(ctx, `Doe ${DOACAO} ${PELO_PACIENTE} · ${LOCAL_NOME}`, 600, 40, c.fontes.texto, W * 0.86);
      ctx.fillText(`Doe ${DOACAO} ${PELO_PACIENTE} · ${LOCAL_NOME}`, W / 2, H * L.fimLinha);
    }
    const a3 = saida((fim - 3.8) / 0.5);
    if (a3 > 0) {
      const y = H * L.fimBotao;
      const [bw, bh] = [620, 104];
      ctx.globalAlpha = a3;
      ctx.fillStyle = TINTA;
      ctx.beginPath();
      ctx.roundRect(W / 2 - bw / 2, y - bh / 2 + (1 - a3) * 30, bw, bh, bh / 2);
      ctx.fill();
      ctx.fillStyle = FOLHA;
      espacado(ctx, 4);
      ctx.font = `700 38px ${c.fontes.mono}`;
      ctx.fillText(SITE_CURTO, W / 2 + 2, y + 13 + (1 - a3) * 30);
      espacado(ctx, 0);
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}
