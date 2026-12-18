"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TAMANHO, desenhar, duracao, instanteDaImagem, type Cartao, type Formato } from "@/lib/cartao";
import type { Db } from "@/lib/tipos";
import { curta, hojeSP, primeiroNome } from "@/lib/util";
import { DOACAO } from "@/lib/campanha";

/** Formatos de vídeo que as redes aceitam vêm primeiro (MP4); WebM é o plano B de navegadores antigos. */
const FORMATOS_DE_VIDEO = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Contagem da organização em 14/12/2026: mais de 90 pessoas já doaram (muitas antes de o site existir) e 150 estão
 * na lista. É só o valor inicial dos campos; quem monta o card corrige e o navegador guarda o que foi digitado.
 */
const CONTAGEM = { fora: 79, mais: true, naLista: 150 };
/** "Já doaram" = quem doou fora do site (digitado) + quem já está confirmado no site (conta sozinho). */
const GUARDADO = "ajuda.cartao.numeros2";
const GUARDADO_ANTIGO = "ajuda.cartao.numeros"; // versão em que o total era digitado
const QUANTOS = [12, 20, 30, 0]; // 0 = todos
/** A partir de quantos confirmados (“doou”) os nomes do card passam a sair só deles. */
const BASTA_CONFIRMADOS = 12;

/** `quantos` itens espalhados pela lista inteira (para aparecer gente de todos os dias, não só os primeiros). */
function espalhar<T>(lista: T[], quantos: number) {
  if (!quantos || lista.length <= quantos) return lista;
  return Array.from({ length: quantos }, (_, i) => lista[Math.round((i * (lista.length - 1)) / (quantos - 1))]);
}

/**
 * Card animado para agradecer quem já doou e chamar mais gente: uma nuvem de cartões, alguns com o primeiro nome.
 * Tudo é desenhado aqui no navegador; nada sai do painel até alguém baixar o vídeo ou a imagem.
 */
export default function Agradecimento({ db }: { db: Db }) {
  const [formato, setFormato] = useState<Formato>("story");
  // "passaram", "doou" ou o id de um dia. Com bastante gente confirmada ("doou"), os nomes já saem só dela.
  const [recorte, setRecorte] = useState<string>(() =>
    db.pessoas.filter((p) => p.doou && !p.soMotorista && p.nomeNoAgradecimento !== false).length >= BASTA_CONFIRMADOS ? "doou" : "passaram",
  );
  const [quantos, setQuantos] = useState(20);
  const [numeros, setNumeros] = useState(CONTAGEM);
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [tocando, setTocando] = useState(true);
  const [gravando, setGravando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [fontes, setFontes] = useState<Cartao["fontes"] | null>(null);

  const tela = useRef<HTMLCanvasElement>(null);
  const regua = useRef<HTMLInputElement>(null);
  const relogio = useRef({ t: 0, antes: 0 });
  const aoTerminar = useRef<null | (() => void)>(null);

  const dataDe = useMemo(() => new Map(db.config.dias.map((d) => [d.id, d.data])), [db.config.dias]);
  const hoje = hojeSP();
  const doadores = useMemo(() => db.pessoas.filter((p) => !p.soMotorista && !p.cancelado), [db.pessoas]);
  /** Quem já passou pelo dia marcado (ou já está marcado como "doou"), do primeiro ao último dia. */
  const passaram = useMemo(
    () =>
      doadores
        .filter((p) => p.diaMarcado && (p.doou || (dataDe.get(p.diaMarcado) ?? "9") <= hoje))
        .sort((a, b) => (dataDe.get(a.diaMarcado!) ?? "").localeCompare(dataDe.get(b.diaMarcado!) ?? "") || a.criadoEm.localeCompare(b.criadoEm)),
    [doadores, dataDe, hoje],
  );
  const marcados = passaram.filter((p) => p.doou);
  const peloSite = marcados.filter((p) => p.doouPeloSite).length;
  /** Quem pediu, em "Minha doação", para não aparecer com o nome: nunca entra no card. */
  const semNome = passaram.filter((p) => p.nomeNoAgradecimento === false).length;
  const naListaDoSite = doadores.length - passaram.length;
  const diasPassados = useMemo(
    () => db.config.dias.filter((d) => passaram.some((p) => p.diaMarcado === d.id)).sort((a, b) => b.data.localeCompare(a.data)),
    [db.config.dias, passaram],
  );
  /** Nomes cadastrados à mão (aba Agradecimento → Quem já doou) entram junto de quem passou pelo site. */
  const manuais = useMemo(() => (db.manuais ?? []).map((m) => ({ id: `m:${m.id}`, nome: m.nome })), [db.manuais]);
  const doSite = (recorte === "passaram" ? passaram : recorte === "doou" ? marcados : passaram.filter((p) => p.diaMarcado === recorte)).filter(
    (p) => p.nomeNoAgradecimento !== false,
  );
  const doRecorte: { id: string; nome: string }[] = [...(recorte === "passaram" || recorte === "doou" ? manuais : []), ...doSite];
  // Com total informado na gestão (ou nomes cadastrados), ele vale no lugar do campo deste navegador.
  const foraNaGestao = db.foraDoSite !== undefined || manuais.length > 0;
  const foraTotal = foraNaGestao ? Math.max(db.foraDoSite ?? 0, manuais.length) : numeros.fora || 0;
  const permitidos = doRecorte.filter((p) => !fora.has(p.id));
  const escolhidos = espalhar(permitidos, quantos);
  const noCard = new Set(escolhidos.map((p) => p.id));

  const totalDoaram = Math.max(0, Math.min(9999, Math.round(foraTotal) + marcados.length));

  const cartao = useMemo<Cartao | null>(() => {
    if (!fontes) return null;
    return {
      formato,
      nomes: escolhidos.map((p) => primeiroNome(p.nome)),
      jaDoaram: totalDoaram,
      mais: numeros.mais,
      naLista: Math.max(0, Math.min(9999, Math.round(numeros.naLista) || 0)),
      fontes,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontes, formato, numeros, totalDoaram, escolhidos.map((p) => p.id + p.nome).join("|")]);

  // Os números digitados ficam guardados neste navegador.
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(GUARDADO) ?? "null");
      const antigo = JSON.parse(localStorage.getItem(GUARDADO_ANTIGO) ?? "null");
      if (g && typeof g.fora === "number" && typeof g.naLista === "number") setNumeros({ fora: g.fora, mais: g.mais !== false, naLista: g.naLista });
      else if (antigo && typeof antigo.jaDoaram === "number" && typeof antigo.naLista === "number")
        // o total que ele tinha digitado continua igual: o que já está confirmado no site sai do "fora do site"
        setNumeros({ fora: Math.max(0, antigo.jaDoaram - marcados.length), mais: antigo.mais !== false, naLista: antigo.naLista });
    } catch {
      /* sem acesso ao armazenamento: fica o valor inicial */
    }
  }, []);
  function mudarNumeros(n: typeof CONTAGEM) {
    setNumeros(n);
    try {
      localStorage.setItem(GUARDADO, JSON.stringify(n));
    } catch {
      /* idem */
    }
  }

  // As fontes do site precisam estar carregadas antes de desenhar no canvas.
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const f = {
      titulo: `${css.getPropertyValue("--f-titulo").trim() || "Impact"}, Impact, sans-serif`,
      texto: `${css.getPropertyValue("--f-texto").trim() || "system-ui"}, system-ui, sans-serif`,
      mono: `${css.getPropertyValue("--f-mono").trim() || "monospace"}, ui-monospace, monospace`,
    };
    Promise.all([
      document.fonts.load(`400 80px ${f.titulo}`, "OBRIGADO"),
      document.fonts.load(`600 40px ${f.texto}`, DOACAO),
      document.fonts.load(`700 40px ${f.texto}`, DOACAO),
      document.fonts.load(`700 30px ${f.mono}`, "ajude"),
    ])
      .catch(() => undefined)
      .then(() => setFontes(f));
  }, []);

  // Laço de animação: avança o relógio, desenha e move a régua. Na gravação, roda uma vez do começo ao fim.
  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !cartao) return;
    const total = duracao(cartao);
    let quadro = 0;
    relogio.current.antes = performance.now();
    if (relogio.current.t > total) relogio.current.t = 0;
    const passo = (agora: number) => {
      const r = relogio.current;
      const dt = Math.min(0.1, (agora - r.antes) / 1000);
      r.antes = agora;
      if (tocando || aoTerminar.current) r.t += dt;
      if (r.t >= total) {
        if (aoTerminar.current) {
          r.t = total;
          desenhar(ctx, cartao, total);
          const fim = aoTerminar.current;
          aoTerminar.current = null;
          fim();
        } else if (r.t >= total + 1.2) r.t = 0; // segura o último quadro um instante e recomeça
      }
      desenhar(ctx, cartao, Math.min(r.t, total));
      if (regua.current && document.activeElement !== regua.current) regua.current.value = String(Math.min(r.t, total));
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [cartao, tocando]);

  async function gravarVideo() {
    const canvas = tela.current;
    if (!canvas || !cartao || gravando) return;
    const tipo = typeof MediaRecorder === "undefined" ? undefined : FORMATOS_DE_VIDEO.find((m) => MediaRecorder.isTypeSupported(m));
    if (!tipo) return setAviso("Este navegador não grava vídeo. Use o Chrome ou o Safari atualizados, ou baixe a imagem.");
    setAviso("");
    setGravando(true);
    try {
      const gravador = new MediaRecorder(canvas.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 10_000_000 });
      const partes: Blob[] = [];
      gravador.ondataavailable = (e) => e.data.size > 0 && partes.push(e.data);
      const parou = new Promise<void>((ok) => (gravador.onstop = () => ok()));
      relogio.current.t = 0;
      relogio.current.antes = performance.now();
      gravador.start();
      await new Promise<void>((ok) => (aoTerminar.current = ok));
      await new Promise((ok) => setTimeout(ok, 700)); // segura o quadro final
      gravador.stop();
      await parou;
      const mp4 = tipo.startsWith("video/mp4");
      baixar(new Blob(partes, { type: tipo.split(";")[0] }), `obrigado-${formato}.${mp4 ? "mp4" : "webm"}`);
      if (!mp4) setAviso("O vídeo saiu em WebM (este navegador não grava MP4). Para postar no Instagram, grave pelo Chrome ou Safari atualizados.");
    } catch (e) {
      console.error(e);
      setAviso("Não deu para gravar o vídeo neste navegador. Tente no Chrome, ou baixe a imagem.");
    } finally {
      aoTerminar.current = null;
      setGravando(false);
    }
  }

  function baixarImagem() {
    const canvas = tela.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !cartao) return;
    // a imagem parada é o quadro que está na tela (pause e arraste a régua para escolher outro)
    desenhar(ctx, cartao, Math.min(relogio.current.t, duracao(cartao)));
    canvas.toBlob((b) => b && baixar(b, `obrigado-${formato}.png`), "image/png");
  }

  const { w, h } = TAMANHO[formato];
  const total = cartao ? duracao(cartao) : 0;

  return (
    <section className="g-agradece">
      <div className="g-agradece-previa">
        <canvas ref={tela} width={w} height={h} className={formato} aria-label="Prévia do card de agradecimento" />
        {cartao && (
          <div className="g-agradece-regua">
            <button type="button" className="botao botao-mini botao-claro" disabled={gravando} onClick={() => setTocando((v) => !v)}>
              {tocando ? "Pausar" : "Tocar"}
            </button>
            <input
              ref={regua}
              type="range"
              min={0}
              max={total}
              step={0.01}
              defaultValue={0}
              disabled={gravando}
              aria-label="Posição da animação"
              onChange={(e) => {
                setTocando(false);
                relogio.current.t = Number(e.target.value);
              }}
            />
          </div>
        )}
      </div>

      <div className="g-agradece-opcoes">
        <h2 className="g-titulo">Card de agradecimento</h2>
        <p className="g-mudo">
          Um vídeo curto para postar: uma nuvem de cartões, um para cada pessoa que já doou. Alguns passam com o <b>primeiro nome</b>; no fim
          todos formam um coração e entra a chamada.
        </p>

        <div className="campo">
          <span>Formato</span>
          <div className="g-agradece-botoes">
            {(["story", "feed"] as Formato[]).map((f) => (
              <button key={f} type="button" className={`botao botao-mini${formato === f ? "" : " botao-claro"}`} disabled={gravando} onClick={() => setFormato(f)}>
                {f === "story" ? "Story / Status (9:16)" : "Feed (4:5)"}
              </button>
            ))}
          </div>
        </div>

        <div className="g-agradece-numeros">
          <label className="campo">
            <span>Doaram fora do site</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              value={foraNaGestao ? foraTotal : numeros.fora}
              disabled={gravando || foraNaGestao}
              title={foraNaGestao ? "Vem de “Quem já doou: nomes e número” (acima)" : undefined}
              onChange={(e) => mudarNumeros({ ...numeros, fora: Number(e.target.value) })}
            />
          </label>
          <label className="campo">
            <span>Na lista para doar</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              value={numeros.naLista}
              disabled={gravando}
              onChange={(e) => mudarNumeros({ ...numeros, naLista: Number(e.target.value) })}
            />
          </label>
          <label className="g-agradece-mais">
            <input type="checkbox" checked={numeros.mais} disabled={gravando} onChange={(e) => mudarNumeros({ ...numeros, mais: e.target.checked })} />
            Mostrar “+” (mais de {totalDoaram})
          </label>
        </div>
        <p className="g-mudo">
          “Já doaram” no card = {foraTotal} fora do site + {marcados.length} confirmados no site = <b>{totalDoaram}</b>. O número do site
          se atualiza sozinho{peloSite > 0 ? ` (${peloSite} marcado pela própria pessoa)` : ""}; só o de fora você informa (no campo acima ou em “Quem já doou: nomes e número”). Já passaram pelo dia marcado: {passaram.length}; na lista
          para doar, no site: {naListaDoSite}. Zero: o número não aparece.
        </p>

        <label className="campo">
          <span>Nomes: de quem</span>
          <select
            value={recorte}
            disabled={gravando}
            onChange={(e) => {
              setRecorte(e.target.value);
              setFora(new Set());
            }}
          >
            <option value="passaram">Quem já passou pelo dia marcado ({passaram.length})</option>
            <option value="doou">Só quem confirmou que doou ({marcados.length})</option>
            {diasPassados.map((d) => (
              <option key={d.id} value={d.id}>
                Só o dia {curta(d.data)} ({passaram.filter((p) => p.diaMarcado === d.id).length})
              </option>
            ))}
          </select>
        </label>

        {semNome > 0 && (
          <p className="g-mudo">
            {semNome === 1 ? "1 pessoa pediu" : `${semNome} pessoas pediram`} para não aparecer com o nome: {semNome === 1 ? "ela fica" : "elas ficam"} fora
            do card.
          </p>
        )}

        <div className="campo">
          <span>Quantos nomes passam</span>
          <div className="g-agradece-botoes">
            {QUANTOS.map((q) => (
              <button key={q} type="button" className={`botao botao-mini${quantos === q ? "" : " botao-claro"}`} disabled={gravando} onClick={() => setQuantos(q)}>
                {q || "Todos"}
              </button>
            ))}
          </div>
        </div>

        {doRecorte.length > 0 && (
          <div className="campo">
            <span>
              No card · {escolhidos.length} de {doRecorte.length} (toque para tirar alguém)
            </span>
            <div className="g-agradece-nomes">
              {doRecorte.map((p) => {
                const on = !fora.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={on ? (noCard.has(p.id) ? "on" : "reserva") : ""}
                    aria-pressed={on}
                    disabled={gravando}
                    title={p.nome}
                    onClick={() =>
                      setFora((s) => {
                        const n = new Set(s);
                        if (on) n.add(p.id);
                        else n.delete(p.id);
                        return n;
                      })
                    }
                  >
                    {primeiroNome(p.nome)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="g-agradece-botoes">
          <button type="button" className="botao" disabled={!cartao || gravando} onClick={gravarVideo}>
            {gravando ? `Gravando… ${Math.ceil(total)} s` : "Baixar vídeo"}
          </button>
          <button
            type="button"
            className="botao botao-claro"
            disabled={!cartao || gravando}
            onClick={() => {
              if (cartao && tocando) {
                // tocando: a imagem parada padrão é o final (coração formado + chamada)
                setTocando(false);
                relogio.current.t = instanteDaImagem(cartao);
                window.setTimeout(baixarImagem, 80);
              } else baixarImagem();
            }}
          >
            Baixar imagem
          </button>
        </div>
        {gravando && <p className="g-mudo">Deixe esta aba aberta e na frente até terminar: o vídeo é gravado enquanto a animação toca.</p>}
        {aviso && (
          <p className="erro" role="alert">
            {aviso}
          </p>
        )}
        <p className="g-mudo">
          Imagem: pause e arraste a régua para escolher o quadro; tocando, sai o quadro final (o coração formado).
        </p>
      </div>
    </section>
  );
}
