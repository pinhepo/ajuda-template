"use client";

// Janela "Avisar quem vai doar": numa tela só. De um lado, quem vai doar no dia; do outro, a mensagem já pronta
// (com o nome, a carona e o checklist do hemocentro) de quem está selecionado, e o botão que abre o WhatsApp.
// Ao abrir o WhatsApp a pessoa fica marcada como avisada e a seleção pula para a próxima (o WhatsApp não deixa
// mandar para vários de uma vez por link). O modelo do texto fica num painel que abre e fecha.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CAMPOS_DOADOR,
  MODELO_DOADOR,
  camposDoDoador,
  doadoresParaAvisar,
  preencherMensagem,
  resumoDoDia,
} from "@/lib/gestao";
import type { Db, Dia } from "@/lib/tipos";
import { ddmm, linkWhats, mascaraFone, primeiroNome } from "@/lib/util";
import type { Agir } from "./comum";
import { EnvioAutomatico } from "./zap";

const fuso = "America/Sao_Paulo";
const diaCivil = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: fuso });

/** "avisado hoje 09:12" ou "avisado 15/12". */
function quando(iso: string) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: fuso });
  if (diaCivil(iso) === hoje) {
    return `hoje ${new Date(iso).toLocaleTimeString("pt-BR", { timeZone: fuso, hour: "2-digit", minute: "2-digit" })}`;
  }
  return ddmm(diaCivil(iso));
}

export default function JanelaAvisoDoadores({
  dia,
  db,
  usuario,
  agir,
  fechar,
}: {
  dia: Dia;
  db: Db;
  usuario: string;
  agir: Agir;
  fechar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const padraoSalvo = db.config.modeloDoador || MODELO_DOADOR;
  const [texto, setTexto] = useState(padraoSalvo);
  const [modeloAberto, setModeloAberto] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [abertos, setAbertos] = useState<string[]>([]);
  const [soFaltam, setSoFaltam] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  /** Mensagens que a gestão ajustou só para uma pessoa (o resto segue o modelo). */
  const [editadas, setEditadas] = useState<Record<string, string>>({});
  const [copiou, setCopiou] = useState(false);
  useEffect(() => ref.current?.showModal(), []);

  const r = resumoDoDia(db, dia.id);
  const todos = doadoresParaAvisar(r);
  const jaAvisado = (id: string) => abertos.includes(id) || !!db.pessoas.find((x) => x.id === id)?.avisoDoacao?.[dia.id];
  const quemJaFoi = todos.filter((p) => jaAvisado(p.id)).length;
  const semWhats = r.marcados.filter((p) => !p.soMotorista && !p.doou && !p.cancelado && !p.whatsapp).length;
  const lista = soFaltam ? todos.filter((p) => !jaAvisado(p.id) || p.id === sel) : todos;

  // Começa em quem ainda não foi avisado.
  const atual = todos.find((p) => p.id === sel) ?? todos.find((p) => !jaAvisado(p.id)) ?? todos[0] ?? null;
  const padraoDele = useMemo(() => (atual ? preencherMensagem(texto, camposDoDoador(db, atual, dia, usuario, r)) : ""), [atual, texto, db, dia, usuario, r]);
  const mensagem = atual ? (editadas[atual.id] ?? padraoDele) : "";
  const mudou = texto.trim() !== padraoSalvo.trim();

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
    if (await agir({ tipo: "config.salvar", config: { ...db.config, modeloDoador: texto.trim() === MODELO_DOADOR ? "" : texto.trim() } })) {
      setGuardado(true);
      window.setTimeout(() => setGuardado(false), 2500);
    }
  }

  /** Quem vem depois de `id` e ainda não foi avisado (dá a volta na lista). */
  function proximoDe(id: string) {
    const i = todos.findIndex((p) => p.id === id);
    const depois = [...todos.slice(i + 1), ...todos.slice(0, i)];
    return depois.find((p) => !jaAvisado(p.id) && p.id !== id) ?? null;
  }

  function aoEnviar(id: string) {
    setAbertos((v) => [...new Set([...v, id])]);
    void agir({ tipo: "aviso.doacao", diaId: dia.id, ids: [id], por: usuario });
    const prox = proximoDe(id);
    if (prox) setSel(prox.id);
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

  const foiAtual = atual ? jaAvisado(atual.id) : false;
  const quandoAtual = atual?.avisoDoacao?.[dia.id];
  const faltam = todos.length - quemJaFoi;

  return (
    <dialog ref={ref} className="g-dialogo g-mensagem g-envio" onClose={fechar}>
      <form onSubmit={(e) => e.preventDefault()}>
        <header>
          <h2>Avisar quem vai doar · {ddmm(dia.data)}</h2>
          <button type="button" className="g-link" onClick={fechar}>
            Fechar ×
          </button>
        </header>

        {todos.length === 0 ? (
          <p className="g-mudo">Ninguém com WhatsApp para avisar neste dia.{semWhats > 0 ? ` ${semWhats} ${semWhats === 1 ? "pessoa está sem WhatsApp" : "pessoas estão sem WhatsApp"}.` : ""}</p>
        ) : (
          <>
            <div className="g-envio-progresso" aria-live="polite">
              <div className="g-envio-barra" aria-hidden="true">
                <i style={{ width: `${(quemJaFoi / todos.length) * 100}%` }} />
              </div>
              <span>
                {faltam === 0 ? "Todo mundo foi avisado ♥" : `${quemJaFoi} de ${todos.length} avisados · faltam ${faltam}`}
                {semWhats > 0 && ` · ${semWhats} sem WhatsApp`}
              </span>
            </div>

            {faltam > 0 && (
              <EnvioAutomatico
                corpo={{ tipo: "lembrete", diaId: dia.id }}
                quantos={faltam}
                rotulo={faltam === 1 ? "Enviar o lembrete pelo WhatsApp oficial" : `Enviar o lembrete para os ${faltam} pelo WhatsApp oficial`}
                aviso="Cada doador marcado neste dia recebe agora o lembrete com o que levar, sem você abrir o WhatsApp. Quem já foi avisado não recebe de novo."
              />
            )}

            <div className="g-envio-grade">
              <div className="g-envio-quem">
                <label className="g-marca-simples">
                  <input type="checkbox" checked={soFaltam} onChange={(e) => setSoFaltam(e.target.checked)} />
                  Mostrar só quem falta
                </label>
                <ul role="listbox" aria-label="Quem vai doar" onKeyDown={teclas}>
                  {lista.map((p) => {
                    const foi = jaAvisado(p.id);
                    const em = p.avisoDoacao?.[dia.id];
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
                              {mascaraFone(p.whatsapp)}
                              {foi ? ` · avisado${em ? ` ${quando(em)}` : ""}` : ""}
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
                    {foiAtual && <em>avisado{quandoAtual ? ` ${quando(quandoAtual)}` : ""} ✓</em>}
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
                    <a
                      className="botao"
                      href={linkWhats(atual.whatsapp, mensagem)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => aoEnviar(atual.id)}
                    >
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
                {modeloAberto ? "Fechar o modelo da mensagem ▲" : "Mudar o modelo da mensagem (vale para todos) ▼"}
              </button>
              {modeloAberto && (
                <div className="g-envio-modelo-corpo">
                  <textarea ref={area} rows={10} value={texto} maxLength={2000} aria-label="Modelo da mensagem" onChange={(e) => setTexto(e.target.value)} />
                  <div className="g-campos">
                    <small className="g-mudo">Clique para pôr no texto (cada um vira a informação certa de cada pessoa):</small>
                    <div>
                      {CAMPOS_DOADOR.map((c) => (
                        <button key={c.campo} type="button" className="g-chip" title={c.explica} onClick={() => inserir(c.campo)}>
                          {c.campo} <i>{c.explica}</i>
                        </button>
                      ))}
                    </div>
                    <small className="g-mudo">Os itens do checklist (documentos e condições) ficam em Configurações → Checklist do dia da doação.</small>
                  </div>
                  <div className="g-mensagem-opcoes">
                    {texto.trim() !== MODELO_DOADOR && (
                      <button type="button" className="g-link" onClick={() => setTexto(MODELO_DOADOR)}>
                        Voltar ao texto original
                      </button>
                    )}
                    <button type="button" className="botao botao-mini botao-claro" disabled={!mudou} onClick={guardarPadrao}>
                      {guardado ? "Guardado ✓" : "Guardar como padrão dos próximos avisos"}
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
