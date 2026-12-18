"use client";

// Configurações → Dias da campanha (12.44): lista enxuta (dia · meta · remover) e um calendário
// para adicionar dias soltos ou um período, com fins de semana e feriados opcionais.
import { useEffect, useMemo, useRef, useState } from "react";
import { feriado } from "@/lib/feriados";
import type { Config, Dia, DiasNovos } from "@/lib/tipos";
import { ddmm, diaDaSemana } from "@/lib/util";
import { Icone } from "./comum";

export const DIAS_NOVOS_PADRAO: DiasNovos = { sabado: false, metaSabado: 6, domingo: false, metaDomingo: 6, feriados: false };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const semana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();
const somar = (data: string, n: number) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

function Passo({ valor, aoMudar, rotulo }: { valor: number; aoMudar: (n: number) => void; rotulo: string }) {
  return (
    <span className="g-passo g-passo-mini" role="group" aria-label={rotulo}>
      <button type="button" aria-label="Menos um" disabled={valor <= 0} onClick={() => aoMudar(Math.max(0, valor - 1))}>
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={500}
        value={valor}
        aria-label={rotulo}
        onChange={(e) => aoMudar(Math.max(0, Math.min(500, Number(e.target.value) || 0)))}
      />
      <button type="button" aria-label="Mais um" onClick={() => aoMudar(Math.min(500, valor + 1))}>
        +
      </button>
    </span>
  );
}

/** Meta de um dia novo conforme o dia da semana. */
export function metaPadrao(data: string, cfg: Config) {
  const n = cfg.diasNovos ?? DIAS_NOVOS_PADRAO;
  const s = semana(data);
  if (s === 6) return n.metaSabado;
  if (s === 0) return n.metaDomingo;
  return cfg.maxPorDia || 10;
}

export default function ConfigDias({
  cfg,
  mudar,
  hoje,
  presos,
  salvos,
}: {
  cfg: Config;
  mudar: (m: Partial<Config>) => void;
  hoje: string;
  /** Ids dos dias já salvos (os outros aparecem como novos). */
  salvos: Set<string>;
  /** Quantos estão marcados em cada dia. */
  presos: Map<string, number>;
}) {
  const [calendario, setCalendario] = useState(false);
  const [passados, setPassados] = useState(false);
  const novos = cfg.diasNovos ?? DIAS_NOVOS_PADRAO;
  const mudarNovos = (m: Partial<DiasNovos>) => mudar({ diasNovos: { ...novos, ...m } });

  const ordenados = [...cfg.dias].sort((a, b) => a.data.localeCompare(b.data));
  const antigos = ordenados.filter((d) => d.data < hoje);
  const vistos = passados ? ordenados : ordenados.filter((d) => d.data >= hoje);
  const meses: { chave: string; dias: Dia[] }[] = [];
  for (const d of vistos) {
    const chave = d.data.slice(0, 7);
    if (meses.at(-1)?.chave !== chave) meses.push({ chave, dias: [] });
    meses.at(-1)!.dias.push(d);
  }
  const setMeta = (id: string, meta: number) => mudar({ dias: cfg.dias.map((x) => (x.id === id ? { ...x, meta } : x)) });

  return (
    <section>
      <div className="g-titulo-linha">
        <h2 className="g-titulo">Dias da campanha</h2>
        <button type="button" className="botao botao-mini" onClick={() => setCalendario(true)}>
          <Icone nome="calendario" tam={16} /> Adicionar dias
        </button>
      </div>

      <div className="g-dias-novos" role="group" aria-label="Dias novos">
        <span className="g-pf-titulo">Dias novos</span>
        <label>
          <span>Meta</span>
          <Passo valor={cfg.maxPorDia} aoMudar={(n) => mudar({ maxPorDia: n })} rotulo="Meta dos dias úteis" />
        </label>
        <label className="g-check">
          <input type="checkbox" checked={novos.sabado} onChange={(e) => mudarNovos({ sabado: e.target.checked })} /> Sábados
        </label>
        <label className="g-check">
          <input type="checkbox" checked={novos.domingo} onChange={(e) => mudarNovos({ domingo: e.target.checked })} /> Domingos
        </label>
        <label className="g-check">
          <input type="checkbox" checked={novos.feriados} onChange={(e) => mudarNovos({ feriados: e.target.checked })} /> Feriados
        </label>
      </div>

      {antigos.length > 0 && (
        <button type="button" className="g-link g-passados" onClick={() => setPassados(!passados)}>
          <Icone nome={passados ? "olho" : "olho-off"} tam={15} /> {passados ? "Esconder" : "Mostrar"} dias passados ({antigos.length})
        </button>
      )}

      {cfg.dias.length === 0 && <p className="g-mudo">Nenhum dia ainda.</p>}
      {meses.map((m) => {
        const [a, mm] = m.chave.split("-");
        return (
          <div key={m.chave} className="g-mes">
            <h3>
              {MESES[Number(mm) - 1]} <small>{a}</small>
              <span>{m.dias.reduce((s, d) => s + d.meta, 0)} doadores</span>
            </h3>
            <ul className="g-dias-lista">
              {m.dias.map((d) => {
                const preso = presos.get(d.id) ?? 0;
                const fer = feriado(d.data);
                const fds = [0, 6].includes(semana(d.data));
                return (
                  <li key={d.id} className={`${d.data < hoje ? "passado" : ""}${fds ? " fds" : ""}${salvos.has(d.id) ? "" : " novo"}`}>
                    <span className="g-dl-dia" title={fer ?? undefined}>
                      <small>{diaDaSemana(d.data).slice(0, 3)}</small>
                      <b>{ddmm(d.data)}</b>
                      {fer && <i className="g-feriado" aria-label={fer} />}
                    </span>
                    {preso > 0 && (
                      <small className="g-dl-marcados" title="Marcados">
                        {preso}
                      </small>
                    )}
                    <Passo valor={d.meta} aoMudar={(n) => setMeta(d.id, n)} rotulo={`Meta de ${ddmm(d.data)}`} />
                    <button
                      type="button"
                      className="g-tirar"
                      // 12.50: o servidor não deixa remover dia com gente marcada; o botão já avisa.
                      disabled={preso > 0}
                      title={preso ? `${preso} ${preso === 1 ? "pessoa marcada" : "pessoas marcadas"} neste dia: mude de dia antes de remover` : `Remover ${ddmm(d.data)}`}
                      aria-label={`Remover ${ddmm(d.data)}`}
                      onClick={() => mudar({ dias: cfg.dias.filter((x) => x.id !== d.id) })}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {calendario && (
        <Calendario
          cfg={cfg}
          hoje={hoje}
          fechar={() => setCalendario(false)}
          adicionar={(lista, metas) => {
            const dias = [...cfg.dias, ...lista.map((data) => ({ id: data, data, meta: metas(data), responsavel: "" }))];
            mudar({ dias });
            setCalendario(false);
          }}
          mudarCfg={mudar}
        />
      )}
    </section>
  );
}

function Calendario({
  cfg,
  hoje,
  fechar,
  adicionar,
  mudarCfg,
}: {
  cfg: Config;
  hoje: string;
  fechar: () => void;
  adicionar: (datas: string[], meta: (data: string) => number) => void;
  mudarCfg: (m: Partial<Config>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  const existentes = useMemo(() => new Map(cfg.dias.map((d) => [d.data, d.meta])), [cfg.dias]);
  const novos = cfg.diasNovos ?? DIAS_NOVOS_PADRAO;
  const ultimo = [...cfg.dias].map((d) => d.data).sort().at(-1);
  const inicial = ultimo && ultimo > hoje ? ultimo : hoje;
  const [mes, setMes] = useState(inicial.slice(0, 7));
  const [modo, setModo] = useState<"soltos" | "periodo">("soltos");
  const [inicio, setInicio] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [metas, setMetas] = useState({ util: cfg.maxPorDia || 10, sab: novos.metaSabado, dom: novos.metaDomingo });

  const entra = (data: string) => {
    const s = semana(data);
    if (s === 6 && !novos.sabado) return false;
    if (s === 0 && !novos.domingo) return false;
    if (feriado(data) && !novos.feriados) return false;
    return true;
  };

  function tocar(data: string) {
    if (data < hoje || existentes.has(data)) return;
    if (modo === "soltos") return setMarcados((l) => (l.includes(data) ? l.filter((x) => x !== data) : [...l, data]));
    if (!inicio) return setInicio(data);
    const [a, b] = inicio <= data ? [inicio, data] : [data, inicio];
    const faixa: string[] = [];
    for (let d = a; d <= b; d = somar(d, 1)) if (!existentes.has(d) && entra(d)) faixa.push(d);
    setMarcados((l) => [...new Set([...l, ...faixa])]);
    setInicio(null);
  }

  const [ano, m] = mes.split("-").map(Number);
  const primeiro = `${mes}-01`;
  const total = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const vazios = semana(primeiro);
  const celulas = [...Array(vazios).fill(null), ...Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`)];
  const andar = (n: number) => {
    const t = new Date(Date.UTC(ano, m - 1 + n, 1));
    setMes(t.toISOString().slice(0, 7));
  };

  const temSab = marcados.some((d) => semana(d) === 6);
  const temDom = marcados.some((d) => semana(d) === 0);
  const metaDe = (d: string) => (semana(d) === 6 ? metas.sab : semana(d) === 0 ? metas.dom : metas.util);

  function confirmar() {
    // As metas escolhidas aqui viram o padrão dos próximos dias novos.
    mudarCfg({ maxPorDia: metas.util, diasNovos: { ...novos, metaSabado: metas.sab, metaDomingo: metas.dom } });
    adicionar([...marcados].sort(), metaDe);
  }

  return (
    <dialog ref={ref} className="g-dialogo g-calendario" onClose={fechar} onClick={(e) => e.target === ref.current && fechar()}>
      <div className="g-cal-caixa">
        <header>
          <h2>Adicionar dias</h2>
          <button type="button" className="g-link" onClick={fechar}>
            Fechar ×
          </button>
        </header>
        <div className="g-segmento" role="group" aria-label="Como escolher">
          <button type="button" className={modo === "soltos" ? "on" : ""} onClick={() => (setModo("soltos"), setInicio(null))}>
            Dia a dia
          </button>
          <button type="button" className={modo === "periodo" ? "on" : ""} onClick={() => setModo("periodo")}>
            Período
          </button>
        </div>
        {modo === "periodo" && (
          <p className="g-mudo g-cal-dica">
            {inicio ? `Início: ${ddmm(inicio)}. Toque no último dia.` : "Toque no primeiro e no último dia."}
            {!novos.sabado || !novos.domingo || !novos.feriados
              ? ` Ficam de fora: ${[!novos.sabado && "sábados", !novos.domingo && "domingos", !novos.feriados && "feriados"].filter(Boolean).join(", ")}.`
              : ""}
          </p>
        )}
        <div className="g-cal-mes">
          <button type="button" className="g-menu-voltar" aria-label="Mês anterior" onClick={() => andar(-1)}>
            <Icone nome="seta-e" tam={16} />
          </button>
          <b>
            {MESES[m - 1]} {ano}
          </b>
          <button type="button" className="g-menu-voltar" aria-label="Próximo mês" onClick={() => andar(1)}>
            <Icone nome="seta-d" tam={16} />
          </button>
        </div>
        <div className="g-cal-grade" role="grid">
          {SEMANA.map((s, i) => (
            <span key={i} className="g-cal-sem">
              {s}
            </span>
          ))}
          {celulas.map((d, i) => {
            if (!d) return <span key={`v${i}`} />;
            const fer = feriado(d);
            const ja = existentes.get(d);
            const on = marcados.includes(d);
            const passado = d < hoje;
            const fora = !entra(d);
            const cls = [
              ja !== undefined ? "ja" : "",
              on ? "on" : "",
              passado ? "passado" : "",
              fora ? "fora" : "",
              inicio === d ? "inicio" : "",
              d === hoje ? "hoje" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={d}
                type="button"
                className={cls}
                disabled={passado || ja !== undefined}
                aria-pressed={on}
                title={[fer, ja !== undefined ? `já na campanha · meta ${ja}` : ""].filter(Boolean).join(" · ") || undefined}
                onClick={() => tocar(d)}
              >
                {Number(d.slice(8))}
                {fer && <i className="g-feriado" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <ul className="g-cal-legenda" aria-label="Legenda">
          <li className="ja">na campanha</li>
          <li className="on">novos</li>
          <li>
            <i className="g-feriado" /> feriado
          </li>
        </ul>
        <footer>
          <div className="g-cal-metas">
            <label>
              <span>Meta</span>
              <Passo valor={metas.util} aoMudar={(n) => setMetas({ ...metas, util: n })} rotulo="Meta dos dias úteis" />
            </label>
            {temSab && (
              <label>
                <span>Sábados</span>
                <Passo valor={metas.sab} aoMudar={(n) => setMetas({ ...metas, sab: n })} rotulo="Meta dos sábados" />
              </label>
            )}
            {temDom && (
              <label>
                <span>Domingos</span>
                <Passo valor={metas.dom} aoMudar={(n) => setMetas({ ...metas, dom: n })} rotulo="Meta dos domingos" />
              </label>
            )}
          </div>
          <div className="g-cal-acoes">
            {marcados.length > 0 && (
              <button type="button" className="g-link" onClick={() => setMarcados([])}>
                Limpar
              </button>
            )}
            <button type="button" className="botao" disabled={marcados.length === 0} onClick={confirmar}>
              {marcados.length ? `Adicionar ${marcados.length} ${marcados.length === 1 ? "dia" : "dias"}` : "Escolha os dias"}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
