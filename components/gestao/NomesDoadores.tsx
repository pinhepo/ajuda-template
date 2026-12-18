"use client";
// Mural de nomes: gente que já doou e a organização cadastra à mão (antes do site, ou fora dele).
import { useMemo, useState } from "react";
import { nomesDoMural, totalDoaram } from "@/lib/galeria";
import type { Acao } from "@/lib/gestao";
import type { Db } from "@/lib/tipos";
import { curta } from "@/lib/util";

const chave = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function NomesDoadores({ db, agir, ocupado }: { db: Db; agir: (a: Acao) => Promise<boolean>; ocupado: boolean }) {
  const manuais = db.manuais ?? [];
  const [texto, setTexto] = useState("");
  const [data, setData] = useState("");
  const [fora, setFora] = useState<string>(db.foraDoSite !== undefined ? String(db.foraDoSite) : "");
  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState("");

  const linhas = useMemo(() => texto.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean), [texto]);
  const jaTem = useMemo(() => new Set(manuais.map((m) => chave(m.nome))), [manuais]);
  const novos = useMemo(() => {
    const vistos = new Set(jaTem);
    return linhas.filter((n) => (vistos.has(chave(n)) ? false : (vistos.add(chave(n)), true)));
  }, [linhas, jaTem]);
  const noSite = db.pessoas.filter((p) => p.doou && !p.soMotorista).length;
  const publicos = nomesDoMural(db).length;
  const total = totalDoaram(db);
  const lista = useMemo(() => {
    const q = chave(busca.trim());
    return [...manuais].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" })).filter((m) => !q || chave(m.nome).includes(q));
  }, [manuais, busca]);

  async function adicionar() {
    setAviso("");
    const n = novos.length;
    const repetidos = linhas.length - n;
    if (await agir({ tipo: "doador.adicionar", nomes: linhas, data: data || undefined })) {
      setTexto("");
      setAviso(`${n === 1 ? "1 nome adicionado" : `${n} nomes adicionados`}${repetidos ? ` (${repetidos} já estava${repetidos === 1 ? "" : "m"} na lista)` : ""}.`);
    }
  }
  async function salvarFora() {
    setAviso("");
    if (await agir({ tipo: "doador.fora", total: Math.max(0, Math.round(Number(fora) || 0)) })) setAviso("Total salvo.");
  }
  const foraNumero = Math.round(Number(fora) || 0);
  const mudouFora = foraNumero !== (db.foraDoSite ?? 0);

  return (
    <section className="g-nomes">
      <h2 className="g-titulo">Quem já doou: nomes e número</h2>
      <p className="g-mudo">
        Cadastre aqui quem doou antes do site ou fora dele. Os nomes aparecem no mural de <a href="/obrigado" target="_blank" rel="noreferrer">/obrigado</a>, junto com quem marcou
        “Já doei” no site (só o primeiro nome; quem pediu para ficar de fora não aparece). Hoje o contador público mostra <b>{total}</b> {total === 1 ? "pessoa" : "pessoas"} e o mural, {publicos}{" "}
        {publicos === 1 ? "nome" : "nomes"}.
      </p>

      <div className="g-nomes-total">
        <label className="campo">
          <span>Total que doou fora do site</span>
          <input type="number" inputMode="numeric" min={0} max={9999} value={fora} placeholder="0" disabled={ocupado} onChange={(e) => setFora(e.target.value)} />
        </label>
        <button type="button" className="botao botao-mini" disabled={ocupado || !mudouFora} onClick={salvarFora}>
          Salvar
        </button>
      </div>
      <p className="g-mudo">
        Inclui as {manuais.length} com nome na lista abaixo (se o total for menor que isso, vale o número de nomes). Mais {noSite} {noSite === 1 ? "marcou" : "marcaram"} no site. Esse total também vale para o
        card de agradecimento.
      </p>

      <label className="campo">
        <span>Adicionar nomes (um por linha)</span>
        <textarea rows={4} value={texto} placeholder={"Maria\nJoão Pedro\nAna Clara"} disabled={ocupado} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <div className="g-nomes-linha">
        <label className="campo">
          <span>
            Dia em que doaram <small className="opcional">(opcional)</small>
          </span>
          <input type="date" value={data} disabled={ocupado} onChange={(e) => setData(e.target.value)} />
        </label>
        <button type="button" className="botao" disabled={ocupado || novos.length === 0} onClick={adicionar}>
          {novos.length > 1 ? `Adicionar ${novos.length} nomes` : "Adicionar nome"}
        </button>
      </div>
      {linhas.length > novos.length && <p className="g-mudo">{linhas.length - novos.length} já {linhas.length - novos.length === 1 ? "está" : "estão"} na lista (ou repetido) e não será adicionado.</p>}
      {aviso && (
        <p className="g-mudo" role="status">
          {aviso}
        </p>
      )}

      {manuais.length > 0 && (
        <>
          <div className="g-nomes-cab">
            <h3 className="g-subtitulo">Nomes cadastrados · {manuais.length}</h3>
            {manuais.length > 12 && <input type="search" value={busca} placeholder="Buscar" aria-label="Buscar nome" onChange={(e) => setBusca(e.target.value)} />}
          </div>
          <ul className="g-nomes-lista">
            {lista.map((m) => (
              <li key={m.id}>
                <span>
                  {m.nome}
                  {m.data && <small> · {curta(m.data)}</small>}
                </span>
                <button type="button" aria-label={`Tirar ${m.nome} do mural`} title="Tirar do mural" disabled={ocupado} onClick={() => agir({ tipo: "doador.remover", id: m.id })}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          {lista.length === 0 && <p className="g-mudo">Nenhum nome com “{busca}”.</p>}
        </>
      )}
    </section>
  );
}
