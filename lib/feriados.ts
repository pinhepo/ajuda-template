// Feriados (12.44): nacionais, os móveis (Carnaval, Sexta-feira Santa, Corpus Christi) e o do RS (20/09).
// Usados no calendário de "Adicionar dias" da gestão.

function pascoa(ano: number) {
  // Algoritmo de Meeus/Jones/Butcher
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(ano, mes - 1, dia);
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const DIA = 864e5;

const cache = new Map<number, Map<string, string>>();

/** Feriados do ano: data (AAAA-MM-DD) → nome. */
export function feriadosDoAno(ano: number): Map<string, string> {
  const c = cache.get(ano);
  if (c) return c;
  const p = pascoa(ano);
  const m = new Map<string, string>([
    [`${ano}-01-01`, "Confraternização Universal"],
    [iso(p - 48 * DIA), "Carnaval"],
    [iso(p - 47 * DIA), "Carnaval"],
    [iso(p - 2 * DIA), "Sexta-feira Santa"],
    [`${ano}-04-21`, "Tiradentes"],
    [`${ano}-05-01`, "Dia do Trabalho"],
    [iso(p + 60 * DIA), "Corpus Christi"],
    [`${ano}-09-07`, "Independência"],
    [`${ano}-09-20`, "Revolução Farroupilha (RS)"],
    [`${ano}-10-12`, "Nossa Senhora Aparecida"],
    [`${ano}-11-02`, "Finados"],
    [`${ano}-11-15`, "Proclamação da República"],
    [`${ano}-11-20`, "Consciência Negra"],
    [`${ano}-12-25`, "Natal"],
  ]);
  cache.set(ano, m);
  return m;
}

export const feriado = (data: string) => feriadosDoAno(Number(data.slice(0, 4))).get(data) ?? null;
