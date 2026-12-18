"use client";

// Peças pequenas reaproveitadas nas abas da gestão.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type MensagemWhats } from "@/lib/gestao";
import type { Db, Dia, Pessoa } from "@/lib/tipos";
import { HORAS_SAIDA, SAIDA_PADRAO, ddmm, diaDaSemana, foraDaJanela, hojeSP, linkWhats, mascaraFone, normalizarHora, soDigitos } from "@/lib/util";
import type { Acao } from "@/lib/gestao";
import CampoHora from "@/components/comum/CampoHora";
import { CIDADE_DE_SAIDA } from "@/lib/campanha";

/** "Hoje" (Brasília) que vira sozinho à meia-noite, mesmo com a gestão aberta. */
export function useHoje() {
  const [hoje, setHoje] = useState(hojeSP);
  useEffect(() => {
    const t = window.setInterval(() => setHoje(hojeSP()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return hoje;
}

/** Envia uma ação para /api/gestao/acao; devolve true se deu certo. */
export type Agir = (acao: Acao) => Promise<boolean>;
/** 12.52: o erro da última ação, para janelinhas por cima da página (que cobrem o aviso de erro) mostrarem. */
export const ultimoErro = { texto: "" };

/**
 * Abre/fecha um balão e fecha ao clicar/tocar fora (do botão e do balão) ou apertar Esc.
 * Rolar a página (ou a lista dentro do balão) NÃO fecha: o balão acompanha o botão (ver Flutuante).
 * Também não fecha quando só a altura da janela muda (barra do navegador do celular aparecendo/sumindo).
 */
export function useBalao<T extends HTMLElement>() {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<T>(null);
  const balao = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (!ref.current?.contains(alvo) && !balao.current?.contains(alvo)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    let largura = window.innerWidth;
    const mudouTamanho = () => {
      if (window.innerWidth !== largura) setAberto(false);
      largura = window.innerWidth;
    };
    // mousedown (e não pointerdown): no celular, deslizar o dedo para rolar não conta como toque fora
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", mudouTamanho);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", mudouTamanho);
    };
  }, [aberto]);
  return { aberto, setAberto, ref, balao };
}

/**
 * Balão solto na página (vai para o <body>): não é cortado pela tabela nem pelo recorte do cartão.
 * Abre embaixo do botão, ou em cima se couber melhor; a altura se limita ao espaço da tela
 * (a lista rola por dentro). Ao rolar a página, acompanha o botão.
 */
export function Flutuante({
  ancora,
  balao,
  className,
  role,
  children,
  aoEntrar,
  aoSair,
}: {
  ancora: React.RefObject<HTMLElement | null>;
  balao: React.RefObject<HTMLSpanElement | null>;
  className: string;
  role: string;
  children: React.ReactNode;
  aoEntrar?: () => void;
  aoSair?: () => void;
}) {
  const [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden" });
  useEffect(() => {
    let lado: "embaixo" | "em cima" | null = null; // decide uma vez, para não pular de lado ao rolar
    const posicionar = () => {
      const a = ancora.current?.getBoundingClientRect();
      const el = balao.current;
      if (!a || !el) return;
      const altura = el.scrollHeight;
      const largura = el.getBoundingClientRect().width;
      const vh = window.innerHeight;
      const espacoBaixo = vh - a.bottom - 14;
      const espacoCima = a.top - 14;
      if (!lado) lado = altura <= espacoBaixo || espacoBaixo >= espacoCima ? "embaixo" : "em cima";
      const max = Math.max(120, lado === "embaixo" ? espacoBaixo : espacoCima);
      const h = Math.min(altura, max);
      const left = Math.max(8, Math.min(a.left, window.innerWidth - largura - 8));
      setPos({ position: "fixed", left, top: lado === "embaixo" ? a.bottom + 6 : a.top - h - 6, maxHeight: max });
    };
    posicionar();
    // o navegador dispara "scroll" no máximo uma vez por quadro; reposicionar é só uma medida
    const aoRolar = (e: Event) => {
      if (balao.current && e.target instanceof Node && balao.current.contains(e.target)) return; // rolou a lista de dentro
      posicionar();
    };
    window.addEventListener("scroll", aoRolar, { capture: true, passive: true });
    window.addEventListener("resize", posicionar);
    return () => {
      window.removeEventListener("scroll", aoRolar, true);
      window.removeEventListener("resize", posicionar);
    };
  }, [ancora, balao]);
  return createPortal(
    <span ref={balao} className={className} role={role} style={pos} onMouseEnter={aoEntrar} onMouseLeave={aoSair}>
      {children}
    </span>,
    document.body,
  );
}

/**
 * Telefone: ao clicar abre as opções Copiar / WhatsApp (e a mensagem pronta, quando houver).
 * `extras` acrescenta outras mensagens prontas (ex.: lista de passageiros para o motorista).
 */
export function Whats({
  numero,
  mensagem,
  extras,
}: {
  numero: string;
  mensagem?: MensagemWhats | null;
  extras?: { rotulo: string; texto: string }[];
}) {
  const { aberto, setAberto, ref, balao } = useBalao<HTMLSpanElement>();
  const [copiou, setCopiou] = useState(false);
  if (!numero) return <span className="g-mudo">sem telefone</span>;
  const mensagens = [
    ...(mensagem?.perguntaDoou ? [{ rotulo: "Perguntar se doou", texto: mensagem.perguntaDoou }] : []),
    ...(mensagem?.confirmacao ? [{ rotulo: "Pedir confirmação", texto: mensagem.confirmacao }] : []),
    ...(mensagem ? [{ rotulo: "Mandar lembrete", texto: mensagem.texto }] : []),
    ...(extras ?? []),
  ];
  return (
    <span className="g-fone" ref={ref}>
      <button type="button" className="g-whats" aria-expanded={aberto} aria-haspopup="menu" onClick={() => setAberto((v) => !v)}>
        {mascaraFone(numero)}
      </button>
      {mensagens.length > 0 && <i className="g-fone-msg" title="Tem mensagem pronta" aria-hidden="true" />}
      {aberto && (
        <Flutuante ancora={ref} balao={balao} className="g-balao g-fone-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              if (await copiarTexto(mascaraFone(numero))) {
                setCopiou(true);
                window.setTimeout(() => {
                  setCopiou(false);
                  setAberto(false);
                }, 900);
              }
            }}
          >
            {copiou ? "Copiado ✓" : "Copiar número"}
          </button>
          <a role="menuitem" href={linkWhats(numero)} target="_blank" rel="noopener noreferrer" onClick={() => setAberto(false)}>
            Abrir WhatsApp <span aria-hidden="true">↗</span>
          </a>
          {mensagens.map((m) => (
            <a
              key={m.rotulo}
              role="menuitem"
              className="destaque"
              href={linkWhats(numero, m.texto)}
              target="_blank"
              rel="noopener noreferrer"
              title={m.texto}
              onClick={() => setAberto(false)}
            >
              {m.rotulo} <span aria-hidden="true">↗</span>
            </a>
          ))}
        </Flutuante>
      )}
    </span>
  );
}

/** Ícone "i": ao passar o mouse (ou tocar) mostra responsável e observação. Só aparece se houver algo. */
export function Info({ p, db }: { p: Pessoa; db: Db }) {
  const { aberto, setAberto, ref, balao } = useBalao<HTMLSpanElement>();
  const saida = useRef(0);
  if (!p.contato && !p.obs && !p.recado) return null;
  // Abre ao passar o mouse; dá um tempinho para o mouse chegar no balão sem fechar.
  const entrar = () => {
    window.clearTimeout(saida.current);
    setAberto(true);
  };
  const sair = () => {
    saida.current = window.setTimeout(() => setAberto(false), 150);
  };
  const fone = p.contato ? foneResponsavel(db, p.contato) : "";
  return (
    <span className="g-hist g-info" ref={ref} onMouseEnter={entrar} onMouseLeave={sair}>
      <button type="button" className="g-hist-botao" aria-label={`Informações de ${p.nome}`} aria-expanded={aberto} onClick={entrar}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 11v6M12 7.5v.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      {aberto && (
        <Flutuante ancora={ref} balao={balao} className="g-hist-caixa" role="tooltip" aoEntrar={entrar} aoSair={sair}>
          {p.contato && (
            <span className="g-info-linha">
              <b>Responsável</b>
              {p.contato}
              {fone && <> · {mascaraFone(fone)}</>}
            </span>
          )}
          {p.obs && (
            <span className="g-info-linha">
              <b>Observação</b>
              {p.obs}
            </span>
          )}
          {p.recado && (
            <span className="g-info-linha">
              <b>Recado (pelo site)</b>
              {p.recado}
            </span>
          )}
        </Flutuante>
      )}
    </span>
  );
}

/** Etiqueta "não doa" / "só dirige hoje". */
export function Papel({ p, diaId }: { p: Pessoa; diaId?: string }) {
  if (p.soMotorista) return <span className="g-papel">não doa</span>;
  if (diaId && p.diaMarcado !== diaId) return <span className="g-papel">só dirige hoje</span>;
  return null;
}

export function Marca({
  rotulo,
  valor,
  aoMudar,
  desligado,
}: {
  rotulo: string;
  valor: boolean;
  aoMudar: (v: boolean) => void;
  desligado?: boolean;
}) {
  return (
    <label className={`g-marca${valor ? " on" : ""}`}>
      <input type="checkbox" checked={valor} disabled={desligado} onChange={(e) => aoMudar(e.target.checked)} />
      <span>{rotulo}</span>
    </label>
  );
}

export function Legenda() {
  return (
    <Dica rotulo="O que significam as cores dos dias">
      <b className="g-dica-tit">Cores dos dias</b>
      <ul className="g-legenda" aria-label="Cores dos dias">
        <li className="n-cheio">meta batida</li>
        <li className="n-quase">quase (80% ou mais)</li>
        <li className="n-meio">metade ou mais</li>
        <li className="n-pouco">menos da metade</li>
      </ul>
    </Dica>
  );
}

/** Grupo de botões de rádio (mesmo componente "Escolha" do formulário público original). */
export function Escolha<T extends string | boolean>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  rotulo: string;
  valor: T;
  opcoes: { valor: T; rotulo: string }[];
  aoMudar: (v: T) => void;
}) {
  const nome = useId();
  return (
    <fieldset className="campo">
      <legend>{rotulo}</legend>
      <div className="escolha">
        {opcoes.map((o) => (
          <label key={String(o.valor)} className={valor === o.valor ? "on" : ""}>
            <input type="radio" name={nome} checked={valor === o.valor} onChange={() => aoMudar(o.valor)} />
            {o.rotulo}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Copia texto para a área de transferência (com plano B para navegadores antigos). */
export async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // segue para o plano B
  }
  const t = document.createElement("textarea");
  t.value = texto;
  t.setAttribute("readonly", "");
  t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(t);
  t.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  t.remove();
  return ok;
}

// ---------- Histórico (ícone que abre a lista) ----------

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Ícone de relógio: abre o histórico do cadastro. Fica destacado se a pessoa mudou algo pelo site nas últimas 24 h. */
export function Historico({ p }: { p: Pessoa }) {
  const { aberto, setAberto, ref: caixa, balao } = useBalao<HTMLSpanElement>();
  const eventos = [...(p.historico ?? [])].reverse();
  if (eventos.length === 0) return null;
  const recente = eventos.find((e) => e.site && Date.now() - Date.parse(e.em) < 24 * 60 * 60 * 1000);
  return (
    <span className="g-hist" ref={caixa}>
      <button
        type="button"
        className={`g-hist-botao${recente ? " novo" : ""}`}
        aria-label={`Histórico de ${p.nome}${recente ? " (mudou pelo site nas últimas 24 h)" : ""}`}
        aria-expanded={aberto}
        title={recente ? `Mudou pelo site: ${recente.texto}` : "Histórico"}
        onClick={() => setAberto((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M3 4v4h4M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {aberto && (
        <Flutuante ancora={caixa} balao={balao} className="g-hist-caixa" role="dialog">
          <b>Histórico</b>
          <ul>
            {eventos.map((e, i) => (
              <li key={i}>
                <time>{quando(e.em)}</time> {e.texto}
                {e.site && <em> · pelo site</em>}
              </li>
            ))}
            <li>
              <time>{quando(p.criadoEm)}</time> cadastro ({p.fonte === "gestao" ? "pela gestão" : p.fonte === "planilha" ? "planilha" : "pelo site"})
            </li>
          </ul>
        </Flutuante>
      )}
    </span>
  );
}

// ---------- Responsáveis (lista + janelinha para adicionar) ----------

export function NovoResponsavel({ agir, fechar }: { agir: Agir; fechar: (nome?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [erro, setErro] = useState("");
  const [nome, setNome] = useState("");
  const [whats, setWhats] = useState("");
  useEffect(() => ref.current?.showModal(), []);
  // Vai direto no <body>: pode abrir de dentro de outro formulário (a janela de editar pessoa).
  return createPortal(
    <dialog ref={ref} className="g-dialogo g-dialogo-mini" onClose={() => fechar()}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          setErro("");
          const ok = await agir({ tipo: "responsavel.salvar", responsavel: { nome: nome.trim(), whatsapp: soDigitos(whats) } });
          if (ok) fechar(nome.trim().replace(/\s+/g, " "));
          else setErro(ultimoErro.texto || "Não deu para salvar.");
        }}
      >
        <header>
          <h2>Novo responsável</h2>
          <button type="button" className="g-link" onClick={() => fechar()} aria-label="Fechar">
            Fechar ×
          </button>
        </header>
        <label className="campo">
          <span>Nome</span>
          <input type="text" value={nome} maxLength={80} required autoFocus onChange={(e) => setNome(e.target.value)} />
        </label>
        <label className="campo">
          <span>WhatsApp</span>
          <input type="tel" value={whats} placeholder="(11) 90000-0000" onChange={(e) => setWhats(mascaraFone(e.target.value))} />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <footer>
          <button type="button" className="botao botao-mini botao-claro" onClick={() => fechar()}>
            Cancelar
          </button>
          <button type="submit" className="botao botao-mini">
            Adicionar
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}

/** Seleção de responsável: nomes do cadastro + "Adicionar responsável…", que abre a janelinha. */
export function SeletorResponsavel({
  db,
  valor,
  aoMudar,
  agir,
  rotulo,
  desligado,
}: {
  db: Db;
  valor: string;
  aoMudar: (nome: string) => void;
  agir: Agir;
  rotulo: string;
  desligado?: boolean;
}) {
  const [novo, setNovo] = useState(false);
  const lista = [...(db.responsaveis ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const fora = valor && !lista.some((r) => r.nome === valor);
  return (
    <>
      <select
        className="g-select-dia"
        aria-label={rotulo}
        value={valor}
        disabled={desligado}
        onChange={(e) => (e.target.value === "__novo" ? setNovo(true) : aoMudar(e.target.value))}
      >
        <option value="">Sem responsável</option>
        {fora && <option value={valor}>{valor}</option>}
        {lista.map((r) => (
          <option key={r.id} value={r.nome}>
            {r.nome}
          </option>
        ))}
        <option value="__novo">+ Adicionar responsável…</option>
      </select>
      {novo && (
        <NovoResponsavel
          agir={agir}
          fechar={(nome) => {
            setNovo(false);
            if (nome) aoMudar(nome);
          }}
        />
      )}
    </>
  );
}

/** Telefone do responsável pelo nome (para o link de WhatsApp). */
export const foneResponsavel = (db: Db, nome: string) => db.responsaveis?.find((r) => r.nome === nome)?.whatsapp ?? "";

// ---------- Dias em chips compactos ----------

export function ChipsDias({
  dias,
  marcados,
  aoMudar,
  dica,
}: {
  dias: Dia[];
  marcados: string[];
  aoMudar: (ids: string[]) => void;
  dica?: (d: Dia) => string | undefined;
}) {
  return (
    <div className="g-chips">
      {dias.map((d) => {
        const on = marcados.includes(d.id);
        const extra = dica?.(d);
        return (
          <button
            key={d.id}
            type="button"
            className={`g-chip${on ? " on" : ""}`}
            aria-pressed={on}
            title={extra}
            onClick={() => aoMudar(on ? marcados.filter((x) => x !== d.id) : [...marcados, d.id])}
          >
            {diaDaSemana(d.data).slice(0, 3)} {ddmm(d.data)}
            {extra && <i aria-hidden="true">•</i>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Dias que vai dirigir + horário de cada dia ----------

/**
 * Lista "Dia | Horário de saída". O "+ Adicionar dia" abre os dias que ainda vêm em chips;
 * cada dia escolhido vira uma linha com o horário (livre, com horários sugeridos).
 */
export function DiasHorarios({
  dias,
  marcados,
  horarios,
  padrao,
  aoMudar,
  disse,
  rotuloMais = "+ Adicionar dia",
  lugares,
}: {
  dias: Dia[];
  marcados: string[];
  horarios: Record<string, string>;
  padrao?: string;
  aoMudar: (marcados: string[], horarios: Record<string, string>) => void;
  disse?: Set<string>;
  rotuloMais?: string;
  /** Lugares por dia (12.43): vazio = o padrão do carro. */
  lugares?: { padrao: number; valores: Record<string, number>; aoMudar: (v: Record<string, number>) => void };
}) {
  const [abrir, setAbrir] = useState(marcados.length === 0);
  const escolhidos = dias.filter((d) => marcados.includes(d.id));
  const livres = dias.filter((d) => !marcados.includes(d.id));
  const tirar = (id: string) => {
    const h = { ...horarios };
    delete h[id];
    aoMudar(marcados.filter((x) => x !== id), h);
  };
  return (
    <div className="g-dh">
      {escolhidos.length > 0 && (
        <table className="g-dh-tabela">
          <thead>
            <tr>
              <th>Dia</th>
              <th>Sai de {CIDADE_DE_SAIDA} às</th>
              {lugares && <th>Lugares</th>}
              <th>
                <span className="so-leitor">Tirar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {escolhidos.map((d) => {
              const h = horarios[d.id] ?? "";
              const fora = foraDaJanela(normalizarHora(h));
              return (
                <tr key={d.id}>
                  <td>
                    {diaDaSemana(d.data).slice(0, 3)} {ddmm(d.data)}
                    {disse?.has(d.id) && <i className="g-dh-disse" title="Disse pelo site que pode nesse dia" aria-hidden="true" />}
                  </td>
                  <td>
                    <CampoHora
                      valor={h}
                      placeholder={padrao || SAIDA_PADRAO}
                      rotulo={`Horário de saída em ${ddmm(d.data)}`}
                      avisoFora={false}
                      aoMudar={(v) => aoMudar(marcados, { ...horarios, [d.id]: v })}
                    />
                    {fora && <small className="g-dh-fora">fora de {HORAS_SAIDA[0]}–{HORAS_SAIDA[HORAS_SAIDA.length - 1]}</small>}
                  </td>
                  {lugares && (
                    <td>
                      <select
                        className="g-dh-lugares"
                        aria-label={`Lugares em ${ddmm(d.data)}`}
                        value={lugares.valores[d.id] ?? lugares.padrao}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          const v = { ...lugares.valores };
                          if (n === lugares.padrao) delete v[d.id];
                          else v[d.id] = n;
                          lugares.aoMudar(v);
                        }}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td>
                    <button type="button" className="g-tirar" onClick={() => tirar(d.id)} aria-label={`Tirar ${ddmm(d.data)}`}>
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {abrir ? (
        <div className="g-dh-escolher">
          {livres.length === 0 ? (
            <small className="g-mudo">Todos os próximos dias já estão na lista.</small>
          ) : (
            <ChipsDias
              dias={livres}
              marcados={[]}
              aoMudar={(ids) => aoMudar([...marcados, ...ids], horarios)}
              dica={(d) => (disse?.has(d.id) ? "Disse pelo site que pode nesse dia" : undefined)}
            />
          )}
          <div className="g-dh-rodape">
            {disse && disse.size > 0 && <small className="g-mudo">• = disse pelo site que pode</small>}
            <button type="button" className="g-link" onClick={() => setAbrir(false)}>
              Pronto
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="g-link g-dh-mais" onClick={() => setAbrir(true)}>
          {rotuloMais}
        </button>
      )}
      <small className="g-mudo">Sugerido: {SAIDA_PADRAO}. Quem leva também traz de volta.</small>
    </div>
  );
}

/** Ícone "i" que mostra uma explicação ao passar o mouse (ou ao tocar, no celular). */
export function Dica({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  const { aberto, setAberto, ref, balao } = useBalao<HTMLSpanElement>();
  const saida = useRef(0);
  const entrar = () => {
    window.clearTimeout(saida.current);
    setAberto(true);
  };
  const sair = () => {
    saida.current = window.setTimeout(() => setAberto(false), 150);
  };
  return (
    <span className="g-hist g-info g-dica" ref={ref} onMouseEnter={entrar} onMouseLeave={sair}>
      <button type="button" className="g-hist-botao" aria-label={rotulo} aria-expanded={aberto} onClick={entrar}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 11v6M12 7.5v.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      {aberto && (
        <Flutuante ancora={ref} balao={balao} className="g-hist-caixa g-dica-caixa" role="tooltip" aoEntrar={entrar} aoSair={sair}>
          {children}
        </Flutuante>
      )}
    </span>
  );
}

/** Ícones simples (traço), herdam a cor do texto. */
export type NomeIcone =
  | "gota" | "gota-off" | "pessoa" | "carro" | "calendario" | "olho" | "olho-off" | "voltar" | "seta-e" | "seta-d" | "copiar" | "ok"
  | "painel" | "pessoas" | "engrenagem" | "filtro" | "busca" | "mais" | "relogio" | "desfazer" | "whats" | "lixo" | "lapis" | "fila" | "link" | "info" | "lista" | "coracao";
export function Icone({ nome, tam = 20 }: { nome: NomeIcone; tam?: number }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width={tam} height={tam} aria-hidden="true" className="g-icone">
      {nome === "ok" && <path {...p} d="M5 12.5l4.5 4.5L19 7.5" />}
      {nome === "lista" && <path {...p} d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />}
      {nome === "coracao" && <path {...p} d="M12 20.5S4 15.2 4 9.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4c0 5.8-8 11.1-8 11.1z" />}
      {nome === "painel" && (
        <>
          <rect {...p} x="4" y="4" width="7" height="9" rx="1.5" />
          <rect {...p} x="13" y="4" width="7" height="5" rx="1.5" />
          <rect {...p} x="13" y="11" width="7" height="9" rx="1.5" />
          <rect {...p} x="4" y="15" width="7" height="5" rx="1.5" />
        </>
      )}
      {nome === "pessoas" && (
        <>
          <circle {...p} cx="9" cy="8.5" r="3.2" />
          <path {...p} d="M3 19.5c.7-3.4 3.1-5.3 6-5.3s5.3 1.9 6 5.3" />
          <path {...p} d="M15.5 5.6a3.2 3.2 0 0 1 0 6M17.5 14.6c1.8.7 3 2.4 3.5 4.9" />
        </>
      )}
      {nome === "engrenagem" && (
        <>
          <circle {...p} cx="12" cy="12" r="3" />
          <path {...p} d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
          <circle {...p} cx="12" cy="12" r="6.6" />
        </>
      )}
      {nome === "filtro" && <path {...p} d="M4 5.5h16l-6.2 7.3v5.4l-3.6 1.8v-7.2z" />}
      {nome === "busca" && (
        <>
          <circle {...p} cx="10.5" cy="10.5" r="6" />
          <path {...p} d="M15 15l5 5" />
        </>
      )}
      {nome === "mais" && <path {...p} d="M12 5v14M5 12h14" />}
      {nome === "relogio" && (
        <>
          <circle {...p} cx="12" cy="12" r="8.5" />
          <path {...p} d="M12 7.5V12l3 2" />
        </>
      )}
      {nome === "desfazer" && <path {...p} d="M9 7 4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H11" />}
      {nome === "whats" && (
        <>
          <path {...p} d="M4.5 19.5l1.2-3.8A7.8 7.8 0 1 1 8.6 18.6z" />
          <path {...p} d="M9.3 9.2c.3 2.3 2.2 4.4 4.6 5l1.1-1.2-1.8-1-.8.7c-.9-.4-1.6-1.1-2-2l.7-.8-1-1.8z" />
        </>
      )}
      {nome === "lixo" && <path {...p} d="M5 7h14M10 7V4.8h4V7M7 7l.9 12.2a1 1 0 0 0 1 .8h6.2a1 1 0 0 0 1-.8L17 7M10.5 10.5v6M13.5 10.5v6" />}
      {nome === "lapis" && <path {...p} d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18zM13.5 7.5l3 3" />}
      {nome === "fila" && <path {...p} d="M5 7h14M5 12h14M5 17h8M17 15.5l2 2 3.5-4" />}
      {nome === "link" && <path {...p} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />}
      {nome === "info" && (
        <>
          <circle {...p} cx="12" cy="12" r="9" />
          <path {...p} d="M12 11v6M12 7.5v.5" />
        </>
      )}
      {nome === "gota" && (
        <>
          <path {...p} d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z" />
          <path {...p} d="M12 11.5v6M9 14.5h6" />
        </>
      )}
      {nome === "gota-off" && (
        <>
          <path {...p} d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z" />
          <path {...p} d="M4 4l16 16" />
        </>
      )}
      {nome === "pessoa" && (
        <>
          <circle {...p} cx="12" cy="8" r="3.5" />
          <path {...p} d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6" />
        </>
      )}
      {nome === "carro" && (
        <>
          <path {...p} d="M4 16v-3.5l2-5A2 2 0 0 1 7.9 6h8.2a2 2 0 0 1 1.9 1.5l2 5V16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
          <path {...p} d="M4.5 12.5h15" />
          <circle cx="7.5" cy="14.5" r="1" fill="currentColor" />
          <circle cx="16.5" cy="14.5" r="1" fill="currentColor" />
          <path {...p} d="M6.5 17v2M17.5 17v2" />
        </>
      )}
      {nome === "calendario" && (
        <>
          <rect {...p} x="4" y="5.5" width="16" height="14" rx="2" />
          <path {...p} d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        </>
      )}
      {(nome === "olho" || nome === "olho-off") && (
        <>
          <path {...p} d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle {...p} cx="12" cy="12" r="3" />
          {nome === "olho-off" && <path {...p} d="M4 20 20 4" />}
        </>
      )}
      {nome === "voltar" && <path {...p} d="M19 12H5M11 6l-6 6 6 6" />}
      {nome === "seta-e" && <path {...p} d="M15 5l-7 7 7 7" />}
      {nome === "seta-d" && <path {...p} d="M9 5l7 7-7 7" />}
      {nome === "copiar" && (
        <>
          <rect {...p} x="8.5" y="8.5" width="11" height="11" rx="2" />
          <path {...p} d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
        </>
      )}
    </svg>
  );
}

/** Olho riscado = dias que já passaram estão escondidos. Clicar mostra (e tira o risco). */
export function BotaoPassados({ n, ver, aoMudar }: { n: number; ver: boolean; aoMudar: (v: boolean) => void }) {
  const [dica, setDica] = useState(false);
  if (n === 0) return null;
  const txt = ver ? "Dias passados à mostra" : "Dias passados ocultos";
  return (
    <span className="g-olho-caixa" onMouseEnter={() => setDica(true)} onMouseLeave={() => setDica(false)}>
      <button
        type="button"
        className={`g-olho${ver ? " on" : ""}`}
        aria-pressed={ver}
        aria-label={`${txt} (${n}): clique para ${ver ? "esconder" : "mostrar"}`}
        onClick={() => aoMudar(!ver)}
        onFocus={() => setDica(true)}
        onBlur={() => setDica(false)}
      >
        <Icone nome={ver ? "olho" : "olho-off"} tam={18} />
      </button>
      {dica && (
        <span className="g-olho-dica" role="tooltip">
          {txt}
        </span>
      )}
    </span>
  );
}

/** Faixa que rola para os lados, sem barra de rolagem. Em cima: `esquerda` e, à direita, `extras` + setas ‹ ›. */
export function FaixaSetas({
  children,
  className,
  rotulo,
  foco,
  esquerda,
  extras,
}: {
  children: React.ReactNode;
  className: string;
  rotulo: string;
  foco?: string;
  esquerda?: React.ReactNode;
  extras?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [lados, setLados] = useState({ e: false, d: false });
  const medir = () => {
    const el = ref.current;
    if (!el) return;
    const e = el.scrollLeft > 2;
    const d = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setLados((v) => (v.e === e && v.d === d ? v : { e, d }));
  };
  useEffect(() => {
    medir();
    const ro = new ResizeObserver(medir);
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    ref.current?.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "center" });
    medir();
  }, [foco]);
  const andar = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="g-faixa">
      <div className="g-faixa-barra">
        <div>{esquerda}</div>
        <div className="g-faixa-ctrl">
          {extras}
          <button type="button" className="g-faixa-seta" aria-label="Dias anteriores" disabled={!lados.e} onClick={() => andar(-1)}>
            <Icone nome="seta-e" tam={18} />
          </button>
          <button type="button" className="g-faixa-seta" aria-label="Próximos dias" disabled={!lados.d} onClick={() => andar(1)}>
            <Icone nome="seta-d" tam={18} />
          </button>
        </div>
      </div>
      <div className={className} role="tablist" aria-label={rotulo} ref={ref} onScroll={medir}>
        {children}
      </div>
    </div>
  );
}

/** Dica curta que aparece ao passar o mouse (ou focar) no conteúdo. */
export function Tip({ dica, children, className = "" }: { dica: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={`g-tip ${className}`} data-dica={dica} tabIndex={0} aria-label={dica}>
      {children}
    </span>
  );
}

/** Ícones ao lado do nome: informações, "não doa" (gota riscada) e "dá carona" (carro). */
export function IconesPessoa({ p, db, dirige }: { p: Pessoa; db: Db; dirige: boolean }) {
  return (
    <>
      <Info p={p} db={db} />
      {p.soMotorista && (
        <Tip dica="Não doa" className="g-tip-icone">
          <Icone nome="gota-off" tam={16} />
        </Tip>
      )}
      {dirige && (
        <Tip dica="Dá carona" className="g-tip-icone">
          <Icone nome="carro" tam={16} />
        </Tip>
      )}
    </>
  );
}

/** Mudou pelo site nas últimas 24 h? (ponto ao lado de "Editar"). */
export function mudouPeloSite(p: Pessoa) {
  return (p.historico ?? []).find((e) => e.site && Date.now() - Date.parse(e.em) < 24 * 60 * 60 * 1000);
}

/** Histórico dentro da janela de edição (lista que abre e fecha, sem balão). */
export function HistoricoLista({ p }: { p: Pessoa }) {
  const eventos = [...(p.historico ?? [])].reverse();
  return (
    <details className="g-hist-lista">
      <summary>
        Histórico <small>({eventos.length + 1})</small>
      </summary>
      <ul>
        {eventos.map((e, i) => (
          <li key={i}>
            <time>{quando(e.em)}</time> {e.texto}
            {e.site && <em> · pelo site</em>}
          </li>
        ))}
        <li>
          <time>{quando(p.criadoEm)}</time> cadastro ({p.fonte === "gestao" ? "pela gestão" : p.fonte === "planilha" ? "planilha" : "pelo site"})
        </li>
      </ul>
    </details>
  );
}

/** Botão "Editar" da tabela, com ponto quando a pessoa mudou algo pelo site nas últimas 24 h. */
export function BotaoEditar({ p, aoClicar }: { p: Pessoa; aoClicar: () => void }) {
  const novo = mudouPeloSite(p);
  return (
    <button type="button" className="g-link g-editar-link" onClick={aoClicar} title={novo ? `Mudou pelo site: ${novo.texto}` : undefined}>
      Editar
      {novo && <i className="g-ponto-novo" aria-label="mudou pelo site nas últimas 24 horas" />}
    </button>
  );
}
