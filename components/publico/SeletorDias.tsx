"use client";
import type { DiaPublico } from "@/lib/regras";
import { ddmm, diaDaSemana, nomeDoMes } from "@/lib/util";

/** Grade de dias (mesmo visual do cadastro original). modo "doar" fecha dias cheios; "carona" mostra quantos vão doar. */
export default function SeletorDias({
  dias,
  marcados,
  aoMudar,
  modo,
  unico = false,
  carona = false,
}: {
  dias: DiaPublico[];
  marcados: string[];
  aoMudar: (ids: string[]) => void;
  modo: "doar" | "carona";
  unico?: boolean;
  /** Quem precisa de carona: dias sem lugar nas caronas ficam fechados (12.43). */
  carona?: boolean;
}) {
  const meses: { mes: string; dias: DiaPublico[] }[] = [];
  for (const d of dias) {
    const m = nomeDoMes(d.data);
    if (meses[meses.length - 1]?.mes !== m) meses.push({ mes: m, dias: [] });
    meses[meses.length - 1].dias.push(d);
  }
  const alternar = (id: string) =>
    aoMudar(unico ? [id] : marcados.includes(id) ? marcados.filter((x) => x !== id) : [...marcados, id]);

  if (dias.length === 0) return <p className="nota">As datas ainda vão ser divulgadas. A gente te avisa pelo WhatsApp.</p>;
  return (
    <>
      {meses.map((m) => (
        <div className="mes" key={m.mes}>
          <span className="rotulo">{m.mes}</span>
          <div className="dias">
            {m.dias.map((d) => {
              const semCarona = modo === "doar" && carona && !!d.semCarona && !d.cheio;
              const fechado = modo === "doar" && (d.cheio || semCarona) && !marcados.includes(d.id);
              const faltam = d.meta > 0 ? Math.max(0, d.meta - d.marcados) : 0;
              return (
                <label key={d.id} className={`${marcados.includes(d.id) ? "on" : ""}${fechado ? " cheio" : ""}`}>
                  <input type={unico ? "radio" : "checkbox"} checked={marcados.includes(d.id)} disabled={fechado} onChange={() => alternar(d.id)} />
                  <small>{diaDaSemana(d.data).slice(0, 3)}</small>
                  <b>{ddmm(d.data)}</b>
                  <em>
                    {modo === "carona"
                      ? d.marcados === 0
                        ? "ninguém ainda"
                        : `${d.marcados} ${d.marcados === 1 ? "vai doar" : "vão doar"}`
                      : d.cheio
                        ? "completo"
                        : semCarona
                          ? "sem carona"
                        : faltam > 0
                          ? `faltam ${faltam}`
                          : "tem vaga"}
                  </em>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
