"use client";

import { useMemo, useState } from "react";
import {
  mudancaRecente,
  chaveTexto,
  classeTransporte,
  mensagemWhats,
  resumoDoDia,
  ROTULO_FONTE,
  saiDe,
  textoTransporte,
  transporteDe,
} from "@/lib/gestao";
import { dirigeNoDia, ofereceCarona } from "@/lib/regras";
import type { Db, Pessoa } from "@/lib/tipos";
import { curta, ddmm, soDigitos } from "@/lib/util";
import { Icone, IconesPessoa, Tip, useHoje, Whats, type Agir } from "./comum";
import { acoesDaPessoa, BarraLista, BotaoMais, ChipsFiltro, MenuRapido, useMenuLinha } from "./Lista";
import type { Edicao } from "./Painel";
import { ehMotorista } from "./Motoristas";

type Ordem = "nome" | "dia" | "transporte" | "cidade" | "cadastro";
interface Filtros {
  busca: string;
  dia: string;
  status: string;
  transporte: string;
  cidade: string;
  via: string;
  ordem: Ordem;
  desc: boolean;
  porPagina: number;
  pagina: number;
}

const FILTROS_INICIAIS: Filtros = {
  busca: "",
  dia: "",
  status: "",
  transporte: "",
  cidade: "",
  via: "",
  ordem: "nome",
  desc: false,
  porPagina: 25,
  pagina: 1,
};
// Guardado fora do componente para sobreviver à troca de abas (como no original).
let filtrosSalvos: Filtros = FILTROS_INICIAIS;

const POR_PAGINA = [10, 25, 50, 100];
const SEM_CIDADE = "__sem";

function dataCurta(iso: string) {
  const t = Date.parse(iso);
  if (!iso || Number.isNaN(t)) return "";
  return new Date(t).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function paginas(atual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const nums = [...new Set([1, total, atual - 1, atual, atual + 1].filter((n) => n >= 1 && n <= total))].sort((a, b) => a - b);
  const r: (number | "…")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) r.push("…");
    r.push(n);
  });
  return r;
}

export default function Pessoas({
  db,
  usuario,
  agir,
  editar,
  abrirDia,
  verCarona,
  verMotorista,
}: {
  db: Db;
  usuario: string;
  agir: Agir;
  ocupado: boolean;
  editar: (e: Edicao) => void;
  abrirDia: (id: string) => void;
  verCarona?: (diaId: string) => void;
  verMotorista?: (p: Pessoa) => void;
}) {
  const hoje = useHoje();
  const { menu, linha, abrirEm, fechar } = useMenuLinha((p) => editar(p));
  // 12.50: a pessoa do menu vem sempre do banco atual (o menu pode ficar aberto enquanto o banco atualiza).
  const menuP = menu ? db.pessoas.find((x) => x.id === menu.p.id) : undefined;
  const [f, setF] = useState<Filtros>(filtrosSalvos);
  const mudar = (m: Partial<Filtros>) =>
    setF((atual) => {
      const novo = { ...atual, pagina: 1, ...m };
      filtrosSalvos = novo;
      return novo;
    });

  const resumos = useMemo(() => new Map(db.config.dias.map((d) => [d.id, resumoDoDia(db, d.id)])), [db]);
  const dataDoDia = useMemo(() => new Map(db.config.dias.map((d) => [d.id, d.data])), [db.config.dias]);

  // Opções do filtro "Sai de": cidade nova (a cidade de saída/a cidade do hemocentro) ou o texto livre de origem.
  const cidades = useMemo(() => {
    const m = new Map<string, { rotulo: string; n: number }>();
    for (const p of db.pessoas) {
      const rotulo = saiDe(p);
      const chave = chaveTexto(rotulo);
      if (!chave) continue;
      const atual = m.get(chave);
      if (atual) atual.n++;
      else m.set(chave, { rotulo, n: 1 });
    }
    return [...m.entries()]
      .map(([chave, v]) => ({ chave, ...v }))
      .sort((a, b) => b.n - a.n || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  }, [db.pessoas]);

  const porDia = useMemo(() => {
    // 12.52: conta igual ao filtro (quem doa no dia e quem dirige nele).
    const m = new Map<string, number>();
    for (const d of db.config.dias) m.set(d.id, db.pessoas.filter((p) => p.diaMarcado === d.id || dirigeNoDia(p, d.id)).length);
    return m;
  }, [db.pessoas, db.config.dias]);

  const lista = useMemo(() => {
    const busca = chaveTexto(f.busca);
    const digitos = soDigitos(f.busca);
    const filtrados = db.pessoas.filter((p) => {
      if (f.dia === "reserva" ? p.diaMarcado || p.soMotorista : f.dia && p.diaMarcado !== f.dia && !dirigeNoDia(p, f.dia))
        return false;
      if (f.status === "cancelou" && !(p.cancelado && !p.diaMarcado)) return false;
      if (f.status === "site24" && !mudancaRecente(p)) return false;
      if (f.transporte && !(f.transporte === "oferece" ? ehMotorista(p) : transporteDe(p) === f.transporte)) return false;
      const cidade = chaveTexto(saiDe(p));
      if (f.cidade === SEM_CIDADE ? cidade : f.cidade && cidade !== f.cidade) return false;
      if (f.via && p.fonte !== f.via) return false;
      if (!busca) return true;
      return (
        chaveTexto(p.nome).includes(busca) ||
        (digitos.length >= 3 && p.whatsapp.includes(digitos)) ||
        chaveTexto(p.origem).includes(busca) ||
        cidade.includes(busca) ||
        chaveTexto(p.contato).includes(busca) ||
        chaveTexto(p.obs).includes(busca)
      );
    });
    const porNome = (a: Pessoa, b: Pessoa) => a.nome.localeCompare(b.nome, "pt-BR");
    const dataDe = (p: Pessoa) =>
      dataDoDia.get(p.diaMarcado ?? "") ?? p.diasDirige.map((d) => dataDoDia.get(d) ?? "").sort()[0] ?? "";
    const sinal = f.desc ? -1 : 1;
    return filtrados.sort((a, b) => {
      if (f.ordem === "nome") return sinal * porNome(a, b);
      const [x, y] =
        f.ordem === "dia"
          ? [dataDe(a), dataDe(b)]
          : f.ordem === "cidade"
            ? [chaveTexto(saiDe(a)), chaveTexto(saiDe(b))]
            : f.ordem === "transporte"
              ? [chaveTexto(textoTransporte(a)), chaveTexto(textoTransporte(b))]
              : [a.criadoEm, b.criadoEm];
      // Vazios sempre no fim, qualquer que seja a direção.
      if (x === y) return porNome(a, b);
      if (!x) return 1;
      if (!y) return -1;
      return sinal * x.localeCompare(y) || porNome(a, b);
    });
  }, [db.pessoas, f.busca, f.dia, f.status, f.transporte, f.cidade, f.via, f.ordem, f.desc, dataDoDia]);

  // Atalhos (chips) com contagem: substituem os selects de situação e transporte.
  const atalhos: { chave: string; rotulo: string; n: number; filtro: Partial<Filtros>; alerta?: boolean }[] = [
    { chave: "todos", rotulo: "Todos", n: db.pessoas.length, filtro: {} },
    { chave: "pede", rotulo: "Precisam de carona", n: db.pessoas.filter((p) => transporteDe(p) === "pede").length, filtro: { transporte: "pede" } },
    { chave: "oferece", rotulo: "Dão carona", n: db.pessoas.filter(ehMotorista).length, filtro: { transporte: "oferece" } },
    { chave: "conta", rotulo: "Não precisam", n: db.pessoas.filter((p) => transporteDe(p) === "conta").length, filtro: { transporte: "conta" } },
    { chave: "motorista", rotulo: "Só dirigem", n: db.pessoas.filter((p) => transporteDe(p) === "motorista").length, filtro: { transporte: "motorista" } },
    { chave: "indef", rotulo: "Não informou transporte", n: db.pessoas.filter((p) => transporteDe(p) === "indef").length, filtro: { transporte: "indef" }, alerta: true },
    { chave: "reserva", rotulo: "Sem dia marcado", n: db.pessoas.filter((p) => !p.diaMarcado && !p.soMotorista).length, filtro: { dia: "reserva" }, alerta: true },
    { chave: "site24", rotulo: "Mudou pelo site (24 h)", n: db.pessoas.filter((p) => mudancaRecente(p)).length, filtro: { status: "site24" }, alerta: true },
    { chave: "cancelou", rotulo: "Cancelou pelo site", n: db.pessoas.filter((p) => p.cancelado && !p.diaMarcado).length, filtro: { status: "cancelou" }, alerta: true },
  ].filter((a) => a.chave === "todos" || a.n > 0 || a.chave === "pede" || a.chave === "oferece");
  const atalhoAtivo =
    f.status || (f.transporte && !f.status ? f.transporte : "") || (f.dia === "reserva" ? "reserva" : "") || (!f.status && !f.transporte ? "todos" : "");

  const total = lista.length;
  const nPaginas = Math.max(1, Math.ceil(total / f.porPagina));
  const pagina = Math.min(f.pagina, nPaginas);
  const inicio = (pagina - 1) * f.porPagina;
  const visiveis = lista.slice(inicio, inicio + f.porPagina);
  const ativos = [f.busca.trim(), f.dia, f.status, f.transporte, f.cidade, f.via].filter(Boolean).length;

  const cabecalho = (ordem: Ordem, rotulo: string) => (
    <th aria-sort={f.ordem === ordem ? (f.desc ? "descending" : "ascending") : "none"}>
      <button
        type="button"
        className={`g-ord${f.ordem === ordem ? " on" : ""}`}
        onClick={() => mudar(f.ordem === ordem ? { desc: !f.desc } : { ordem, desc: ordem === "cadastro" })}
      >
        {rotulo}
        {f.ordem === ordem && <i aria-hidden="true">{f.desc ? "↑" : "↓"}</i>}
      </button>
    </th>
  );

  return (
    <>
      <BarraLista
        busca={f.busca}
        aoBuscar={(v) => mudar({ busca: v })}
        placeholder="Nome, WhatsApp, cidade ou observação"
        ativos={[f.dia, f.status, f.transporte, f.cidade, f.via].filter(Boolean).length}
        limpar={() => mudar({ dia: "", status: "", transporte: "", cidade: "", via: "" })}
        novo={{ rotulo: "Adicionar pessoa", aoClicar: () => editar("nova") }}
        filtros={
          <>
            <ChipsFiltro
              titulo="Situação"
              valor={atalhoAtivo}
              opcoes={atalhos.map((a) => ({ valor: a.chave, rotulo: a.rotulo, n: a.chave === "todos" ? undefined : a.n, alerta: a.alerta }))}
              aoMudar={(chave) => {
                const a = atalhos.find((x) => x.chave === chave);
                if (a) mudar({ status: "", transporte: "", dia: f.dia === "reserva" ? "" : f.dia, ...a.filtro });
              }}
            />
            <label className="campo">
              <span>Dia marcado</span>
              <select value={f.dia} onChange={(e) => mudar({ dia: e.target.value })}>
                <option value="">Todos os dias</option>
                <option value="reserva">Sem dia marcado</option>
                {db.config.dias.map((d) => (
                  <option key={d.id} value={d.id}>
                    {curta(d.data)} · {porDia.get(d.id) ?? 0}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              <span>Sai de</span>
              <select value={f.cidade} onChange={(e) => mudar({ cidade: e.target.value })}>
                <option value="">Qualquer cidade</option>
                {cidades.map((c) => (
                  <option key={c.chave} value={c.chave}>
                    {c.rotulo} · {c.n}
                  </option>
                ))}
                <option value={SEM_CIDADE}>Sem cidade informada</option>
              </select>
            </label>
            <label className="campo">
              <span>Origem do cadastro</span>
              <select value={f.via} onChange={(e) => mudar({ via: e.target.value })}>
                <option value="">Todas</option>
                <option value="site">Site</option>
                <option value="planilha">Planilha</option>
                <option value="gestao">Gestão</option>
              </select>
            </label>
          </>
        }
      />

      <div className="g-lista-resumo" aria-live="polite">
        <span>
          <b>{total}</b> {ativos > 0 ? `de ${db.pessoas.length} ` : ""}
          {total === 1 ? "pessoa" : "pessoas"}
        </span>
        {ativos > 0 && (
          <button
            type="button"
            className="g-link"
            onClick={() => mudar({ busca: "", dia: "", status: "", transporte: "", cidade: "", via: "" })}
          >
            Limpar {ativos === 1 ? "filtro" : `${ativos} filtros`}
          </button>
        )}
        {db.pessoas.length > 0 && (
          <a className="g-link g-baixar" href="/api/gestao/exportar?formato=csv" download>
            Baixar planilha
          </a>
        )}
      </div>

      {total === 0 ? (
        <div className="g-vazio">
          <p>{db.pessoas.length === 0 ? "Ninguém se cadastrou ainda." : "Ninguém encontrado com esses filtros."}</p>
        </div>
      ) : (
        <div className="g-tabela-caixa">
          <table className="g-tabela g-tabela-pessoas">
            <thead>
              <tr>
                {cabecalho("nome", "Nome")}
                <th>WhatsApp</th>
                {cabecalho("dia", "Dia marcado")}
                {cabecalho("transporte", "Transporte")}
                {cabecalho("cidade", "Sai de")}
                {cabecalho("cadastro", "Cadastro")}
                <th>
                  <span className="so-leitor">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => {
                const proximoDiaDirige =
                  db.config.dias.find((d) => d.data >= hoje && p.diasDirige.includes(d.id))?.id ?? "-";
                const mensagem =
                  p.diaMarcado && !p.doou
                    ? mensagemWhats(db, p, usuario, resumos.get(p.diaMarcado))
                    : mensagemWhats(db, p, usuario, undefined, proximoDiaDirige);
                const origemExtra = p.cidade && p.origem.trim() && chaveTexto(p.origem) !== chaveTexto(saiDe(p));
                return (
                  <tr key={p.id} className={`g-linha-menu${p.doou ? " feito" : ""}`} tabIndex={0} {...linha(p)}>
                    <td>
                      <span className="g-nome">
                        <strong>{p.nome}</strong> <IconesPessoa p={p} db={db} dirige={ofereceCarona(p)} />
                      </span>
                    </td>
                    <td>
                      <Whats numero={p.whatsapp} mensagem={mensagem} />
                    </td>
                    <td>
                      {!p.soMotorista && (
                        <span className="g-dia-doa">
                          <Tip dica="Dia que vai doar" className="g-tip-icone">
                            <Icone nome="gota" tam={15} />
                          </Tip>
                          {p.diaMarcado ? <span className="g-dia-txt">{curta(dataDoDia.get(p.diaMarcado) ?? "")}</span> : <span className="g-mudo">sem dia</span>}
                        </span>
                      )}
                      {ofereceCarona(p) && <DiasDirige db={db} p={p} hoje={hoje} />}
                    </td>
                    <td>
                      <span className={`g-sit ${classeTransporte(p)}`}>{textoTransporte(p)}</span>
                    </td>
                    <td>
                      {saiDe(p) || <span className="g-mudo">—</span>}
                      {origemExtra && <small>{p.origem}</small>}
                    </td>
                    <td>
                      {ROTULO_FONTE[p.fonte] ?? p.fonte}
                      {dataCurta(p.criadoEm) && <small>{dataCurta(p.criadoEm)}</small>}
                    </td>
                    <td className="g-acoes">
                      <BotaoMais p={p} aoClicar={(el) => abrirEm(p, el)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {menuP && <MenuRapido {...acoesDaPessoa({ db, p: menuP, hoje, usuario, agir, editar, abrirDia, verCarona, verMotorista })} x={menu!.x} y={menu!.y} direita={menu!.direita} fechar={fechar} />}

      {total > 0 && (
        <nav className="g-paginacao" aria-label="Páginas da lista de pessoas">
          <span>
            {inicio + 1}–{Math.min(inicio + f.porPagina, total)} de {total}
          </span>
          <label>
            Por página
            <select value={f.porPagina} onChange={(e) => mudar({ porPagina: Number(e.target.value) })}>
              {POR_PAGINA.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="g-paginas">
            <button type="button" disabled={pagina <= 1} onClick={() => mudar({ pagina: pagina - 1 })}>
              ← Anterior
            </button>
            {paginas(pagina, nPaginas).map((n, i) =>
              n === "…" ? (
                <i key={`r${i}`} aria-hidden="true">
                  …
                </i>
              ) : (
                <button
                  key={n}
                  type="button"
                  className={n === pagina ? "on" : ""}
                  aria-current={n === pagina ? "page" : undefined}
                  onClick={() => mudar({ pagina: n })}
                >
                  {n}
                </button>
              ),
            )}
            <button type="button" disabled={pagina >= nPaginas} onClick={() => mudar({ pagina: pagina + 1 })}>
              Próxima →
            </button>
          </div>
        </nav>
      )}
    </>
  );
}

/** Dias em que a pessoa dirige, com o horário de cada um (só leitura: muda em Editar). */
function DiasDirige({ db, p, hoje }: { db: Db; p: Pessoa; hoje: string }) {
  // 12.50: motorista fixo vai em todos os dias (menos os de folga).
  if (p.disponibilidade === "fixo" && ofereceCarona(p)) return <small className="g-mudo">Todos os dias (fixo)</small>;
  const todos = db.config.dias.filter((d) => p.diasDirige.includes(d.id) && d.data >= hoje);
  if (todos.length === 0) return p.soMotorista ? <small className="g-mudo">{p.disponibilidade === "combinar" ? "A combinar" : "Nenhum dia para dirigir"}</small> : null;
  const MAX = 3;
  const vistos = todos.length > MAX + 1 ? todos.slice(0, MAX) : todos;
  const resto = todos.slice(vistos.length);
  return (
    <div className="g-dirige">
      <Tip dica="Dias que vai dirigir" className="g-tip-icone">
        <Icone nome="carro" tam={15} />
      </Tip>
      {vistos.map((d) => (
        <span key={d.id}>{ddmm(d.data)}</span>
      ))}
      {resto.length > 0 && (
        <Tip dica={`Também: ${resto.map((d) => ddmm(d.data)).join(", ")}`} className="mais">
          +{resto.length}
        </Tip>
      )}
    </div>
  );
}
