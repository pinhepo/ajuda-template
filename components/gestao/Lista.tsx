"use client";

// Peças comuns das listas da gestão (12.44):
// - BarraLista: busca + botão de filtro (abre um painel) + botão de adicionar, numa linha só;
// - MenuRapido: tocar na linha de uma pessoa abre as ações rápidas (trocar dia, carona, WhatsApp, excluir…).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { avisoTrocaDia, mensagemWhats, passageirosDe, resumoDoDia, textoTransporte } from "@/lib/gestao";
import { dirigeNoDia, ofereceCarona, podeDirigir } from "@/lib/regras";
import type { Db, Pessoa } from "@/lib/tipos";
import { ddmm, diaDaSemana, linkWhats, mascaraFone } from "@/lib/util";
import { Dica, Flutuante, Icone, mudouPeloSite, useBalao, type Agir, type NomeIcone } from "./comum";
import { confirmar } from "./confirmar";
import type { Edicao } from "./Painel";

// ---------- Barra: busca · filtro · adicionar ----------

export function BarraLista({
  busca,
  aoBuscar,
  placeholder,
  ativos,
  filtros,
  limpar,
  info,
  novo,
}: {
  busca: string;
  aoBuscar: (v: string) => void;
  placeholder: string;
  /** Quantos filtros estão ligados (aparece no botão). */
  ativos: number;
  /** Conteúdo do painel de filtros. */
  filtros?: React.ReactNode;
  limpar?: () => void;
  /** Legenda/explicação: fica atrás do ícone ⓘ. */
  info?: React.ReactNode;
  novo?: { rotulo: string; aoClicar: () => void };
}) {
  const { aberto, setAberto, ref, balao } = useBalao<HTMLButtonElement>();
  return (
    <div className="g-barra-lista">
      <label className="g-busca-linha">
        <Icone nome="busca" tam={17} />
        <input type="search" inputMode="search" value={busca} placeholder={placeholder} aria-label="Buscar" onChange={(e) => aoBuscar(e.target.value)} />
      </label>
      {filtros && (
        <button
          ref={ref}
          type="button"
          className={`g-botao-icone${ativos ? " on" : ""}`}
          aria-expanded={aberto}
          aria-label={ativos ? `Filtros (${ativos} ligados)` : "Filtros"}
          title="Filtros"
          onClick={() => setAberto(!aberto)}
        >
          <Icone nome="filtro" tam={18} />
          {ativos > 0 && <b>{ativos}</b>}
        </button>
      )}
      {info && <Dica rotulo="O que significam as cores">{info}</Dica>}
      {novo && (
        <button type="button" className="botao botao-mini g-barra-novo" onClick={novo.aoClicar} title={novo.rotulo}>
          <Icone nome="mais" tam={16} />
          <span>{novo.rotulo}</span>
        </button>
      )}
      {aberto && filtros && (
        <Flutuante ancora={ref} balao={balao} className="g-painel-filtros" role="dialog">
          <span className="g-pf-topo">
            <b>Filtros</b>
            {ativos > 0 && limpar && (
              <button type="button" className="g-link" onClick={limpar}>
                Limpar
              </button>
            )}
          </span>
          {filtros}
        </Flutuante>
      )}
    </div>
  );
}

/** Chips de escolha única dentro do painel de filtros. */
export function ChipsFiltro<T extends string>({
  titulo,
  valor,
  opcoes,
  aoMudar,
}: {
  titulo: string;
  valor: T;
  opcoes: { valor: T; rotulo: string; n?: number; alerta?: boolean }[];
  aoMudar: (v: T) => void;
}) {
  return (
    <span className="g-pf-grupo">
      <span className="g-pf-titulo">{titulo}</span>
      <span className="g-chips">
        {opcoes.map((o) => (
          <button
            key={o.valor}
            type="button"
            className={`g-chip${valor === o.valor ? " on" : ""}${o.alerta && o.n ? " alerta" : ""}`}
            aria-pressed={valor === o.valor}
            onClick={() => aoMudar(o.valor)}
          >
            {o.rotulo}
            {o.n !== undefined && <b>{o.n}</b>}
          </button>
        ))}
      </span>
    </span>
  );
}

// ---------- Menu rápido da linha ----------

export interface ItemMenu {
  rotulo: string;
  icone?: NomeIcone;
  dica?: string;
  perigo?: boolean;
  desligado?: boolean;
  /** Abre uma lista dentro do menu (ex.: escolher o dia). */
  pagina?: { titulo: string; itens: ItemMenu[]; conteudo?: (fechar: () => void) => React.ReactNode };
  acao?: () => void | Promise<unknown>;
  href?: string;
}

export interface Secao {
  itens: ItemMenu[];
}

const ehCelular = () => typeof window !== "undefined" && (window.innerWidth < 640 || window.matchMedia("(pointer: coarse)").matches);

/**
 * Menu rápido de uma linha (12.47): no computador, botão direito do mouse (abre onde está o mouse)
 * e clique comum abre a ficha; no celular, tocar na linha abre o menu. O "⋯" abre nos dois.
 */
export function useMenuLinha(aoClicar?: (p: Pessoa) => void) {
  const [menu, setMenu] = useState<{ p: Pessoa; x: number; y: number; direita?: boolean } | null>(null);
  const linha = (p: Pessoa) => ({
    onClick: (e: React.MouseEvent) => {
      // 12.50: cliques dentro de balões (portal) sobem pela árvore do React: ignora.
      if (!(e.currentTarget as Node).contains(e.target as Node)) return;
      if ((e.target as HTMLElement).closest("a, button, input, select, label, textarea")) return;
      if (ehCelular() || !aoClicar) setMenu({ p, x: e.clientX, y: e.clientY });
      else aoClicar(p);
    },
    onContextMenu: (e: React.MouseEvent) => {
      if (!(e.currentTarget as Node).contains(e.target as Node)) return;
      if ((e.target as HTMLElement).closest("a, input, textarea")) return;
      e.preventDefault();
      setMenu({ p, x: e.clientX, y: e.clientY });
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " " && e.key !== "ContextMenu") return;
      if ((e.target as HTMLElement) !== e.currentTarget) return;
      e.preventDefault();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      setMenu({ p, x: r.left + 24, y: r.bottom });
    },
  });
  return {
    menu,
    linha,
    fechar: () => setMenu(null),
    // Pelo "⋯": o menu sai alinhado pela direita com o botão, logo abaixo dele.
    abrirEm: (p: Pessoa, el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      setMenu({ p, x: r.right, y: r.bottom, direita: true });
    },
  };
}

/** Botão "⋯" no fim da linha (com o ponto vermelho de "mudou pelo site"). */
export function BotaoMais({ p, aoClicar }: { p: Pessoa; aoClicar: (el: HTMLElement) => void }) {
  const novo = mudouPeloSite(p);
  return (
    <button
      type="button"
      className="g-mais-linha"
      aria-label={`Ações de ${p.nome}`}
      title={novo ? `Mudou pelo site: ${novo.texto}` : "Ações"}
      onClick={(e) => aoClicar(e.currentTarget)}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="5.5" cy="12" r="1.8" fill="currentColor" />
        <circle cx="12" cy="12" r="1.8" fill="currentColor" />
        <circle cx="18.5" cy="12" r="1.8" fill="currentColor" />
      </svg>
      {novo && <i className="g-ponto-novo" aria-label="mudou pelo site nas últimas 24 horas" />}
    </button>
  );
}

export function MenuRapido({
  titulo,
  subtitulo,
  secoes,
  x,
  y,
  direita,
  fechar,
}: {
  titulo: string;
  subtitulo?: string;
  secoes: Secao[];
  x: number;
  y: number;
  /** x é a borda direita do menu (aberto pelo "⋯"). */
  direita?: boolean;
  fechar: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  // 12.52: guarda qual subpágina está aberta (pelo rótulo) e a monta de novo a cada atualização,
  // para listas e contagens não ficarem velhas.
  const [paginaDe, setPaginaDe] = useState<string | null>(null);
  const pagina = paginaDe ? (secoes.flatMap((s) => s.itens).find((i) => i.pagina && i.rotulo === paginaDe)?.pagina ?? null) : null;
  const setPagina = (i: ItemMenu | null) => setPaginaDe(i ? i.rotulo : null);
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden" });
  const celular = typeof window !== "undefined" && window.innerWidth < 640;

  useEffect(() => {
    const fora = (e: MouseEvent) => !caixa.current?.contains(e.target as Node) && fechar();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (paginaDe ? setPagina(null) : fechar());
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [fechar, paginaDe]);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    if (celular) return setPos({});
    const w = el.offsetWidth;
    const h = Math.min(el.scrollHeight, window.innerHeight - 24);
    const left = Math.max(8, Math.min(direita ? x - w : x, window.innerWidth - w - 8));
    // Abaixo do ponto se couber; senão acima; senão o mais perto possível, sem sair da tela.
    const top = y + 4 + h + 8 <= window.innerHeight ? y + 4 : y - h - 4 >= 8 ? y - h - 4 : Math.max(8, window.innerHeight - h - 8);
    setPos({ left, top, maxHeight: window.innerHeight - 16 });
    el.querySelector<HTMLElement>("button:not(:disabled), a")?.focus({ preventScroll: true });
  }, [x, y, direita, paginaDe, celular]);

  const rodar = async (i: ItemMenu) => {
    if (i.pagina) return setPagina(i);
    fechar();
    await i.acao?.();
  };
  const item = (i: ItemMenu, k: number) =>
    i.href ? (
      <a key={k} role="menuitem" href={i.href} target="_blank" rel="noopener noreferrer" onClick={fechar}>
        {i.icone && <Icone nome={i.icone} tam={17} />}
        <span>{i.rotulo}</span>
        {i.dica && <small>{i.dica}</small>}
      </a>
    ) : (
      <button key={k} type="button" role="menuitem" className={i.perigo ? "perigo" : ""} disabled={i.desligado} onClick={() => rodar(i)}>
        {i.icone && <Icone nome={i.icone} tam={17} />}
        <span>{i.rotulo}</span>
        {i.dica && <small>{i.dica}</small>}
        {i.pagina && <Icone nome="seta-d" tam={14} />}
      </button>
    );

  return createPortal(
    <>
      {celular && <div className="g-menu-fundo" aria-hidden="true" />}
      <div ref={caixa} className={`g-menu-rapido${celular ? " folha" : ""}`} role="menu" style={pos}>
        {pagina ? (
          <>
            <header>
              <button type="button" className="g-menu-voltar" onClick={() => setPagina(null)} aria-label="Voltar">
                <Icone nome="seta-e" tam={16} />
              </button>
              <b>{pagina.titulo}</b>
            </header>
            {pagina.conteudo ? (
              pagina.conteudo(fechar)
            ) : (
              <div className="g-menu-itens">{pagina.itens.length ? pagina.itens.map(item) : <p className="g-mudo">Nenhuma opção.</p>}</div>
            )}
          </>
        ) : (
          <>
            <header>
              <b>{titulo}</b>
              {subtitulo && <small>{subtitulo}</small>}
            </header>
            {secoes
              .filter((s) => s.itens.length)
              .map((s, k) => (
                <div key={k} className="g-menu-itens">
                  {s.itens.map(item)}
                </div>
              ))}
          </>
        )}
      </div>
    </>,
    document.body,
  );
}

// ---------- Ações de uma pessoa ----------

async function copiar(t: string) {
  try {
    await navigator.clipboard.writeText(t);
  } catch {
    /* sem permissão: ignora */
  }
}

/** Monta as seções do menu rápido de uma pessoa (doador ou motorista). */
export function acoesDaPessoa({
  db,
  p,
  hoje,
  usuario,
  agir,
  editar,
  abrirDia,
  verCarona,
  verMotorista,
}: {
  db: Db;
  p: Pessoa;
  hoje: string;
  usuario: string;
  agir: Agir;
  editar: (e: Edicao) => void;
  abrirDia?: (id: string) => void;
  /** Abre o dia já na parte das caronas (12.47). */
  verCarona?: (diaId: string) => void;
  /** Abre a pessoa na aba Motoristas; sem isto (já na aba Motoristas) aparecem as ações de motorista. */
  verMotorista?: (p: Pessoa) => void;
}): { titulo: string; subtitulo: string; secoes: Secao[] } {
  const futuros = db.config.dias.filter((d) => d.data >= hoje);
  const rotuloDia = (id: string) => {
    const d = db.config.dias.find((x) => x.id === id);
    return d ? `${diaDaSemana(d.data).slice(0, 3)} ${ddmm(d.data)}` : "";
  };
  const doa = !p.soMotorista;
  const leva = ofereceCarona(p);
  const secoes: Secao[] = [];

  // 1. Dia da doação
  if (doa) {
    const marcados = (id: string) => db.pessoas.filter((x) => x.diaMarcado === id && !x.soMotorista).length;
    const trocar = async (novo: string | null) => {
      const aviso = avisoTrocaDia(db, p, novo);
      if (aviso && !(await confirmar({ titulo: novo ? `Mudar ${p.nome} para ${rotuloDia(novo)}?` : `Tirar ${p.nome} do dia?`, texto: aviso.replace(/\n\nContinuar\?$/, ""), botao: "Continuar" })))
        return;
      await agir({ tipo: "pessoa.marcar", id: p.id, diaId: novo });
    };
    const itens: ItemMenu[] = [
      {
        rotulo: p.diaMarcado ? "Trocar de dia" : "Marcar um dia",
        icone: "calendario",
        dica: p.diaMarcado ? rotuloDia(p.diaMarcado) : "sem dia",
        pagina: {
          titulo: p.diaMarcado ? "Trocar para qual dia?" : "Marcar qual dia?",
          itens: [],
          conteudo: (fechar) => (
            <CalendarioDias
              dias={futuros.map((d) => ({ id: d.id, data: d.data, meta: d.meta, marcados: marcados(d.id) }))}
              atual={p.diaMarcado}
              escolher={(id) => {
                fechar();
                void trocar(id);
              }}
            />
          ),
        },
      },
    ];
    if (p.diaMarcado) {
      itens.push({ rotulo: "Mover para a reserva", icone: "fila", dica: "fica sem dia", acao: () => trocar(null) });
      if (abrirDia) itens.push({ rotulo: "Abrir o dia", icone: "painel", acao: () => abrirDia(p.diaMarcado!) });
      // 12.47: "Marcar que doou" saiu: o sistema organiza a logística; confirmar presença basta.
      itens.push(
        p.confirmado
          ? { rotulo: "Tirar confirmação", icone: "ok", acao: () => agir({ tipo: "pessoa.status", id: p.id, confirmado: false }) }
          : { rotulo: "Confirmar presença", icone: "ok", acao: () => agir({ tipo: "pessoa.status", id: p.id, confirmado: true }) },
      );
    }
    secoes.push({ itens });
  }

  // 2. Carona
  const carona: ItemMenu[] = [];
  // 12.47: pôr/tirar do carro e "vai por conta" ficam no dia (é delicado mexer por aqui); o menu só leva até lá.
  if (doa && p.precisaCarona && p.diaMarcado && verCarona) {
    const r = resumoDoDia(db, p.diaMarcado);
    const atual = r.vaiCom[p.id];
    carona.push({
      rotulo: "Ver carona",
      icone: "carro",
      dica: atual ? `com ${atual.nome.split(" ")[0]}` : r.carona.espera.includes(p.id) ? "em espera" : "sem carro ainda",
      acao: () => verCarona(p.diaMarcado!),
    });
  }
  if (leva && verMotorista) {
    const n = futuros.filter((d) => dirigeNoDia(p, d.id)).length;
    carona.push({
      rotulo: "Ver como motorista",
      icone: "carro",
      dica: p.disponibilidade === "fixo" ? "fixo" : p.disponibilidade === "combinar" ? "a combinar" : n ? `dirige em ${n} ${n === 1 ? "dia" : "dias"}` : "sem dia",
      acao: () => verMotorista(p),
    });
  }
  if (leva && !verMotorista) {
    const chamaveis = futuros.filter((d) => d.id !== p.diaMarcado && !dirigeNoDia(p, d.id));
    const dirige = futuros.filter((d) => d.id !== p.diaMarcado && dirigeNoDia(p, d.id));
    const podem = new Set(podeDirigir(p));
    carona.push(
      {
        rotulo: "Chamar para dirigir",
        icone: "carro",
        pagina: {
          titulo: "Em qual dia?",
          itens: chamaveis
            .sort((a, b) => Number(podem.has(b.id)) - Number(podem.has(a.id)) || a.data.localeCompare(b.data))
            .map((d) => ({
              rotulo: rotuloDia(d.id),
              dica: podem.has(d.id) ? "disse que pode" : undefined,
              acao: () => agir({ tipo: "motorista.escalar", id: p.id, diaId: d.id, escalado: true }),
            })),
        },
      },
      {
        rotulo: "Tirar de um dia",
        icone: "calendario",
        desligado: dirige.length === 0,
        pagina: {
          titulo: "Tirar de qual dia?",
          itens: dirige.map((d) => {
            const perdem = passageirosDe(db, p, d.id);
            return {
              rotulo: rotuloDia(d.id),
              dica: perdem.length ? `${perdem.length} sem carona` : undefined,
              perigo: perdem.length > 0,
              acao: async () => {
                if (perdem.length && !(await confirmar({ titulo: `Tirar ${p.nome} de ${rotuloDia(d.id)}?`, avisos: [`${perdem.map((x) => x.nome).join(", ")} ${perdem.length === 1 ? "fica" : "ficam"} sem carona.`], botao: "Tirar", perigo: true })))
                  return;
                await agir({ tipo: "motorista.escalar", id: p.id, diaId: d.id, escalado: false });
              },
            };
          }),
        },
      },
      {
        rotulo: "Disponibilidade",
        icone: "relogio",
        dica: p.disponibilidade === "fixo" ? "fixo" : p.disponibilidade === "combinar" ? "a combinar" : "dias escolhidos",
        pagina: {
          titulo: "Quando dirige",
          itens: (
            [
              ["dias", "Dias escolhidos"],
              ["fixo", "Fixo: todos os dias"],
              ["combinar", "A combinar"],
            ] as const
          ).map(([v, r]) => ({
            rotulo: r,
            icone: (p.disponibilidade ?? "dias") === v ? ("ok" as const) : undefined,
            acao: () => agir({ tipo: "pessoa.ajustar", id: p.id, campos: { disponibilidade: v } }),
          })),
        },
      },
    );
  }
  secoes.push({ itens: carona });

  // 3. Contato
  const contato: ItemMenu[] = [];
  if (p.whatsapp) {
    const proxDirige = futuros.find((d) => dirigeNoDia(p, d.id) && d.id !== p.diaMarcado)?.id;
    const msg = p.diaMarcado && !p.doou ? mensagemWhats(db, p, usuario) : proxDirige ? mensagemWhats(db, p, usuario, undefined, proxDirige) : null;
    if (msg) contato.push({ rotulo: "Mandar lembrete", icone: "whats", href: linkWhats(p.whatsapp, msg.texto) });
    contato.push({ rotulo: "Abrir conversa", icone: "whats", href: linkWhats(p.whatsapp) });
    contato.push({ rotulo: "Copiar número", icone: "copiar", dica: mascaraFone(p.whatsapp), acao: () => copiar(mascaraFone(p.whatsapp)) });
  }
  secoes.push({ itens: contato });

  // 4. Ficha
  secoes.push({
    itens: [
      { rotulo: "Editar ficha", icone: "lapis", acao: () => editar(p) },
      {
        rotulo: "Excluir cadastro",
        icone: "lixo",
        perigo: true,
        acao: async () => {
          const perdem = p.diaMarcado ? passageirosDe(db, p, p.diaMarcado) : [];
          const ok = await confirmar({
            titulo: `Excluir ${p.nome}?`,
            texto: "Sai do dia e das caronas.",
            avisos: perdem.length ? [`${perdem.map((x) => x.nome).join(", ")} ${perdem.length === 1 ? "fica" : "ficam"} sem carona.`] : [],
            botao: "Excluir",
            perigo: true,
          });
          if (ok) await agir({ tipo: "pessoa.remover", id: p.id });
        },
      },
    ],
  });

  const sub = [p.whatsapp ? mascaraFone(p.whatsapp) : "", doa ? (p.diaMarcado ? rotuloDia(p.diaMarcado) : "sem dia") : "", textoTransporte(p)].filter(Boolean).join(" · ");
  return { titulo: p.nome, subtitulo: sub, secoes };
}

// ---------- Calendário para trocar de dia (12.47) ----------

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Mês a mês, só os dias da campanha são clicáveis; mostra quantos já marcaram e se o dia está cheio. */
export function CalendarioDias({
  dias,
  atual,
  escolher,
}: {
  dias: { id: string; data: string; meta: number; marcados: number }[];
  atual: string | null;
  escolher: (id: string) => void;
}) {
  const meses = Array.from(new Set(dias.map((d) => d.data.slice(0, 7)))).sort();
  const inicial = Math.max(0, meses.indexOf((dias.find((d) => d.id === atual)?.data ?? "").slice(0, 7)));
  const [i, setI] = useState(inicial);
  if (meses.length === 0) return <p className="g-mudo g-cal-vazio">Nenhum dia da campanha pela frente.</p>;
  const mes = meses[Math.min(i, meses.length - 1)];
  const [ano, m] = mes.split("-").map(Number);
  const primeiro = new Date(Date.UTC(ano, m - 1, 1)).getUTCDay();
  const total = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const porData = new Map(dias.map((d) => [d.data, d]));
  const celulas: (number | null)[] = [...Array(primeiro).fill(null), ...Array.from({ length: total }, (_, k) => k + 1)];
  return (
    <div className="g-cal-troca">
      <div className="g-cal-cab">
        <button type="button" aria-label="Mês anterior" disabled={i === 0} onClick={() => setI(i - 1)}>
          <Icone nome="seta-e" tam={16} />
        </button>
        <b>
          {MESES[m - 1]} {ano}
        </b>
        <button type="button" aria-label="Próximo mês" disabled={i >= meses.length - 1} onClick={() => setI(i + 1)}>
          <Icone nome="seta-d" tam={16} />
        </button>
      </div>
      <div className="g-cal-grade">
        {SEMANA.map((x, k) => (
          <span key={`s${k}`} className="g-cal-sem">
            {x}
          </span>
        ))}
        {celulas.map((n, k) => {
          if (!n) return <span key={k} />;
          const data = `${mes}-${String(n).padStart(2, "0")}`;
          const d = porData.get(data);
          if (!d) return <span key={k} className="g-cal-fora">{n}</span>;
          const cheio = d.meta > 0 && d.marcados >= d.meta;
          const eh = d.id === atual;
          return (
            <button
              key={k}
              type="button"
              className={`g-cal-dia${cheio ? " cheio" : ""}${eh ? " atual" : ""}`}
              disabled={eh}
              title={`${ddmm(d.data)}: ${d.marcados}${d.meta ? `/${d.meta}` : ""} marcados${cheio ? " (cheio)" : ""}`}
              onClick={() => escolher(d.id)}
            >
              <b>{n}</b>
              <small>{eh ? "atual" : d.meta ? `${d.marcados}/${d.meta}` : d.marcados}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
