import { dataValida, diaNumero, hojeIso, soDigitos } from "./format";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, SAIDA_PADRAO } from "./campanha";
import type { Acao, CadastroEntrada, Cidade, Config, DB, InfoPublica, MinhaDoacao, MudancaMinha, Periodo, Pessoa } from "./types";

/** Erro com mensagem que pode ser mostrada para quem está usando o site. */
export class ErroDeUso extends Error {}

/** O WhatsApp informado já tem cadastro: o site manda a pessoa para "Minha doação". */
export class ErroJaCadastrado extends ErroDeUso {}

const MAX_PESSOAS = 1500;
const MAX_DIAS = 80;
/** Tamanho máximo da observação (o registro de mudanças feitas pela própria pessoa também mora nela). */
export const MAX_OBS = 2000;

const texto = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, max);

const textoLongo = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

const periodo = (v: unknown): Periodo => (v === "manha" || v === "tarde" ? v : "qualquer");

const primeiroNome = (nome: string) =>
  nome.trim().split(" ")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const novoId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/** Doadores escalados para o dia. Quem só dirige não entra: não conta para a meta nem para o máximo. */
export const marcadosNoDia = (db: DB, diaId: string) => db.pessoas.filter((p) => p.diaMarcado === diaId && !p.soMotorista);

export const temCarroComVagas = (p: Pessoa) => p.daCarona && p.vagas > 0;

/** Quem vai nesse dia só para levar gente de carro, sem doar nele (escala de motoristas). */
export const motoristasNoDia = (db: DB, diaId: string) =>
  db.pessoas.filter((p) => temCarroComVagas(p) && p.diaMarcado !== diaId && p.diasDirige.includes(diaId));

/** A pessoa leva gente nesse dia: é o dia da doação dela ou ela está na escala de motoristas. */
const dirigeNoDia = (p: Pessoa, diaId: string) => temCarroComVagas(p) && (p.diaMarcado === diaId || p.diasDirige.includes(diaId));

/** Motoristas salvos que ainda podem ser escalados nesse dia; primeiro quem disse que pode, depois por nome. */
export function motoristasDisponiveis(db: DB, diaId: string): Pessoa[] {
  return db.pessoas
    .filter((p) => temCarroComVagas(p) && !dirigeNoDia(p, diaId))
    .sort((a, b) => Number(b.dias.includes(diaId)) - Number(a.dias.includes(diaId)) || a.nome.localeCompare(b.nome, "pt-BR"));
}

const CIDADES: Cidade[] = ["saida", "local", "outra"];
const cidadeValida = (v: unknown): Cidade => (typeof v === "string" && (CIDADES as string[]).includes(v) ? (v as Cidade) : "");
const ROTULO_CIDADE: Record<Cidade, string> = { "": "", saida: CIDADE_DE_SAIDA, local: CIDADE_DO_LOCAL, outra: "Outra cidade" };

/** WhatsApp para comparar: só dígitos, sem o 55 do país. */
export const chaveWhats = (w: string) => {
  const d = soDigitos(w);
  return d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
};

/**
 * Valida e normaliza os campos do cadastro feito pela gestão (pode salvar cadastros incompletos).
 * O cadastro pelo site tem funções próprias: `cadastrarDoador` e `cadastrarMotorista`.
 */
function limparCadastro(e: CadastroEntrada, db: DB) {
  if (!e || typeof e !== "object") throw new ErroDeUso("Cadastro inválido.");

  const nome = texto(e.nome, 80);
  if (nome.length < 2) throw new ErroDeUso("Informe o nome.");

  const whatsapp = soDigitos(typeof e.whatsapp === "string" ? e.whatsapp : "").slice(0, 13);

  const validos = new Set(db.config.dias.map((d) => d.id));
  const dias = [...new Set(Array.isArray(e.dias) ? e.dias.filter((d) => typeof d === "string" && validos.has(d)) : [])];

  // quem só dirige vai de carro e oferece as vagas, por definição
  const soMotorista = e.soMotorista === true;
  const precisaCarona = !soMotorista && e.precisaCarona === true;
  const temCarro = soMotorista || (!precisaCarona && e.temCarro === true);
  const daCarona = soMotorista || (temCarro && e.daCarona === true);
  const aDefinir = !precisaCarona && !temCarro && e.aDefinir === true;
  const vagas = daCarona ? Math.min(8, Math.max(1, Math.round(Number(e.vagas) || 0))) : 0;

  return {
    nome,
    whatsapp,
    dias,
    soMotorista,
    precisaCarona,
    aDefinir,
    origem: texto(e.origem, 120),
    horario: periodo(e.horario),
    horarioObs: texto(e.horarioObs, 60),
    temCarro,
    daCarona,
    vagas,
    obs: texto(e.obs, MAX_OBS),
    contato: texto(e.contato, 80),
    // sem o campo na entrada (ação antiga), a cidade que já estava é mantida
    ...(e.cidade === undefined ? {} : { cidade: cidadeValida(e.cidade) }),
  };
}

function limparConfig(c: Config): Config {
  if (!c || typeof c !== "object") throw new ErroDeUso("Configuração inválida.");
  const vistos = new Set<string>();
  const dias = (Array.isArray(c.dias) ? c.dias : [])
    .filter((d) => d && dataValida(String(d.data)))
    .map((d) => ({
      id: /^[a-z0-9]{4,16}$/i.test(String(d.id)) ? String(d.id) : novoId(),
      data: String(d.data),
      meta: Math.min(500, Math.max(0, Math.round(Number(d.meta) || 0))),
      responsavel: texto(d.responsavel, 80),
    }))
    .filter((d) => (vistos.has(d.data) ? false : (vistos.add(d.data), true)))
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(0, MAX_DIAS);
  const whatsappOrganizacao = soDigitos(String(c.whatsappOrganizacao ?? "")).slice(0, 15);
  if (whatsappOrganizacao && whatsappOrganizacao.length < 10) {
    throw new ErroDeUso("WhatsApp da organização incompleto: informe o DDD e o número.");
  }
  return {
    local: texto(c.local, 120),
    endereco: texto(c.endereco, 200),
    whatsappOrganizacao,
    horario: texto(c.horario, 300),
    contato: texto(c.contato, 200),
    maximo: Math.min(500, Math.max(0, Math.round(Number(c.maximo) || 0))),
    blocos: (Array.isArray(c.blocos) ? c.blocos : [])
      .map((b) => ({ titulo: texto(b?.titulo, 60), texto: textoLongo(b?.texto, 800) }))
      .filter((b) => b.titulo && b.texto)
      .slice(0, 12),
    dias,
  };
}

/** Remove tudo que deixou de fazer sentido (dia removido, pessoa removida, carro sem vaga...). */
function arrumar(db: DB) {
  const diasValidos = new Set(db.config.dias.map((d) => d.id));
  const porId = new Map(db.pessoas.map((p) => [p.id, p]));

  for (const p of db.pessoas) {
    p.dias = p.dias.filter((d) => diasValidos.has(d));
    if (p.diaMarcado && !diasValidos.has(p.diaMarcado)) {
      p.diaMarcado = null;
      p.confirmado = false;
    }
    if (p.soMotorista) p.diaMarcado = null;
    // a escala de motorista só existe para quem tem carro com vaga, e nunca repete o dia da própria doação
    p.diasDirige = temCarroComVagas(p) ? [...new Set(p.diasDirige)].filter((d) => diasValidos.has(d) && d !== p.diaMarcado) : [];
    p.diasConfirmados = [...new Set(p.diasConfirmados)].filter((d) => p.diasDirige.includes(d));
    for (const d of p.diasDirige) if (!p.dias.includes(d)) p.dias.push(d);
    if (p.diaMarcado && !p.dias.includes(p.diaMarcado)) p.dias.push(p.diaMarcado);
    if (!p.diaMarcado) {
      // sem dia não há o que confirmar
      p.confirmado = false;
      p.doou = false;
    }
    if (p.soMotorista) p.doou = false;
  }

  for (const diaId of Object.keys(db.logistica)) {
    if (!diasValidos.has(diaId)) {
      delete db.logistica[diaId];
      continue;
    }
    const log = db.logistica[diaId];
    const motoristaOk = (id: string) => {
      const m = porId.get(id);
      return Boolean(m && dirigeNoDia(m, diaId));
    };
    for (const id of Object.keys(log.carros)) if (!motoristaOk(id)) delete log.carros[id];

    const ocupadas: Record<string, number> = {};
    for (const [pessoaId, motoristaId] of Object.entries(log.caronas)) {
      const p = porId.get(pessoaId);
      const cabe = motoristaOk(motoristaId) && (ocupadas[motoristaId] ?? 0) < porId.get(motoristaId)!.vagas;
      if (!p || p.diaMarcado !== diaId || dirigeNoDia(p, diaId) || pessoaId === motoristaId || !cabe) {
        delete log.caronas[pessoaId];
        continue;
      }
      ocupadas[motoristaId] = (ocupadas[motoristaId] ?? 0) + 1;
    }
  }
}

/**
 * Dia fechado para cadastro pelo site: já bateu a meta (ou o máximo).
 * A gestão ainda pode encaixar gente nele até o máximo, para cobrir desistências.
 */
export function diaFechado(db: DB, dia: { id: string; meta: number }): boolean {
  const n = marcadosNoDia(db, dia.id).length;
  return (dia.meta > 0 && n >= dia.meta) || (db.config.maximo > 0 && n >= db.config.maximo);
}

/**
 * Doador: entre os dias escolhidos (de hoje em diante) que ainda não bateram a meta, o que tem mais doadores
 * faltando; no empate, o mais cedo.
 */
function escolherDia(db: DB, escolhidos: string[]): string | null {
  const hoje = hojeIso();
  const abertos = db.config.dias
    .filter((d) => escolhidos.includes(d.id) && d.data >= hoje && !diaFechado(db, d))
    .sort((a, b) => a.data.localeCompare(b.data));
  const faltam = (d: { id: string; meta: number }) => (d.meta > 0 ? Math.max(0, d.meta - marcadosNoDia(db, d.id).length) : 0);
  let melhor: (typeof abertos)[number] | undefined;
  for (const d of abertos) if (!melhor || faltam(d) > faltam(melhor)) melhor = d;
  return melhor?.id ?? null;
}

function exigirVaga(db: DB, diaId: string, pessoaId?: string, soMotorista = false) {
  const dia = db.config.dias.find((d) => d.id === diaId);
  if (!dia) throw new ErroDeUso("Esse dia não existe mais. Atualize a página.");
  if (soMotorista) return;
  const outros = marcadosNoDia(db, diaId).filter((p) => p.id !== pessoaId).length;
  if (db.config.maximo > 0 && outros >= db.config.maximo) {
    throw new ErroDeUso(`Esse dia já está no máximo de ${db.config.maximo} doadores.`);
  }
}

// ---------- Cadastro pelo site ----------

const SAIDA_OBS = `saída ${SAIDA_PADRAO}`;

const agora = () =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date())
    .replace(",", "");

/**
 * Anota na observação do cadastro uma mudança feita pela própria pessoa, com data e hora, para a gestão ver.
 * Se passar do limite, as anotações mais antigas saem primeiro.
 */
export function anotar(p: Pessoa, evento: string) {
  const SEP = " | ";
  let obs = `${p.obs ? p.obs + SEP : ""}[${agora()}] ${evento}`;
  while (obs.length > MAX_OBS) {
    const i = obs.indexOf(SEP);
    if (i < 0) {
      obs = obs.slice(-MAX_OBS);
      break;
    }
    obs = obs.slice(i + SEP.length);
  }
  p.obs = obs;
}

const rotuloDia = (db: DB, id: string) => {
  const d = db.config.dias.find((x) => x.id === id);
  return d ? diaNumero(d.data) : "?";
};
const rotuloDias = (db: DB, ids: string[]) => ids.map((id) => rotuloDia(db, id)).join(", ");

const limitarVagas = (v: unknown) => Math.min(8, Math.max(1, Math.round(Number(v) || 0)));

/** Quem tem esse WhatsApp; com `nome`, prefere quem tem o mesmo primeiro nome. */
export function pessoasPorWhats(db: DB, whatsapp: string): Pessoa[] {
  const chave = chaveWhats(whatsapp);
  return chave.length < 10 ? [] : db.pessoas.filter((p) => chaveWhats(p.whatsapp) === chave);
}

function nomeEWhats(e: CadastroEntrada) {
  const nome = texto(e?.nome, 80);
  if (nome.length < 2) throw new ErroDeUso("Informe o seu nome.");
  const whatsapp = soDigitos(typeof e.whatsapp === "string" ? e.whatsapp : "").slice(0, 13);
  if (whatsapp.length < 10) throw new ErroDeUso("Informe o WhatsApp com DDD.");
  return { nome, whatsapp };
}

const diasFuturos = (db: DB, ids: unknown) => {
  const hoje = hojeIso();
  const validos = new Set(db.config.dias.filter((d) => d.data >= hoje).map((d) => d.id));
  return { validos, escolhidos: [...new Set(Array.isArray(ids) ? ids.filter((d): d is string => typeof d === "string" && validos.has(d)) : [])] };
};

/**
 * Cadastro de doador vindo do site. A cidade vem primeiro (quem mora perto do local não precisa de carona);
 * só quem é da cidade de saída das caronas tem as três opções de transporte. Sem caronas na campanha, nada disso é perguntado. O sistema escolhe o dia marcado entre os que a pessoa marcou.
 */
export function cadastrarDoador(db: DB, e: CadastroEntrada): Pessoa {
  if (db.pessoas.length >= MAX_PESSOAS) throw new ErroDeUso("Limite de cadastros atingido. Fale com a organização.");
  if (!e || typeof e !== "object") throw new ErroDeUso("Cadastro inválido.");
  const cidade = CARONAS_ATIVAS ? cidadeValida(e.cidade) : "";
  if (CARONAS_ATIVAS && !cidade) throw new ErroDeUso("Conte de onde você vem.");
  const transporte = cidade === "saida" ? e.transporte : "conta";
  if (transporte !== "carona" && transporte !== "levo" && transporte !== "conta") throw new ErroDeUso("Conte como você vai.");
  const { nome, whatsapp } = nomeEWhats(e);
  if (pessoasPorWhats(db, whatsapp).length > 0) throw new ErroJaCadastrado("Você já tem cadastro com esse WhatsApp.");

  const indefinido = e.diaIndefinido === true;
  const { validos, escolhidos } = diasFuturos(db, e.dias);
  const dias = indefinido ? [] : escolhidos;
  if (validos.size > 0 && dias.length === 0 && !indefinido) throw new ErroDeUso("Escolha pelo menos um dia ou marque que ainda não sabe.");
  const diaMarcado = escolherDia(db, dias);
  // Escolheu dias, mas todos já bateram a meta (a página estava desatualizada ou alguém chegou antes).
  if (dias.length > 0 && !diaMarcado) throw new ErroDeUso("Os dias que você escolheu já bateram a meta. Escolha outro dia, por favor.");

  const levo = transporte === "levo";
  const pessoa: Pessoa = {
    id: novoId(),
    criadoEm: new Date().toISOString(),
    via: "site",
    nome,
    whatsapp,
    dias,
    diaMarcado,
    soMotorista: false,
    diasDirige: [],
    diasConfirmados: [],
    acesso: "",
    pin: "",
    cidade,
    confirmado: false,
    doou: false,
    precisaCarona: transporte === "carona",
    aDefinir: false,
    origem: ROTULO_CIDADE[cidade],
    // as caronas saem todas da mesma cidade, no horário combinado (SAIDA_PADRAO)
    horario: cidade === "saida" ? "tarde" : "qualquer",
    horarioObs: cidade === "saida" ? SAIDA_OBS : "",
    temCarro: levo,
    daCarona: levo,
    vagas: levo ? limitarVagas(e.vagas) : 0,
    contato: "",
    obs: "",
  };
  db.pessoas.push(pessoa);
  return pessoa;
}

/**
 * "Quero dar carona": nome, WhatsApp, vagas e dias. Se o número já tem cadastro, os dias e as vagas são
 * juntados a ele em vez de criar outro; quem não tem cadastro entra como motorista que não doa.
 */
export function cadastrarMotorista(db: DB, e: CadastroEntrada): { pessoa: Pessoa; junto: boolean } {
  if (!CARONAS_ATIVAS) throw new ErroDeUso("Esta campanha não organiza caronas.");
  if (!e || typeof e !== "object") throw new ErroDeUso("Cadastro inválido.");
  const { nome, whatsapp } = nomeEWhats(e);
  if (!(Number(e.vagas) >= 1)) throw new ErroDeUso("Diga quantas vagas tem no carro.");
  const vagas = limitarVagas(e.vagas);
  const { escolhidos: dias } = diasFuturos(db, e.dias);
  if (dias.length === 0) throw new ErroDeUso("Escolha pelo menos um dia em que pode levar gente.");

  const existentes = pessoasPorWhats(db, whatsapp);
  const p = existentes.find((x) => primeiroNome(x.nome) === primeiroNome(nome)) ?? existentes[0];
  if (p) {
    p.temCarro = true;
    p.daCarona = true;
    p.precisaCarona = false;
    p.aDefinir = false;
    p.vagas = vagas;
    p.diasDirige = [...new Set([...p.diasDirige, ...dias.filter((d) => d !== p.diaMarcado)])];
    p.dias = [...new Set([...p.dias, ...dias])];
    anotar(p, `pelo site (Quero dar carona): ${vagas} vaga(s), dias ${rotuloDias(db, dias)}`);
    arrumar(db);
    return { pessoa: p, junto: true };
  }

  if (db.pessoas.length >= MAX_PESSOAS) throw new ErroDeUso("Limite de cadastros atingido. Fale com a organização.");
  const pessoa: Pessoa = {
    id: novoId(),
    criadoEm: new Date().toISOString(),
    via: "site",
    nome,
    whatsapp,
    dias,
    diaMarcado: null,
    soMotorista: true,
    diasDirige: dias,
    diasConfirmados: [],
    acesso: "",
    pin: "",
    cidade: "saida",
    confirmado: false,
    doou: false,
    precisaCarona: false,
    aDefinir: false,
    origem: ROTULO_CIDADE.saida,
    horario: "tarde",
    horarioObs: SAIDA_OBS,
    temCarro: true,
    daCarona: true,
    vagas,
    contato: "",
    obs: "",
  };
  db.pessoas.push(pessoa);
  return { pessoa, junto: false };
}

function statusDaEntrada(db: DB, e: CadastroEntrada, dias: string[], soMotorista: boolean, pessoaId?: string, anterior?: Pessoa) {
  const existentes = new Set(db.config.dias.map((d) => d.id));
  const diaMarcado = !soMotorista && typeof e.diaMarcado === "string" && e.diaMarcado ? e.diaMarcado : null;
  // sem o campo na entrada (ação antiga), a escala que já existia é mantida
  const diasDirige = Array.isArray(e.diasDirige)
    ? [...new Set(e.diasDirige.filter((d) => typeof d === "string" && existentes.has(d) && d !== diaMarcado))]
    : (anterior?.diasDirige ?? []);
  // mudar de dia ou passar de motorista a doador ocupa uma vaga de doador
  if (diaMarcado && (diaMarcado !== anterior?.diaMarcado || (anterior?.soMotorista && !soMotorista))) {
    exigirVaga(db, diaMarcado, pessoaId, soMotorista);
  }
  const doou = Boolean(diaMarcado) && !soMotorista && e.doou === true;
  return {
    diaMarcado,
    dias: diaMarcado && !dias.includes(diaMarcado) ? [...dias, diaMarcado] : dias,
    diasDirige,
    // quem já tinha confirmado um dia continua confirmado nele
    diasConfirmados: (anterior?.diasConfirmados ?? []).filter((d) => diasDirige.includes(d)),
    confirmado: Boolean(diaMarcado) && (e.confirmado === true || doou),
    doou,
  };
}

/** Aplica uma ação do painel de gestão. Altera `db` no lugar. */
export function aplicarAcao(db: DB, acao: Acao): void {
  const achar = (id: string) => {
    const p = db.pessoas.find((x) => x.id === id);
    if (!p) throw new ErroDeUso("Essa pessoa não existe mais. Atualize a página.");
    return p;
  };

  switch (acao.tipo) {
    case "pessoa.criar": {
      if (db.pessoas.length >= MAX_PESSOAS) throw new ErroDeUso("Limite de cadastros atingido.");
      const limpo = limparCadastro(acao.pessoa, db);
      db.pessoas.push({
        id: novoId(),
        criadoEm: new Date().toISOString(),
        via: "gestao",
        acesso: "",
        pin: "",
        cidade: "",
        ...limpo,
        ...statusDaEntrada(db, acao.pessoa, limpo.dias, limpo.soMotorista),
      });
      break;
    }

    case "pessoa.editar": {
      const atual = achar(acao.id);
      const limpo = limparCadastro(acao.pessoa, db);
      Object.assign(atual, limpo, statusDaEntrada(db, acao.pessoa, limpo.dias, limpo.soMotorista, atual.id, atual));
      break;
    }

    case "pessoa.remover":
      db.pessoas = db.pessoas.filter((p) => p.id !== acao.id);
      break;

    case "pessoa.marcar": {
      const p = achar(acao.id);
      if (p.soMotorista) throw new ErroDeUso(`${p.nome} não doa: use a escala de motoristas para escolher os dias.`);
      if (acao.diaId === p.diaMarcado) break;
      if (acao.diaId) exigirVaga(db, acao.diaId, p.id, p.soMotorista);
      p.diaMarcado = acao.diaId || null;
      p.confirmado = false;
      p.doou = false;
      break;
    }

    case "pessoa.status": {
      const p = achar(acao.id);
      if (!p.diaMarcado) throw new ErroDeUso(`Marque um dia para ${p.nome} antes de confirmar.`);
      if (acao.doou === true && p.soMotorista) {
        throw new ErroDeUso(`${p.nome} está como motorista que não doa. Se doou, edite o cadastro e marque que doa.`);
      }
      if (typeof acao.confirmado === "boolean") {
        p.confirmado = acao.confirmado;
        if (!acao.confirmado) p.doou = false;
      }
      if (typeof acao.doou === "boolean") {
        p.doou = acao.doou;
        if (acao.doou) p.confirmado = true;
      }
      break;
    }

    case "motorista.escalar": {
      const p = achar(acao.id);
      if (!db.config.dias.some((d) => d.id === acao.diaId)) throw new ErroDeUso("Esse dia não existe mais. Atualize a página.");
      if (!acao.escalado) {
        // quem ia com essa pessoa volta a ficar sem carona (o `arrumar` limpa)
        p.diasDirige = p.diasDirige.filter((d) => d !== acao.diaId);
        break;
      }
      if (!temCarroComVagas(p)) throw new ErroDeUso(`${p.nome} não tem carro com vagas no cadastro.`);
      if (p.diaMarcado === acao.diaId) throw new ErroDeUso(`${p.nome} já vai nesse dia para doar, e o carro já aparece.`);
      if (!p.diasDirige.includes(acao.diaId)) p.diasDirige.push(acao.diaId);
      break;
    }

    case "motorista.confirmar": {
      const p = achar(acao.id);
      if (!p.diasDirige.includes(acao.diaId)) throw new ErroDeUso(`${p.nome} não está na escala de motoristas desse dia.`);
      p.diasConfirmados = p.diasConfirmados.filter((d) => d !== acao.diaId);
      if (acao.confirmado) p.diasConfirmados.push(acao.diaId);
      break;
    }

    case "dia.responsavel": {
      const dia = db.config.dias.find((d) => d.id === acao.diaId);
      if (!dia) throw new ErroDeUso("Esse dia não existe mais. Atualize a página.");
      dia.responsavel = texto(acao.responsavel, 80);
      break;
    }

    case "config.salvar":
      db.config = limparConfig(acao.config);
      break;

    case "carona.atribuir": {
      const dia = db.config.dias.find((d) => d.id === acao.diaId);
      if (!dia) throw new ErroDeUso("Esse dia não existe mais. Atualize a página.");
      const pessoa = achar(acao.pessoaId);
      if (pessoa.diaMarcado !== dia.id) throw new ErroDeUso(`${pessoa.nome} não está marcado(a) para esse dia.`);
      const log = (db.logistica[dia.id] ??= { caronas: {}, carros: {} });
      if (acao.motoristaId === null) {
        delete log.caronas[pessoa.id];
        break;
      }
      const motorista = db.pessoas.find((p) => p.id === acao.motoristaId);
      if (!motorista || !dirigeNoDia(motorista, dia.id)) {
        throw new ErroDeUso("Esse carro não está disponível nesse dia.");
      }
      if (dirigeNoDia(pessoa, dia.id)) throw new ErroDeUso(`${pessoa.nome} já vai dirigindo.`);
      const ocupadas = Object.entries(log.caronas).filter(([p, m]) => m === motorista.id && p !== pessoa.id).length;
      if (ocupadas >= motorista.vagas) throw new ErroDeUso(`O carro de ${motorista.nome} já está cheio.`);
      log.caronas[pessoa.id] = motorista.id;
      break;
    }

    case "carro.ajustar": {
      const dia = db.config.dias.find((d) => d.id === acao.diaId);
      const motorista = db.pessoas.find((p) => p.id === acao.motoristaId);
      if (!dia || !motorista?.daCarona) throw new ErroDeUso("Carro não encontrado. Atualize a página.");
      const log = (db.logistica[dia.id] ??= { caronas: {}, carros: {} });
      log.carros[motorista.id] = { periodo: periodo(acao.periodo), horario: texto(acao.horario, 40) };
      break;
    }

    default:
      throw new ErroDeUso("Ação desconhecida.");
  }
  arrumar(db);
}

export function infoPublica(db: DB): InfoPublica {
  const { local, endereco, horario, contato, blocos, dias } = db.config;
  const hoje = hojeIso();
  return {
    local,
    endereco,
    horario,
    contato,
    whatsappOrganizacao: db.config.whatsappOrganizacao ?? "",
    blocos,
    inicio: dias[0]?.data ?? "",
    fim: dias[dias.length - 1]?.data ?? "",
    dias: dias
      .filter((d) => d.data >= hoje)
      .map((d) => {
        const marcados = marcadosNoDia(db, d.id).length;
        return { id: d.id, data: d.data, meta: d.meta, marcados, cheio: diaFechado(db, d) };
      }),
  };
}

// ---------- Resumo de um dia (usado pelo painel) ----------

export type CarroResumo = {
  motorista: Pessoa;
  periodo: Periodo;
  horario: string;
  passageiros: Pessoa[];
  livres: number;
};

export type ResumoDia = {
  diaId: string;
  /** doadores do dia */
  marcados: Pessoa[];
  /** vão só para dirigir, sem doar nesse dia */
  motoristas: Pessoa[];
  /** entre os `motoristas`, quantos já confirmaram esse dia */
  motoristasConfirmados: number;
  confirmados: number;
  doaram: number;
  faltam: number;
  carros: CarroResumo[];
  /** id da pessoa -> motorista que a leva */
  vaiCom: Record<string, Pessoa>;
  semCarona: Pessoa[];
  aDefinir: Pessoa[];
  porConta: Pessoa[];
  /** podem nesse dia, mas ainda não têm dia marcado */
  reservas: Pessoa[];
  vagasOferecidas: number;
  vagasLivres: number;
};

export function resumoDoDia(db: DB, diaId: string): ResumoDia {
  const dia = db.config.dias.find((d) => d.id === diaId);
  const marcados = marcadosNoDia(db, diaId);
  const motoristas = motoristasNoDia(db, diaId);
  const log = db.logistica[diaId] ?? { caronas: {}, carros: {} };
  const porId = new Map(marcados.map((p) => [p.id, p]));

  const vaiCom: Record<string, Pessoa> = {};
  const carros: CarroResumo[] = [...marcados, ...motoristas]
    .filter(temCarroComVagas)
    .map((motorista) => {
      const passageiros = Object.entries(log.caronas)
        .filter(([, m]) => m === motorista.id)
        .map(([p]) => porId.get(p))
        .filter((p): p is Pessoa => Boolean(p));
      for (const p of passageiros) vaiCom[p.id] = motorista;
      const ajuste = log.carros[motorista.id];
      return {
        motorista,
        periodo: ajuste?.periodo ?? motorista.horario,
        horario: ajuste?.horario || motorista.horarioObs || SAIDA_PADRAO,
        passageiros,
        livres: Math.max(0, motorista.vagas - passageiros.length),
      };
    });

  const solto = (p: Pessoa) => !vaiCom[p.id] && !p.daCarona;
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
    semCarona: marcados.filter((p) => solto(p) && p.precisaCarona),
    aDefinir: marcados.filter((p) => solto(p) && !p.precisaCarona && p.aDefinir),
    porConta: marcados.filter((p) => solto(p) && !p.precisaCarona && !p.aDefinir),
    // quem só dirige não é reserva de doador: entra pelo seletor de motoristas
    reservas: db.pessoas.filter((p) => !p.diaMarcado && !p.soMotorista && p.dias.includes(diaId)),
    vagasOferecidas: carros.reduce((s, c) => s + c.motorista.vagas, 0),
    vagasLivres: carros.reduce((s, c) => s + c.livres, 0),
  };
}

// ---------- Link pessoal: a própria pessoa vê e muda o dia ----------

/** Quem tem esse hash de link (null se ninguém). */
export const pessoaPorAcesso = (db: DB, acesso: string) => (acesso ? db.pessoas.find((p) => p.acesso === acesso) ?? null : null);

const saidaLimpa = (t: string) => t.replace(/^sa[ií]da\s+/i, "").trim() || SAIDA_PADRAO;

/** Tudo o que a pessoa vê em "Minha doação". */
export function visaoMinha(db: DB, p: Pessoa): MinhaDoacao {
  const hoje = hojeIso();
  const info = infoPublica(db);
  const diaRef = (id: string | null) => {
    const d = id ? db.config.dias.find((x) => x.id === id) : undefined;
    return d ? { id: d.id, data: d.data } : null;
  };
  const motorista = temCarroComVagas(p);

  const idsCarro = [...new Set([...p.diasDirige, ...(motorista && p.diaMarcado ? [p.diaMarcado] : [])])];
  const carros = idsCarro
    .map((id) => ({ dia: diaRef(id), id }))
    .filter((x): x is { dia: { id: string; data: string }; id: string } => Boolean(x.dia) && x.dia!.data >= hoje)
    .sort((a, b) => a.dia.data.localeCompare(b.dia.data))
    .map(({ dia, id }) => {
      const c = resumoDoDia(db, id).carros.find((x) => x.motorista.id === p.id);
      return {
        dia,
        confirmado: id === p.diaMarcado ? p.confirmado : p.diasConfirmados.includes(id),
        saida: saidaLimpa(c?.horario ?? ""),
        livres: c?.livres ?? p.vagas,
        passageiros: (c?.passageiros ?? []).map((x) => ({ nome: x.nome, whatsapp: x.whatsapp })),
      };
    });

  let carona: MinhaDoacao["carona"] = null;
  if (p.precisaCarona && p.diaMarcado) {
    const r = resumoDoDia(db, p.diaMarcado);
    const m = r.vaiCom[p.id];
    const carro = m ? r.carros.find((c) => c.motorista.id === m.id) : undefined;
    carona = { motorista: m ? { nome: m.nome, whatsapp: m.whatsapp } : null, saida: saidaLimpa(carro?.horario ?? "") };
  }

  return {
    nome: p.nome.trim().split(/\s+/)[0] ?? "",
    cidade: p.cidade,
    soMotorista: p.soMotorista,
    doou: p.doou,
    diaMarcado: diaRef(p.diaMarcado),
    confirmado: p.confirmado,
    transporte: p.precisaCarona ? "carona" : motorista ? "levando" : "conta",
    carona,
    temCarro: motorista,
    vagas: p.vagas,
    carros,
    dias: info.dias,
    local: db.config.local,
    endereco: db.config.endereco,
    whatsappOrganizacao: db.config.whatsappOrganizacao ?? "",
    recepcao: db.config.blocos.find((b) => b.titulo.toLowerCase() === "na recepção")?.texto ?? "",
  };
}

/**
 * A pessoa muda o próprio cadastro em "Minha doação". Toda mudança fica anotada na observação.
 * Trocar de dia tira a pessoa da carona antiga e zera a confirmação (o `arrumar` desfaz as caronas que perderam o sentido).
 */
export function mudarMinha(db: DB, id: string, m: MudancaMinha): Pessoa {
  const p = db.pessoas.find((x) => x.id === id);
  if (!p) throw new ErroDeUso("Não achei o seu cadastro. Entre de novo com o seu WhatsApp.");
  if (!m || typeof m !== "object") throw new ErroDeUso("Pedido inválido.");
  const hoje = hojeIso();
  const dias = new Map(db.config.dias.map((d) => [d.id, d]));
  const futuro = (idDia: unknown) => (typeof idDia === "string" && (dias.get(idDia)?.data ?? "") >= hoje ? idDia : null);

  switch (m.op) {
    case "dia": {
      if (p.soMotorista) throw new ErroDeUso("Você está como motorista e não doa: escolha os dias em que leva gente.");
      if (p.doou) throw new ErroDeUso("Sua doação já foi registrada. Obrigado!");
      const dia = typeof m.dia === "string" ? dias.get(m.dia) : undefined;
      if (!dia) throw new ErroDeUso("Esse dia não existe mais. Atualize a página.");
      if (dia.data < hoje) throw new ErroDeUso("Esse dia já passou.");
      if (dia.id === p.diaMarcado) break;
      if (diaFechado(db, dia)) throw new ErroDeUso("Esse dia já bateu a meta. Escolha outro, por favor.");
      anotar(p, p.diaMarcado ? `pela própria pessoa: trocou o dia de ${rotuloDia(db, p.diaMarcado)} para ${rotuloDia(db, dia.id)}` : `pela própria pessoa: escolheu o dia ${rotuloDia(db, dia.id)}`);
      p.diaMarcado = dia.id;
      p.confirmado = false;
      if (!p.dias.includes(dia.id)) p.dias.push(dia.id);
      break;
    }

    case "carona": {
      if (p.soMotorista) throw new ErroDeUso("Você está como motorista: não precisa pedir carona.");
      if (p.cidade && p.cidade !== "saida") throw new ErroDeUso(`As caronas saem de ${CIDADE_DE_SAIDA}.`);
      const precisa = m.precisa === true;
      if (precisa === p.precisaCarona) break;
      if (precisa) {
        // quem pede carona não leva gente
        p.temCarro = false;
        p.daCarona = false;
        p.vagas = 0;
        p.diasDirige = [];
        p.diasConfirmados = [];
        p.aDefinir = false;
      }
      p.precisaCarona = precisa;
      anotar(p, precisa ? "pela própria pessoa: pediu carona" : "pela própria pessoa: não precisa mais de carona");
      break;
    }

    case "cancelar": {
      if (p.doou) throw new ErroDeUso("Sua doação já foi registrada. Obrigado!");
      if (p.soMotorista) throw new ErroDeUso("Você não doa. Para sair da escala de motoristas, use “Parar de dar carona”.");
      if (!p.diaMarcado) throw new ErroDeUso("Você não tem dia marcado.");
      anotar(p, `pela própria pessoa: cancelou a doação do dia ${rotuloDia(db, p.diaMarcado)}`);
      // o cadastro continua na lista; só sai do dia (e, pelo `arrumar`, da carona)
      p.diaMarcado = null;
      p.confirmado = false;
      p.dias = [];
      break;
    }

    case "motorista": {
      const escolhidos = [...new Set((Array.isArray(m.dias) ? m.dias : []).map(futuro).filter((d): d is string => Boolean(d)))];
      const vagas = limitarVagas(m.vagas);
      if (!(Number(m.vagas) >= 1)) throw new ErroDeUso("Diga quantas vagas tem no carro.");
      const proprios = escolhidos.filter((d) => d !== p.diaMarcado);
      if (proprios.length === 0 && !p.diaMarcado) throw new ErroDeUso("Escolha pelo menos um dia em que pode levar gente.");
      // dias que já passaram não aparecem na tela e ficam como estão
      const passados = p.diasDirige.filter((d) => (dias.get(d)?.data ?? "") < hoje);
      p.temCarro = true;
      p.daCarona = true;
      p.precisaCarona = false;
      p.aDefinir = false;
      p.vagas = vagas;
      p.diasDirige = [...new Set([...passados, ...proprios])];
      anotar(p, `pela própria pessoa: carona com ${vagas} vaga(s)${proprios.length ? `, dias ${rotuloDias(db, proprios)}` : ""}`);
      break;
    }

    case "parar": {
      if (!temCarroComVagas(p)) throw new ErroDeUso("Você não está dando carona.");
      p.daCarona = false;
      p.vagas = 0;
      p.diasDirige = [];
      p.diasConfirmados = [];
      anotar(p, "pela própria pessoa: parou de dar carona");
      break;
    }

    default:
      throw new ErroDeUso("Pedido inválido.");
  }

  arrumar(db);
  return p;
}
