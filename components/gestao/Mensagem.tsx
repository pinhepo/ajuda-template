"use client";

// Janela "Avisar motorista" / "Avisar passageiros": texto editável com campos ([NOME], [CONTATO]…),
// prévia e envio pelo WhatsApp (um clique por pessoa: o WhatsApp não deixa mandar para vários de uma vez por link).
import { useEffect, useRef, useState } from "react";
import {
  CAMPOS_MENSAGEM,
  MODELO_MOTORISTA,
  MODELO_PASSAGEIRO,
  camposDoCarro,
  preencherMensagem,
  type Carro,
} from "@/lib/gestao";
import type { Db, Dia } from "@/lib/tipos";
import { linkWhats, mascaraFone, primeiroNome } from "@/lib/util";
import type { Agir } from "./comum";

export type TipoAviso = "motorista" | "passageiro";

export default function JanelaMensagem({
  tipo,
  carro,
  dia,
  db,
  usuario,
  agir,
  fechar,
}: {
  tipo: TipoAviso;
  carro: Carro;
  dia: Dia;
  db: Db;
  usuario: string;
  agir: Agir;
  fechar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const padraoFixo = tipo === "motorista" ? MODELO_MOTORISTA : MODELO_PASSAGEIRO;
  const padraoSalvo = (tipo === "motorista" ? db.config.modeloMotorista : db.config.modeloPassageiro) || padraoFixo;
  const [texto, setTexto] = useState(padraoSalvo);
  const [guardar, setGuardar] = useState(false);
  const [passo, setPasso] = useState<"texto" | "enviar">("texto");
  const [enviados, setEnviados] = useState<string[]>([]);
  useEffect(() => ref.current?.showModal(), []);

  const m = carro.motorista;
  const passageiros = carro.passageiros;
  const exemplo = tipo === "passageiro" ? passageiros[0] : undefined;
  const previa = preencherMensagem(texto, camposDoCarro(db, carro, dia, usuario, exemplo));
  const mudou = texto.trim() !== padraoSalvo.trim();

  function inserir(campo: string) {
    const t = area.current;
    if (!t) return setTexto((v) => v + campo);
    const ini = t.selectionStart ?? texto.length;
    const fim = t.selectionEnd ?? texto.length;
    const novo = texto.slice(0, ini) + campo + texto.slice(fim);
    setTexto(novo);
    requestAnimationFrame(() => {
      t.focus();
      t.setSelectionRange(ini + campo.length, ini + campo.length);
    });
  }

  async function guardarPadrao() {
    if (!guardar || !mudou) return;
    const chave = tipo === "motorista" ? "modeloMotorista" : "modeloPassageiro";
    await agir({ tipo: "config.salvar", config: { ...db.config, [chave]: texto.trim() === padraoFixo ? "" : texto.trim() } });
  }

  const titulo = tipo === "motorista" ? `Avisar ${primeiroNome(m.nome)} (motorista)` : `Avisar passageiros de ${primeiroNome(m.nome)}`;

  return (
    <dialog ref={ref} className="g-dialogo g-mensagem" onClose={fechar}>
      <form onSubmit={(e) => e.preventDefault()}>
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="g-link" onClick={fechar}>
            Fechar ×
          </button>
        </header>

        {passo === "texto" ? (
          <>
            <div className="g-mensagem-grade">
              <label className="campo">
                <span>Mensagem</span>
                <textarea ref={area} rows={12} value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} />
              </label>
              <div className="campo">
                <span>{exemplo ? `Como fica para ${primeiroNome(exemplo.nome)}` : "Como fica"}</span>
                <pre className="g-previa">{previa}</pre>
              </div>
            </div>
            <div className="g-campos">
              <small className="g-mudo">Clique para pôr no texto (cada um vira a informação certa ao enviar):</small>
              <div>
                {CAMPOS_MENSAGEM[tipo].map((c) => (
                  <button key={c.campo} type="button" className="g-chip" title={c.explica} onClick={() => inserir(c.campo)}>
                    {c.campo} <i>{c.explica}</i>
                  </button>
                ))}
              </div>
            </div>
            <div className="g-mensagem-opcoes">
              {mudou && (
                <label className="g-marca-simples">
                  <input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} />
                  Guardar este texto como padrão para os próximos avisos
                </label>
              )}
              {texto.trim() !== padraoFixo && (
                <button type="button" className="g-link" onClick={() => setTexto(padraoFixo)}>
                  Voltar ao texto original
                </button>
              )}
            </div>
            <footer>
              <button type="button" className="botao botao-mini botao-claro" onClick={fechar}>
                Cancelar
              </button>
              {tipo === "motorista" ? (
                m.whatsapp ? (
                  <a
                    className="botao botao-mini"
                    href={linkWhats(m.whatsapp, previa)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      void guardarPadrao();
                      window.setTimeout(fechar, 300);
                    }}
                  >
                    Enviar no WhatsApp ↗
                  </a>
                ) : (
                  <span className="g-mudo">{m.nome} está sem WhatsApp.</span>
                )
              ) : (
                <button
                  type="button"
                  className="botao botao-mini"
                  disabled={passageiros.length === 0}
                  onClick={() => {
                    void guardarPadrao();
                    setPasso("enviar");
                  }}
                >
                  Escolher quem recebe →
                </button>
              )}
            </footer>
          </>
        ) : (
          <>
            <p className="g-mudo">
              Clique em cada nome para abrir o WhatsApp com a mensagem dela. O WhatsApp só deixa mandar uma conversa por vez.
            </p>
            <ul className="g-enviar-lista">
              {passageiros.map((p) => {
                const msg = preencherMensagem(texto, camposDoCarro(db, carro, dia, usuario, p));
                const foi = enviados.includes(p.id);
                return (
                  <li key={p.id} className={foi ? "foi" : ""}>
                    <span>
                      <strong>{p.nome}</strong>
                      <small>{p.whatsapp ? mascaraFone(p.whatsapp) : "sem WhatsApp"}</small>
                    </span>
                    {p.whatsapp ? (
                      <a
                        className={`botao botao-mini${foi ? " botao-claro" : ""}`}
                        href={linkWhats(p.whatsapp, msg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={msg}
                        onClick={() => setEnviados((v) => [...new Set([...v, p.id])])}
                      >
                        {foi ? "Aberto ✓ · de novo" : "Enviar ↗"}
                      </a>
                    ) : (
                      <span className="g-mudo">—</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <footer>
              <button type="button" className="g-link" onClick={() => setPasso("texto")}>
                ← Mudar o texto
              </button>
              <button type="button" className="botao botao-mini" onClick={fechar}>
                {enviados.length ? `Pronto (${enviados.length} de ${passageiros.length})` : "Fechar"}
              </button>
            </footer>
          </>
        )}
      </form>
    </dialog>
  );
}
