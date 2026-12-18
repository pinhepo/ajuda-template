// Regras e textos da gestão (sem dependências de servidor: usado também nos componentes do painel).
import type { Cidade, Db, Dia, Periodo, Pessoa } from "./tipos";
import { caronaDoDia, dirigeNoDia, doadoresDoDia, moraNoDestino, ofereceCarona, podeDirigir, vagasNoDia, type CaronaDoDia } from "./regras";
import { normalizarHora, PONTO_PADRAO, SAIDA_PADRAO, ddmm, diaDaSemana, hojeSP, mascaraFone, primeiroNome } from "./util";
import { SITE_URL, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, DOACAO, MARCA, O_PACIENTE, O_PACIENTE_COMPLETO } from "./campanha";

export { moraNoDestino };

export const NOME_CAMPANHA = MARCA;

export const ROTULO_CIDADE: Record<Cidade, string> = {
  saida: CIDADE_DE_SAIDA,
  destino: CIDADE_DO_LOCAL,
  outra: "Outra cidade",
};

export const ROTULO_FONTE: Record<string, string> = { site: "Site", planilha: "Planilha", gestao: "Gestão" };

/** Normaliza texto para comparar (sem acento, minúsculo). */
export const chaveTexto = (v: string) =>
  (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Cidade de saída: usa o campo novo `cidade` e, se faltar, o texto livre `origem`. */
export function saiDe(p: Pessoa): string {
  if (p.cidade === "saida" || p.cidade === "destino") return ROTULO_CIDADE[p.cidade];
  const o = (p.origem ?? "").trim();
  if (o) return o;
  return p.cidade === "outra" ? ROTULO_CIDADE.outra : "";
}


// ---------- Resumo / logística de um dia (equivale ao h() do bundle original) ----------

export interface Carro {
  motorista: Pessoa;
  horario: string;
  /** Hora certa de saída ("14h30"), ou "" se ainda não definida. */
  hora: string;
  passageiros: Pessoa[];
  livres: number;
  /** Lugares desse carro nesse dia. */
  lugares: number;
  /** Fechado pela gestão (12.43): o site mostra a carona a quem estava na lista. */
  fechado: boolean;
  /** Mudou depois de fechar (entrou/saiu gente ou trocou o horário): avisar e fechar de novo. */
  mudou: boolean;
}

export interface ResumoDia {
  diaId: string;
  marcados: Pessoa[];
  motoristas: Pessoa[]; // motoristas escalados que não doam neste dia
  motoristasConfirmados: number;
  confirmados: number;
  doaram: number;
  faltam: number;
  carros: Carro[];
  vaiCom: Record<string, Pessoa>;
  semCarona: Pessoa[];
  aDefinir: Pessoa[];
  porConta: Pessoa[];
  reservas: Pessoa[];
  vagasOferecidas: number;
  vagasLivres: number;
  /** Limite de caronas do dia (12.43). */
  carona: CaronaDoDia;
}

/** Texto de saída padrão do carro quando ninguém definiu: as caronas saem da cidade de saída às 14h30 (sugerido). */
export function saidaPadrao(m: Pessoa, diaId?: string) {
  if (moraNoDestino(m)) return "";
  const h = horaDoMotorista(m, diaId);
  return h ? `às ${h}` : `às ${SAIDA_PADRAO}`;
}

/** Hora que o motorista sai da cidade de saída nesse dia: a do dia, senão a padrão dele. */
export function horaDoMotorista(m: Pessoa, diaId?: string) {
  return ((diaId && m.horarios?.[diaId]) || m.horaSaida || "").trim();
}

/** Ponto de encontro: o configurado ou o padrão (praça em frente à Prefeitura). */
export const pontoDeEncontro = (db: Db) => (db.config.pontoEncontro ?? "").trim() || PONTO_PADRAO;

export function resumoDoDia(db: Db, diaId: string): ResumoDia {
  const dia = db.config.dias.find((d) => d.id === diaId);
  const marcados = doadoresDoDia(db, diaId);
  const motoristas = db.pessoas.filter((p) => p.diaMarcado !== diaId && dirigeNoDia(p, diaId));
  const log = db.logistica[diaId] ?? { caronas: {}, carros: {} };
  const porId = new Map(marcados.map((p) => [p.id, p]));
  const vaiCom: Record<string, Pessoa> = {};
  const carros: Carro[] = [...marcados.filter((p) => dirigeNoDia(p, diaId)), ...motoristas].map((m) => {
    const passageiros = Object.entries(log.caronas)
      .filter(([, mid]) => mid === m.id)
      .map(([pid]) => porId.get(pid))
      .filter((p): p is Pessoa => !!p);
    for (const p of passageiros) vaiCom[p.id] = m;
    const c = log.carros[m.id];
    // Ajuste antigo feito no cartão do carro (texto livre) ainda vale; o novo fica no próprio motorista.
    const antigo = (c?.horario ?? "").trim();
    const hora = antigo ? normalizarHora(antigo.replace(/^às\s*/i, "")) : horaDoMotorista(m, diaId);
    const horario = antigo && !hora ? antigo : hora ? `às ${hora}` : saidaPadrao(m, diaId);
    const lugares = vagasNoDia(m, diaId);
    const horaCerta = /entre/i.test(antigo) ? "" : hora;
    const f = c?.fechado;
    const ids = passageiros.map((p) => p.id);
    return {
      motorista: m,
      horario,
      hora: horaCerta,
      passageiros,
      livres: Math.max(0, lugares - passageiros.length),
      lugares,
      fechado: !!f,
      mudou: !!f && (f.hora !== horaCerta || f.passageiros.length !== ids.length || ids.some((x) => !f.passageiros.includes(x))),
    };
  });
  const solto = (p: Pessoa) => !vaiCom[p.id] && !(p.daCarona && !p.precisaCarona && !p.vaiPorConta);
  const pedeCarona = (p: Pessoa) => p.precisaCarona && !moraNoDestino(p);
  return {
    diaId,
    marcados,
    motoristas,
    motoristasConfirmados: motoristas.filter((p) => p.diasConfirmados.includes(diaId)).length,
    confirmados: marcados.filter((p) => p.confirmado).length,
    doaram: marcados.filter((p) => p.doou).length,
    faltam: dia && dia.meta > 0 ? Math.max(0, dia.meta - marcados.length) : 0,
    carros,
    vaiCom,
    semCarona: marcados.filter((p) => solto(p) && pedeCarona(p)),
    aDefinir: marcados.filter((p) => solto(p) && !pedeCarona(p) && p.aDefinir),
    porConta: marcados.filter((p) => solto(p) && !pedeCarona(p) && !p.aDefinir),
    reservas: db.pessoas.filter((p) => !p.diaMarcado && !p.soMotorista && !p.cancelado && p.dias.includes(diaId)),
    vagasOferecidas: carros.reduce((s, c) => s + c.lugares, 0),
    vagasLivres: carros.reduce((s, c) => s + c.livres, 0),
    carona: caronaDoDia(db, diaId),
  };
}

// ---------- Rótulos ----------

export const rotuloVagas = (p: Pessoa) => `${p.vagas} ${p.vagas === 1 ? "vaga" : "vagas"}`;

export function textoTransporte(p: Pessoa) {
  if (p.cancelado && !p.diaMarcado) return "Cancelou";
  if (p.soMotorista) return `Só dirige · ${rotuloVagas(p)}`;
  if (p.precisaCarona) return "Precisa de carona";
  if (p.vaiPorConta) return "Vai por conta";
  if (p.daCarona) return `Dá carona · ${rotuloVagas(p)}${p.horaSaida ? ` · ${p.horaSaida}` : ""}`;
  if (p.aDefinir) return "Não informou";
  return "Não precisa";
}

export function classeTransporte(p: Pessoa) {
  if (p.precisaCarona) return "pede";
  if (p.daCarona && !p.vaiPorConta) return "oferece";
  if (p.aDefinir) return "indef";
  return "";
}

export type Transporte = "motorista" | "pede" | "oferece" | "indef" | "conta";
export function transporteDe(p: Pessoa): Transporte {
  if (p.soMotorista) return "motorista";
  if (p.precisaCarona) return "pede";
  if (p.daCarona && !p.vaiPorConta) return "oferece";
  if (p.aDefinir) return "indef";
  return "conta";
}

/** Classe de cor do dia conforme a meta. */
export function classeNivel(marcados: number, meta: number) {
  if (meta <= 0) return "";
  if (marcados >= meta) return " n-cheio";
  if (marcados >= 0.8 * meta) return " n-quase";
  if (marcados >= 0.5 * meta) return " n-meio";
  return " n-pouco";
}

export const nomeDoDia = (d: Dia) => `${diaDaSemana(d.data)}, ${ddmm(d.data)}`;

/** Horário de saída do carro (as caronas saem da cidade de saída às 14h30, salvo ajuste). */
export function textoSaida(c: { horario: string }) {
  return c.horario.trim();
}

/** Horário certo do carro ("14h30"), ou "" se ainda está só no horário sugerido. */
export function horaDoCarro(c: { hora: string }) {
  return c.hora;
}

// ---------- Mensagens editáveis do carro (Avisar motorista / Avisar passageiros) ----------

export const MODELO_MOTORISTA = [
  `Oi, [NOME]! Aqui é [ASSINA], da campanha ${MARCA}.`,
  "",
  "Obrigado por dar carona na [DIA]!",
  `Saída de ${CIDADE_DE_SAIDA} [HORARIO], em [PONTO].`,
  "Destino: [DESTINO]",
  "",
  "Quem vai com você:",
  "[PASSAGEIROS]",
  "",
  "Pode chamar o pessoal para combinar os detalhes. Lembrando: é ida e volta.",
  "Os contatos também ficam em [SITE]/minha (entre com o seu WhatsApp): dali você chama cada um com um toque.",
  "Qualquer imprevisto, me avisa por aqui.",
].join("\n");

export const MODELO_PASSAGEIRO = [
  `Oi, [NOME]! Aqui é [ASSINA], da campanha ${MARCA}.`,
  "",
  "Sua carona para a doação na [DIA] está certa:",
  "Motorista: [MOTORISTA] · [CONTATO]",
  `Saída de ${CIDADE_DE_SAIDA} [HORARIO].`,
  "[BUSCA]",
  "Destino: [DESTINO]",
  "",
  "[MOTORISTA] traz você de volta depois da doação.",
  "[RECADO]",
  "Qualquer imprevisto, me avisa por aqui.",
].join("\n");

/** Lembrete ao doador (12.44: editável em Configurações → Mensagens). */
export const MODELO_LEMBRETE = [
  `Oi, [NOME]! Aqui é [ASSINA], da campanha ${MARCA}.`,
  "",
  `Passando para lembrar da sua doação de ${DOACAO} na [DIA].`,
  "Local: [DESTINO]",
  "[CARONA]",
  "Antes de ir, vale ler as orientações: [SITE]",
  "",
  "Qualquer imprevisto, me avisa por aqui.",
  `Muito obrigado por ajudar ${O_PACIENTE}!`,
].join("\n");

/** Campos que dá para usar nas mensagens, com a explicação que aparece na janela. */
export const CAMPOS_MENSAGEM: Record<"motorista" | "passageiro" | "lembrete", { campo: string; explica: string }[]> = {
  lembrete: [
    { campo: "[NOME]", explica: "primeiro nome" },
    { campo: "[DIA]", explica: "ex.: quarta, 16/12" },
    { campo: "[DESTINO]", explica: "local da doação" },
    { campo: "[CARONA]", explica: "com quem vai, ou que a carona está sendo organizada" },
    { campo: "[SITE]", explica: "endereço do site" },
    { campo: "[ASSINA]", explica: "quem assina" },
  ],
  motorista: [
    { campo: "[NOME]", explica: "primeiro nome do motorista" },
    { campo: "[PASSAGEIROS]", explica: "lista com nome, telefone e onde buscar cada um" },
    { campo: "[DIA]", explica: "ex.: quarta, 16/12" },
    { campo: "[HORARIO]", explica: "ex.: às 14h30" },
    { campo: "[PONTO]", explica: "ponto de encontro" },
    { campo: "[DESTINO]", explica: "local da doação" },
    { campo: "[SITE]", explica: "endereço do site (em /minha o motorista vê e chama os passageiros)" },
    { campo: "[ASSINA]", explica: "quem assina" },
  ],
  passageiro: [
    { campo: "[NOME]", explica: "primeiro nome de cada passageiro" },
    { campo: "[MOTORISTA]", explica: "nome do motorista" },
    { campo: "[CONTATO]", explica: "WhatsApp do motorista" },
    { campo: "[DIA]", explica: "ex.: quarta, 16/12" },
    { campo: "[HORARIO]", explica: "ex.: às 14h30" },
    { campo: "[PONTO]", explica: "ponto de encontro" },
    { campo: "[BUSCA]", explica: "onde o motorista busca a pessoa (ou o ponto de encontro, se ela não disse)" },
    { campo: "[DESTINO]", explica: "local da doação" },
    { campo: "[SITE]", explica: "endereço do site (em /minha o passageiro vê e chama o motorista)" },
    { campo: "[RECADO]", explica: "recado para quem vai de carona (Configurações → Caronas)" },
    { campo: "[ASSINA]", explica: "quem assina" },
  ],
};

/** Linha do passageiro na lista do motorista: nome, telefone e onde buscar. */
const linhaPassageiro = (p: Pessoa, i: number) =>
  `${i + 1}. ${p.nome}${p.whatsapp ? ` · ${mascaraFone(p.whatsapp)}` : ""}${p.pontoBusca ? ` · buscar em: ${p.pontoBusca}` : ""}`;

/** Valores dos campos para um carro (e um passageiro, se for a mensagem dele). */
export function camposDoCarro(db: Db, c: Carro, dia: Dia, usuario: string, passageiro?: Pessoa): Record<string, string> {
  const m = c.motorista;
  const lugar = [db.config.local.trim(), db.config.endereco.trim()].filter(Boolean).join(" · ");
  return {
    "[NOME]": primeiroNome(passageiro ? passageiro.nome : m.nome),
    "[MOTORISTA]": m.nome,
    "[CONTATO]": m.whatsapp ? mascaraFone(m.whatsapp) : "(sem telefone)",
    "[PASSAGEIROS]":
      c.passageiros.length === 0
        ? "(ainda ninguém: te aviso assim que fechar)"
        : c.passageiros.map(linhaPassageiro).join("\n"),
    "[BUSCA]": passageiro?.pontoBusca
      ? `${primeiroNome(m.nome)} te busca em: ${passageiro.pontoBusca}.`
      : `Ponto de encontro: ${pontoDeEncontro(db)}. Se preferir ser buscado em outro lugar, me diz onde.`,
    "[DIA]": nomeDoDia(dia),
    "[HORARIO]": c.hora ? `às ${c.hora}` : `às ${SAIDA_PADRAO}`,
    "[PONTO]": pontoDeEncontro(db),
    "[DESTINO]": lugar || "hemocentro",
    "[SITE]": urlDoSite().replace(/^https?:\/\//, ""),
    "[ASSINA]": quemAssina(db, usuario),
    "[RECADO]": (db.config.recadoCarona ?? "").trim(),
  };
}

/** Troca os campos [ASSIM] pelos valores. Campos desconhecidos ficam como estão. */
export function preencherMensagem(modelo: string, valores: Record<string, string>) {
  // Linha que só tinha um campo vazio some (ex.: [RECADO] sem recado).
  const linhas = modelo.split("\n").filter((l) => !(/^\s*\[[A-ZÇÃÁÉÍÓÚ]+\]\s*$/.test(l) && valores[l.trim()] === ""));
  return linhas
    .join("\n")
    .replace(/\[[A-ZÇÃÁÉÍÓÚ]+\]/g, (k) => valores[k] ?? k)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------- Aviso do dia da doação (checklist do hemocentro) ----------

/** Itens do checklist, um por linha. Vem das orientações do hemocentro; a gestão edita em Configurações. */
export const CHECKLIST_PADRAO = [
  "Documento oficial com foto",
  "Menor de 18 anos: levar a autorização do responsável",
  "Idade e peso dentro do exigido (em geral de 16 a 69 anos e 50 kg ou mais)",
  "Dormiu bem na noite anterior",
  "Não vá em jejum: coma normalmente, sem comida gordurosa nas horas antes",
  "Beba bastante água",
  "Sem bebida alcoólica nas últimas 12 horas",
  "Sem gripe, resfriado ou febre",
  "Sem tatuagem ou piercing recente (a triagem informa o prazo)",
  `Na recepção, avise que a doação é para ${O_PACIENTE_COMPLETO}`,
].join("\n");

export const MODELO_DOADOR = [
  `Oi, [NOME]! Aqui é [ASSINA], da campanha ${MARCA}.`,
  "",
  `Passando para lembrar da sua doação de ${DOACAO} na [DIA].`,
  "Local: [LOCAL]",
  "",
  "[CARONA]",
  "",
  "Confira antes de sair:",
  "[CHECKLIST]",
  "",
  "Quem decide se pode doar é a triagem do hemocentro. Se tiver qualquer dúvida, avise na recepção.",
  "Qualquer imprevisto, me avisa por aqui.",
  `Muito obrigado por ajudar ${O_PACIENTE}!`,
].join("\n");

export const CAMPOS_DOADOR: { campo: string; explica: string }[] = [
  { campo: "[NOME]", explica: "primeiro nome de cada doador" },
  { campo: "[DIA]", explica: "ex.: quarta, 16/12" },
  { campo: "[LOCAL]", explica: "nome do hemocentro e endereço" },
  { campo: "[CARONA]", explica: "o que está combinado da carona de cada um (some se vai por conta)" },
  { campo: "[CHECKLIST]", explica: "documentos e condições, um item por linha, com “-” na frente (edite em Configurações)" },
  { campo: "[SITE]", explica: "endereço do site (em /minha a pessoa muda o dia ou vê a carona)" },
  { campo: "[ASSINA]", explica: "quem assina" },
];

/**
 * Checklist pronto para a mensagem: um "- item" por linha. Sem emoji de propósito: no WhatsApp pelo computador (wa.me)
 * o ✅ chegou como "�". O "- " vira lista no WhatsApp e é só texto comum.
 */
export function checklistEmLinhas(db: Db) {
  const bruto = (db.config.checklistDoacao ?? "").trim() || CHECKLIST_PADRAO;
  return bruto
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*✅✔☑]\s*)+/, "").trim())
    .filter(Boolean)
    .map((l) => `- ${l}`)
    .join("\n");
}

/** Quem recebe o aviso do dia: doadores marcados nesse dia, com WhatsApp, que ainda não doaram nem cancelaram. */
export function doadoresParaAvisar(r: ResumoDia) {
  return r.marcados.filter((p) => !p.soMotorista && !p.doou && !p.cancelado && !!p.whatsapp);
}

/** Valores dos campos do aviso para um doador do dia. */
export function camposDoDoador(db: Db, p: Pessoa, dia: Dia, usuario: string, r: ResumoDia): Record<string, string> {
  const lugar = [db.config.local.trim(), db.config.endereco.trim()].filter(Boolean).join(" · ");
  const { linhaCarona, sobreBusca } = linhasDeCarona(db, p, r, false);
  return {
    "[NOME]": primeiroNome(p.nome),
    "[DIA]": nomeDoDia(dia),
    "[LOCAL]": lugar || "hemocentro",
    "[CARONA]": [linhaCarona, sobreBusca].filter(Boolean).join("\n"),
    "[CHECKLIST]": checklistEmLinhas(db),
    "[SITE]": urlDoSite().replace(/^https?:\/\//, ""),
    "[ASSINA]": quemAssina(db, usuario),
  };
}

// ---------- Confirmar cadastros novos (primeira mensagem, logo depois do cadastro) ----------

export const MODELO_CADASTRO = [
  `Oi, [NOME]! Aqui é [ASSINA], da campanha ${MARCA}.`,
  "",
  `Recebi o seu cadastro: sua doação de ${DOACAO} está marcada para [DIA]. Seu lugar está garantido.`,
  "Local: [LOCAL]",
  "",
  "[CARONA]",
  "",
  "Na véspera eu te mando um lembrete com o que levar. Para ver ou mudar o seu dia: [SITE]/minha",
  "Se não puder ir, me avisa por aqui para eu passar a vaga para outra pessoa.",
  `Muito obrigado por ajudar ${O_PACIENTE}!`,
].join("\n");

export const CAMPOS_CADASTRO: { campo: string; explica: string }[] = [
  { campo: "[NOME]", explica: "primeiro nome de cada pessoa" },
  { campo: "[DIA]", explica: "ex.: segunda, 21/12" },
  { campo: "[LOCAL]", explica: "nome do hemocentro e endereço" },
  { campo: "[CARONA]", explica: "o que está combinado da carona de cada um (some se vai por conta)" },
  { campo: "[SITE]", explica: "endereço do site (em /minha a pessoa muda o dia ou vê a carona)" },
  { campo: "[ASSINA]", explica: "quem assina" },
];

export type TipoCadastro = "doador" | "reserva" | "motorista";
export const tipoCadastro = (p: Pessoa): TipoCadastro => (p.soMotorista ? "motorista" : p.diaMarcado ? "doador" : "reserva");

/** Dias que o motorista ainda pode levar gente (a partir de hoje). */
export function diasDoMotorista(db: Db, p: Pessoa, hoje: string) {
  const ids = new Set([...p.diasDirige, ...podeDirigir(p)]);
  return db.config.dias.filter((d) => ids.has(d.id) && d.data >= hoje);
}

/** Quem ainda não recebeu a confirmação do cadastro: tem WhatsApp, não cancelou nem doou e o dia (ou os dias de carona) não passou. Mais antigos primeiro. */
export function cadastrosParaConfirmar(db: Db, hoje: string): Pessoa[] {
  return db.pessoas
    .filter((p) => {
      if (!p.whatsapp || p.cancelado || p.doou || p.avisoCadastro) return false;
      if (p.soMotorista) return diasDoMotorista(db, p, hoje).length > 0 || !!p.disponibilidade;
      const dia = p.diaMarcado ? db.config.dias.find((d) => d.id === p.diaMarcado) : null;
      return dia ? dia.data >= hoje : true;
    })
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}

/** Valores dos campos da confirmação de cadastro (doador com dia marcado). */
export function camposDoCadastro(db: Db, p: Pessoa, usuario: string): Record<string, string> {
  const dia = db.config.dias.find((d) => d.id === p.diaMarcado);
  const lugar = [db.config.local.trim(), db.config.endereco.trim()].filter(Boolean).join(" · ");
  const { linhaCarona, sobreBusca } = dia ? linhasDeCarona(db, p, resumoDoDia(db, dia.id), false) : { linhaCarona: "", sobreBusca: "" };
  return {
    "[NOME]": primeiroNome(p.nome),
    "[DIA]": dia ? nomeDoDia(dia) : "",
    "[LOCAL]": lugar || "hemocentro",
    "[CARONA]": [linhaCarona, sobreBusca].filter(Boolean).join("\n"),
    "[SITE]": urlDoSite().replace(/^https?:\/\//, ""),
    "[ASSINA]": quemAssina(db, usuario),
  };
}

/** Confirmação do cadastro: doador com dia (texto editável em `modelo`), na lista de reserva ou motorista. */
export function mensagemCadastro(db: Db, p: Pessoa, usuario: string, modelo: string, hoje: string): string {
  const tipo = tipoCadastro(p);
  const abre = `Oi, ${primeiroNome(p.nome)}! Aqui é ${quemAssina(db, usuario)}, da campanha ${NOME_CAMPANHA}.`;
  const site = urlDoSite().replace(/^https?:\/\//, "");
  if (tipo === "doador") return preencherMensagem(modelo, camposDoCadastro(db, p, usuario));
  if (tipo === "reserva")
    return [
      abre,
      "",
      `Recebi o seu cadastro para doar ${DOACAO}. O dia que você escolheu já estava completo, então você ficou na lista de reserva: eu te chamo assim que abrir vaga.`,
      `Se preferir, dá para escolher outro dia em ${site}/minha`,
      `Muito obrigado por ajudar ${O_PACIENTE}!`,
    ].join("\n");
  const dias = diasDoMotorista(db, p, hoje);
  return [
    abre,
    "",
    dias.length
      ? `Recebi o seu cadastro para dar carona: ${dias.map(nomeDoDia).join("; ")}. Saída de ${CIDADE_DE_SAIDA} por volta das ${SAIDA_PADRAO}.`
      : "Recebi o seu cadastro para dar carona. Eu combino os dias com você por aqui.",
    "Quando o carro fechar, quem vai com você aparece em " + `${site}/minha` + " e eu também te aviso.",
    `Muito obrigado por levar o pessoal e ajudar ${O_PACIENTE}!`,
  ].join("\n");
}

/** Mensagem pronta para o motorista: dia, horário, ponto de encontro e a lista de passageiros com telefone. */
export function mensagemMotorista(db: Db, c: Carro, dia: Dia, usuario: string): string | null {
  const m = c.motorista;
  if (!m.whatsapp) return null;
  const hora = horaDoCarro(c);
  const lugar = [db.config.local.trim(), db.config.endereco.trim()].filter(Boolean).join(" · ");
  const lista =
    c.passageiros.length === 0
      ? ["Ainda estou fechando quem vai com você, te aviso assim que souber."]
      : [
          `Quem vai com você (${c.passageiros.length}):`,
          ...c.passageiros.map(linhaPassageiro),
          "",
          "Pode chamar o pessoal para combinar os detalhes.",
        ];
  return [
    `Oi, ${primeiroNome(m.nome)}! Aqui é ${quemAssina(db, usuario)}, da campanha ${NOME_CAMPANHA}.`,
    "",
    `Obrigado por dar carona na ${nomeDoDia(dia)}!`,
    `Saída de ${CIDADE_DE_SAIDA} ${hora ? `às ${hora}` : `às ${SAIDA_PADRAO}`}, em ${pontoDeEncontro(db)}.`,
    lugar ? `Destino: ${lugar}` : "",
    "",
    ...lista,
    "",
    "Qualquer imprevisto, me avisa por aqui.",
  ]
    .filter((l, i, a) => l !== "" || (a[i - 1] ?? "") !== "")
    .join("\n")
    .trim();
}

export function urlDoSite() {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return SITE_URL;
}

// ---------- Mensagem de WhatsApp (pedir confirmação / lembrete) ----------

/** Nome que assina as mensagens: o configurado ou o primeiro nome do usuário do login. */
export const quemAssina = (db: Db, usuario: string) => (db.config.assinatura ?? "").trim() || primeiroNome(usuario);

/**
 * O que a pessoa precisa saber da carona no dia: com quem vai (ou quem leva), saída e onde ser buscada.
 * Usado no lembrete individual e no aviso do dia da doação.
 */
export function linhasDeCarona(db: Db, p: Pessoa, r: ResumoDia, soDirige: boolean) {
  const ponto = pontoDeEncontro(db);
  const ondeSai = (saida: string) =>
    [`Saída de ${CIDADE_DE_SAIDA} ${saida || `às ${SAIDA_PADRAO}`}`, ponto && `em ${ponto}`].filter(Boolean).join(", ") + ".";
  const fone = (x: Pessoa) => (x.whatsapp ? `, WhatsApp ${mascaraFone(x.whatsapp)}` : "");
  const buscar = (x: Pessoa) => (x.pontoBusca ? ` (buscar em: ${x.pontoBusca})` : "");
  const site = urlDoSite();
  const pedeCarona = !soDirige && p.precisaCarona && !moraNoDestino(p);
  /** Quem vai de carona: o que já está combinado sobre onde buscar, ou o pedido para dizer onde. */
  const sobreBusca = !pedeCarona
    ? ""
    : p.pontoBusca
      ? `Anotado: o motorista te busca em: ${p.pontoBusca}. Se mudou, me avisa.`
      : `Me diz onde o motorista pode te buscar em ${CIDADE_DE_SAIDA}? Pode responder assim: "me buscar em frente à rodoviária"${site ? ` (ou informe em ${site}/minha)` : ""}. Sem isso, o encontro é em ${ponto}.`;
  const linhaCarona = (() => {
    const carro = r.carros.find((c) => c.motorista.id === p.id);
    if (carro) {
      if (carro.passageiros.length === 0)
        return p.diaMarcado === r.diaId ? "" : "Ainda estou fechando quem vai com você, te aviso assim que souber.";
      return `Você leva de carona: ${carro.passageiros.map((x) => x.nome + fone(x) + buscar(x)).join("; ")}. ${ondeSai(textoSaida(carro))}`;
    }
    const m = r.vaiCom[p.id];
    if (m) {
      const c = r.carros.find((x) => x.motorista.id === m.id);
      const saida = c ? textoSaida(c) : "";
      // Quem disse onde quer ser buscado não precisa ir até o ponto de encontro.
      return `Sua carona é com ${m.nome}${fone(m)}. ${p.pontoBusca ? `Saída de ${CIDADE_DE_SAIDA} ${saida || `às ${SAIDA_PADRAO}`}.` : ondeSai(saida)}`;
    }
    return p.precisaCarona && !moraNoDestino(p)
      ? "Sua carona ainda está sendo organizada, eu te aviso assim que fechar."
      : "";
  })();
  return { linhaCarona, sobreBusca };
}

export interface MensagemWhats {
  tipo: "confirmar" | "lembrar";
  texto: string;
  /** Pedido de confirmação (só para quem doa e ainda não confirmou): pergunta se vem e, se vai de carona, onde buscar. */
  confirmacao?: string;
  /** Para quem o dia já chegou e ainda não está como "doou": pergunta se doou e pede para marcar no site. */
  perguntaDoou?: string;
}

export function mensagemWhats(
  db: Db,
  p: Pessoa,
  usuario: string,
  resumo?: ResumoDia,
  diaId?: string | null,
): MensagemWhats | null {
  const dia = db.config.dias.find((d) => d.id === (diaId ?? p.diaMarcado));
  if (!dia || !p.whatsapp) return null;
  const soDirige = dia.id !== p.diaMarcado;
  if (soDirige ? !p.diasDirige.includes(dia.id) : p.doou) return null;
  const r = resumo ?? resumoDoDia(db, dia.id);
  const { local, endereco } = db.config;
  const tipo = "lembrar" as const; // não há controle de confirmação: a mensagem é sempre um lembrete
  const lugar = [local.trim(), endereco.trim()].filter(Boolean).join(" · ");

  const ponto = pontoDeEncontro(db);
  const site = urlDoSite();
  const { linhaCarona, sobreBusca } = linhasDeCarona(db, p, r, soDirige);

  const textoMotorista = [
    `Oi, ${primeiroNome(p.nome)}! Aqui é ${quemAssina(db, usuario)}, da campanha ${NOME_CAMPANHA}.`,
    "",
    `Passando para lembrar que você leva o pessoal de carro na ${nomeDoDia(dia)}, para a doação de ${DOACAO}.`,
    lugar ? `Local: ${lugar}` : "",
    linhaCarona,
    sobreBusca,
    "\n",
    "Qualquer imprevisto, me avisa por aqui.",
    `Muito obrigado por ajudar ${O_PACIENTE}!`,
  ]
    .filter((l, i) => l !== "" || i === 1)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  // Lembrete do doador: texto de Configurações → Mensagens (12.44) ou o padrão. "Pedir confirmação" e "Perguntar se doou" ficam como estavam.
  const texto = soDirige
    ? textoMotorista
    : preencherMensagem(db.config.modeloLembrete?.trim() || MODELO_LEMBRETE, {
        "[NOME]": primeiroNome(p.nome),
        "[ASSINA]": quemAssina(db, usuario),
        "[DIA]": nomeDoDia(dia),
        "[DESTINO]": lugar || "hemocentro",
        "[CARONA]": [linhaCarona, sobreBusca].filter(Boolean).join("\n"),
        "[SITE]": site,
      });
  const hoje = hojeSP();
  // Depois do dia: pergunta se a pessoa doou e pede o "Já doei" no site (é o que alimenta o agradecimento).
  const perguntaDoou =
    soDirige || dia.data > hoje
      ? undefined
      : [
          `Oi, ${primeiroNome(p.nome)}! Aqui é ${quemAssina(db, usuario)}, da campanha ${NOME_CAMPANHA}.`,
          "",
          `Você conseguiu doar na ${nomeDoDia(dia)}? Se sim, marca pra gente no site: ${site}/minha (entre com o seu WhatsApp e toque em "Já doei").`,
          "Leva 10 segundos e ajuda a gente a contar quem já doou e a agradecer todo mundo.",
          "",
          "Se não deu para ir, no mesmo lugar dá para escolher outro dia.",
          `Muito obrigado por ajudar ${O_PACIENTE}!`,
        ].join("\n");
  // Pedido de confirmação: só para quem doa nesse dia, ainda não confirmou e o dia não passou.
  const confirmacao =
    soDirige || p.confirmado || dia.data < hoje
      ? undefined
      : [
          `Oi, ${primeiroNome(p.nome)}! Aqui é ${quemAssina(db, usuario)}, da campanha ${NOME_CAMPANHA}.`,
          "",
          `Sua doação de ${DOACAO} está marcada para ${nomeDoDia(dia)}. Você confirma? Responde SIM por aqui.`,
          lugar ? `Local: ${lugar}` : "",
          linhaCarona,
          sobreBusca,
          "",
          "Se não puder ir, me avisa para eu passar a vaga para outra pessoa.",
          `Muito obrigado por ajudar ${O_PACIENTE}!`,
        ]
          .filter((l, i) => l !== "" || i === 1 || i === 6)
          .join("\n")
          .replace(/\n{3,}/g, "\n\n");
  return { tipo, texto, ...(confirmacao ? { confirmacao } : {}), ...(perguntaDoou ? { perguntaDoou } : {}) };
}

// ---------- "Copiar lista do dia" (texto para o grupo, sem telefones) ----------

export function listaDoDia(db: Db, dia: Dia): string {
  const r = resumoDoDia(db, dia.id);
  const local = db.config.local.trim();
  const nome = nomeDoDia(dia);
  const cabecalho = [
    `*${NOME_CAMPANHA}*`,
    `*${nome.charAt(0).toUpperCase() + nome.slice(1)}*${local ? ` · ${local}` : ""}`,
    `Caronas: saída de ${CIDADE_DE_SAIDA} às ${SAIDA_PADRAO}, em ${pontoDeEncontro(db)}`,
    `${r.marcados.length}${dia.meta > 0 ? ` de ${dia.meta}` : ""} ${r.marcados.length === 1 ? "doador" : "doadores"}${r.faltam > 0 ? ` · faltam ${r.faltam}` : ""}`,
  ].filter(Boolean);

  const doadores =
    r.marcados.length === 0
      ? ["Ninguém marcado ainda."]
      : r.marcados.map((p, i) => {
          const o = saiDe(p);
          const transp = r.vaiCom[p.id]
            ? `vai com ${r.vaiCom[p.id].nome}`
            : r.carros.some((c) => c.motorista.id === p.id)
              ? "dá carona"
              : p.precisaCarona && !moraNoDestino(p)
                ? "precisa de carona"
                : p.aDefinir
                  ? "transporte a definir"
                  : "vai por conta";
          return `${i + 1}. ${p.nome}${o ? ` · ${o}` : ""} · ${transp}`;
        });

  const blocos = [cabecalho.join("\n"), ["*Doadores*", ...doadores].join("\n")];

  if (r.carros.length > 0) {
    const linhas = r.carros.map((c) => {
      const saida = textoSaida(c) || "horário a combinar";
      const o = saiDe(c.motorista);
      const quem = `• ${c.motorista.nome}${c.motorista.diaMarcado === dia.id ? "" : " (só dirige)"}${o ? `, sai de ${o}` : ""} (${saida})`;
      const leva = c.passageiros.length > 0 ? `leva ${c.passageiros.map((p) => p.nome).join(", ")}` : "ninguém ainda";
      const vagas = c.livres > 0 ? ` · ${c.livres} ${c.livres === 1 ? "vaga livre" : "vagas livres"}` : " · carro cheio";
      return `${quem}\n   ${leva}${vagas}`;
    });
    blocos.push(["*Caronas*", ...linhas].join("\n"));
  }
  if (r.semCarona.length > 0) {
    blocos.push(
      `*Ainda sem carona:* ${r.semCarona.map((p) => `${p.nome}${saiDe(p) ? ` (${saiDe(p)})` : ""}`).join(", ")}`,
    );
  }
  return blocos.join("\n\n");
}

/** Lista curta de quem ainda precisa de carona no dia (para pedir motorista no grupo). */
export function listaSemCarona(db: Db, dia: Dia): string {
  const r = resumoDoDia(db, dia.id);
  const nome = nomeDoDia(dia);
  const cab = `*${NOME_CAMPANHA}*\n*Precisam de carona: ${nome}*\nSaída de ${CIDADE_DE_SAIDA} às ${SAIDA_PADRAO}, em ${pontoDeEncontro(db)}. Quem leva também traz de volta.`;
  if (r.semCarona.length === 0) return `${cab}\n\nTodo mundo já tem carona. 🙌`;
  const linhas = r.semCarona.map((p, i) => `${i + 1}. ${p.nome}${p.cidade !== "saida" && saiDe(p) ? ` (${saiDe(p)})` : ""}`);
  const pedido = r.vagasLivres >= r.semCarona.length ? "" : `\n\nAlguém pode levar? Faltam ${r.semCarona.length - r.vagasLivres} ${r.semCarona.length - r.vagasLivres === 1 ? "lugar" : "lugares"}.`;
  return `${cab}\n\n${linhas.join("\n")}${pedido}`;
}

// ---------- Tipos das ações enviadas pelo painel ----------

/** Campos que o diálogo de pessoa envia (criar/editar). */
export interface DadosPessoa {
  nome: string;
  whatsapp: string;
  dias: string[];
  diaMarcado: string | null;
  diasDirige: string[];
  confirmado: boolean;
  doou: boolean;
  soMotorista: boolean;
  precisaCarona: boolean;
  temCarro: boolean;
  daCarona: boolean;
  vaiPorConta?: boolean;
  aDefinir: boolean;
  vagas: number;
  origem: string;
  cidade?: Cidade | "";
  horario: Periodo;
  horarioObs: string;
  contato: string;
  obs: string;
  horaSaida?: string;
  horarios?: Record<string, string>;
  /** Quem precisa de carona: onde o motorista busca. */
  pontoBusca?: string;
  disponibilidade?: import("./tipos").Disponibilidade;
  diasFora?: string[];
  vagasDia?: Record<string, number>;
  veiculo?: import("./tipos").Veiculo;
}

export type Acao =
  | { tipo: "carona.atribuir"; diaId: string; pessoaId: string; motoristaId: string | null }
  | { tipo: "dia.responsavel"; diaId: string; responsavel: string }
  | { tipo: "motorista.confirmar"; id: string; diaId: string; confirmado: boolean }
  | { tipo: "motorista.escalar"; id: string; diaId: string; escalado: boolean }
  | { tipo: "pessoa.status"; id: string; confirmado?: boolean; doou?: boolean }
  | { tipo: "pessoa.marcar"; id: string; diaId: string | null }
  | { tipo: "pessoa.remover"; id: string }
  | { tipo: "pessoa.criar"; pessoa: DadosPessoa }
  | { tipo: "pessoa.editar"; id: string; pessoa: DadosPessoa; visto: string }
  | { tipo: "carro.ajustar"; diaId: string; motoristaId: string; horario: string }
  | { tipo: "carro.fechar"; diaId: string; motoristaId: string; fechado: boolean }
  | { tipo: "pessoa.ajustar"; id: string; campos: { precisaCarona?: boolean; disponibilidade?: import("./tipos").Disponibilidade } }
  | { tipo: "config.salvar"; config: import("./tipos").Config }
  | { tipo: "pessoa.link"; id: string }
  | { tipo: "aviso.doacao"; diaId: string; ids: string[]; por: string }
  | { tipo: "aviso.cadastro"; ids: string[] }
  | { tipo: "zap.config"; cadastro: boolean; lembrete: boolean }
  | { tipo: "zap.lida"; ids: string[] }
  | { tipo: "responsavel.salvar"; responsavel: { id?: string; nome: string; whatsapp: string } }
  | { tipo: "responsavel.remover"; id: string }
  | { tipo: "doador.adicionar"; nomes: string[]; data?: string }
  | { tipo: "doador.remover"; id: string }
  | { tipo: "doador.fora"; total: number };

/** Mensagem de WhatsApp com o link pessoal (entra direto, sem código). */
export function mensagemLink(nome: string, link: string, assina: string) {
  return [
    `Oi, ${primeiroNome(nome)}! Aqui é ${assina}, da campanha ${NOME_CAMPANHA}.`,
    "",
    "Esse é o seu link para ver seu dia de doação e a carona, e mudar se precisar:",
    link,
    "",
    "O link é só seu: não encaminhe.",
  ].join("\n");
}

// ---------- Avisos antes de mudar ----------

/** Quem fica sem carona se essa pessoa deixar de levar carro no dia. */
export function passageirosDe(db: Db, p: Pessoa, diaId: string | null) {
  if (!diaId) return [];
  return resumoDoDia(db, diaId).carros.find((c) => c.motorista.id === p.id)?.passageiros ?? [];
}

/**
 * Texto de confirmação ao trocar/tirar o dia de alguém (null = pode seguir sem perguntar):
 * avisa quem perde a carona e se o dia novo já bateu a meta.
 */
export function avisoTrocaDia(db: Db, p: Pessoa, novo: string | null): string | null {
  const avisos: string[] = [];
  const perdem = p.diaMarcado && p.diaMarcado !== novo ? passageirosDe(db, p, p.diaMarcado) : [];
  if (perdem.length)
    avisos.push(`${perdem.map((x) => x.nome).join(", ")} ${perdem.length === 1 ? "fica" : "ficam"} sem carona (ia${perdem.length === 1 ? "" : "m"} no carro de ${primeiroNome(p.nome)}).`);
  if (novo) {
    const dia = db.config.dias.find((d) => d.id === novo);
    const n = db.pessoas.filter((x) => x.diaMarcado === novo && !x.soMotorista).length;
    if (dia && dia.meta > 0 && n >= dia.meta) avisos.push(`O dia ${ddmm(dia.data)} já tem ${n} de ${dia.meta} doadores (meta batida).`);
  }
  if (avisos.length === 0) return null;
  return `${avisos.join("\n")}\n\nContinuar?`;
}

/** Houve mudança feita pela própria pessoa no site nas últimas 24 h? */
export function mudancaRecente(p: Pessoa, agora = Date.now()): string | null {
  const ev = [...(p.historico ?? [])].reverse().find((e) => e.site);
  if (!ev || agora - Date.parse(ev.em) > 24 * 60 * 60 * 1000) return null;
  return ev.texto;
}
