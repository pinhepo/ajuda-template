"use client";

// Janela "Confirmar cadastros novos": a primeira mensagem de WhatsApp para quem acabou de se cadastrar ("recebi, seu lugar está garantido").
// Mesmo desenho do aviso do dia: quem está na fila de um lado, a mensagem pronta de quem está selecionado do outro, e o botão que abre
// o WhatsApp. Ao abrir, a pessoa sai da fila (fica marcada como avisada) e a seleção pula para a próxima.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CAMPOS_CADASTRO,
  MODELO_CADASTRO,
  cadastrosParaConfirmar,
  mensagemCadastro,
  tipoCadastro,
} from "@/lib/gestao";
import type { Db, Pessoa } from "@/lib/tipos";
import { ddmm, linkWhats, mascaraFone, primeiroNome } from "@/lib/util";
import type { Agir } from "./comum";
import { EnvioAutomatico } from "./zap";

const fuso = "America/Sao_Paulo";
const diaCivil = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: fuso });

/** "agora há pouco", "há 3 h", "ontem", "há 4 dias". */
function ha(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 2) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`;
  const dias = Math.round(min / 60 / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

/** "avisado hoje 09:12" ou "avisado 15/12". */
function quando(iso: string) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: fuso });
  if (diaCivil(iso) === hoje) return `hoje ${new Date(iso).toLocaleTimeString("pt-BR", { timeZone: fuso, hour: "2-digit", minute: "2-digit" })}`;
  return ddmm(diaCivil(iso));
}

const rotuloTipo = (db: Db, p: Pessoa) => {
  const t = tipoCadastro(p);
  if (t === "motorista") return "Carona";
  if (t === "reserva") return "Reserva";
  const dia = db.config.dias.find((d) => d.id === p.diaMarcado);
  return dia ? `Doa ${ddmm(dia.data)}` : "Doa";
};

export default function JanelaConfirmarCadastros({ db, hoje, usuario, agir, fechar }: { db: Db; hoje: string; usuario: string; agir: Agir; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const padraoSalvo = db.config.modeloCadastro || MODELO_CADASTRO;
  const [texto, setTexto] = useState(padraoSalvo);
  const [modeloAberto, setModeloAberto] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [abertos, setAbertos] = useState<string[]>([]);
  const [soFaltam, setSoFaltam] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  /** Mensagens que a gestão ajustou só para uma pessoa (o resto segue o modelo). */
  const [editadas, setEditadas] = useState<Record<string, string>>({});
  const [copiou, setCopiou] = useState(false);
  /** Quem estava na fila quando a janela abriu: a lista não encolhe enquanto você avisa. */
  const [fila] = useState(() => cadastrosParaConfirmar(db, hoje).map((p) => p.id));
  useEffect(() => ref.current?.showModal(), []);

  const todos = fila.map((id) => db.pessoas.find((p) => p.id === id)).filter((p): p is Pessoa => !!p && !!p.whatsapp);
  const jaAvisado = (p: Pessoa) => abertos.includes(p.id) || !!p.avisoCadastro;
  const quemJaFoi = todos.filter(jaAvisado).length;
  const faltam = todos.length - quemJaFoi;
  const lista = soFaltam ? todos.filter((p) => !jaAvisado(p) || p.id === sel) : todos;
  const atual = todos.find((p) => p.id === sel) ?? todos.find((p) => !jaAvisado(p)) ?? todos[0] ?? null;
  const modelo = texto.trim() || MODELO_CADASTRO;
  const padraoDele = useMemo(() => (atual ? mensagemCadastro(db, atual, usuario, modelo, hoje) : ""), [atual, db, usuario, modelo, hoje]);
  const mensagem = atual ? (editadas[atual.id] ?? padraoDele) : "";
  const mudou = texto.trim() !== padraoSalvo.trim();
  const muitos = todos.length > 15 && quemJaFoi === 0;

  function inserir(campo: string) {
    const t = area.current;
    if (!t) return setTexto((v) => v + campo);
    const ini = t.selectionStart ?? texto.length;
    const fim = t.selectionEnd ?? texto.length;
    setTexto(texto.slice(0, ini) + campo + texto.slice(fim));
    requestAnimationFrame(() => {
      t.focus();
      t.setSelectionRange(ini + campo.length, ini + campo.length);
    });
  }

  async function guardarPadrao() {
    if (await agir({ tipo: "config.salvar", config: { ...db.config, modeloCadastro: texto.trim() === MODELO_CADASTRO ? "" : texto.trim() } })) {
      setGuardado(true);
      window.setTimeout(() => setGuardado(false), 2500);
    }
  }

  /** Quem vem depois de `id` e ainda não foi avisado (dá a volta na lista). */
  function proximoDe(id: string) {
    const i = todos.findIndex((p) => p.id === id);
    const depois = [...todos.slice(i + 1), ...todos.slice(0, i)];
    return depois.find((p) => !jaAvisado(p) && p.id !== id) ?? null;
  }

  function aoEnviar(p: Pessoa) {
    setAbertos((v) => [...new Set([...v, p.id])]);
    void agir({ tipo: "aviso.cadastro", ids: [p.id] });
    const prox = proximoDe(p.id);
    if (prox) setSel(prox.id);
  }

  async function marcarTodos() {
    if (!window.confirm(`Marcar os ${faltam} cadastros da fila como já avisados? Use isto se você já falou com essa gente por fora. Ninguém recebe mensagem.`)) return;
    if (await agir({ tipo: "aviso.cadastro", ids: todos.filter((p) => !jaAvisado(p)).map((p) => p.id) })) fechar();
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensagem);
      setCopiou(true);
      window.setTimeout(() => setCopiou(false), 2000);
    } catch {
      /* sem permissão para copiar: o texto continua na caixa para copiar à mão */
    }
  }

  function teclas(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = lista.findIndex((p) => p.id === atual?.id);
    const n = lista[Math.max(0, Math.min(lista.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (n) setSel(n.id);
  }

  const foiAtual = atual ? jaAvisado(atual) : false;

  return (
    <dialog ref={ref} className="g-dialogo g-mensagem g-envio" onClose={fechar}>
      <form onSubmit={(e) => e.preventDefault()}>
        <header>
          <h2>Confirmar cadastros novos</h2>
          <button type="button" className="g-link" onClick={fechar}>
            Fechar ×
          </button>
        </header>

        {todos.length === 0 ? (
          <p className="g-mudo">Nenhum cadastro novo esperando confirmação. Quando alguém se cadastrar, aparece aqui.</p>
        ) : (
          <>
            <div className="g-envio-progresso" aria-live="polite">
              <div className="g-envio-barra" aria-hidden="true">
                <i style={{ width: `${(quemJaFoi / todos.length) * 100}%` }} />
              </div>
              <span>{faltam === 0 ? "Todo mundo foi confirmado ♥" : `${quemJaFoi} de ${todos.length} confirmados · faltam ${faltam}`}</span>
            </div>

            {muitos && (
              <p className="g-envio-aviso">
                São {todos.length} cadastros na fila. Se você já falou com parte dessa gente por fora, marque todos como já avisados e use a fila só para os próximos.{" "}
                <button type="button" className="g-link" onClick={marcarTodos}>
                  Marcar os {todos.length} como já avisados
                </button>
              </p>
            )}

            {faltam > 0 && (
              <EnvioAutomatico
                corpo={{ tipo: "cadastros", ids: todos.filter((p) => !jaAvisado(p)).map((p) => p.id) }}
                quantos={faltam}
                rotulo={faltam === 1 ? "Enviar pelo WhatsApp oficial" : `Enviar os ${faltam} pelo WhatsApp oficial`}
                aviso="Cada pessoa recebe a mensagem de confirmação do cadastro agora, sem você abrir o WhatsApp. Quem falhar continua na fila."
              />
            )}

            <div className="g-envio-grade">
              <div className="g-envio-quem">
                <label className="g-marca-simples">
                  <input type="checkbox" checked={soFaltam} onChange={(e) => setSoFaltam(e.target.checked)} />
                  Mostrar só quem falta
                </label>
                <ul role="listbox" aria-label="Cadastros novos" onKeyDown={teclas}>
                  {lista.map((p) => {
                    const foi = jaAvisado(p);
                    const ativo = p.id === atual?.id;
                    return (
                      <li key={p.id}>
                        <button type="button" role="option" aria-selected={ativo} className={`${ativo ? "on" : ""}${foi ? " foi" : ""}`} onClick={() => setSel(p.id)}>
                          <i className="g-envio-marca" aria-hidden="true">
                            {foi ? "✓" : ""}
                          </i>
                          <span>
                            <strong>{p.nome}</strong>
                            <small>
                              {rotuloTipo(db, p)} · {mascaraFone(p.whatsapp)} · {ha(p.criadoEm)}
                            </small>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {atual && (
                <div className="g-envio-msg">
                  <div className="g-envio-dest">
                    <span>
                      Para <strong>{atual.nome}</strong>
                      <small>{mascaraFone(atual.whatsapp)}</small>
                    </span>
                    {foiAtual && <em>confirmado{atual.avisoCadastro ? ` ${quando(atual.avisoCadastro)}` : ""} ✓</em>}
                  </div>
                  <textarea
                    key={atual.id}
                    rows={12}
                    maxLength={2000}
                    aria-label={`Mensagem para ${primeiroNome(atual.nome)}`}
                    value={mensagem}
                    onChange={(e) => setEditadas((v) => ({ ...v, [atual.id]: e.target.value }))}
                  />
                  {editadas[atual.id] !== undefined && editadas[atual.id] !== padraoDele && (
                    <button type="button" className="g-link" onClick={() => setEditadas((v) => Object.fromEntries(Object.entries(v).filter(([k]) => k !== atual.id)))}>
                      Voltar ao texto padrão desta pessoa
                    </button>
                  )}
                  <div className="g-envio-acoes">
                    <a className="botao" href={linkWhats(atual.whatsapp, mensagem)} target="_blank" rel="noopener noreferrer" onClick={() => aoEnviar(atual)}>
                      {foiAtual ? "Abrir de novo no WhatsApp ↗" : "Abrir no WhatsApp ↗"}
                    </a>
                    <button type="button" className="botao botao-claro" onClick={copiar}>
                      {copiou ? "Copiado ✓" : "Copiar mensagem"}
                    </button>
                    {proximoDe(atual.id) && (
                      <button type="button" className="g-link" onClick={() => setSel(proximoDe(atual.id)!.id)}>
                        Pular →
                      </button>
                    )}
                  </div>
                  <small className="g-mudo">O WhatsApp abre com a mensagem pronta: é só apertar enviar e voltar aqui. Você pode ajustar o texto só desta pessoa antes.</small>
                </div>
              )}
            </div>

            <div className="g-envio-modelo">
              <button type="button" className="g-link" aria-expanded={modeloAberto} onClick={() => setModeloAberto((v) => !v)}>
                {modeloAberto ? "Fechar o modelo da mensagem ▲" : "Mudar o modelo da mensagem (vale para quem tem dia marcado) ▼"}
              </button>
              {modeloAberto && (
                <div className="g-envio-modelo-corpo">
                  <textarea ref={area} rows={10} value={texto} maxLength={2000} aria-label="Modelo da mensagem" onChange={(e) => setTexto(e.target.value)} />
                  <div className="g-campos">
                    <small className="g-mudo">Clique para pôr no texto (cada um vira a informação certa de cada pessoa):</small>
                    <div>
                      {CAMPOS_CADASTRO.map((c) => (
                        <button key={c.campo} type="button" className="g-chip" title={c.explica} onClick={() => inserir(c.campo)}>
                          {c.campo} <i>{c.explica}</i>
                        </button>
                      ))}
                    </div>
                    <small className="g-mudo">Quem está na lista de reserva e quem dá carona recebe um texto próprio, que você pode ajustar na hora.</small>
                  </div>
                  <div className="g-mensagem-opcoes">
                    {texto.trim() !== MODELO_CADASTRO && (
                      <button type="button" className="g-link" onClick={() => setTexto(MODELO_CADASTRO)}>
                        Voltar ao texto original
                      </button>
                    )}
                    <button type="button" className="botao botao-mini botao-claro" disabled={!mudou} onClick={guardarPadrao}>
                      {guardado ? "Guardado ✓" : "Guardar como padrão"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        <footer>
          <span />
          <button type="button" className="botao botao-mini" onClick={fechar}>
            {quemJaFoi ? `Pronto (${quemJaFoi} de ${todos.length})` : "Fechar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
