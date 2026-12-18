"use client";

// Histórico geral (12.44): tudo o que mudou na gestão e o que as pessoas mudaram pelo site.
import { useEffect, useRef, useState } from "react";
import { Icone } from "./comum";

interface Linha {
  id: string;
  em: string;
  usuario: string;
  tipo: string;
  texto: string;
  desfeitaEm?: string;
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const diaDe = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

export default function HistoricoGeral({ fechar, desfazer }: { fechar: () => void; desfazer: (id: string) => Promise<boolean> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [lista, setLista] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState<"" | "gestao" | "site">("");
  const [busca, setBusca] = useState("");

  async function carregar() {
    const r = await fetch("/api/gestao/historico", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setErro("Não deu para carregar o histórico.");
    setLista((await r.json()).historico);
  }
  useEffect(() => {
    ref.current?.showModal();
    void carregar();
  }, []);

  // Só a mudança mais recente da gestão (ainda não desfeita) pode ser desfeita.
  const ultima = lista?.find((l) => l.tipo !== "site");
  const podeDesfazer = ultima && ultima.tipo !== "desfazer" && !ultima.desfeitaEm ? ultima.id : null;

  const termo = busca.trim().toLowerCase();
  const vistas = (lista ?? []).filter(
    (l) => (!filtro || (filtro === "site" ? l.tipo === "site" : l.tipo !== "site")) && (!termo || l.texto.toLowerCase().includes(termo)),
  );
  const grupos: { dia: string; linhas: Linha[] }[] = [];
  for (const l of vistas) {
    const d = diaDe(l.em);
    if (grupos.at(-1)?.dia !== d) grupos.push({ dia: d, linhas: [] });
    grupos.at(-1)!.linhas.push(l);
  }

  return (
    <dialog ref={ref} className="g-dialogo g-historico-geral" onClose={fechar} onClick={(e) => e.target === ref.current && fechar()}>
      <div className="g-hg-caixa">
        <header>
          <h2>Histórico</h2>
          <button type="button" className="g-link" onClick={fechar}>
            Fechar ×
          </button>
        </header>
        <div className="g-hg-barra">
          <label className="g-busca-linha">
            <Icone nome="busca" tam={16} />
            <input type="search" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar no histórico" />
          </label>
          <div className="g-segmento" role="group" aria-label="Quem mudou">
            {([["", "Tudo"], ["gestao", "Gestão"], ["site", "Site"]] as const).map(([v, r]) => (
              <button key={v} type="button" className={filtro === v ? "on" : ""} aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
                {r}
              </button>
            ))}
          </div>
        </div>
        <div className="g-hg-lista">
          {erro && <p className="erro">{erro}</p>}
          {!lista && !erro && <p className="g-mudo">Carregando…</p>}
          {lista && vistas.length === 0 && <p className="g-mudo">Nada por aqui.</p>}
          {grupos.map((g) => (
            <section key={g.dia}>
              <h3>{g.dia}</h3>
              <ol>
                {g.linhas.map((l) => (
                  <li key={l.id} className={l.desfeitaEm ? "desfeita" : l.tipo === "site" ? "site" : ""}>
                    <time>{hora(l.em)}</time>
                    <span>
                      {l.texto}
                      <small>{l.tipo === "site" ? "pelo site" : l.usuario}{l.desfeitaEm ? " · desfeita" : ""}</small>
                    </span>
                    {l.id === podeDesfazer && (
                      <button
                        type="button"
                        className="g-aviso-desfazer"
                        onClick={async () => {
                          if (await desfazer(l.id)) void carregar();
                        }}
                      >
                        <Icone nome="desfazer" tam={15} /> Desfazer
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
