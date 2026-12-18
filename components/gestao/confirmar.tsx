"use client";

// Janela "Tem certeza?" usada antes de qualquer mudança importante na gestão (no lugar do window.confirm).
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { CIDADE_DE_SAIDA } from "@/lib/campanha";
import { SAIDA_PADRAO } from "@/lib/util";

export interface PedidoConfirmacao {
  titulo: string;
  /** Linhas do que vai mudar (aparecem como lista). */
  itens?: string[];
  /** Avisos fortes (ex.: quem fica sem carona). */
  avisos?: string[];
  texto?: string;
  botao?: string;
  perigo?: boolean;
}

function Janela({ pedido, responder }: { pedido: PedidoConfirmacao; responder: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const sim = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    sim.current?.focus();
  }, []);
  return (
    <dialog ref={ref} className="g-dialogo g-dialogo-mini g-confirma" onCancel={() => responder(false)}>
      <div className={pedido.perigo ? "perigo" : ""}>
        <h2>{pedido.titulo}</h2>
        {pedido.texto && <p>{pedido.texto}</p>}
        {pedido.itens && pedido.itens.length > 0 && (
          <ul className="g-confirma-itens">
            {pedido.itens.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        {pedido.avisos && pedido.avisos.length > 0 && (
          <ul className="g-confirma-avisos">
            {pedido.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
        <footer>
          <button type="button" className="botao botao-mini botao-claro" onClick={() => responder(false)}>
            Cancelar
          </button>
          <button ref={sim} type="button" className={`botao botao-mini${pedido.perigo ? " botao-perigo" : ""}`} onClick={() => responder(true)}>
            {pedido.botao ?? "Confirmar"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

/** Abre a janela e espera a resposta: true = confirmou. */
export function confirmar(pedido: PedidoConfirmacao): Promise<boolean> {
  return new Promise((resolve) => {
    const caixa = document.createElement("div");
    document.body.appendChild(caixa);
    const raiz = createRoot(caixa);
    const responder = (ok: boolean) => {
      raiz.unmount();
      caixa.remove();
      resolve(ok);
    };
    raiz.render(<Janela pedido={pedido} responder={responder} />);
  });
}

function JanelaHora({
  titulo,
  atual,
  sugestoes,
  responder,
}: {
  titulo: string;
  atual: string;
  sugestoes: string[];
  responder: (v: string | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    campo.current?.select();
  }, []);
  return (
    <dialog ref={ref} className="g-dialogo g-dialogo-mini g-confirma" onCancel={() => responder(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          responder(campo.current?.value.trim() ?? "");
        }}
      >
        <h2>{titulo}</h2>
        <label className="campo">
          <span>Sai de {CIDADE_DE_SAIDA} às</span>
          <input ref={campo} type="text" defaultValue={atual} placeholder={SAIDA_PADRAO} />
          <small className="g-mudo">Sugerido: {SAIDA_PADRAO}. Depois de mudar, avise o motorista e os passageiros.</small>
        </label>
        <div className="g-horas-rapidas">
          {sugestoes.map((h) => (
            <button key={h} type="button" className="g-chip" onClick={() => campo.current && (campo.current.value = h)}>
              {h}
            </button>
          ))}
        </div>
        <footer>
          <button type="button" className="botao botao-mini botao-claro" onClick={() => responder(null)}>
            Cancelar
          </button>
          <button type="submit" className="botao botao-mini">
            Salvar horário
          </button>
        </footer>
      </form>
    </dialog>
  );
}

/** Pergunta o horário de saída (livre). null = cancelou. */
export function pedirHorario(titulo: string, atual: string, sugestoes: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const caixa = document.createElement("div");
    document.body.appendChild(caixa);
    const raiz = createRoot(caixa);
    const responder = (v: string | null) => {
      raiz.unmount();
      caixa.remove();
      resolve(v);
    };
    raiz.render(<JanelaHora titulo={titulo} atual={atual} sugestoes={sugestoes} responder={responder} />);
  });
}
