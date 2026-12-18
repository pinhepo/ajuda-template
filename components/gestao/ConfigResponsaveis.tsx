"use client";

// Configurações → Responsáveis (12.44): lista limpa com busca, vínculos e menu rápido na linha.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Db, Responsavel } from "@/lib/tipos";
import { linkWhats, mascaraFone, soDigitos } from "@/lib/util";
import { Icone, ultimoErro, type Agir } from "./comum";
import { confirmar } from "./confirmar";
import { BarraLista, MenuRapido } from "./Lista";

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function ConfigResponsaveis({ db, agir, ocupado }: { db: Db; agir: Agir; ocupado: boolean }) {
  const [busca, setBusca] = useState("");
  const [ficha, setFicha] = useState<Responsavel | "novo" | null>(null);
  const [menu, setMenu] = useState<{ r: Responsavel; x: number; y: number } | null>(null);
  const contatos = (nome: string) => db.pessoas.filter((p) => p.contato === nome).length;
  const dias = (nome: string) => db.config.dias.filter((d) => d.responsavel === nome).length;
  const lista = [...(db.responsaveis ?? [])]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .filter((r) => !busca.trim() || sem(r.nome).includes(sem(busca.trim())) || (soDigitos(busca) && r.whatsapp.includes(soDigitos(busca))));

  async function remover(r: Responsavel) {
    const n = contatos(r.nome) + dias(r.nome);
    if (await confirmar({ titulo: `Remover ${r.nome}?`, avisos: n ? [`Sai de ${n} ${n === 1 ? "vínculo" : "vínculos"}, que ficam sem responsável.`] : [], botao: "Remover", perigo: true }))
      await agir({ tipo: "responsavel.remover", id: r.id });
  }

  return (
    <section className="g-config g-responsaveis">
      <h2 className="g-titulo">Responsáveis</h2>
      <BarraLista busca={busca} aoBuscar={setBusca} placeholder="Nome ou WhatsApp" ativos={0} novo={{ rotulo: "Adicionar", aoClicar: () => setFicha("novo") }} />
      {lista.length === 0 ? (
        <p className="g-mudo">{busca ? "Ninguém com esse nome." : "Nenhum responsável ainda."}</p>
      ) : (
        <ul className="g-resp-lista">
          {lista.map((r) => {
            const c = contatos(r.nome);
            const d = dias(r.nome);
            return (
              <li
                key={r.id}
                className="g-linha-menu"
                tabIndex={0}
                onClick={(e) => !(e.target as HTMLElement).closest("a, button") && setMenu({ r, x: e.clientX, y: e.clientY })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  const b = e.currentTarget.getBoundingClientRect();
                  setMenu({ r, x: b.left + 24, y: b.bottom });
                }}
              >
                <span className="g-resp-ini" aria-hidden="true">
                  {r.nome.trim()[0]?.toUpperCase()}
                </span>
                <span className="g-resp-nome">
                  <b>{r.nome}</b>
                  {r.whatsapp ? (
                    <a href={linkWhats(r.whatsapp)} target="_blank" rel="noopener noreferrer">
                      {mascaraFone(r.whatsapp)}
                    </a>
                  ) : (
                    <small className="g-mudo">sem WhatsApp</small>
                  )}
                </span>
                <span className="g-resp-usos">
                  {c > 0 && (
                    <span title="Pessoas com esse responsável pelo contato">
                      <Icone nome="pessoas" tam={14} /> {c}
                    </span>
                  )}
                  {d > 0 && (
                    <span title="Dias em que é o responsável">
                      <Icone nome="calendario" tam={14} /> {d}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className="g-mais-linha"
                  aria-label={`Ações de ${r.nome}`}
                  onClick={(e) => {
                    const b = e.currentTarget.getBoundingClientRect();
                    setMenu({ r, x: b.right - 8, y: b.bottom });
                  }}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    <circle cx="5.5" cy="12" r="1.8" fill="currentColor" />
                    <circle cx="12" cy="12" r="1.8" fill="currentColor" />
                    <circle cx="18.5" cy="12" r="1.8" fill="currentColor" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {menu && (
        <MenuRapido
          titulo={menu.r.nome}
          subtitulo={menu.r.whatsapp ? mascaraFone(menu.r.whatsapp) : undefined}
          x={menu.x}
          y={menu.y}
          fechar={() => setMenu(null)}
          secoes={[
            { itens: [{ rotulo: "Editar", icone: "lapis", acao: () => setFicha(menu.r) }] },
            { itens: menu.r.whatsapp ? [{ rotulo: "Abrir conversa", icone: "whats", href: linkWhats(menu.r.whatsapp) }] : [] },
            { itens: [{ rotulo: "Remover", icone: "lixo", perigo: true, desligado: ocupado, acao: () => remover(menu.r) }] },
          ]}
        />
      )}
      {ficha && <FichaResponsavel r={ficha === "novo" ? null : ficha} usos={ficha === "novo" ? 0 : contatos(ficha.nome) + dias(ficha.nome)} agir={agir} fechar={() => setFicha(null)} />}
    </section>
  );
}

function FichaResponsavel({ r, usos, agir, fechar }: { r: Responsavel | null; usos: number; agir: Agir; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [nome, setNome] = useState(r?.nome ?? "");
  const [whats, setWhats] = useState(mascaraFone(r?.whatsapp ?? ""));
  const [erro, setErro] = useState("");
  useEffect(() => ref.current?.showModal(), []);
  return createPortal(
    <dialog ref={ref} className="g-dialogo g-dialogo-mini" onClose={fechar}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErro("");
          const ok = await agir({ tipo: "responsavel.salvar", responsavel: { ...(r ? { id: r.id } : {}), nome: nome.trim(), whatsapp: soDigitos(whats) } });
          if (ok) fechar();
          else setErro(ultimoErro.texto || "Não deu para salvar.");
        }}
      >
        <header>
          <h2>{r ? "Editar responsável" : "Novo responsável"}</h2>
          <button type="button" className="g-link" onClick={fechar} aria-label="Fechar">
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
        {r && nome.trim() !== r.nome && usos > 0 && <p className="g-mudo">O nome muda também nos {usos} vínculos.</p>}
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <footer>
          <button type="button" className="botao botao-mini botao-claro" onClick={fechar}>
            Cancelar
          </button>
          <button type="submit" className="botao botao-mini">
            {r ? "Salvar" : "Adicionar"}
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
