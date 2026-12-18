"use client";

import { useMemo, useState } from "react";
import { resumoDoDia, type ResumoDia } from "@/lib/gestao";
import { dirigeNoDia, podeDirigir } from "@/lib/regras";
import type { Db, Pessoa } from "@/lib/tipos";
import { ddmm, diaDaSemana } from "@/lib/util";
import { Avatar } from "@/components/comum/Retrato";
import { Whats, type Agir } from "./comum";
import { acoesDaPessoa, BarraLista, BotaoMais, ChipsFiltro, MenuRapido, useMenuLinha } from "./Lista";
import type { Edicao } from "./Painel";

// Aba "Motoristas" (12.43): todos que levam gente, com o tipo de disponibilidade e a situação em cada dia.

type Tipo = "fixo" | "dias" | "combinar" | "doacao";
const ROTULO_TIPO: Record<Tipo, string> = {
  fixo: "Fixo",
  dias: "Dias escolhidos",
  combinar: "A combinar",
  doacao: "Só no dia que doa",
};

/** Situação do motorista num dia, do mais fraco ao mais forte. */
type Estado = "pode" | "chamado" | "confirmou" | "fechado";
const ROTULO_ESTADO: Record<Estado, string> = {
  pode: "disse que pode",
  chamado: "chamado",
  confirmou: "confirmou",
  fechado: "carro fechado",
};

export function tipoMotorista(p: Pessoa): Tipo {
  if (p.disponibilidade === "fixo") return "fixo";
  if (p.disponibilidade === "combinar") return "combinar";
  if (p.soMotorista || podeDirigir(p).length > 0 || p.diasDirige.length > 0) return "dias";
  return "doacao";
}

/** Quem leva gente: só dirige, ou doa e tem carro (no dia da doação ou em outros dias). */
export const ehMotorista = (p: Pessoa) => p.daCarona && p.vagas > 0 && !(p.cancelado && !p.diaMarcado && !p.soMotorista);

function estadoNoDia(p: Pessoa, diaId: string, r: ResumoDia): Estado | null {
  if (dirigeNoDia(p, diaId)) {
    const carro = r.carros.find((c) => c.motorista.id === p.id);
    if (carro?.fechado) return "fechado";
    if (p.diasConfirmados.includes(diaId)) return "confirmou";
    return "chamado";
  }
  return podeDirigir(p).includes(diaId) ? "pode" : null;
}

export default function Motoristas({
  db,
  hoje,
  usuario,
  agir,
  editar,
  abrirDia,
  verCarona,
  foco,
}: {
  db: Db;
  hoje: string;
  usuario: string;
  agir: Agir;
  editar: (e: Edicao) => void;
  abrirDia: (id: string) => void;
  verCarona?: (diaId: string) => void;
  /** Pessoa que veio de "Ver como motorista" (12.47): já aparece buscada e destacada. */
  foco?: string | null;
}) {
  const { menu, linha, abrirEm, fechar } = useMenuLinha((p) => editar(p));
  // 12.50: a pessoa do menu vem sempre do banco atual (o menu pode ficar aberto enquanto o banco atualiza).
  const menuP = menu ? db.pessoas.find((x) => x.id === menu.p.id) : undefined;
  const [tipo, setTipo] = useState<Tipo | "">("");
  const [diaId, setDiaId] = useState("");
  const [busca, setBusca] = useState(() => db.pessoas.find((p) => p.id === foco)?.nome ?? "");

  const proximos = useMemo(() => db.config.dias.filter((d) => d.data >= hoje), [db, hoje]);
  const resumos = useMemo(() => new Map(proximos.map((d) => [d.id, resumoDoDia(db, d.id)])), [db, proximos]);
  const todos = useMemo(() => db.pessoas.filter(ehMotorista).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [db]);

  const conta = (t: Tipo) => todos.filter((p) => tipoMotorista(p) === t).length;
  const termo = busca.trim().toLowerCase();
  const lista = todos.filter((p) => {
    if (tipo && tipoMotorista(p) !== tipo) return false;
    if (termo && !`${p.nome} ${p.whatsapp} ${p.obs}`.toLowerCase().includes(termo)) return false;
    if (diaId) {
      const r = resumos.get(diaId);
      // No filtro por dia, quem é "a combinar" também aparece: pode ser chamado.
      if (r && !estadoNoDia(p, diaId, r) && tipoMotorista(p) !== "combinar") return false;
    }
    return true;
  });

  return (
    <>
      <BarraLista
        busca={busca}
        aoBuscar={setBusca}
        placeholder="Nome, WhatsApp ou observação"
        ativos={[tipo, diaId].filter(Boolean).length}
        limpar={() => (setTipo(""), setDiaId(""))}
        novo={{ rotulo: "Cadastrar motorista", aoClicar: () => editar("motorista") }}
        info={
          <ul className="g-legenda-mot">
            {(Object.keys(ROTULO_ESTADO) as Estado[]).map((e) => (
              <li key={e} className={`e-${e}`}>
                {ROTULO_ESTADO[e]}
              </li>
            ))}
          </ul>
        }
        filtros={
          <>
            <ChipsFiltro
              titulo="Tipo"
              valor={tipo}
              opcoes={[{ valor: "" as Tipo | "", rotulo: "Todos", n: todos.length }, ...(Object.keys(ROTULO_TIPO) as Tipo[]).map((t) => ({ valor: t as Tipo | "", rotulo: ROTULO_TIPO[t], n: conta(t) }))]}
              aoMudar={setTipo}
            />
            <label className="campo">
              <span>Quem pode no dia</span>
              <select value={diaId} onChange={(e) => setDiaId(e.target.value)}>
                <option value="">Qualquer dia</option>
                {proximos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {diaDaSemana(d.data).slice(0, 3)} {ddmm(d.data)}
                  </option>
                ))}
              </select>
            </label>
          </>
        }
      />

      <p className="g-contagem">
        <b>{lista.length}</b> {lista.length === 1 ? "motorista" : "motoristas"}
      </p>

      {lista.length === 0 ? (
        <div className="g-vazio">
          <p>Nenhum motorista com esse filtro.</p>
        </div>
      ) : (
        <div className="g-tabela-caixa">
          <table className="g-tabela g-motoristas">
            <thead>
              <tr>
                <th>Nome</th>
                <th>WhatsApp</th>
                <th>Tipo</th>
                <th>Lugares</th>
                <th>Próximos dias</th>
                <th>
                  <span className="so-leitor">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => {
                const t = tipoMotorista(p);
                const fora = (p.diasFora ?? []).map((id) => db.config.dias.find((d) => d.id === id)).filter((d) => !!d && d.data >= hoje);
                const dias = proximos
                  .map((d) => ({ d, e: estadoNoDia(p, d.id, resumos.get(d.id)!) }))
                  .filter((x): x is { d: (typeof proximos)[number]; e: Estado } => !!x.e);
                const varia = p.vagasDia && Object.keys(p.vagasDia).length > 0;
                return (
                  <tr key={p.id} className={`g-linha-menu${p.id === foco ? " g-foco" : ""}`} tabIndex={0} {...linha(p)}>
                    <td>
                      {/* 12.49: foto (ou a inicial) e o carro, para reconhecer o motorista. */}
                      <span className="g-motorista-nome">
                        <Avatar src={p.retrato ? `/api/retrato/${p.id}?v=${encodeURIComponent(p.retrato)}` : null} nome={p.nome} tam={36} />
                        <span>
                          <strong>{p.nome}</strong>
                          {!p.soMotorista && <span className="g-papel">doa</span>}
                          {p.veiculo && <small>{[p.veiculo.modelo, p.veiculo.placa].filter(Boolean).join(" · ")}</small>}
                        </span>
                      </span>
                    </td>
                    <td>{p.whatsapp ? <Whats numero={p.whatsapp} /> : <span className="g-mudo">—</span>}</td>
                    <td>
                      <span className={`g-tipo g-tipo-${t}`}>{ROTULO_TIPO[t]}</span>
                    </td>
                    <td>
                      {p.vagas}
                      {varia && <small className="g-mudo"> · varia</small>}
                    </td>
                    <td>
                      {t === "fixo" ? (
                        <span className="g-mudo">
                          Todos os dias{fora.length ? ` · fora: ${fora.map((d) => ddmm(d!.data)).join(", ")}` : ""}
                        </span>
                      ) : dias.length === 0 ? (
                        <span className="g-mudo">{t === "combinar" ? "a organização combina" : "nenhum"}</span>
                      ) : (
                        <ul className="g-dias-mot">
                          {dias.slice(0, 8).map(({ d, e }) => (
                            <li key={d.id} className={`e-${e}`} title={`${ddmm(d.data)}: ${ROTULO_ESTADO[e]}`}>
                              {ddmm(d.data)}
                            </li>
                          ))}
                          {dias.length > 8 && <li className="mais">+{dias.length - 8}</li>}
                        </ul>
                      )}
                    </td>
                    <td className="g-acoes">
                      <BotaoMais p={p} aoClicar={(el) => abrirEm(p, el)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {menuP && <MenuRapido {...acoesDaPessoa({ db, p: menuP, hoje, usuario, agir, editar, abrirDia, verCarona })} x={menu!.x} y={menu!.y} direita={menu!.direita} fechar={fechar} />}
    </>
  );
}
