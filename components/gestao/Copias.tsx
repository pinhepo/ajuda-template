"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { Copia, Db } from "@/lib/tipos";
import { confirmar } from "./confirmar";

type Aviso = { tipo: "ok" | "erro"; texto: string } | null;

function quando(c: Copia) {
  const t = Date.parse(c.criadaEm);
  if (Number.isNaN(t)) return c.criadaEm;
  return new Date(t).toLocaleString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

/** Chama uma rota de cópias e devolve o JSON (lança erro com a mensagem do servidor). */
async function chamar(url: string, corpo: BodyInit, padrao: string) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: corpo });
  if (r.status === 401) {
    window.location.reload();
    return null;
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || padrao);
  return j as { db?: Db; copias?: Copia[]; importadas?: number };
}

export default function Copias({ receberDb, ocupado }: { receberDb: (db: Db) => void; ocupado: boolean }) {
  const [copias, setCopias] = useState<Copia[] | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [trabalhando, setTrabalhando] = useState(""); // id da cópia sendo restaurada, "criar" ou "importar"
  const [todas, setTodas] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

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

  const visiveis = copias ? (todas ? copias : copias.slice(0, 8)) : [];
  const travado = ocupado || trabalhando !== "";

  async function restaurar(c: Copia) {
    const rotulo = quando(c);
    if (
      !(await confirmar({
        titulo: `Voltar tudo para ${rotulo}?`,
        texto: "Cadastros e alterações feitos depois disso deixam de aparecer. O estado de agora fica guardado como uma cópia, então dá para desfazer.",
        botao: "Restaurar",
        perigo: true,
      }))
    )
      return;
    setTrabalhando(c.id);
    setAviso(null);
    try {
      const j = await chamar("/api/gestao/copias", JSON.stringify({ acao: "restaurar", id: c.id }), "Não deu para restaurar agora.");
      if (!j) return;
      if (j.db) receberDb(j.db);
      if (j.copias) setCopias(j.copias);
      setAviso({ tipo: "ok", texto: `Pronto: o painel voltou para ${rotulo}. Confira as abas Dia a dia e Pessoas.` });
    } catch (e) {
      setAviso({ tipo: "erro", texto: e instanceof Error ? e.message : "Não deu para restaurar agora." });
    } finally {
      setTrabalhando("");
    }
  }

  async function criarAgora() {
    setTrabalhando("criar");
    setAviso(null);
    try {
      const j = await chamar("/api/gestao/copias", JSON.stringify({ acao: "criar" }), "Não deu para guardar a cópia agora.");
      if (!j) return;
      if (j.copias) setCopias(j.copias);
      setAviso({ tipo: "ok", texto: "Cópia guardada." });
    } catch (e) {
      setAviso({ tipo: "erro", texto: e instanceof Error ? e.message : "Não deu para guardar a cópia agora." });
    } finally {
      setTrabalhando("");
    }
  }

  async function importar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (
      !(await confirmar({
        titulo: `Importar “${f.name}”?`,
        texto: "Tudo o que está no painel agora (pessoas, dias, caronas e configurações) é trocado pelo conteúdo do arquivo. O estado de agora fica guardado como uma cópia, então dá para desfazer.",
        botao: "Importar",
        perigo: true,
      }))
    )
      return;
    setTrabalhando("importar");
    setAviso(null);
    try {
      const j = await chamar("/api/gestao/importar", await f.text(), "Não deu para importar o arquivo.");
      if (!j) return;
      if (j.db) receberDb(j.db);
      if (j.copias) setCopias(j.copias);
      setAviso({
        tipo: "ok",
        texto: `Importado: ${j.importadas ?? 0} ${j.importadas === 1 ? "pessoa" : "pessoas"}. Confira as abas Dia a dia e Pessoas.`,
      });
    } catch (err) {
      setAviso({ tipo: "erro", texto: err instanceof Error ? err.message : "Não deu para importar o arquivo." });
    } finally {
      setTrabalhando("");
    }
  }

  return (
    <section className="g-copias">
      <div>
        <h2 className="g-titulo">Cópias de segurança</h2>
        <p className="g-mudo">
          Antes da primeira alteração de cada hora (e antes de remover pessoas ou salvar as configurações), o sistema guarda
          sozinho uma cópia de tudo: pessoas, dias e caronas. Se algo for apagado ou trocado por engano, dá para voltar.
        </p>
        <div className="g-copias-baixar">
          <a className="botao botao-mini botao-claro" href="/api/gestao/exportar?formato=csv" download>
            Baixar planilha (Excel)
          </a>
          <a className="botao botao-mini botao-claro" href="/api/gestao/exportar?formato=json" download>
            Baixar cópia completa
          </a>
        </div>
        <p className="g-mudo">Esses arquivos têm nome e telefone de todo mundo. Guarde com cuidado e não mande em grupos.</p>
        <div className="g-copias-baixar">
          <button type="button" className="botao botao-mini botao-claro" disabled={travado} onClick={criarAgora}>
            {trabalhando === "criar" ? "Guardando…" : "Fazer cópia agora"}
          </button>
          <button
            type="button"
            className="botao botao-mini botao-claro"
            disabled={travado}
            onClick={() => arquivo.current?.click()}
          >
            {trabalhando === "importar" ? "Importando…" : "Importar cópia (JSON)"}
          </button>
          <input
            ref={arquivo}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={importar}
            aria-label="Arquivo JSON da cópia completa"
          />
        </div>
        <p className="g-mudo">
          Importar troca tudo pelo conteúdo do arquivo “cópia completa” (também aceita o arquivo baixado do site antigo).
        </p>
      </div>

      <div>
        {aviso && (
          <p className={aviso.tipo === "ok" ? "g-ok" : "erro"} role={aviso.tipo === "erro" ? "alert" : "status"}>
            {aviso.texto}
          </p>
        )}
        {copias === null && !aviso && <p className="g-mudo">Carregando as cópias…</p>}
        {copias?.length === 0 && (
          <p className="g-mudo">Ainda não há cópias. A primeira é criada na próxima alteração feita no painel.</p>
        )}
        {visiveis.length > 0 && (
          <ul className="g-copias-lista">
            {visiveis.map((c) => (
              <li key={c.id}>
                <span>
                  <strong>{quando(c)}</strong>
                  <small>
                    {c.motivo}
                    {c.pessoas >= 0 ? ` · ${c.pessoas} ${c.pessoas === 1 ? "pessoa" : "pessoas"}` : ""}
                  </small>
                </span>
                <a className="g-link" href={`/api/gestao/exportar?copia=${encodeURIComponent(c.id)}`} download>
                  Baixar
                </a>
                <button type="button" className="g-link perigo" disabled={travado} onClick={() => void restaurar(c)}>
                  {trabalhando === c.id ? "Restaurando…" : "Restaurar"}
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
