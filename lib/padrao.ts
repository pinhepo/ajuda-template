import { campanha as c } from "@/campanha.config";
import type { Config, Dia } from "./types";

/**
 * Configuração inicial do banco, montada a partir de campanha.config.ts.
 * Só vale na PRIMEIRA vez que o site abre (quando ainda não existe nenhum dado salvo).
 * Depois disso tudo isto é editado em Gestão → Configurações, e mudar o arquivo não altera o que já foi salvo.
 */

const SEM_COLETA = new Set(c.semColeta);

function diasDeColeta(): Dia[] {
  const dias: Dia[] = [];
  const semanas = new Set(c.diasDaSemana);
  // limite de segurança: no máximo 400 dias, mesmo que as datas estejam erradas no arquivo
  for (let t = Date.parse(c.inicio), n = 0; t <= Date.parse(c.fim) && n < 400; t += 86_400_000, n++) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (!semanas.has(new Date(t).getUTCDay()) || SEM_COLETA.has(iso)) continue;
    dias.push({ id: `d${iso.replace(/-/g, "")}`, data: iso, meta: c.metaPorDia, responsavel: "" });
  }
  return dias;
}

export function configPadrao(): Config {
  return {
    local: c.local.nome,
    endereco: c.local.endereco,
    horario: c.local.horario,
    whatsappOrganizacao: c.whatsappOrganizacao,
    contato: c.local.contato,
    maximo: c.maximoPorDia,
    blocos: [
      ...(c.local.recepcao.trim() ? [{ titulo: "Na recepção", texto: c.local.recepcao.trim() }] : []),
      {
        titulo: "Quem pode doar",
        texto:
          "Em geral: ter entre 16 e 69 anos (menores de 18 com autorização do responsável; quem nunca doou costuma ir até 60), pesar 50 kg ou mais, estar bem de saúde e levar documento oficial com foto. As regras exatas são do hemocentro: confirme com eles.",
      },
      {
        titulo: "Antes de doar",
        texto:
          "Durma bem na noite anterior, não vá em jejum (coma normalmente, evitando comida gordurosa nas horas antes), beba bastante água e não tome bebida alcoólica nas 12 horas anteriores.",
      },
      {
        titulo: "Quem não pode doar agora",
        texto: "Quem está gripado, resfriado ou com febre, e quem fez tatuagem ou piercing recentemente (a triagem do hemocentro informa o prazo).",
      },
      {
        titulo: "Doar de novo",
        texto: "Quem já doou não precisa voltar durante a campanha. O hemocentro informa o intervalo certo para uma próxima doação.",
      },
    ],
    dias: diasDeColeta(),
  };
}
