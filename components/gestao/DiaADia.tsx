"use client";

import { useEffect, useState } from "react";
import {
  horaDoMotorista,
  type ResumoDia,
  classeNivel,
  classeTransporte,
  doadoresParaAvisar,
  listaDoDia,
  listaSemCarona,
  mensagemWhats,
  resumoDoDia,
  rotuloVagas,
  saiDe,
  textoTransporte,
  type Carro,
} from "@/lib/gestao";
import { dirigeNoDia, doadoresDoDia, ofereceCarona, podeDirigir } from "@/lib/regras";
import type { Db, Dia, Pessoa } from "@/lib/tipos";
import { HORAS_SAIDA, SAIDA_PADRAO, ddmm, diaDaSemana, foraDaJanela, mascaraFone, primeiroNome } from "@/lib/util";
import { BotaoEditar, BotaoPassados, Dica, FaixaSetas, Flutuante, Icone, IconesPessoa, copiarTexto, Legenda, Papel, Whats, useBalao, type Agir } from "./comum";
import { confirmar, pedirHorario } from "./confirmar";
import JanelaMensagem, { type TipoAviso } from "./Mensagem";
import JanelaAvisoDoadores from "./AvisoDoadores";
import type { Edicao } from "./Painel";

type OrdemDia = "n" | "nome" | "cidade" | "transporte";

/** Cabeçalho que ordena ao clicar; a seta só aparece na coluna ativa. */
function CabOrdem({
  col,
  rotulo,
  ordem,
  setOrdem,
}: {
  col: OrdemDia;
  rotulo: string;
  ordem: { col: OrdemDia; desc: boolean };
  setOrdem: (o: { col: OrdemDia; desc: boolean }) => void;
}) {
  const on = ordem.col === col;
  return (
    <th aria-sort={on ? (ordem.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className={`g-ord${on ? " on" : ""}`} onClick={() => setOrdem(on ? { col, desc: !ordem.desc } : { col, desc: false })}>
        {rotulo}
        {on && <i aria-hidden="true">{ordem.desc ? "↑" : "↓"}</i>}
      </button>
    </th>
  );
}

/** Doadores do dia na ordem escolhida (o nº continua sendo a ordem de cadastro no dia). */
function ordenarDia(r: ResumoDia, ordem: { col: OrdemDia; desc: boolean }) {
  const transp = (p: Pessoa) => (r.vaiCom[p.id] ? `vai com ${r.vaiCom[p.id].nome}` : textoTransporte(p));
  const chave = (p: Pessoa, i: number): string | number =>
    ordem.col === "n" ? i : ordem.col === "nome" ? p.nome : ordem.col === "cidade" ? saiDe(p) : transp(p);
  const lista = r.marcados.map((p, i) => ({ p, i }));
  lista.sort((a, b) => {
    const x = chave(a.p, a.i);
    const y = chave(b.p, b.i);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR") || a.i - b.i;
    return ordem.desc ? -c : c;
  });
  return lista;
}

/** Motoristas salvos que ainda não estão neste dia (os que disseram que podem vêm primeiro). */
function motoristasDisponiveis(db: Db, diaId: string) {
  return db.pessoas
    .filter((p) => ofereceCarona(p) && !p.cancelado && p.diaMarcado !== diaId && !dirigeNoDia(p, diaId))
    .sort((a, b) => Number(podeDirigir(b).includes(diaId)) - Number(podeDirigir(a).includes(diaId)) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export default function DiaADia({
  db,
  hoje,
  usuario,
  agir,
  ocupado,
  diaId,
  setDiaId,
  editar,
  irConfig,
  voltar,
}: {
  db: Db;
  hoje: string;
  usuario: string;
  agir: Agir;
  ocupado: boolean;
  diaId: string;
  setDiaId: (id: string) => void;
  editar: (e: Edicao) => void;
  irConfig: () => void;
  voltar: () => void;
}) {
  const dia = db.config.dias.find((d) => d.id === diaId);
  const [copiado, setCopiado] = useState<"" | "lista" | "carona" | "falhou">("");
  useEffect(() => setCopiado(""), [diaId]);
  const [verPassados, setVerPassados] = useState(false);
  const [avisando, setAvisando] = useState(false);
  useEffect(() => setAvisando(false), [diaId]);
  const [ordem, setOrdem] = useState<{ col: OrdemDia; desc: boolean }>({ col: "n", desc: false });

  if (!dia)
    return (
      <div className="g-vazio">
        <p>Cadastre os dias da campanha para começar.</p>
        <button type="button" className="botao botao-mini" onClick={irConfig}>
          Cadastrar dias <span aria-hidden="true">→</span>
        </button>
      </div>
    );

  const r = resumoDoDia(db, dia.id);
  // Só quem pediu carona (ou está "a definir") entra nos carros; quem vai por conta ou é da cidade do hemocentro fica de fora.
  const salvos = motoristasDisponiveis(db, dia.id);
  const podemHoje = salvos.filter((p) => podeDirigir(p).includes(dia.id) || p.disponibilidade === "fixo");
  const aCombinar = salvos.filter((p) => !podemHoje.includes(p) && p.disponibilidade === "combinar");
  const outrosSalvos = salvos.filter((p) => !podemHoje.includes(p) && !aCombinar.includes(p));
  const chamar = (id: string) => void agir({ tipo: "motorista.escalar", id, diaId: dia.id, escalado: true });
  async function copiar(qual: "lista" | "carona") {
    const texto = qual === "lista" ? listaDoDia(db, dia!) : listaSemCarona(db, dia!);
    setCopiado((await copiarTexto(texto)) ? qual : "falhou");
    window.setTimeout(() => setCopiado(""), 3000);
  }
  const paraAvisar = doadoresParaAvisar(r);
  const passados = db.config.dias.filter((d) => d.data < hoje);
  const diasFaixa = db.config.dias.filter((d) => verPassados || d.data >= hoje || d.id === dia.id);

  return (
    <>
      <FaixaSetas
        className="g-dias-abas"
        rotulo="Dia"
        foco={`${dia.id}${verPassados}`}
        esquerda={
          <button type="button" className="g-voltar" onClick={voltar}>
            <Icone nome="voltar" tam={16} /> Todos os dias
          </button>
        }
        extras={
          <>
            <BotaoPassados n={passados.length} ver={verPassados} aoMudar={setVerPassados} />
            <Legenda />
          </>
        }
      >
          {diasFaixa.map((d) => {
            const n = doadoresDoDia(db, d.id).length;
            return (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === dia.id}
                className={`${d.id === dia.id ? "on" : ""}${d.data < hoje ? " passado" : ""}${classeNivel(n, d.meta)}`}
                onClick={() => setDiaId(d.id)}
              >
                <small>{d.data === hoje ? "hoje" : diaDaSemana(d.data).slice(0, 3)}</small>
                {ddmm(d.data)}
                <em className={d.meta > 0 && n >= d.meta ? "ok" : ""}>
                  {n}
                  {d.meta > 0 ? `/${d.meta}` : ""}
                </em>
              </button>
            );
          })}
      </FaixaSetas>

      <div className="g-dia-cab">
        <h2>
          {diaDaSemana(dia.data)}, {ddmm(dia.data)}
        </h2>
        <div className="g-dia-copiar" aria-live="polite">
          <button type="button" className="botao botao-mini" title="Doadores e caronas, sem telefones: pronta para colar no grupo." onClick={() => copiar("lista")}>
            <Icone nome="copiar" tam={15} /> {copiado === "lista" ? "Lista copiada ✓" : "Copiar lista"}
          </button>
          <button type="button" className="botao botao-mini" title="Só os nomes de quem ainda está sem carona, para pedir motorista no grupo." onClick={() => copiar("carona")}>
            <Icone nome="copiar" tam={15} /> {copiado === "carona" ? "Copiado ✓" : "Copiar quem precisa de carona"}
          </button>
          {dia.data >= hoje && (
            <button
              type="button"
              className="botao botao-mini"
              disabled={paraAvisar.length === 0}
              title="Mensagem do dia da doação, com documentos e condições do hemocentro, para cada doador."
              onClick={() => setAvisando(true)}
            >
              Avisar quem vai doar ({paraAvisar.length})
            </button>
          )}
          {copiado === "falhou" && <span className="g-mudo">O navegador não deixou copiar. Tente de novo.</span>}
        </div>
      </div>

      {avisando && <JanelaAvisoDoadores dia={dia} db={db} usuario={usuario} agir={agir} fechar={() => setAvisando(false)} />}

      <Placar r={r} dia={dia} />

      <div className="g-titulo-linha g-secao">
        <h2 className="g-titulo">Doadores do dia</h2>
        <button type="button" className="botao botao-mini" onClick={() => editar("nova")}>
          + Adicionar pessoa
        </button>
      </div>

      {r.marcados.length === 0 ? (
        <div className="g-vazio">
          <p>Ninguém marcado para esse dia ainda.</p>
        </div>
      ) : (
        <div className="g-tabela-caixa">
          <table className="g-tabela">
            <thead>
              <tr>
                <CabOrdem col="n" rotulo="Nº" ordem={ordem} setOrdem={setOrdem} />
                <CabOrdem col="nome" rotulo="Nome" ordem={ordem} setOrdem={setOrdem} />
                <th>WhatsApp</th>
                <CabOrdem col="cidade" rotulo="Sai de" ordem={ordem} setOrdem={setOrdem} />
                <CabOrdem col="transporte" rotulo="Transporte" ordem={ordem} setOrdem={setOrdem} />
                <th>
                  <span className="so-leitor">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ordenarDia(r, ordem).map(({ p, i }) => {
                const com = r.vaiCom[p.id];
                return (
                  <tr key={p.id}>
                    <td className="g-num">{i + 1}</td>
                    <td>
                      <span className="g-nome">
                        <strong>{p.nome}</strong> <IconesPessoa p={p} db={db} dirige={r.carros.some((c) => c.motorista.id === p.id)} />
                      </span>
                    </td>
                    <td>
                      <Whats numero={p.whatsapp} mensagem={mensagemWhats(db, p, usuario, r, dia.id)} />
                    </td>
                    <td>{saiDe(p) || <span className="g-mudo">—</span>}</td>
                    <td>
                      <span className={`g-sit ${com ? "ok" : classeTransporte(p)}`}>
                        {com ? `Vai com ${com.nome}` : textoTransporte(p)}
                      </span>
                    </td>
                    <td className="g-acoes">
                      <BotaoEditar p={p} aoClicar={() => editar(p)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Escalacao
        db={db}
        r={r}
        diaId={dia.id}
        usuario={usuario}
        agir={agir}
        ocupado={ocupado}
        editar={editar}
        podemHoje={podemHoje}
        aCombinar={aCombinar}
        outrosSalvos={outrosSalvos}
        chamar={chamar}
      />
    </>
  );
}

type Atribuir = (pessoaId: string, motoristaId: string | null) => void;
/** Pessoa que pode ser arrastada (ou tocada e depois solta numa vaga). */
function Ficha({
  p,
  pego,
  pegar,
  sub,
  aviso,
  compacta,
  children,
}: {
  p: Pessoa;
  pego: string;
  pegar: (id: string) => void;
  sub?: string;
  aviso?: string;
  compacta?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`g-ficha${pego === p.id ? " pego" : ""}${compacta ? " compacta" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", p.id);
        e.dataTransfer.effectAllowed = "move";
        pegar(p.id);
      }}
      onDragEnd={() => pegar("")}
    >
      <button
        type="button"
        className="g-ficha-nome"
        aria-pressed={pego === p.id}
        title={`${p.nome}${sub ? ` · ${sub}` : ""}: arraste para um carro, ou toque e depois toque no carro`}
        onClick={(e) => {
          e.stopPropagation();
          pegar(pego === p.id ? "" : p.id);
        }}
      >
        {!compacta && <i aria-hidden="true">⠿</i>}
        <span>
          {p.nome}
          {!compacta && (sub || aviso) && (
            <small>
              {aviso && <em className="g-caiu">{aviso}</em>} {sub}
            </small>
          )}
        </span>
      </button>
      {children}
    </div>
  );
}

/** Ícone de três pontos com as ações do carro. */
function MenuCarro({
  carro,
  dia,
  db,
  usuario,
  agir,
  editar,
}: {
  carro: Carro;
  dia: Dia;
  db: Db;
  usuario: string;
  agir: Agir;
  editar: (e: Edicao) => void;
}) {
  const { aberto, setAberto, ref, balao } = useBalao<HTMLSpanElement>();
  const [copiou, setCopiou] = useState(false);
  const [aviso, setAviso] = useState<TipoAviso | null>(null);
  const m = carro.motorista;
  const soDirige = m.diaMarcado !== dia.id;
  const fechar = () => setAberto(false);
  async function mudarHora() {
    fechar();
    const v = await pedirHorario(`Horário do carro de ${primeiroNome(m.nome)}`, carro.hora, HORAS_SAIDA);
    if (v === null) return;
    void agir({ tipo: "carro.ajustar", diaId: dia.id, motoristaId: m.id, horario: v });
  }
  async function tirar() {
    fechar();
    const quem = carro.passageiros.map((p) => p.nome).join(", ");
    const ok = await confirmar({
      titulo: `Tirar o carro de ${m.nome} deste dia?`,
      texto: `${m.nome} continua cadastrado, só não dirige em ${ddmm(dia.data)}.`,
      avisos: quem ? [`${quem} ${carro.passageiros.length === 1 ? "fica" : "ficam"} sem carona.`] : [],
      botao: "Tirar do dia",
      perigo: true,
    });
    if (ok) void agir({ tipo: "motorista.escalar", id: m.id, diaId: dia.id, escalado: false });
  }
  const abrirAviso = (t: TipoAviso) => {
    fechar();
    setAviso(t);
  };
  return (
    <span className="g-menu" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="g-tres" aria-label={`Opções do carro de ${m.nome}`} aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="5" cy="12" r="2" fill="currentColor" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <circle cx="19" cy="12" r="2" fill="currentColor" />
        </svg>
      </button>
      {aberto && (
        <Flutuante ancora={ref} balao={balao} className="g-balao g-menu-caixa" role="menu">
          <button type="button" role="menuitem" onClick={mudarHora}>
            Trocar horário <small>{carro.hora || "sem horário"}</small>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!m.whatsapp}
            onClick={async () => {
              if (await copiarTexto(mascaraFone(m.whatsapp))) {
                setCopiou(true);
                window.setTimeout(() => setCopiou(false), 1000);
              }
            }}
          >
            {copiou ? "Copiado ✓" : "Copiar número"} <small>{m.whatsapp ? mascaraFone(m.whatsapp) : "sem telefone"}</small>
          </button>
          <span className="g-menu-linha" />
          <button type="button" role="menuitem" className="destaque" disabled={!m.whatsapp} onClick={() => abrirAviso("motorista")}>
            Avisar motorista <small>lista de passageiros</small>
          </button>
          <button type="button" role="menuitem" className="destaque" disabled={!carro.fechado} onClick={() => abrirAviso("passageiro")}>
            Avisar passageiros <small>{carro.fechado ? carro.passageiros.length : "feche o carro antes"}</small>
          </button>
          {carro.fechado && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                fechar();
                void agir({ tipo: "carro.fechar", diaId: dia.id, motoristaId: m.id, fechado: false });
              }}
            >
              Reabrir carro <small>o site deixa de mostrar</small>
            </button>
          )}
          <span className="g-menu-linha" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              fechar();
              editar(m);
            }}
          >
            Editar
          </button>
          {soDirige && (
            <button type="button" role="menuitem" className="perigo" onClick={tirar}>
              Tirar do dia
            </button>
          )}
        </Flutuante>
      )}
      {aviso && <JanelaMensagem tipo={aviso} carro={carro} dia={dia} db={db} usuario={usuario} agir={agir} fechar={() => setAviso(null)} />}
    </span>
  );
}

/** "+ Motorista": lista os motoristas (primeiro os que disseram que podem neste dia) e põe o carro no dia. */
function MaisCarro({
  podemHoje,
  aCombinar,
  outrosSalvos,
  diaId,
  chamar,
  editar,
  ocupado,
}: {
  podemHoje: Pessoa[];
  aCombinar: Pessoa[];
  outrosSalvos: Pessoa[];
  diaId: string;
  chamar: (id: string) => void;
  editar: (e: Edicao) => void;
  ocupado: boolean;
}) {
  const { aberto, setAberto, ref, balao } = useBalao<HTMLSpanElement>();
  const item = (m: Pessoa) => {
    const h = horaDoMotorista(m, diaId);
    return (
      <button
        key={m.id}
        type="button"
        role="menuitem"
        disabled={ocupado}
        onClick={() => {
          setAberto(false);
          chamar(m.id);
        }}
      >
        <span>
          {m.nome}
          <small>
            {rotuloVagas(m)}
            {m.disponibilidade === "fixo" ? " · fixo, fora hoje" : ""}
            {h ? ` · sai ${h}` : ""}
          </small>
        </span>
        <b aria-hidden="true">+</b>
      </button>
    );
  };
  return (
    <span className="g-menu" ref={ref}>
      <button
        type="button"
        className="botao botao-mini"
        aria-haspopup="menu"
        aria-expanded={aberto}
        title={podemHoje.length ? `${podemHoje.length} disseram que podem dirigir neste dia` : undefined}
        onClick={() => setAberto((v) => !v)}
      >
        + Motorista{podemHoje.length > 0 && <span className="g-conta">{podemHoje.length}</span>}
      </button>
      {aberto && (
        <Flutuante ancora={ref} balao={balao} className="g-balao g-menu-caixa g-mais-caixa" role="menu">
          {podemHoje.length > 0 && <span className="g-menu-titulo">Disseram que podem neste dia</span>}
          {podemHoje.map(item)}
          {aCombinar.length > 0 && <span className="g-menu-titulo">A combinar (ligar antes)</span>}
          {aCombinar.map(item)}
          {outrosSalvos.length > 0 && <span className="g-menu-titulo">Outros motoristas</span>}
          {outrosSalvos.map(item)}
          {podemHoje.length + aCombinar.length + outrosSalvos.length === 0 && <span className="g-menu-mudo">Nenhum motorista livre.</span>}
          <span className="g-menu-linha" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              editar("motorista");
            }}
          >
            Cadastrar motorista novo
          </button>
        </Flutuante>
      )}
    </span>
  );
}

/** Quadro "quem vai com quem": pessoas à esquerda, carros à direita; arrasta para o lugar. */
function Escalacao({
  db,
  r,
  diaId,
  usuario,
  agir,
  ocupado,
  editar,
  podemHoje,
  aCombinar,
  outrosSalvos,
  chamar,
}: {
  db: Db;
  r: ResumoDia;
  diaId: string;
  usuario: string;
  agir: Agir;
  ocupado: boolean;
  editar: (e: Edicao) => void;
  podemHoje: Pessoa[];
  aCombinar: Pessoa[];
  outrosSalvos: Pessoa[];
  chamar: (id: string) => void;
}) {
  const [pego, setPego] = useState("");
  const [sobre, setSobre] = useState("");
  useEffect(() => setPego(""), [diaId]);
  const dia = db.config.dias.find((d) => d.id === diaId)!;
  const atribuir: Atribuir = (pessoaId, motoristaId) => {
    setPego("");
    setSobre("");
    if (ocupado) return;
    if ((r.vaiCom[pessoaId]?.id ?? null) === motoristaId) return;
    void agir({ tipo: "carona.atribuir", diaId, pessoaId, motoristaId });
  };
  // Área que recebe a pessoa arrastada: um carro (com vaga) ou o painel (tira do carro).
  const alvo = (id: string, motoristaId: string | null, aceita: boolean) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!aceita) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (sobre !== id) setSobre(id);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setSobre("");
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const pid = e.dataTransfer.getData("text/plain");
      if (pid && aceita) atribuir(pid, motoristaId);
    },
  });
  const noCarro = !!(pego && r.vaiCom[pego]);
  const mais = () => (
    <MaisCarro podemHoje={podemHoje} aCombinar={aCombinar} outrosSalvos={outrosSalvos} diaId={diaId} chamar={chamar} editar={editar} ocupado={ocupado} />
  );

  return (
    <section className="g-escalacao" id="g-caronas">
      <div className="g-titulo-linha g-secao">
        <h2 className="g-titulo g-titulo-dica">
          Quem vai com quem
          <Dica rotulo="Como montar os carros">
            Arraste a pessoa para um carro. No celular: toque na pessoa e depois no carro. Para tirar alguém do carro, arraste de volta para
            “Precisam de carona” ou use o ×.
          </Dica>
        </h2>
        {pego && (
          <small className="g-aviso-toque" aria-live="polite">
            Agora toque no carro{noCarro ? " (ou em “Precisam de carona” para tirar do carro)" : ""}.
          </small>
        )}
      </div>
      <div className="g-quadro">
        <aside
          className={`g-banco${sobre === "banco" ? " sobre" : ""}${noCarro ? " recebe" : ""}`}
          {...alvo("banco", null, true)}
          onClick={() => pego && r.vaiCom[pego] && atribuir(pego, null)}
        >
          <h3 className="rotulo">Precisam de carona · {r.semCarona.length}</h3>
          {r.semCarona.length === 0 ? (
            <p className="g-mudo">Ninguém esperando carona.</p>
          ) : (
            <div className="g-fichas">
              {r.semCarona.map((p) => (
                <Ficha
                  key={p.id}
                  p={p}
                  pego={pego}
                  pegar={setPego}
                  sub={subPassageiro(p)}
                  aviso={p.caronaCaiu === diaId ? "perdeu a carona" : r.carona.espera.includes(p.id) ? "espera" : undefined}
                />
              ))}
            </div>
          )}
          {r.aDefinir.length > 0 && (
            <>
              <h3 className="rotulo">Transporte a definir · {r.aDefinir.length}</h3>
              <div className="g-fichas">
                {r.aDefinir.map((p) => (
                  <Ficha key={p.id} p={p} pego={pego} pegar={setPego} sub={subPassageiro(p)}>
                    <button type="button" className="g-link" onClick={() => editar(p)}>
                      Definir
                    </button>
                  </Ficha>
                ))}
              </div>
            </>
          )}
        </aside>

        <div className="g-carros-area">
          <div className="g-carros-cab">
            <h3 className="rotulo">
              {r.carros.length} {r.carros.length === 1 ? "carro" : "carros"} · {r.vagasLivres} {r.vagasLivres === 1 ? "lugar livre" : "lugares livres"}
            </h3>
            {mais()}
          </div>
          <div className="g-carros">
            {r.carros.map((c) => {
              const aceita = c.livres > 0 || (!!pego && r.vaiCom[pego]?.id === c.motorista.id);
              const props = {
                carro: c,
                dia,
                db,
                r,
                usuario,
                agir,
                ocupado,
                editar,
                pego,
                pegar: setPego,
                sobre: sobre === c.motorista.id,
                alvo: alvo(c.motorista.id, c.motorista.id, aceita),
                atribuir,
              };
              return <CarroBilhete key={c.motorista.id} {...props} />;
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

interface PropsCarro {
  carro: Carro;
  dia: Dia;
  db: Db;
  r: ResumoDia;
  usuario: string;
  agir: Agir;
  ocupado: boolean;
  editar: (e: Edicao) => void;
  pego: string;
  pegar: (id: string) => void;
  sobre: boolean;
  alvo: Record<string, unknown>;
  atribuir: Atribuir;
}

/** Partes comuns aos três visuais: estado de "recebe", horário e passageiros. */
function useCarro({ carro, r, pego, atribuir, agir, dia }: PropsCarro) {
  const m = carro.motorista;
  const recebe = !!pego && carro.livres > 0 && r.vaiCom[pego]?.id !== m.id;
  const soltar = () => recebe && atribuir(pego, m.id);
  async function mudarHora(e: React.MouseEvent) {
    e.stopPropagation();
    const v = await pedirHorario(`Horário do carro de ${primeiroNome(m.nome)}`, carro.hora, HORAS_SAIDA);
    if (v !== null) void agir({ tipo: "carro.ajustar", diaId: dia.id, motoristaId: m.id, horario: v });
  }
  return { m, recebe, soltar, mudarHora };
}

function Hora({ carro, aoClicar }: { carro: Carro; aoClicar: (e: React.MouseEvent) => void }) {
  const fora = foraDaJanela(carro.hora);
  return (
    <button
      type="button"
      className={`g-hora-chip${carro.hora ? "" : " falta"}${fora ? " fora" : ""}`}
      onClick={aoClicar}
      title={carro.hora ? (fora ? `Fora da janela de ${HORAS_SAIDA[0]} a ${HORAS_SAIDA[HORAS_SAIDA.length - 1]}. Clique para mudar.` : "Clique para mudar o horário") : "Falta o horário de saída"}
    >
      {carro.hora || "Horário?"}
    </button>
  );
}

function Passageiro({ p, props }: { p: Pessoa; props: PropsCarro }) {
  return (
    <Ficha p={p} pego={props.pego} pegar={props.pegar} sub={subPassageiro(p)} compacta={false}>
      <button
        type="button"
        className="g-tirar"
        disabled={props.ocupado}
        onClick={(e) => {
          e.stopPropagation();
          props.atribuir(p.id, null);
        }}
        aria-label={`Tirar ${p.nome} deste carro`}
        title="Tirar do carro"
      >
        ×
      </button>
    </Ficha>
  );
}

/** Resumo do dia em três cartões: doadores (barra até a meta), caronas (dá ou não para levar todos) e carros (lugares e horários). */
function Placar({ r, dia }: { r: ResumoDia; dia: Dia }) {
  const n = r.marcados.length;
  const sem = r.semCarona.length;
  const faltamLugares = Math.max(0, sem - r.vagasLivres);
  const doa = dia.meta === 0 ? "" : r.faltam > 0 ? "falta" : "ok";
  const carona =
    sem === 0
      ? { cls: "ok", selo: "Todos com carona" }
      : faltamLugares === 0
        ? { cls: "atencao", selo: "Cabe todo mundo: falta pôr nos carros" }
        : { cls: "falta", selo: `Faltam ${faltamLugares} ${faltamLugares === 1 ? "lugar" : "lugares"}: chame motoristas` };
  const carros = [...r.carros].sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99"));
  const lugares = carros.reduce((t, c) => t + c.lugares, 0);
  return (
    <div className="g-placar">
      <section className={doa}>
        <header>
          <span>Doadores</span>
          <Icone nome="gota" tam={20} />
        </header>
        <p className="g-placar-num">
          <b>{n}</b>
          {dia.meta > 0 && <span>/ {dia.meta}</span>}
        </p>
        {dia.meta > 0 && <Pessoinhas n={n} meta={dia.meta} />}
        <small className="g-placar-sub">
          {dia.meta === 0
            ? "Sem meta definida"
            : r.faltam > 0
              ? `Faltam ${r.faltam} para a meta`
              : n > dia.meta
                ? `Meta batida · ${n - dia.meta} a mais`
                : "Meta batida"}
        </small>
      </section>

      <section className={carona.cls}>
        <header>
          <span>Precisam de carona</span>
          <Icone nome="pessoa" tam={20} />
        </header>
        <p className="g-placar-num">
          <b>{sem}</b>
          <span>{sem === 1 ? "pessoa" : "pessoas"}</span>
        </p>
        <span className="g-selo">{carona.selo}</span>
        {r.carona.ativo && (
          <small className="g-placar-sub">
            Carona certa: {r.carona.certa} · espera: {r.carona.espera.length}
            {r.carona.cheio ? " · não aceita mais pedidos" : ` · aceita até ${r.carona.teto}`}
          </small>
        )}
      </section>

      <section className={`g-placar-carros${carros.length ? "" : " falta"}`}>
        <header>
          <span>Carros</span>
          <Icone nome="carro" tam={20} />
        </header>
        <p className="g-placar-num">
          <b>{carros.length}</b>
          <span>{carros.length === 1 ? "carro" : "carros"}</span>
        </p>
        {carros.length === 0 ? (
          <>
            <span className="g-selo">Nenhum carro ainda</span>
            <small className="g-placar-sub">Saída às {SAIDA_PADRAO}</small>
          </>
        ) : (
          <small className="g-placar-sub">
            {lugares} {lugares === 1 ? "lugar" : "lugares"} · {r.vagasLivres} {r.vagasLivres === 1 ? "livre" : "livres"}
          </small>
        )}
        {carros.length > 0 && (
          <ul className="g-placar-motoristas" aria-label="Motoristas e horário de saída">
            {carros.slice(0, 4).map((c) => (
              <li key={c.motorista.id}>
                <span>{primeiroNome(c.motorista.nome)}</span>
                <time className={c.hora ? "" : "sem"}>{c.hora ? `sai ${c.hora}` : "sem horário"}</time>
              </li>
            ))}
            {carros.length > 4 && <li className="mais">+{carros.length - 4} carros</li>}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Uma pessoinha por vaga da meta; quem passa da meta aparece em verde depois. */
function Pessoinhas({ n, meta }: { n: number; meta: number }) {
  const total = Math.max(n, meta);
  const LIMITE = 30;
  const mostrar = Math.min(total, LIMITE);
  return (
    <div className="g-pessoinhas" role="img" aria-label={`${n} de ${meta} doadores`}>
      {Array.from({ length: mostrar }, (_, i) => (
        <svg key={i} viewBox="0 0 12 16" width="15" height="20" className={i < Math.min(n, meta) ? "cheia" : i < meta ? "vazia" : "extra"} aria-hidden="true">
          <circle cx="6" cy="4" r="3" />
          <path d="M1 15.5c0-3.6 2.2-6 5-6s5 2.4 5 6z" />
        </svg>
      ))}
      {total > LIMITE && <span>+{total - LIMITE}</span>}
    </div>
  );
}

/** Cidade de saída só quando não é a cidade de saída (quase todos saem de lá). */
function origemFora(p: Pessoa) {
  return p.cidade === "saida" ? undefined : saiDe(p) || undefined;
}

/** Para quem vai de carona: cidade (se não for a cidade de saída) e onde pediu para ser buscado. */
function subPassageiro(p: Pessoa) {
  return [origemFora(p), p.precisaCarona && p.pontoBusca ? `buscar em: ${p.pontoBusca}` : ""].filter(Boolean).join(" · ") || undefined;
}

/** Carro em bilhete de papel. */
function CarroBilhete(props: PropsCarro) {
  const { carro, dia, sobre, alvo } = props;
  const { m, recebe, soltar, mudarHora } = useCarro(props);
  const origem = origemFora(m);
  return (
    <article className={`ticket g-carro${sobre ? " sobre" : ""}${recebe ? " recebe" : ""}`} {...alvo} onClick={soltar}>
      <header>
        <strong>
          {m.nome} <Papel p={m} diaId={dia.id} />
        </strong>
        <MenuCarro {...props} />
      </header>
      <div className="g-carro-meta">
        <Hora carro={carro} aoClicar={mudarHora} />
        {origem && <span>{origem}</span>}
        {m.veiculo && <span title="Carro">{[m.veiculo.modelo, m.veiculo.placa].filter(Boolean).join(" · ")}</span>}
        <span className={carro.livres === 0 ? "cheio" : ""}>
          {carro.passageiros.length}/{carro.lugares} lugares
        </span>
      </div>
      <ol className="g-assentos">
        {carro.passageiros.map((p) => (
          <li key={p.id}>
            <Passageiro p={p} props={props} />
          </li>
        ))}
        {Array.from({ length: carro.livres }, (_, i) => (
          <li key={`livre${i}`} className="livre">
            <i aria-hidden="true" />
            <span>{recebe ? "Soltar aqui" : "vaga livre"}</span>
          </li>
        ))}
      </ol>
      <FecharCarro {...props} />
    </article>
  );
}

/** Fechar o carro (12.43): só depois disso o site mostra a carona ao passageiro e a lista ao motorista. */
function FecharCarro({ carro, dia, agir, ocupado }: PropsCarro) {
  const m = carro.motorista;
  if (carro.passageiros.length === 0) return null;
  const fechar = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirmar({
      titulo: carro.mudou ? `Fechar de novo o carro de ${primeiroNome(m.nome)}?` : `Fechar o carro de ${primeiroNome(m.nome)}?`,
      texto: "Passageiros e motorista passam a ver a carona em “Minha doação”.",
      itens: [`${carro.hora ? `Sai às ${carro.hora}` : `Sai às ${SAIDA_PADRAO}`}`, ...carro.passageiros.map((p) => p.nome)],
      botao: "Fechar carro",
    });
    if (ok) void agir({ tipo: "carro.fechar", diaId: dia.id, motoristaId: m.id, fechado: true });
  };
  if (carro.fechado && !carro.mudou)
    return (
      <p className="g-carro-fechado" onClick={(e) => e.stopPropagation()}>
        <Icone nome="ok" tam={14} /> Fechado · o site já mostra
      </p>
    );
  return (
    <div className={`g-carro-fechar${carro.mudou ? " mudou" : ""}`} onClick={(e) => e.stopPropagation()}>
      {carro.mudou && <small>Mudou depois de fechar: avise e feche de novo.</small>}
      <button type="button" className="botao botao-mini" disabled={ocupado} onClick={fechar}>
        {carro.mudou ? "Fechar de novo" : "Fechar carro"}
      </button>
    </div>
  );
}
