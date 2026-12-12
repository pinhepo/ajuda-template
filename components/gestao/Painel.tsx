"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PERIODOS, diaCurto, diaNumero, diaSemana, formatarWhats, hojeIso, linkWhats, rotuloPeriodo, soDigitos } from "@/lib/format";
import { Escolha } from "@/components/Escolha";
import { copiarTexto } from "@/lib/copiar";
import { mensagemLinkPessoal, mensagemParaDoador, proximoDiaDirigindo, textoDoDia, type TipoMensagem } from "@/lib/mensagens";
import { marcadosNoDia, motoristasDisponiveis, resumoDoDia, temCarroComVagas } from "@/lib/regras";
import type { Copia } from "@/lib/store";
import type { Acao, CadastroEntrada, Cidade, Config, DB, Periodo, Pessoa } from "@/lib/types";
import { CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, EXEMPLO, NOME_DO_SITE } from "@/lib/campanha";

type Aba = "geral" | "dia" | "pessoas" | "config";
type Agir = (acao: Acao) => Promise<boolean>;
/** uma pessoa existente, um cadastro novo ou um cadastro novo já como motorista que não doa */
type Editavel = Pessoa | "nova" | "motorista";

/** `curto`: nome usado em tela de celular, para as quatro abas caberem sem rolar */
const ABAS: { id: Aba; rotulo: string; curto: string }[] = [
  { id: "geral", rotulo: "Visão geral", curto: "Geral" },
  { id: "dia", rotulo: "Dia a dia", curto: "Dias" },
  { id: "pessoas", rotulo: "Pessoas", curto: "Pessoas" },
  { id: "config", rotulo: "Configurações", curto: "Config." },
];

/** Quanto o dia já encheu de doadores, para a cor: meta batida, 80% ou mais, metade ou mais, menos da metade. */
const nivelDoDia = (n: number, meta: number) => (meta <= 0 ? "" : n >= meta ? " n-cheio" : n >= meta * 0.8 ? " n-quase" : n >= meta * 0.5 ? " n-meio" : " n-pouco");

const vagasDe = (p: Pessoa) => `${p.vagas} ${p.vagas === 1 ? "vaga" : "vagas"}`;

const situacao = (p: Pessoa) =>
  p.soMotorista
    ? `Só dirige · ${vagasDe(p)}`
    : p.precisaCarona
    ? "Precisa de carona"
    : p.daCarona
      ? `Dá carona · ${p.vagas} ${p.vagas === 1 ? "vaga" : "vagas"}`
      : p.aDefinir
        ? "A definir"
        : p.temCarro
          ? "Vai de carro próprio"
          : "Vai por conta própria";

const classeSituacao = (p: Pessoa) => (p.precisaCarona ? "pede" : p.daCarona ? "oferece" : p.aDefinir ? "indef" : "");

/** O número abre a conversa; com `mensagem`, um segundo link abre a conversa com o texto já escrito. */
function Whats({ numero, mensagem }: { numero: string; mensagem?: { tipo: TipoMensagem; texto: string } | null }) {
  if (!numero) return <span className="g-mudo">sem telefone</span>;
  return (
    <>
      <a className="g-whats" href={linkWhats(numero)} target="_blank" rel="noopener noreferrer">
        {formatarWhats(numero)}
      </a>
      {mensagem && (
        <a
          className={`g-whats-msg${mensagem.tipo === "confirmar" ? " pedir" : ""}`}
          href={linkWhats(numero, mensagem.texto)}
          target="_blank"
          rel="noopener noreferrer"
          title={mensagem.texto}
        >
          {mensagem.tipo === "confirmar" ? "Pedir confirmação" : "Mandar lembrete"} <span aria-hidden="true">↗</span>
        </a>
      )}
    </>
  );
}

/** Etiqueta ao lado do nome de quem vai só para dirigir: nunca doa, ou doa em outro dia e nesse só leva gente. */
const SoDirige = ({ p, diaId }: { p: Pessoa; diaId?: string }) =>
  p.soMotorista ? <span className="g-papel">não doa</span> : diaId && p.diaMarcado !== diaId ? <span className="g-papel">só dirige hoje</span> : null;

function Marca({ rotulo, valor, aoMudar, desligado }: { rotulo: string; valor: boolean; aoMudar: (v: boolean) => void; desligado?: boolean }) {
  return (
    <label className={`g-marca${valor ? " on" : ""}`}>
      <input type="checkbox" checked={valor} disabled={desligado} onChange={(e) => aoMudar(e.target.checked)} />
      <span>{rotulo}</span>
    </label>
  );
}

export default function Painel({ inicial, usuario }: { inicial: DB; usuario: string }) {
  const hoje = useMemo(hojeIso, []);
  const [db, setDb] = useState(inicial);
  const [aba, setAba] = useState<Aba>("geral");
  const [diaId, setDiaId] = useState<string>(
    () => (inicial.config.dias.find((d) => d.data >= hoje) ?? inicial.config.dias[inicial.config.dias.length - 1])?.id ?? "",
  );
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [editando, setEditando] = useState<Editavel | null>(null);

  const chamar = async (init?: RequestInit) => {
    setOcupado(true);
    setErro("");
    try {
      const r = await fetch("/api/gestao/acao", init);
      if (r.status === 401) {
        window.location.reload();
        return false;
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para salvar agora.");
      setDb(j.db);
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para salvar agora.");
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const agir: Agir = (acao) =>
    chamar({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(acao) });

  const sair = async () => {
    await fetch("/api/gestao/login", { method: "DELETE" });
    window.location.reload();
  };

  const diaAtual = db.config.dias.find((d) => d.id === diaId) ?? db.config.dias[0];

  return (
    <div className="g">
      <header className="g-topo">
        <a className="marca" href="/">
          <i aria-hidden="true" /> {NOME_DO_SITE}
        </a>
        <span className="rotulo">Gestão · {usuario}</span>
        <div className="g-topo-acoes">
          <span className={`g-estado${ocupado ? " on" : ""}`} aria-live="polite">
            {ocupado ? "Salvando…" : ""}
          </span>
          <button type="button" className="g-link" onClick={() => chamar()} disabled={ocupado}>
            Atualizar
          </button>
          <button type="button" className="g-link" onClick={sair}>
            Sair
          </button>
        </div>
      </header>

      <nav className="g-abas" aria-label="Seções da gestão">
        {ABAS.map((a) => (
          <button key={a.id} type="button" className={aba === a.id ? "on" : ""} onClick={() => setAba(a.id)}>
            <span className="aba-longa">{a.rotulo}</span>
            <span className="aba-curta" aria-hidden="true">
              {a.curto}
            </span>
            {a.id === "pessoas" && <em>{db.pessoas.length}</em>}
          </button>
        ))}
      </nav>

      {EXEMPLO && (
        <p className="g-aviso-exemplo" role="status">
          <b>Atenção: o site ainda está com os textos de exemplo.</b> Abra o arquivo <code>campanha.config.ts</code>, coloque os dados da sua campanha e mude <code>exemplo</code> para <code>false</code>. O guia “COMECE-AQUI” explica passo a passo.
        </p>
      )}

      {erro && (
        <p className="erro g-erro" role="alert">
          {erro}
          <button type="button" onClick={() => setErro("")} aria-label="Fechar aviso">
            ×
          </button>
        </p>
      )}

      <main className="g-corpo">
        {aba === "geral" && (
          <Geral
            db={db}
            hoje={hoje}
            abrirDia={(id) => {
              setDiaId(id);
              setAba("dia");
            }}
            irConfig={() => setAba("config")}
          />
        )}
        {aba === "dia" && (
          <DiaADia
            db={db}
            hoje={hoje}
            usuario={usuario}
            agir={agir}
            ocupado={ocupado}
            diaId={diaAtual?.id ?? ""}
            setDiaId={setDiaId}
            editar={setEditando}
            irConfig={() => setAba("config")}
          />
        )}
        {aba === "pessoas" && <Pessoas db={db} usuario={usuario} agir={agir} ocupado={ocupado} editar={setEditando} receberDb={setDb} />}
        {aba === "config" && <Configuracoes db={db} agir={agir} ocupado={ocupado} receberDb={setDb} />}
      </main>

      {editando && (
        <FormPessoa
          db={db}
          pessoa={typeof editando === "string" ? null : editando}
          comoMotorista={editando === "motorista"}
          diaSugerido={aba === "dia" ? (diaAtual?.id ?? null) : null}
          ocupado={ocupado}
          fechar={() => setEditando(null)}
          salvar={async (entrada) => {
            const ok = await agir(
              typeof editando === "string"
                ? { tipo: "pessoa.criar", pessoa: entrada }
                : { tipo: "pessoa.editar", id: editando.id, pessoa: entrada },
            );
            if (ok) setEditando(null);
          }}
        />
      )}
    </div>
  );
}

// ---------- Visão geral ----------

function Geral({ db, hoje, abrirDia, irConfig }: { db: DB; hoje: string; abrirDia: (id: string) => void; irConfig: () => void }) {
  const motoristas = db.pessoas.filter((p) => p.soMotorista).length;
  const total = db.pessoas.length - motoristas;
  const doaram = db.pessoas.filter((p) => p.doou).length;
  const semDia = db.pessoas.filter((p) => !p.diaMarcado && !p.soMotorista).length;
  const proximos = db.config.dias.filter((d) => d.data >= hoje);
  const faltamSemana = proximos.slice(0, 5).reduce((s, d) => s + Math.max(0, d.meta - marcadosNoDia(db, d.id).length), 0);
  const [verPassados, setVerPassados] = useState(false);
  const passados = db.config.dias.filter((d) => d.data < hoje);
  const dias = verPassados ? db.config.dias : proximos;

  return (
    <>
      <div className="g-numeros">
        <div>
          <b>{total}</b>
          <span>
            {total === 1 ? "doador na lista" : "doadores na lista"}
            {motoristas > 0 ? ` · mais ${motoristas} que só ${motoristas === 1 ? "dirige" : "dirigem"}` : ""}
          </span>
        </div>
        <div>
          <b>{doaram}</b>
          <span>já doaram</span>
        </div>
        <div className={faltamSemana ? "alerta" : ""}>
          <b>{faltamSemana}</b>
          <span>vagas abertas nos próximos 5 dias</span>
        </div>
        <div>
          <b>{semDia}</b>
          <span>sem dia marcado (reserva)</span>
        </div>
      </div>

      <div className="g-titulo-linha">
        <h2 className="g-titulo">Como estão os dias</h2>
        <Legenda />
        {passados.length > 0 && (
          <button type="button" className="g-link" onClick={() => setVerPassados((v) => !v)}>
            {verPassados ? "Esconder dias que já passaram" : `Mostrar ${passados.length} ${passados.length === 1 ? "dia que já passou" : "dias que já passaram"}`}
          </button>
        )}
      </div>

      {db.config.dias.length === 0 ? (
        <div className="g-vazio">
          <p>Nenhum dia cadastrado ainda.</p>
          <button type="button" className="botao botao-mini" onClick={irConfig}>
            Cadastrar dias <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : (
        <div className="g-dias">
          {dias.map((d) => {
            const r = resumoDoDia(db, d.id);
            const n = r.marcados.length;
            const pct = d.meta > 0 ? Math.min(100, (n / d.meta) * 100) : 0;
            return (
              <button
                key={d.id}
                type="button"
                className={`g-dia${d.data < hoje ? " passado" : ""}${d.data === hoje ? " hoje" : ""}${nivelDoDia(n, d.meta)}`}
                onClick={() => abrirDia(d.id)}
              >
                <span className="rotulo">
                  {diaSemana(d.data)}
                  {d.data === hoje ? " · hoje" : ""}
                </span>
                <strong>{diaNumero(d.data)}</strong>
                <div className="g-dia-conta">
                  <b>{n}</b>
                  {d.meta > 0 && <span>de {d.meta}</span>}
                  {d.meta > 0 && <em className={r.faltam ? "falta" : "ok"}>{r.faltam ? `faltam ${r.faltam}` : "meta batida"}</em>}
                </div>
                {d.meta > 0 && (
                  <div className="g-barra" aria-hidden="true">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                )}
                <dl>
                  <div className={n > 0 && r.confirmados < n ? "alerta" : ""}>
                    <dt>Confirmados</dt>
                    <dd>
                      {r.confirmados}/{n}
                    </dd>
                  </div>
                  <div className={r.semCarona.length ? "alerta" : ""}>
                    <dt>Sem carona</dt>
                    <dd>{r.semCarona.length}</dd>
                  </div>
                  <div>
                    <dt>Doaram</dt>
                    <dd>{r.doaram}</dd>
                  </div>
                </dl>
                <span className="g-dia-ir">{d.responsavel ? `Resp.: ${d.responsavel}` : "Sem responsável"} · abrir →</span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function Legenda() {
  return (
    <ul className="g-legenda" aria-label="Cores dos dias">
      <li className="n-cheio">meta batida</li>
      <li className="n-quase">quase (80% ou mais)</li>
      <li className="n-meio">metade ou mais</li>
      <li className="n-pouco">menos da metade</li>
    </ul>
  );
}

// ---------- Dia a dia ----------

function DiaADia({
  db,
  hoje,
  usuario,
  agir,
  ocupado,
  diaId,
  setDiaId,
  editar,
  irConfig,
}: {
  db: DB;
  hoje: string;
  usuario: string;
  agir: Agir;
  ocupado: boolean;
  diaId: string;
  setDiaId: (id: string) => void;
  editar: (p: Editavel) => void;
  irConfig: () => void;
}) {
  const dia = db.config.dias.find((d) => d.id === diaId);
  const faixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    faixa.current?.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [diaId]);
  const [copia, setCopia] = useState<"" | "ok" | "falhou">("");
  useEffect(() => setCopia(""), [diaId]);

  if (!dia) {
    return (
      <div className="g-vazio">
        <p>Cadastre os dias da campanha para começar.</p>
        <button type="button" className="botao botao-mini" onClick={irConfig}>
          Cadastrar dias <span aria-hidden="true">→</span>
        </button>
      </div>
    );
  }

  const r = resumoDoDia(db, dia.id);
  const soltos = [...r.semCarona, ...r.aDefinir, ...r.porConta];
  const disponiveis = motoristasDisponiveis(db, dia.id);
  const opcaoMotorista = (p: Pessoa) => (
    <option key={p.id} value={p.id}>
      {p.nome} · {vagasDe(p)}
      {p.origem ? ` · ${p.origem}` : ""}
      {p.dias.includes(dia.id) ? " ✓" : ""}
    </option>
  );
  const carrosComVaga = r.carros.filter((c) => c.livres > 0);
  const grupos: { periodo: Periodo; titulo: string }[] = [
    { periodo: "manha", titulo: "Manhã" },
    { periodo: "tarde", titulo: "Tarde" },
    { periodo: "qualquer", titulo: "Horário a combinar" },
  ];
  const atribuir = (pessoaId: string, motoristaId: string | null) =>
    void agir({ tipo: "carona.atribuir", diaId: dia.id, pessoaId, motoristaId });
  const transporte = (p: Pessoa) => (r.vaiCom[p.id] ? `Vai com ${r.vaiCom[p.id].nome}` : situacao(p));

  return (
    <>
      <div className="g-dias-abas" role="tablist" aria-label="Dia" ref={faixa}>
        {db.config.dias.map((d) => {
          const n = marcadosNoDia(db, d.id).length;
          return (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={d.id === dia.id}
              className={`${d.id === dia.id ? "on" : ""}${d.data < hoje ? " passado" : ""}${nivelDoDia(n, d.meta)}`}
              onClick={() => setDiaId(d.id)}
            >
              <small>{d.data === hoje ? "hoje" : diaSemana(d.data).slice(0, 3)}</small>
              {diaNumero(d.data)}
              <em className={d.meta > 0 && n >= d.meta ? "ok" : ""}>
                {n}
                {d.meta > 0 ? `/${d.meta}` : ""}
              </em>
            </button>
          );
        })}
      </div>

      <Legenda />

      <div className="g-dia-cab">
        <h2>
          {diaSemana(dia.data)}, {diaNumero(dia.data)}
        </h2>
        <Responsavel key={dia.id} valor={dia.responsavel} ocupado={ocupado} salvar={(v) => void agir({ tipo: "dia.responsavel", diaId: dia.id, responsavel: v })} />
      </div>

      <div className="g-dia-acoes">
        <button
          type="button"
          className="botao botao-mini botao-claro"
          onClick={async () => {
            setCopia((await copiarTexto(textoDoDia(db, dia))) ? "ok" : "falhou");
            window.setTimeout(() => setCopia(""), 4000);
          }}
        >
          Copiar lista do dia
        </button>
        <span className={copia === "falhou" ? "g-mudo" : copia ? "g-ok" : "g-mudo"} aria-live="polite">
          {copia === "ok"
            ? "Copiada. É só colar no WhatsApp."
            : copia === "falhou"
              ? "O navegador não deixou copiar. Tente de novo."
              : "Doadores, confirmações e caronas, sem telefones: pronta para colar no grupo."}
        </span>
      </div>

      <div className="g-numeros">
        <div className={r.faltam ? "alerta" : ""}>
          <b>
            {r.marcados.length}
            {dia.meta > 0 && <i>/{dia.meta}</i>}
          </b>
          <span>{r.faltam > 0 ? `doadores · faltam ${r.faltam}` : "doadores marcados"}</span>
        </div>
        <div className={r.marcados.length > 0 && r.confirmados < r.marcados.length ? "alerta" : ""}>
          <b>
            {r.confirmados}
            <i>/{r.marcados.length}</i>
          </b>
          <span>confirmados</span>
        </div>
        <div className={r.semCarona.length ? "alerta" : ""}>
          <b>{r.semCarona.length}</b>
          <span>precisam de carona · {r.vagasLivres} vagas livres</span>
        </div>
        <div>
          <b>{r.doaram}</b>
          <span>já doaram</span>
        </div>
      </div>

      <div className="g-titulo-linha">
        <h2 className="g-titulo">Doadores do dia</h2>
        <button type="button" className="botao botao-mini" onClick={() => editar("nova")}>
          + Adicionar pessoa
        </button>
      </div>

      {r.marcados.length + r.motoristas.length === 0 ? (
        <div className="g-vazio">
          <p>Ninguém marcado para esse dia ainda.</p>
        </div>
      ) : (
        <div className="g-tabela-caixa">
          <table className="g-tabela">
            <thead>
              <tr>
                <th>Nº</th>
                <th>Nome</th>
                <th>WhatsApp</th>
                <th>Sai de</th>
                <th>Transporte</th>
                <th>Horário</th>
                <th>Situação</th>
                <th>
                  <span className="so-leitor">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {/* doadores numerados (são eles que contam na meta); quem só dirige vem depois, sem número */}
              {[...r.marcados, ...r.motoristas].map((p, i) => {
                // "apoio": está no dia só para dirigir (não doa nunca, ou doa em outro dia)
                const apoio = p.diaMarcado !== dia.id;
                return (
                <tr key={p.id} className={apoio ? "apoio" : p.doou ? "feito" : ""}>
                  <td className="g-num" data-label="Nº">{apoio ? "—" : i + 1}</td>
                  <td>
                    <strong>{p.nome}</strong> <SoDirige p={p} diaId={dia.id} />
                    {(p.contato || p.obs) && <small>{[p.contato && `Contato: ${p.contato}`, fimDaObs(p.obs)].filter(Boolean).join(" · ")}</small>}
                  </td>
                  <td data-label="WhatsApp">
                    <Whats numero={p.whatsapp} mensagem={mensagemParaDoador(db, p, usuario, r, dia.id)} />
                  </td>
                  <td data-label="Sai de">{p.origem || <span className="g-mudo">—</span>}</td>
                  <td data-label="Transporte">
                    <span className={`g-sit ${r.vaiCom[p.id] ? "ok" : classeSituacao(p)}`}>{transporte(p)}</span>
                  </td>
                  <td data-label="Horário" className="so-se-tem">
                    {p.horario === "qualquer" && !p.horarioObs ? <span className="g-mudo">—</span> : p.horario === "qualquer" ? p.horarioObs : rotuloPeriodo(p.horario)}
                    {p.horario !== "qualquer" && p.horarioObs && <small>{p.horarioObs}</small>}
                  </td>
                  <td data-label="Situação">
                    <div className="g-marcas">
                      {apoio ? (
                        <Marca
                          rotulo="Confirmou"
                          valor={p.diasConfirmados.includes(dia.id)}
                          desligado={ocupado}
                          aoMudar={(v) => void agir({ tipo: "motorista.confirmar", id: p.id, diaId: dia.id, confirmado: v })}
                        />
                      ) : (
                        <>
                          <Marca rotulo="Confirmou" valor={p.confirmado} desligado={ocupado} aoMudar={(v) => void agir({ tipo: "pessoa.status", id: p.id, confirmado: v })} />
                          <Marca rotulo="Doou" valor={p.doou} desligado={ocupado} aoMudar={(v) => void agir({ tipo: "pessoa.status", id: p.id, doou: v })} />
                        </>
                      )}
                    </div>
                  </td>
                  <td className="g-acoes">
                    <button type="button" className="g-link" onClick={() => editar(p)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className="g-link perigo"
                      disabled={ocupado}
                      onClick={() =>
                        apoio
                          ? window.confirm(`Tirar ${p.nome} da escala de motoristas deste dia? Quem ia no carro fica sem carona. O cadastro continua salvo.`) &&
                            void agir({ tipo: "motorista.escalar", id: p.id, diaId: dia.id, escalado: false })
                          : window.confirm(`Tirar ${p.nome} deste dia? A pessoa volta para a reserva (sem dia marcado).`) &&
                            void agir({ tipo: "pessoa.marcar", id: p.id, diaId: null })
                      }
                    >
                      Tirar do dia
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="g-logistica">
        <section>
          <h2 className="g-titulo">Quem vai com quem</h2>
          <div className="g-escalar">
            <select
              className="g-select-dia"
              value=""
              aria-label="Escalar neste dia um motorista já cadastrado"
              disabled={ocupado || disponiveis.length === 0}
              onChange={(e) => e.target.value && void agir({ tipo: "motorista.escalar", id: e.target.value, diaId: dia.id, escalado: true })}
            >
              <option value="">{disponiveis.length ? `+ Escalar motorista salvo (${disponiveis.length})` : "Nenhum motorista salvo fora deste dia"}</option>
              {disponiveis.some((p) => p.soMotorista) && <optgroup label="Só dirigem (não doam)">{disponiveis.filter((p) => p.soMotorista).map(opcaoMotorista)}</optgroup>}
              {disponiveis.some((p) => !p.soMotorista) && (
                <optgroup label="Doadores com carro (doam em outro dia)">{disponiveis.filter((p) => !p.soMotorista).map(opcaoMotorista)}</optgroup>
              )}
            </select>
            <button type="button" className="g-link" onClick={() => editar("motorista")}>
              + Cadastrar motorista novo
            </button>
            <small>O motorista fica salvo e pode ser escalado em quantos dias precisar. ✓ = disse que pode neste dia.</small>
          </div>
          {r.carros.length === 0 && (
            <div className="g-vazio">
              <p>Ninguém ofereceu carona nesse dia ainda.</p>
            </div>
          )}
          {grupos.map((g) => {
            const carros = r.carros.filter((c) => c.periodo === g.periodo);
            if (carros.length === 0) return null;
            return (
              <div key={g.periodo} className="g-grupo">
                <h3 className="rotulo">
                  {g.titulo} · {carros.length} {carros.length === 1 ? "carro" : "carros"}
                </h3>
                <div className="g-carros">
                  {carros.map((c) => (
                    <Carro
                      key={`${c.motorista.id}:${c.periodo}:${c.horario}`}
                      carro={c}
                      diaId={dia.id}
                      soltos={soltos}
                      ocupado={ocupado}
                      atribuir={atribuir}
                      ajustar={(periodo, horario) =>
                        void agir({ tipo: "carro.ajustar", diaId: dia.id, motoristaId: c.motorista.id, periodo, horario })
                      }
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        <aside>
          <h2 className="g-titulo">Precisam de carona</h2>
          {r.semCarona.length === 0 ? (
            <p className="g-mudo">Ninguém esperando carona.</p>
          ) : (
            <ul className="g-fila">
              {r.semCarona.map((p) => (
                <li key={p.id}>
                  <div>
                    <strong>{p.nome}</strong>
                    <small>
                      {p.origem || "origem não informada"} · {rotuloPeriodo(p.horario)}
                      {p.horarioObs ? ` · ${p.horarioObs}` : ""}
                    </small>
                    <Whats numero={p.whatsapp} />
                  </div>
                  <select
                    aria-label={`Escolher carro para ${p.nome}`}
                    value=""
                    disabled={ocupado || carrosComVaga.length === 0}
                    onChange={(e) => e.target.value && atribuir(p.id, e.target.value)}
                  >
                    <option value="">{carrosComVaga.length ? "Vai com…" : "Sem vagas"}</option>
                    {carrosComVaga.map((c) => (
                      <option key={c.motorista.id} value={c.motorista.id}>
                        {c.motorista.nome} ({c.livres} {c.livres === 1 ? "vaga" : "vagas"} · {rotuloPeriodo(c.periodo)})
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}

          {r.aDefinir.length > 0 && (
            <>
              <h2 className="g-titulo">Transporte a definir</h2>
              <ul className="g-fila simples">
                {r.aDefinir.map((p) => (
                  <li key={p.id}>
                    <div>
                      <strong>{p.nome}</strong>
                      <small>{p.origem || "origem não informada"}</small>
                    </div>
                    <button type="button" className="g-link" onClick={() => editar(p)}>
                      Definir
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className="g-titulo">Reserva para este dia</h2>
          {r.reservas.length === 0 ? (
            <p className="g-mudo">Ninguém disponível nesse dia sem data marcada.</p>
          ) : (
            <ul className="g-fila simples">
              {r.reservas.map((p) => (
                <li key={p.id}>
                  <div>
                    <strong>{p.nome}</strong>
                    <small>
                      {p.origem || "origem não informada"} · {situacao(p)}
                    </small>
                    <Whats numero={p.whatsapp} />
                  </div>
                  <button type="button" className="g-link" disabled={ocupado} onClick={() => void agir({ tipo: "pessoa.marcar", id: p.id, diaId: dia.id })}>
                    Marcar neste dia
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

function Responsavel({ valor, ocupado, salvar }: { valor: string; ocupado: boolean; salvar: (v: string) => void }) {
  const [v, setV] = useState(valor);
  return (
    <label className="campo g-resp">
      <span>Responsável do dia</span>
      <input
        type="text"
        value={v}
        maxLength={80}
        placeholder="Quem confirma na véspera"
        disabled={ocupado}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v.trim() !== valor && salvar(v)}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
}

function Carro({
  carro,
  diaId,
  soltos,
  ocupado,
  atribuir,
  ajustar,
}: {
  carro: ReturnType<typeof resumoDoDia>["carros"][number];
  diaId: string;
  soltos: Pessoa[];
  ocupado: boolean;
  atribuir: (pessoaId: string, motoristaId: string | null) => void;
  ajustar: (periodo: Periodo, horario: string) => void;
}) {
  const m = carro.motorista;
  const [horario, setHorario] = useState(carro.horario);

  return (
    <article className="ticket g-carro">
      <header>
        <strong>
          {m.nome} <SoDirige p={m} diaId={diaId} />
        </strong>
        <span>
          {carro.passageiros.length}/{m.vagas} vagas
        </span>
      </header>
      <p className="g-carro-info">
        {m.origem ? `Sai de ${m.origem}` : "Origem não informada"} · <Whats numero={m.whatsapp} />
      </p>

      <div className="g-carro-hora">
        <label className="campo">
          <span>Período</span>
          <select value={carro.periodo} disabled={ocupado} onChange={(e) => ajustar(e.target.value as Periodo, horario)}>
            {PERIODOS.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.valor === "qualquer" ? "A combinar" : p.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Saída</span>
          <input
            type="text"
            value={horario}
            maxLength={40}
            placeholder="Ex.: 7h30"
            onChange={(e) => setHorario(e.target.value)}
            onBlur={() => horario.trim() !== carro.horario && ajustar(carro.periodo, horario)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
      </div>

      <ol className="g-assentos">
        <li className="motorista">
          <i aria-hidden="true" />
          <span>{m.nome}</span>
          <em>dirige</em>
        </li>
        {carro.passageiros.map((p) => (
          <li key={p.id}>
            <i aria-hidden="true" />
            <span>
              {p.nome}
              {p.origem && <small>{p.origem}</small>}
            </span>
            <button type="button" className="g-link perigo" disabled={ocupado} onClick={() => atribuir(p.id, null)} aria-label={`Tirar ${p.nome} deste carro`}>
              tirar
            </button>
          </li>
        ))}
        {Array.from({ length: carro.livres }, (_, i) => (
          <li key={`livre${i}`} className="livre">
            <i aria-hidden="true" />
            {i === 0 && soltos.length > 0 ? (
              <select
                aria-label={`Adicionar passageiro ao carro de ${m.nome}`}
                value=""
                disabled={ocupado}
                onChange={(e) => e.target.value && atribuir(e.target.value, m.id)}
              >
                <option value="">Adicionar passageiro…</option>
                {soltos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                    {p.origem ? ` (${p.origem})` : ""}
                    {p.precisaCarona ? "" : " · não pediu carona"}
                  </option>
                ))}
              </select>
            ) : (
              <span>vaga livre</span>
            )}
          </li>
        ))}
      </ol>
    </article>
  );
}

// ---------- Pessoas ----------

type Ordem = "nome" | "dia" | "cidade" | "cadastro";
type Filtros = {
  busca: string;
  dia: string;
  status: string;
  transporte: string;
  cidade: string;
  /** cidade do cadastro (saida / local / outra / sem) */
  cid: string;
  via: string;
  ordem: Ordem;
  desc: boolean;
  porPagina: number;
  pagina: number;
};

const FILTROS_PADRAO: Filtros = {
  busca: "",
  dia: "",
  status: "",
  transporte: "",
  cidade: "",
  cid: "",
  via: "",
  ordem: "nome",
  desc: false,
  porPagina: 25,
  pagina: 1,
};

// Guarda os filtros enquanto a pessoa passeia pelas outras abas do painel.
let filtrosGuardados: Filtros = FILTROS_PADRAO;

const POR_PAGINA = [10, 25, 50, 100];
const VIAS: Record<Pessoa["via"], string> = { site: "Site", planilha: "Planilha", gestao: "Gestão" };
const SEM_CIDADE = "__sem";
const ROTULO_CIDADE: Record<Cidade, string> = { "": "", saida: CIDADE_DE_SAIDA, local: CIDADE_DO_LOCAL || "Cidade do local", outra: "Outra cidade" };

/** A observação pode guardar o registro de mudanças da própria pessoa: na lista só aparece o final. */
const fimDaObs = (obs: string) => (obs.length > 180 ? `…${obs.slice(-180)}` : obs);

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const tipoTransporte = (p: Pessoa) => (p.soMotorista ? "motorista" : p.precisaCarona ? "pede" : p.daCarona ? "oferece" : p.aDefinir ? "indef" : "conta");

const quandoCadastrou = (iso: string) => {
  const t = Date.parse(iso);
  if (!iso || Number.isNaN(t)) return "";
  return new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
};

/** 1 … 4 5 6 … 12 */
function paginasVisiveis(atual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const perto = new Set([1, total, atual - 1, atual, atual + 1].filter((n) => n >= 1 && n <= total));
  const ordenadas = [...perto].sort((a, b) => a - b);
  const saida: (number | "…")[] = [];
  ordenadas.forEach((n, i) => {
    if (i > 0 && n - ordenadas[i - 1] > 1) saida.push("…");
    saida.push(n);
  });
  return saida;
}

function Pessoas({
  db,
  usuario,
  agir,
  ocupado,
  editar,
  receberDb,
}: {
  db: DB;
  usuario: string;
  agir: Agir;
  ocupado: boolean;
  editar: (p: Editavel) => void;
  receberDb: (db: DB) => void;
}) {
  const hoje = useMemo(hojeIso, []);
  const [linkDe, setLinkDe] = useState<{ p: Pessoa; url: string } | null>(null);
  const [gerando, setGerando] = useState("");
  // no celular os filtros ficam recolhidos para a lista aparecer logo; no computador sempre aparecem
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [erroLink, setErroLink] = useState("");

  // O link pessoal nunca fica guardado em claro: gerar um novo mostra o endereço uma única vez e desativa o anterior.
  const gerarLink = async (p: Pessoa) => {
    if (p.acesso && !window.confirm(`${p.nome} já tem um link pessoal. Gerar outro desativa o anterior, e quem usa o antigo precisa receber o novo. Continuar?`)) return;
    setGerando(p.id);
    setErroLink("");
    try {
      const r = await fetch("/api/gestao/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: p.id }) });
      if (r.status === 401) {
        window.location.reload();
        return;
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para gerar o link agora.");
      receberDb(j.db);
      setLinkDe({ p, url: j.url });
    } catch (e) {
      setErroLink(e instanceof Error ? e.message : "Não deu para gerar o link agora.");
    } finally {
      setGerando("");
    }
  };
  const [f, setF] = useState<Filtros>(filtrosGuardados);
  const resumos = useMemo(() => new Map(db.config.dias.map((d) => [d.id, resumoDoDia(db, d.id)])), [db]);
  // qualquer mudança de filtro volta para a primeira página; só trocar de página mantém o resto
  const mudar = (parte: Partial<Filtros>) =>
    setF((antes) => {
      const depois = { ...antes, pagina: 1, ...parte };
      filtrosGuardados = depois;
      return depois;
    });

  const dataDoDia = useMemo(() => new Map(db.config.dias.map((d) => [d.id, d.data])), [db.config.dias]);

  const cidades = useMemo(() => {
    const mapa = new Map<string, { rotulo: string; n: number }>();
    for (const p of db.pessoas) {
      const chave = semAcento(p.origem);
      if (!chave) continue;
      const atual = mapa.get(chave);
      if (atual) atual.n++;
      else mapa.set(chave, { rotulo: p.origem.trim(), n: 1 });
    }
    return [...mapa.entries()].map(([chave, v]) => ({ chave, ...v })).sort((a, b) => b.n - a.n || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  }, [db.pessoas]);

  const contagemPorDia = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of db.pessoas) if (p.diaMarcado) m.set(p.diaMarcado, (m.get(p.diaMarcado) ?? 0) + 1);
    return m;
  }, [db.pessoas]);

  const lista = useMemo(() => {
    const b = semAcento(f.busca);
    const digitos = soDigitos(f.busca);
    const filtrada = db.pessoas.filter((p) => {
      // reserva = doador sem dia; num dia entram os doadores dele e quem está na escala de motoristas
      if (f.dia === "reserva" ? p.diaMarcado || p.soMotorista : f.dia && p.diaMarcado !== f.dia && !p.diasDirige.includes(f.dia)) return false;
      const faltaConfirmar = (p.diaMarcado && !p.confirmado && !p.doou) || p.diasDirige.some((d) => !p.diasConfirmados.includes(d));
      if (f.status === "aconfirmar" && !faltaConfirmar) return false;
      if (f.status === "confirmado" && !(p.confirmado && !p.doou)) return false;
      if (f.status === "doou" && !p.doou) return false;
      if (f.status === "naodoou" && (p.doou || p.soMotorista)) return false;
      // "dá carona" junta quem doa e dirige com quem só dirige
      if (f.transporte && !(f.transporte === "oferece" ? p.daCarona : tipoTransporte(p) === f.transporte)) return false;
      if (f.cidade === SEM_CIDADE ? semAcento(p.origem) : f.cidade && semAcento(p.origem) !== f.cidade) return false;
      if (f.cid && (f.cid === "sem" ? p.cidade : p.cidade !== f.cid)) return false;
      if (f.via && p.via !== f.via) return false;
      if (!b) return true;
      return (
        semAcento(p.nome).includes(b) ||
        (digitos.length >= 3 && p.whatsapp.includes(digitos)) ||
        semAcento(p.origem).includes(b) ||
        semAcento(p.contato).includes(b) ||
        semAcento(p.obs).includes(b)
      );
    });

    const porNome = (a: Pessoa, c: Pessoa) => a.nome.localeCompare(c.nome, "pt-BR");
    // dia da doação ou, para quem só dirige, o primeiro dia da escala
    const primeiroDia = (p: Pessoa) => dataDoDia.get(p.diaMarcado ?? "") ?? p.diasDirige.map((d) => dataDoDia.get(d) ?? "").sort()[0] ?? "";
    // quem não tem o dado (sem dia, sem cidade, sem data) vai sempre para o fim
    const comVazioNoFim = (va: string, vc: string) => (va === vc ? 0 : !va ? 1 : !vc ? -1 : null);
    const sinal = f.desc ? -1 : 1;
    return filtrada.sort((a, c) => {
      if (f.ordem === "nome") return sinal * porNome(a, c);
      const [va, vc] =
        f.ordem === "dia"
          ? [primeiroDia(a), primeiroDia(c)]
          : f.ordem === "cidade"
            ? [semAcento(a.origem), semAcento(c.origem)]
            : [a.criadoEm, c.criadoEm];
      const vazio = comVazioNoFim(va, vc);
      if (vazio !== null) return vazio || porNome(a, c);
      return sinal * va.localeCompare(vc) || porNome(a, c);
    });
  }, [db.pessoas, f.busca, f.dia, f.status, f.transporte, f.cidade, f.cid, f.via, f.ordem, f.desc, dataDoDia]);

  const total = lista.length;
  const paginas = Math.max(1, Math.ceil(total / f.porPagina));
  const pagina = Math.min(f.pagina, paginas);
  const inicio = (pagina - 1) * f.porPagina;
  const visiveis = lista.slice(inicio, inicio + f.porPagina);
  const ativos = [f.busca.trim(), f.dia, f.status, f.transporte, f.cidade, f.cid, f.via].filter(Boolean).length;

  const ordenar = (ordem: Ordem) =>
    // 1º clique: A–Z (ou mais recentes, no cadastro); 2º clique na mesma coluna inverte
    mudar(f.ordem === ordem ? { desc: !f.desc } : { ordem, desc: ordem === "cadastro" });

  // função, e não componente: um componente criado aqui dentro seria remontado a cada render e o botão perderia o foco
  const cabecalho = (ordem: Ordem, rotulo: string) => (
    <th aria-sort={f.ordem === ordem ? (f.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className={`g-ord${f.ordem === ordem ? " on" : ""}`} onClick={() => ordenar(ordem)}>
        {rotulo}
        <i aria-hidden="true">{f.ordem === ordem ? (f.desc ? "↓" : "↑") : "↕"}</i>
      </button>
    </th>
  );

  const remover = (p: Pessoa) => {
    if (window.confirm(`Remover o cadastro de ${p.nome}? Isso também tira a pessoa do dia e das caronas, e não dá para desfazer.`)) {
      void agir({ tipo: "pessoa.remover", id: p.id });
    }
  };

  return (
    <>
      <div className="g-barra-acoes">
        <label className="campo g-busca">
          <span>Buscar</span>
          <input type="text" inputMode="search" value={f.busca} onChange={(e) => mudar({ busca: e.target.value })} placeholder="Nome, WhatsApp, cidade ou observação" />
        </label>
        <button type="button" className="botao botao-mini" onClick={() => editar("nova")}>
          + Adicionar pessoa
        </button>
      </div>

      <button
        type="button"
        className="g-filtros-botao"
        aria-expanded={filtrosAbertos}
        aria-controls="g-filtros"
        onClick={() => setFiltrosAbertos((v) => !v)}
      >
        {filtrosAbertos ? "Esconder filtros" : ativos > 0 ? `Filtros e ordem · ${ativos} ${ativos === 1 ? "ativo" : "ativos"}` : "Filtros e ordem"}
        <span aria-hidden="true">{filtrosAbertos ? "↑" : "↓"}</span>
      </button>
      <div className={`g-filtros${filtrosAbertos ? " aberto" : ""}`} id="g-filtros">
        <label className="campo">
          <span>Dia marcado</span>
          <select value={f.dia} onChange={(e) => mudar({ dia: e.target.value })}>
            <option value="">Todos os dias</option>
            <option value="reserva">Sem dia (reserva)</option>
            {db.config.dias.map((d) => (
              <option key={d.id} value={d.id}>
                {diaCurto(d.data)} · {contagemPorDia.get(d.id) ?? 0}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Situação</span>
          <select value={f.status} onChange={(e) => mudar({ status: e.target.value })}>
            <option value="">Todas</option>
            <option value="aconfirmar">Falta confirmar</option>
            <option value="confirmado">Confirmou (ainda não doou)</option>
            <option value="doou">Já doou</option>
            <option value="naodoou">Ainda não doou</option>
          </select>
        </label>
        <label className="campo">
          <span>Transporte</span>
          <select value={f.transporte} onChange={(e) => mudar({ transporte: e.target.value })}>
            <option value="">Todos</option>
            <option value="pede">Precisa de carona</option>
            <option value="oferece">Dá carona (todos)</option>
            <option value="motorista">Só dirige (não doa)</option>
            <option value="indef">A definir</option>
            <option value="conta">Vai por conta ou de carro</option>
          </select>
        </label>
        <label className="campo">
          <span>Cidade</span>
          <select value={f.cid} onChange={(e) => mudar({ cid: e.target.value })}>
            <option value="">Todas</option>
            <option value="saida">{CIDADE_DE_SAIDA || "Cidade de saída"}</option>
            <option value="local">{CIDADE_DO_LOCAL || "Cidade do local"}</option>
            <option value="outra">Outra cidade</option>
            <option value="sem">Sem cidade informada</option>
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
        <label className="campo g-ord-movel">
          <span>Ordenar por</span>
          <select value={f.ordem} onChange={(e) => mudar({ ordem: e.target.value as Ordem, desc: e.target.value === "cadastro" })}>
            <option value="nome">Nome (A–Z)</option>
            <option value="dia">Dia marcado</option>
            <option value="cidade">Sai de</option>
            <option value="cadastro">Mais recentes</option>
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
      </div>

      {erroLink && (
        <p className="erro g-erro" role="alert">
          {erroLink}
          <button type="button" onClick={() => setErroLink("")} aria-label="Fechar aviso">
            ×
          </button>
        </p>
      )}
      {linkDe && <LinkPessoal p={linkDe.p} url={linkDe.url} usuario={usuario} fechar={() => setLinkDe(null)} />}

      <div className="g-lista-resumo" aria-live="polite">
        <span>
          <b>{total}</b> {ativos > 0 ? `de ${db.pessoas.length} ` : ""}
          {total === 1 ? "pessoa" : "pessoas"}
        </span>
        {ativos > 0 && (
          <button type="button" className="g-link" onClick={() => mudar({ busca: "", dia: "", status: "", transporte: "", cidade: "", via: "" })}>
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
                <th>Situação</th>
                <th>Transporte</th>
                <th>Cidade</th>
                {cabecalho("cidade", "Sai de")}
                {cabecalho("cadastro", "Cadastro")}
                <th>
                  <span className="so-leitor">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => (
                <tr key={p.id} className={p.doou ? "feito" : ""}>
                  <td>
                    <strong>{p.nome}</strong> <SoDirige p={p} />
                    {(p.contato || p.obs) && <small>{[p.contato && `Contato: ${p.contato}`, fimDaObs(p.obs)].filter(Boolean).join(" · ")}</small>}
                  </td>
                  <td data-label="WhatsApp">
                    <Whats
                      numero={p.whatsapp}
                      mensagem={
                        p.diaMarcado && !p.doou
                          ? mensagemParaDoador(db, p, usuario, resumos.get(p.diaMarcado))
                          : mensagemParaDoador(db, p, usuario, undefined, proximoDiaDirigindo(db, p, hoje) ?? "-")
                      }
                    />
                  </td>
                  <td data-label="Dia">
                    {!p.soMotorista && (
                    <select
                      className="g-select-dia"
                      aria-label={`Dia marcado de ${p.nome}`}
                      value={p.diaMarcado ?? ""}
                      disabled={ocupado}
                      onChange={(e) => void agir({ tipo: "pessoa.marcar", id: p.id, diaId: e.target.value || null })}
                    >
                      <option value="">Reserva (sem dia)</option>
                      {db.config.dias.map((d) => (
                        <option key={d.id} value={d.id}>
                          {diaCurto(d.data)}
                          {p.dias.includes(d.id) ? " ✓" : ""}
                        </option>
                      ))}
                    </select>
                    )}
                    {temCarroComVagas(p) && <Escala db={db} p={p} hoje={hoje} agir={agir} ocupado={ocupado} />}
                    {p.dias.length > 1 && <small>pode em {p.dias.length} dias (✓)</small>}
                  </td>
                  <td data-label="Situação">
                    {p.diaMarcado ? (
                      <div className="g-marcas">
                        <Marca rotulo="Confirmou" valor={p.confirmado} desligado={ocupado} aoMudar={(v) => void agir({ tipo: "pessoa.status", id: p.id, confirmado: v })} />
                        <Marca rotulo="Doou" valor={p.doou} desligado={ocupado} aoMudar={(v) => void agir({ tipo: "pessoa.status", id: p.id, doou: v })} />
                      </div>
                    ) : p.soMotorista ? (
                      <span className="g-mudo">
                        {p.diasDirige.length === 0
                          ? "sem dia na escala"
                          : `${p.diasConfirmados.length} de ${p.diasDirige.length} ${p.diasDirige.length === 1 ? "dia confirmado" : "dias confirmados"}`}
                      </span>
                    ) : (
                      <span className="g-mudo">—</span>
                    )}
                  </td>
                  <td data-label="Transporte">
                    <span className={`g-sit ${classeSituacao(p)}`}>{situacao(p)}</span>
                    {(p.precisaCarona || p.daCarona) && (
                      <small>
                        {rotuloPeriodo(p.horario)}
                        {p.horarioObs ? ` · ${p.horarioObs}` : ""}
                      </small>
                    )}
                  </td>
                  <td data-label="Cidade">{p.cidade ? ROTULO_CIDADE[p.cidade] : <span className="g-mudo">—</span>}</td>
                  <td data-label="Sai de">{p.origem || <span className="g-mudo">—</span>}</td>
                  <td data-label="Cadastro">
                    {VIAS[p.via] ?? p.via}
                    {quandoCadastrou(p.criadoEm) && <small>{quandoCadastrou(p.criadoEm)}</small>}
                  </td>
                  <td className="g-acoes">
                    <button type="button" className="g-link" onClick={() => editar(p)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className="g-link"
                      onClick={() => void gerarLink(p)}
                      disabled={ocupado || gerando !== ""}
                      title="Link secreto para a pessoa ver e mudar o próprio dia"
                    >
                      {gerando === p.id ? "Gerando…" : p.acesso ? "Novo link" : "Link"}
                    </button>
                    <button type="button" className="g-link perigo" onClick={() => remover(p)} disabled={ocupado}>
                      Remover
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
            {paginasVisiveis(pagina, paginas).map((n, i) =>
              n === "…" ? (
                <i key={`r${i}`} aria-hidden="true">
                  …
                </i>
              ) : (
                <button type="button" key={n} className={n === pagina ? "on" : ""} aria-current={n === pagina ? "page" : undefined} onClick={() => mudar({ pagina: n })}>
                  {n}
                </button>
              ),
            )}
            <button type="button" disabled={pagina >= paginas} onClick={() => mudar({ pagina: pagina + 1 })}>
              Próxima →
            </button>
          </div>
        </nav>
      )}
    </>
  );
}

/** Mostra o link pessoal recém-gerado: copiar ou mandar pelo WhatsApp já com o texto pronto. */
function LinkPessoal({ p, url, usuario, fechar }: { p: Pessoa; url: string; usuario: string; fechar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [copiado, setCopiado] = useState(false);
  const texto = mensagemLinkPessoal(p, usuario, url);

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  return (
    <dialog ref={dialogo} className="g-dialogo" onClose={fechar}>
      <div className="g-link-pessoal">
        <header>
          <h2>Link de {p.nome.split(/\s+/)[0]}</h2>
          <button type="button" className="g-link" onClick={fechar} aria-label="Fechar">
            Fechar ×
          </button>
        </header>
        <p>
          Com este link a pessoa vê o próprio dia e pode mudar, sem depender de ninguém. <b>Ele só aparece agora</b>: o sistema guarda apenas uma versão
          embaralhada. Se alguém perder, gere outro (o anterior deixa de valer).
        </p>
        <input readOnly value={url} aria-label="Link pessoal" onFocus={(e) => e.currentTarget.select()} />
        <div className="g-link-pessoal-acoes">
          <button
            type="button"
            className="botao botao-mini"
            onClick={async () => {
              setCopiado(await copiarTexto(url));
              window.setTimeout(() => setCopiado(false), 4000);
            }}
          >
            {copiado ? "Copiado ✓" : "Copiar link"}
          </button>
          {p.whatsapp ? (
            <a className="botao botao-mini botao-claro" href={linkWhats(p.whatsapp, texto)} target="_blank" rel="noopener noreferrer">
              Mandar pelo WhatsApp
            </a>
          ) : (
            <span className="g-mudo">Sem telefone cadastrado: copie e mande por outro meio.</span>
          )}
        </div>
      </div>
    </dialog>
  );
}

/**
 * Dias em que a pessoa dirige sem doar. Cada dia é um botão: clicar marca ou desmarca a confirmação, o × tira da escala.
 * O seletor ao lado inclui outro dia.
 */
function Escala({ db, p, hoje, agir, ocupado }: { db: DB; p: Pessoa; hoje: string; agir: Agir; ocupado: boolean }) {
  const escalados = db.config.dias.filter((d) => p.diasDirige.includes(d.id));
  const livres = db.config.dias.filter((d) => d.data >= hoje && d.id !== p.diaMarcado && !p.diasDirige.includes(d.id));
  const tirar = (d: { id: string; data: string }) => {
    const leva = Object.values(db.logistica[d.id]?.caronas ?? {}).filter((m) => m === p.id).length;
    if (leva > 0 && !window.confirm(`Tirar ${p.nome} do dia ${diaNumero(d.data)}? ${leva === 1 ? "1 pessoa ia" : `${leva} pessoas iam`} no carro e ${leva === 1 ? "fica" : "ficam"} sem carona.`)) return;
    void agir({ tipo: "motorista.escalar", id: p.id, diaId: d.id, escalado: false });
  };
  return (
    <div className="g-escala">
      {!p.soMotorista && escalados.length > 0 && <small>Também dirige em:</small>}
      {escalados.map((d) => {
        const ok = p.diasConfirmados.includes(d.id);
        return (
          <span key={d.id} className={`g-escala-dia${ok ? " ok" : ""}${d.data < hoje ? " passado" : ""}`}>
            <button
              type="button"
              aria-pressed={ok}
              disabled={ocupado}
              title={ok ? "Confirmado. Clique para desmarcar." : "Ainda não confirmou. Clique para marcar como confirmado."}
              onClick={() => void agir({ tipo: "motorista.confirmar", id: p.id, diaId: d.id, confirmado: !ok })}
            >
              {diaNumero(d.data)}
              {ok ? " ✓" : ""}
            </button>
            <button type="button" disabled={ocupado} aria-label={`Tirar ${p.nome} do dia ${diaNumero(d.data)}`} onClick={() => tirar(d)}>
              ×
            </button>
          </span>
        );
      })}
      {livres.length > 0 && (
        <select
          className="g-select-dia"
          value=""
          disabled={ocupado}
          aria-label={`Escalar ${p.nome} como motorista em um dia`}
          onChange={(e) => e.target.value && void agir({ tipo: "motorista.escalar", id: p.id, diaId: e.target.value, escalado: true })}
        >
          <option value="">{escalados.length > 0 ? "+ dia" : p.soMotorista ? "Escalar em um dia…" : "+ dirigir em outro dia"}</option>
          {livres.map((d) => (
            <option key={d.id} value={d.id}>
              {diaCurto(d.data)}
              {p.dias.includes(d.id) ? " ✓" : ""}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

// ---------- Configurações ----------

function Configuracoes({ db, agir, ocupado, receberDb }: { db: DB; agir: Agir; ocupado: boolean; receberDb: (db: DB) => void }) {
  const [c, setC] = useState<Config>(db.config);
  const [salvo, setSalvo] = useState(false);
  const mudar = (parcial: Partial<Config>) => {
    setSalvo(false);
    setC((x) => ({ ...x, ...parcial }));
  };
  const removidos = db.config.dias.filter((d) => !c.dias.some((x) => x.id === d.id));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      removidos.length > 0 &&
      !window.confirm(
        `Você removeu ${removidos.length === 1 ? "o dia" : "os dias"} ${removidos.map((d) => diaCurto(d.data)).join(", ")}. Quem estava marcado volta para a reserva e as caronas desses dias são apagadas. Continuar?`,
      )
    ) {
      return;
    }
    setSalvo(await agir({ tipo: "config.salvar", config: c }));
  };

  // depois de salvar, o servidor devolve os dias ordenados e com id definitivo
  const versao = JSON.stringify(db.config);
  const ultima = useRef(versao);
  useEffect(() => {
    if (ultima.current !== versao) {
      ultima.current = versao;
      setC(db.config);
    }
  }, [versao, db.config]);

  return (
    <>
    <form className="g-config" onSubmit={salvar}>
      <section>
        <h2 className="g-titulo">Informações públicas</h2>
        <p className="g-mudo">Aparecem na página, na seção “Antes de ir”.</p>
        <label className="campo">
          <span>Local</span>
          <input type="text" value={c.local} maxLength={120} onChange={(e) => mudar({ local: e.target.value })} />
        </label>
        <label className="campo">
          <span>Endereço (vira link para o mapa)</span>
          <input type="text" value={c.endereco} maxLength={200} onChange={(e) => mudar({ endereco: e.target.value })} />
        </label>
        <label className="campo">
          <span>Horário</span>
          <textarea rows={3} value={c.horario} maxLength={300} onChange={(e) => mudar({ horario: e.target.value })} />
        </label>
        <label className="campo">
          <span>WhatsApp da organização (botão “Falar com a organização” no site)</span>
          <input
            type="tel"
            inputMode="tel"
            placeholder="(53) 99999-9999"
            value={formatarWhats(c.whatsappOrganizacao ?? "")}
            maxLength={20}
            onChange={(e) => mudar({ whatsappOrganizacao: soDigitos(e.target.value) })}
          />
        </label>
        <label className="campo">
          <span>Contato do banco de sangue</span>
          <input type="text" value={c.contato} maxLength={200} onChange={(e) => mudar({ contato: e.target.value })} />
        </label>

        <h2 className="g-titulo">Orientações</h2>
        <div className="g-blocos">
          {c.blocos.map((b, i) => (
            <div key={i}>
              <label className="campo">
                <span>Título</span>
                <input
                  type="text"
                  value={b.titulo}
                  maxLength={60}
                  onChange={(e) => mudar({ blocos: c.blocos.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)) })}
                />
              </label>
              <label className="campo">
                <span>Texto</span>
                <textarea
                  rows={3}
                  value={b.texto}
                  maxLength={800}
                  onChange={(e) => mudar({ blocos: c.blocos.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)) })}
                />
              </label>
              <button type="button" className="g-link perigo" onClick={() => mudar({ blocos: c.blocos.filter((_, j) => j !== i) })}>
                Remover orientação
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="botao botao-mini botao-claro" onClick={() => mudar({ blocos: [...c.blocos, { titulo: "", texto: "" }] })}>
          + Adicionar orientação
        </button>
      </section>

      <section>
        <h2 className="g-titulo">Dias da campanha</h2>
        <p className="g-mudo">A meta é quantos doadores são necessários no dia. O máximo vale para todos os dias (0 = sem limite).</p>
        <label className="campo g-max">
          <span>Máximo de doadores por dia</span>
          <input type="number" min={0} max={500} inputMode="numeric" value={c.maximo} onChange={(e) => mudar({ maximo: Number(e.target.value) || 0 })} />
        </label>
        <div className="g-config-dias">
          {c.dias.length === 0 && <p className="g-mudo">Nenhum dia ainda.</p>}
          {c.dias.map((d, i) => (
            <div key={d.id}>
              <label className="campo">
                <span>Data</span>
                <input
                  type="date"
                  value={d.data}
                  required
                  onChange={(e) => mudar({ dias: c.dias.map((x, j) => (j === i ? { ...x, data: e.target.value } : x)) })}
                />
              </label>
              <label className="campo">
                <span>Meta</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  inputMode="numeric"
                  value={d.meta}
                  onChange={(e) => mudar({ dias: c.dias.map((x, j) => (j === i ? { ...x, meta: Number(e.target.value) || 0 } : x)) })}
                />
              </label>
              <button type="button" className="g-link perigo" onClick={() => mudar({ dias: c.dias.filter((_, j) => j !== i) })}>
                Remover
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="botao botao-mini botao-claro"
          onClick={() => mudar({ dias: [...c.dias, { id: Math.random().toString(36).slice(2, 10), data: "", meta: 10, responsavel: "" }] })}
        >
          + Adicionar dia
        </button>
      </section>

      <div className="g-config-rodape">
        <button type="submit" className="botao" disabled={ocupado}>
          {ocupado ? "Salvando…" : "Salvar configurações"}
        </button>
        {salvo && <span className="g-ok">Salvo. A página pública já foi atualizada.</span>}
      </div>
    </form>
    <Copias receberDb={receberDb} ocupado={ocupado} />
    </>
  );
}

// ---------- Cópias de segurança ----------

const NOME_DE_COPIA = /^db-(\d{4}-\d{2}-\d{2})-(\d{2})h(?:(\d{2})m(?:\d{2}s)?)?(?:-(antes-de-restaurar|antes-de-importar|antes-de-remover|antes-de-config))?\.json$/;

const MOTIVO_DA_COPIA: Record<string, string> = {
  "antes-de-restaurar": "antes de uma restauração",
  "antes-de-importar": "antes de uma importação",
  "antes-de-remover": "antes de remover alguém",
  "antes-de-config": "antes de mudar a configuração",
};

/** "qui 10/dez, 20h" · "qui 10/dez, 20h41 (antes de uma restauração)" */
function rotuloDaCopia(nome: string) {
  const m = NOME_DE_COPIA.exec(nome);
  if (!m) return nome;
  return `${diaCurto(m[1])}, ${m[2]}h${m[3] ?? ""}${m[4] ? ` (${MOTIVO_DA_COPIA[m[4]]})` : ""}`;
}

const tamanho = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`);

function Copias({ receberDb, ocupado }: { receberDb: (db: DB) => void; ocupado: boolean }) {
  const [copias, setCopias] = useState<Copia[] | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [restaurando, setRestaurando] = useState("");
  const [todas, setTodas] = useState(false);
  const [importando, setImportando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const importar = async (file: File | undefined) => {
    if (arquivo.current) arquivo.current.value = "";
    if (!file) return;
    if (file.size > 4_000_000) return setAviso({ tipo: "erro", texto: "Esse arquivo é grande demais para ser uma cópia." });
    if (
      !window.confirm(
        `Trocar TUDO (pessoas, dias, caronas e configuração) pelo conteúdo de “${file.name}”?\n\nO que está no painel agora fica guardado como uma cópia (“antes de uma importação”), então dá para desfazer.`,
      )
    ) {
      return;
    }
    setImportando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/gestao/copias", { method: "PUT", headers: { "content-type": "application/json" }, body: await file.text() });
      if (r.status === 401) {
        window.location.reload();
        return;
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para importar agora.");
      receberDb(j.db);
      setCopias(j.copias);
      setAviso({ tipo: "ok", texto: `Pronto: ${j.pessoas} pessoas e ${j.dias} dias importados. Confira as abas Dia a dia e Pessoas.` });
    } catch (e) {
      setAviso({ tipo: "erro", texto: e instanceof Error ? e.message : "Não deu para importar agora." });
    } finally {
      setImportando(false);
    }
  };

  useEffect(() => {
    let vivo = true;
    fetch("/api/gestao/copias")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.erro || "Não deu para listar as cópias.");
        if (vivo) setCopias(j.copias);
      })
      .catch((e) => vivo && setAviso({ tipo: "erro", texto: e instanceof Error ? e.message : "Não deu para listar as cópias." }));
    return () => {
      vivo = false;
    };
  }, []);

  const restaurar = async (c: Copia) => {
    const quando = rotuloDaCopia(c.nome);
    if (
      !window.confirm(
        `Voltar tudo para como estava em ${quando}?\n\nCadastros e alterações feitos depois disso deixam de aparecer. O estado de agora fica guardado como uma cópia, então dá para desfazer.`,
      )
    ) {
      return;
    }
    setRestaurando(c.nome);
    setAviso(null);
    try {
      const r = await fetch("/api/gestao/copias", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nome: c.nome }) });
      if (r.status === 401) {
        window.location.reload();
        return;
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para restaurar agora.");
      receberDb(j.db);
      setCopias(j.copias);
      setAviso({ tipo: "ok", texto: `Pronto: o painel voltou para ${quando}. Confira as abas Dia a dia e Pessoas.` });
    } catch (e) {
      setAviso({ tipo: "erro", texto: e instanceof Error ? e.message : "Não deu para restaurar agora." });
    } finally {
      setRestaurando("");
    }
  };

  const visiveis = copias ? (todas ? copias : copias.slice(0, 8)) : [];

  return (
    <section className="g-copias">
      <div>
        <h2 className="g-titulo">Cópias de segurança</h2>
        <p className="g-mudo">
          O sistema guarda sozinho uma cópia de tudo (pessoas, dias e caronas) antes da primeira alteração de cada hora e antes de remover alguém ou mudar a
          configuração. Ficam as 60 mais recentes. Se algo for apagado ou trocado por engano, dá para voltar.
        </p>
        <div className="g-copias-baixar">
          <a className="botao botao-mini botao-claro" href="/api/gestao/exportar?formato=csv" download>
            Baixar planilha (Excel)
          </a>
          <a className="botao botao-mini botao-claro" href="/api/gestao/exportar?formato=json" download>
            Baixar cópia completa
          </a>
          <button type="button" className="botao botao-mini botao-claro" disabled={ocupado || importando} onClick={() => arquivo.current?.click()}>
            {importando ? "Importando…" : "Importar cópia (JSON)"}
          </button>
          <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={(e) => void importar(e.target.files?.[0])} />
        </div>
        <p className="g-mudo">Esses arquivos têm nome e telefone de todo mundo. Guarde com cuidado e não mande em grupos.</p>
      </div>

      <div>
        {aviso && (
          <p className={aviso.tipo === "ok" ? "g-ok" : "erro"} role={aviso.tipo === "erro" ? "alert" : "status"}>
            {aviso.texto}
          </p>
        )}
        {copias === null && !aviso && <p className="g-mudo">Carregando as cópias…</p>}
        {copias?.length === 0 && <p className="g-mudo">Ainda não há cópias. A primeira é criada na próxima alteração feita no painel ou no site.</p>}
        {visiveis.length > 0 && (
          <ul className="g-copias-lista">
            {visiveis.map((c) => (
              <li key={c.nome}>
                <span>
                  <strong>{rotuloDaCopia(c.nome)}</strong>
                  <small>{tamanho(c.tamanho)}</small>
                </span>
                <a className="g-link" href={`/api/gestao/exportar?copia=${encodeURIComponent(c.nome)}`} download>
                  Baixar
                </a>
                <button type="button" className="g-link perigo" disabled={ocupado || restaurando !== ""} onClick={() => void restaurar(c)}>
                  {restaurando === c.nome ? "Restaurando…" : "Restaurar"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {copias && copias.length > 8 && (
          <button type="button" className="g-link" onClick={() => setTodas((v) => !v)}>
            {todas ? "Mostrar só as mais recentes" : `Mostrar todas (${copias.length})`}
          </button>
        )}
      </div>
    </section>
  );
}

// ---------- Formulário de pessoa ----------

type Situacao = "pede" | "oferece" | "carro" | "conta" | "indef";

function FormPessoa({
  db,
  pessoa,
  comoMotorista,
  diaSugerido,
  ocupado,
  fechar,
  salvar,
}: {
  db: DB;
  pessoa: Pessoa | null;
  /** cadastro novo que já abre como "só dirige", escalado no dia sugerido */
  comoMotorista: boolean;
  diaSugerido: string | null;
  ocupado: boolean;
  fechar: () => void;
  salvar: (e: CadastroEntrada) => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [nome, setNome] = useState(pessoa?.nome ?? "");
  const [whats, setWhats] = useState(pessoa ? formatarWhats(pessoa.whatsapp) : "");
  const [dias, setDias] = useState<string[]>(pessoa?.dias ?? (diaSugerido ? [diaSugerido] : []));
  const [diaMarcado, setDiaMarcado] = useState<string>(pessoa ? (pessoa.diaMarcado ?? "") : comoMotorista ? "" : (diaSugerido ?? ""));
  const [diasDirige, setDiasDirige] = useState<string[]>(pessoa?.diasDirige ?? (comoMotorista && diaSugerido ? [diaSugerido] : []));
  const [confirmado, setConfirmado] = useState(pessoa?.confirmado ?? false);
  const [doou, setDoou] = useState(pessoa?.doou ?? false);
  const [soMotorista, setSoMotorista] = useState(pessoa?.soMotorista ?? comoMotorista);
  const [sit, setSit] = useState<Situacao>(
    pessoa ? (pessoa.precisaCarona ? "pede" : pessoa.daCarona ? "oferece" : pessoa.aDefinir ? "indef" : pessoa.temCarro ? "carro" : "conta") : "indef",
  );
  const [cidade, setCidade] = useState<Cidade>(pessoa?.cidade ?? "");
  const [origem, setOrigem] = useState(pessoa?.origem ?? "");
  const [horario, setHorario] = useState<Periodo>(pessoa?.horario ?? "qualquer");
  const [horarioObs, setHorarioObs] = useState(pessoa?.horarioObs ?? "");
  const [vagas, setVagas] = useState(pessoa?.vagas || 3);
  const [contato, setContato] = useState(pessoa?.contato ?? "");
  const [obs, setObs] = useState(pessoa?.obs ?? "");

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    salvar({
      nome,
      whatsapp: soDigitos(whats),
      dias,
      diaMarcado: soMotorista ? null : diaMarcado || null,
      diasDirige: soMotorista || sit === "oferece" ? diasDirige.filter((d) => soMotorista || d !== diaMarcado) : [],
      confirmado: soMotorista ? confirmado : confirmado || doou,
      doou: !soMotorista && doou,
      soMotorista,
      precisaCarona: !soMotorista && sit === "pede",
      temCarro: soMotorista || sit === "oferece" || sit === "carro",
      daCarona: soMotorista || sit === "oferece",
      aDefinir: !soMotorista && sit === "indef",
      vagas,
      cidade,
      origem,
      horario,
      horarioObs,
      contato,
      obs,
    });
  };

  return (
    <dialog ref={dialogo} className="g-dialogo" onClose={fechar}>
      <form onSubmit={enviar}>
        <header>
          <h2>{pessoa ? "Editar pessoa" : comoMotorista ? "Cadastrar motorista" : "Adicionar pessoa"}</h2>
          <button type="button" className="g-link" onClick={fechar} aria-label="Fechar">
            Fechar ×
          </button>
        </header>

        <div className="g-dialogo-grade">
          <label className="campo">
            <span>Nome</span>
            <input type="text" value={nome} maxLength={80} required onChange={(e) => setNome(e.target.value)} />
          </label>
          <label className="campo">
            <span>WhatsApp (opcional)</span>
            <input type="tel" value={whats} placeholder="(53) 00000-0000" onChange={(e) => setWhats(formatarWhats(e.target.value))} />
          </label>
        </div>

        <Escolha
          rotulo="Papel na campanha"
          valor={soMotorista}
          opcoes={[
            { valor: false, rotulo: "Doa" },
            { valor: true, rotulo: "Só dirige (não doa)" },
          ]}
          aoMudar={setSoMotorista}
        />
        {soMotorista && (
          <p className="g-mudo">Não conta na meta nem no máximo do dia. Fica salvo como motorista e pode ser escalado em quantos dias precisar.</p>
        )}

        {!soMotorista && (
        <div className="g-dialogo-grade">
          <label className="campo">
            <span>Dia marcado para doar</span>
            <select value={diaMarcado} onChange={(e) => setDiaMarcado(e.target.value)}>
              <option value="">Reserva (sem dia)</option>
              {db.config.dias.map((d) => (
                <option key={d.id} value={d.id}>
                  {diaCurto(d.data)} · {marcadosNoDia(db, d.id).length}
                  {d.meta > 0 ? `/${d.meta}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="campo">
            <span>Situação</span>
            <div className="g-marcas alto">
              <Marca rotulo="Confirmou" valor={confirmado || (doou && !soMotorista)} desligado={!diaMarcado} aoMudar={setConfirmado} />
              {!soMotorista && <Marca rotulo="Doou" valor={doou} desligado={!diaMarcado} aoMudar={setDoou} />}
            </div>
          </div>
        </div>
        )}

        {(soMotorista || sit === "oferece") && db.config.dias.length > 0 && (
          <details className="g-detalhe" open={soMotorista || diasDirige.length > 0}>
            <summary>
              {soMotorista ? "Dias em que dirige" : "Dirige também em outros dias, sem doar"} ({diasDirige.filter((d) => soMotorista || d !== diaMarcado).length})
            </summary>
            <div className="dias">
              {db.config.dias
                .filter((d) => soMotorista || d.id !== diaMarcado)
                .map((d) => (
                  <label key={d.id} className={diasDirige.includes(d.id) ? "on" : ""}>
                    <input
                      type="checkbox"
                      checked={diasDirige.includes(d.id)}
                      onChange={() => setDiasDirige((x) => (x.includes(d.id) ? x.filter((y) => y !== d.id) : [...x, d.id]))}
                    />
                    <small>{diaSemana(d.data).slice(0, 3)}</small>
                    <b>{diaNumero(d.data)}</b>
                  </label>
                ))}
            </div>
          </details>
        )}

        <details className="g-detalhe" open={dias.length > 1}>
          <summary>{soMotorista ? "Dias em que disse que pode" : "Outros dias em que pode ir"} ({dias.length})</summary>
          {db.config.dias.length === 0 ? (
            <p className="g-mudo">Nenhum dia cadastrado nas configurações.</p>
          ) : (
            <div className="dias">
              {db.config.dias.map((d) => (
                <label key={d.id} className={dias.includes(d.id) ? "on" : ""}>
                  <input
                    type="checkbox"
                    checked={dias.includes(d.id)}
                    onChange={() => setDias((x) => (x.includes(d.id) ? x.filter((y) => y !== d.id) : [...x, d.id]))}
                  />
                  <small>{diaSemana(d.data).slice(0, 3)}</small>
                  <b>{diaNumero(d.data)}</b>
                </label>
              ))}
            </div>
          )}
        </details>

        <div className="g-dialogo-grade">
          {soMotorista ? (
            <label className="campo">
              <span>Vagas no carro</span>
              <input type="number" min={1} max={8} value={vagas} onChange={(e) => setVagas(Number(e.target.value) || 1)} />
            </label>
          ) : (
            <label className="campo">
              <span>Transporte</span>
              <select value={sit} onChange={(e) => setSit(e.target.value as Situacao)}>
                <option value="indef">A definir</option>
                <option value="pede">Precisa de carona</option>
                <option value="oferece">Tem carro e dá carona</option>
                <option value="carro">Vai de carro próprio (não dá carona)</option>
                <option value="conta">Vai por conta própria / já mora perto do local</option>
              </select>
            </label>
          )}
          <label className="campo">
            <span>Cidade</span>
            <select value={cidade} onChange={(e) => setCidade(e.target.value as Cidade)}>
              <option value="">Não informada</option>
              <option value="saida">{CIDADE_DE_SAIDA || "Cidade de saída"}</option>
              <option value="local">{CIDADE_DO_LOCAL || "Cidade do local"}</option>
              <option value="outra">Outra cidade</option>
            </select>
          </label>
          <label className="campo">
            <span>Sai de</span>
            <input type="text" value={origem} maxLength={120} placeholder={[CIDADE_DE_SAIDA, CIDADE_DO_LOCAL].filter(Boolean).join(", ") || "Cidade"} onChange={(e) => setOrigem(e.target.value)} />
          </label>
        </div>

        <div className="g-dialogo-grade">
          <label className="campo">
            <span>Turno</span>
            <select value={horario} onChange={(e) => setHorario(e.target.value as Periodo)}>
              {PERIODOS.map((p) => (
                <option key={p.valor} value={p.valor}>
                  {p.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Horário marcado (opcional)</span>
            <input type="text" value={horarioObs} maxLength={60} placeholder="Ex.: após 14h15" onChange={(e) => setHorarioObs(e.target.value)} />
          </label>
        </div>

        <div className="g-dialogo-grade">
          {!soMotorista && sit === "oferece" && (
            <label className="campo">
              <span>Vagas no carro</span>
              <input type="number" min={1} max={8} value={vagas} onChange={(e) => setVagas(Number(e.target.value) || 1)} />
            </label>
          )}
          <label className="campo">
            <span>Responsável pelo contato</span>
            <input type="text" value={contato} maxLength={80} onChange={(e) => setContato(e.target.value)} />
          </label>
        </div>

        <label className="campo">
          <span>Observação interna (as mudanças feitas pela própria pessoa em “Minha doação” aparecem aqui)</span>
          <textarea rows={3} value={obs} maxLength={2000} onChange={(e) => setObs(e.target.value)} />
        </label>

        <footer>
          <button type="button" className="botao botao-mini botao-claro" onClick={fechar}>
            Cancelar
          </button>
          <button type="submit" className="botao botao-mini" disabled={ocupado}>
            {ocupado ? "Salvando…" : "Salvar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
