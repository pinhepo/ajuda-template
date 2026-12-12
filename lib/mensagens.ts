import { diaNumero, diaSemana, rotuloPeriodo } from "./format";
import { DOACAO, O_PACIENTE, NOME_DO_SITE } from "./campanha";
import { SITE_URL } from "./site";
import { resumoDoDia, type CarroResumo, type ResumoDia } from "./regras";
import type { DB, Dia, Pessoa } from "./types";

const NOME_DA_CAMPANHA = NOME_DO_SITE;
const SITE = SITE_URL;

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "sexta, 11/12" */
const quando = (dia: Dia) => `${diaSemana(dia.data)}, ${diaNumero(dia.data)}`;

/** "de manhã, 7h30" · "à tarde" · "" */
function horaDoCarro(c: CarroResumo) {
  const turno = c.periodo === "manha" ? "de manhã" : c.periodo === "tarde" ? "à tarde" : "";
  return [turno, c.horario.trim()].filter(Boolean).join(", ");
}

/** O que a pessoa precisa saber sobre como ela vai, ou "" se não há nada combinado para dizer. */
function fraseTransporte(p: Pessoa, r: ResumoDia): string {
  const carro = r.carros.find((c) => c.motorista.id === p.id);
  if (carro) {
    const hora = horaDoCarro(carro);
    if (carro.passageiros.length === 0) return p.diaMarcado === r.diaId ? "" : "Ainda estou fechando quem vai com você, te aviso assim que souber.";
    return `Você leva de carona: ${carro.passageiros.map((x) => x.nome).join(", ")}${hora ? ` (saída ${hora})` : ""}.`;
  }
  const motorista = r.vaiCom[p.id];
  if (motorista) {
    const doMotorista = r.carros.find((c) => c.motorista.id === motorista.id);
    const hora = doMotorista ? horaDoCarro(doMotorista) : "";
    const de = motorista.origem.trim();
    return `Sua carona é com ${motorista.nome}${de ? `, saindo de ${de}` : ""}${hora ? ` (${hora})` : ""}.`;
  }
  if (p.precisaCarona) return "Sua carona ainda está sendo organizada, eu te aviso assim que fechar.";
  return "";
}

export type TipoMensagem = "confirmar" | "lembrar";

/** Texto para mandar o link pessoal a quem se cadastrou (ou foi cadastrado) sem ele. */
export function mensagemLinkPessoal(p: Pessoa, quemEnvia: string, url: string): string {
  return [
    `Oi, ${primeiroNome(p.nome)}! Aqui é ${primeiroNome(quemEnvia)}, da ${NOME_DA_CAMPANHA}.`,
    "",
    `Este é o seu link pessoal para ver ou mudar o seu dia, quando quiser: ${url}`,
    "",
    "Guarde só para você: quem tiver o link consegue mexer na sua inscrição. Se perder, é só me pedir outro.",
  ].join("\n");
}

/** Próximo dia, de `hoje` em diante, em que a pessoa está na escala de motoristas. */
export function proximoDiaDirigindo(db: DB, p: Pessoa, hoje: string): string | null {
  return db.config.dias.find((d) => d.data >= hoje && p.diasDirige.includes(d.id))?.id ?? null;
}

/**
 * Texto pronto para o WhatsApp de quem já tem dia marcado.
 * "confirmar" pergunta se a pessoa vai; "lembrar" é para quem já confirmou.
 * Com `diaId` diferente do dia da doação, a mensagem é a de motorista: a pessoa leva gente nesse dia, sem doar.
 */
export function mensagemParaDoador(
  db: DB,
  p: Pessoa,
  quemEnvia: string,
  resumo?: ResumoDia,
  diaId?: string | null,
): { tipo: TipoMensagem; texto: string } | null {
  const dia = db.config.dias.find((d) => d.id === (diaId ?? p.diaMarcado));
  if (!dia || !p.whatsapp) return null;
  const soDirige = dia.id !== p.diaMarcado;
  if (soDirige ? !p.diasDirige.includes(dia.id) : p.doou) return null;
  const r = resumo ?? resumoDoDia(db, dia.id);
  const { local, endereco } = db.config;
  const tipo: TipoMensagem = (soDirige ? p.diasConfirmados.includes(dia.id) : p.confirmado) ? "lembrar" : "confirmar";
  const onde = [local.trim(), endereco.trim()].filter(Boolean).join(" · ");

  const linhas: string[] = [
    `Oi, ${primeiroNome(p.nome)}! Aqui é ${primeiroNome(quemEnvia)}, da ${NOME_DA_CAMPANHA}.`,
    "",
    soDirige
      ? `Passando para ${tipo === "confirmar" ? "confirmar" : "lembrar"} que você leva o pessoal de carro na ${quando(dia)}, para a doação de ${DOACAO}.`
      : `Passando para ${tipo === "confirmar" ? "confirmar a" : "lembrar da"} sua doação de ${DOACAO} na ${quando(dia)}.`,
    onde ? `Local: ${onde}` : "",
    fraseTransporte(p, r),
    soDirige ? "" : `Antes de ir, vale ler as orientações: ${SITE}`,
    "\n",
    tipo === "confirmar" ? (soDirige ? "Você confirma?" : "Você confirma a presença?") : "Qualquer imprevisto, me avisa por aqui.",
    `Muito obrigado por ajudar ${O_PACIENTE}!`,
  ];
  // o primeiro "" é o respiro depois da saudação; os outros vazios são dados que faltam e saem
  const texto = linhas
    .filter((l, i) => l !== "" || i === 1)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  return { tipo, texto };
}

/**
 * Lista do dia para colar no grupo ou mandar ao banco de sangue.
 * Sem telefones, de propósito: o texto costuma ir para grupos.
 */
export function textoDoDia(db: DB, dia: Dia): string {
  const r = resumoDoDia(db, dia.id);
  const { local } = db.config;
  const comoVai = (p: Pessoa) => {
    if (r.vaiCom[p.id]) return `vai com ${r.vaiCom[p.id].nome}`;
    if (r.carros.some((c) => c.motorista.id === p.id)) return "dá carona";
    if (p.precisaCarona) return "precisa de carona";
    if (p.aDefinir) return "transporte a definir";
    return "vai por conta";
  };

  const cabecalho = [
    `*${NOME_DA_CAMPANHA}*`,
    `*${maiuscula(quando(dia))}*${local.trim() ? ` · ${local.trim()}` : ""}`,
    dia.responsavel.trim() && `Responsável: ${dia.responsavel.trim()}`,
    `${r.marcados.length}${dia.meta > 0 ? ` de ${dia.meta}` : ""} ${r.marcados.length === 1 ? "doador" : "doadores"} · ${r.confirmados} ${r.confirmados === 1 ? "confirmado" : "confirmados"}${r.faltam > 0 ? ` · faltam ${r.faltam}` : ""}`,
  ].filter(Boolean);

  const doadores =
    r.marcados.length === 0
      ? ["Ninguém marcado ainda."]
      : r.marcados.map((p, i) => {
          const de = p.origem.trim();
          return `${i + 1}. ${p.nome}${p.confirmado ? " ✓" : ""}${de ? ` · ${de}` : ""} · ${comoVai(p)}`;
        });

  const blocos = [cabecalho.join("\n"), ["*Doadores* (✓ = confirmou)", ...doadores].join("\n")];

  if (r.carros.length > 0) {
    const carros = r.carros.map((c) => {
      const hora = horaDoCarro(c) || (c.periodo === "qualquer" ? "horário a combinar" : rotuloPeriodo(c.periodo).toLowerCase());
      const de = c.motorista.origem.trim();
      const titulo = `• ${c.motorista.nome}${c.motorista.diaMarcado === dia.id ? "" : " (só dirige)"}${de ? `, sai de ${de}` : ""} (${hora})`;
      const quem = c.passageiros.length > 0 ? `leva ${c.passageiros.map((p) => p.nome).join(", ")}` : "ninguém ainda";
      const livres = c.livres > 0 ? ` · ${c.livres} ${c.livres === 1 ? "vaga livre" : "vagas livres"}` : " · carro cheio";
      return `${titulo}\n   ${quem}${livres}`;
    });
    blocos.push(["*Caronas*", ...carros].join("\n"));
  }
  if (r.semCarona.length > 0) {
    blocos.push(`*Ainda sem carona:* ${r.semCarona.map((p) => `${p.nome}${p.origem.trim() ? ` (${p.origem.trim()})` : ""}`).join(", ")}`);
  }
  return blocos.join("\n\n");
}
