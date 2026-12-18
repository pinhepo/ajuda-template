// Aplicação das ações do painel de gestão sobre o banco (somente servidor).
import "server-only";
import { novoId } from "@/lib/db";
import { consertar, diasFuturos, dirigeNoDia, lerVeiculo, marcarDiaEmQueDirige, ofereceCarona } from "@/lib/regras";
import type { Cidade, Config, Db, Dia, DiasNovos, Disponibilidade, LimiteCarona, LogisticaDia, Periodo, Pessoa, PrazoCarona } from "@/lib/tipos";
import { moraNoDestino, resumoDoDia, type DadosPessoa } from "@/lib/gestao";
import { ddmm, lerHorarios, normalizarFone, normalizarHora, registrar } from "@/lib/util";
import { tokenLink } from "@/lib/sessao";
import { ErroGestao } from "../_servidor";

// ---------- Leitura segura do corpo ----------

type Corpo = Record<string, unknown>;

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const bool = (v: unknown) => v === true;
const PERIODOS: Periodo[] = ["manha", "tarde", "qualquer"];
const CIDADES: Cidade[] = ["saida", "destino", "outra"];
const periodo = (v: unknown): Periodo => (PERIODOS.includes(v as Periodo) ? (v as Periodo) : "qualquer");
const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};
const isoValida = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

function id(c: Corpo, campo = "id") {
  const v = c[campo];
  if (typeof v !== "string" || !v) throw new ErroGestao("Pedido incompleto. Atualize a página e tente de novo.");
  return v;
}

function acharPessoa(db: Db, pid: string) {
  const p = db.pessoas.find((x) => x.id === pid);
  if (!p) throw new ErroGestao("Essa pessoa não existe mais. Clique em Atualizar.");
  return p;
}

function acharDia(db: Db, diaId: unknown): Dia {
  const d = db.config.dias.find((x) => x.id === diaId);
  if (!d) throw new ErroGestao("Esse dia não existe mais. Clique em Atualizar.");
  return d;
}

function logistica(db: Db, diaId: string): LogisticaDia {
  return (db.logistica[diaId] ??= { caronas: {}, carros: {} });
}

const unicos = (lista: string[]) => [...new Set(lista)];

/** Tira o ajuste antigo de horário do cartão do carro, sem desfazer o "carro fechado" (12.43). */
function limparAjusteAntigo(log: LogisticaDia, mid: string) {
  const c = log.carros[mid];
  if (!c) return;
  delete c.periodo;
  delete c.horario;
  if (!c.fechado) delete log.carros[mid];
}

const mesmoNome = (a: string) => (b: string | undefined) => !!b && b.trim().toLowerCase() === a.trim().toLowerCase();

// A limpeza de consistência (consertar) é compartilhada com o site: lib/regras.ts.
export { consertar };

// ---------- Pessoa (criar / editar) ----------

function lerDadosPessoa(db: Db, bruto: unknown): Omit<Pessoa, "id" | "fonte" | "criadoEm" | "diasConfirmados"> {
  if (!bruto || typeof bruto !== "object") throw new ErroGestao("Dados da pessoa faltando.");
  const d = bruto as Partial<DadosPessoa>;
  const existe = new Set(db.config.dias.map((x) => x.id));
  const ids = (v: unknown) => (Array.isArray(v) ? unicos(v.filter((x): x is string => typeof x === "string" && existe.has(x))) : []);

  const nome = texto(d.nome, 80).replace(/\s+/g, " ");
  if (!nome) throw new ErroGestao("Informe o nome.");
  const whatsapp = normalizarFone(typeof d.whatsapp === "string" ? d.whatsapp : "");
  if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 11))
    throw new ErroGestao("WhatsApp incompleto: use DDD + número, ou deixe em branco.");

  const soMotorista = bool(d.soMotorista);
  const cidade = CIDADES.includes(d.cidade as Cidade) ? (d.cidade as Cidade) : undefined;
  const diaMarcado = soMotorista || typeof d.diaMarcado !== "string" || !existe.has(d.diaMarcado) ? null : d.diaMarcado;
  const daCarona = soMotorista || bool(d.daCarona);
  // Pode precisar de carona no dia em que doa e, mesmo assim, levar gente em outros dias (daCarona).
  let precisaCarona = !soMotorista && bool(d.precisaCarona);
  let aDefinir = !soMotorista && !daCarona && !precisaCarona && bool(d.aDefinir);
  const origem = texto(d.origem, 120);
  // Quem mora na cidade do hemocentro não precisa de carona.
  if (precisaCarona && (cidade === "destino" || (!cidade && moraNoDestino({ origem } as Pessoa)))) {
    precisaCarona = false;
    aDefinir = false;
  }
  const doou = !soMotorista && !!diaMarcado && bool(d.doou);
  const confirmado = soMotorista ? bool(d.confirmado) : !!diaMarcado && (bool(d.confirmado) || doou);

  const disp: Disponibilidade | undefined = daCarona && ["fixo", "combinar"].includes(d.disponibilidade as string) ? (d.disponibilidade as Disponibilidade) : undefined;
  const vagasDia: Record<string, number> = {};
  if (daCarona && d.vagasDia && typeof d.vagasDia === "object")
    for (const [k, v] of Object.entries(d.vagasDia)) if (existe.has(k)) vagasDia[k] = inteiro(v, 0, 8, 0);

  return {
    nome,
    whatsapp,
    disponibilidade: disp,
    diasFora: disp === "fixo" ? ids(d.diasFora) : undefined,
    vagasDia: Object.keys(vagasDia).length ? vagasDia : undefined,
    dias: ids(d.dias),
    diaMarcado,
    // Fixo vai em todos os dias sozinho: não precisa de escala dia a dia.
    diasDirige: daCarona && disp !== "fixo" ? ids(d.diasDirige).filter((x) => x !== diaMarcado) : [],
    confirmado,
    doou,
    soMotorista,
    precisaCarona,
    temCarro: soMotorista || daCarona || bool(d.temCarro),
    daCarona,
    vaiPorConta: !soMotorista && daCarona && !precisaCarona && bool(d.vaiPorConta) ? true : undefined,
    aDefinir,
    vagas: inteiro(d.vagas, daCarona ? 1 : 0, 8, daCarona ? 3 : 0),
    origem,
    cidade,
    horario: periodo(d.horario),
    horarioObs: texto(d.horarioObs, 60),
    contato: texto(d.contato, 80),
    // 12.52: quem pede carona no dia dele e leva gente em outros também tem horário de saída.
    horaSaida: daCarona ? normalizarHora(d.horaSaida) || undefined : undefined,
    pontoBusca: precisaCarona ? texto(d.pontoBusca, 120).replace(/\s+/g, " ") || undefined : undefined,
    horarios: daCarona ? lerHorarios(d.horarios, existe) : undefined,
    obs: texto(d.obs, 300),
    // 12.50: o carro fica guardado mesmo se a pessoa deixar de dar carona.
    veiculo: lerVeiculo(d.veiculo),
  };
}

// ---------- Configurações ----------

function lerConfig(db: Db, bruto: unknown): Config {
  if (!bruto || typeof bruto !== "object") throw new ErroGestao("Configurações faltando.");
  const c = bruto as Partial<Config> & { blocos?: unknown; maximo?: unknown };
  const atuais = new Map(db.config.dias.map((d) => [d.id, d]));
  const diasBrutos = Array.isArray(c.dias) ? c.dias : [];
  const vistos = new Set<string>();
  const ids = new Set<string>();
  const dias: Dia[] = diasBrutos.map((x) => {
    const d = (x ?? {}) as Partial<Dia>;
    if (!isoValida(d.data)) throw new ErroGestao("Preencha a data de todos os dias (ou remova o dia vazio).");
    if (vistos.has(d.data)) {
      const [, m, dd] = d.data.split("-");
      throw new ErroGestao(`O dia ${dd}/${m} aparece duas vezes.`);
    }
    vistos.add(d.data);
    // Dia novo usa a própria data como id (igual aos dias iniciais); dia existente mantém o id.
    let diaId = typeof d.id === "string" && atuais.has(d.id) ? d.id : d.data;
    if (ids.has(diaId) || (diaId === d.data && atuais.has(diaId) && atuais.get(diaId)!.data !== d.data)) diaId = novoId("d");
    ids.add(diaId);
    return {
      id: diaId,
      data: d.data,
      meta: inteiro(d.meta, 0, 500, 0),
      responsavel: atuais.get(diaId)?.responsavel ?? texto(d.responsavel, 80),
    };
  });
  dias.sort((a, b) => a.data.localeCompare(b.data));

  const orientacoesBrutas = Array.isArray(c.orientacoes) ? c.orientacoes : Array.isArray(c.blocos) ? c.blocos : [];
  const orientacoes = orientacoesBrutas
    .map((o) => ({ titulo: texto((o as { titulo?: unknown })?.titulo, 60), texto: texto((o as { texto?: unknown })?.texto, 800) }))
    .filter((o) => o.titulo || o.texto);

  return {
    dias,
    local: texto(c.local, 120),
    endereco: texto(c.endereco, 200),
    horario: texto(c.horario, 300),
    contato: texto(c.contato, 200),
    // quem salva por uma tela que não manda esse campo não apaga o número
    whatsappOrganizacao:
      c.whatsappOrganizacao === undefined ? db.config.whatsappOrganizacao : texto(c.whatsappOrganizacao, 30).replace(/\D/g, "").slice(0, 15),
    orientacoes,
    maxPorDia: inteiro(c.maxPorDia ?? c.maximo, 0, 500, db.config.maxPorDia),
    pontoEncontro: texto(c.pontoEncontro, 160),
    assinatura: texto(c.assinatura, 40),
    modeloMotorista: texto(c.modeloMotorista, 2000) || undefined,
    modeloPassageiro: texto(c.modeloPassageiro, 2000) || undefined,
    modeloDoador: texto(c.modeloDoador, 2000) || undefined,
    modeloCadastro: texto(c.modeloCadastro, 2000) || undefined,
    checklistDoacao: typeof c.checklistDoacao === "string" ? c.checklistDoacao.replace(/\r/g, "").trim().slice(0, 1500) || undefined : undefined,
    limiteCarona: lerLimite(c.limiteCarona),
    diasNovos: lerDiasNovos(c.diasNovos),
    prazoCarona: lerPrazo(c.prazoCarona),
    recadoCarona: texto(c.recadoCarona, 400) || undefined,
    modeloLembrete: texto(c.modeloLembrete, 2000) || undefined,
  };
}

function lerDiasNovos(bruto: unknown): DiasNovos | undefined {
  if (!bruto || typeof bruto !== "object") return undefined;
  const d = bruto as Partial<DiasNovos>;
  return {
    sabado: d.sabado === true,
    metaSabado: inteiro(d.metaSabado, 0, 500, 10),
    domingo: d.domingo === true,
    metaDomingo: inteiro(d.metaDomingo, 0, 500, 10),
    feriados: d.feriados === true,
  };
}

function lerPrazo(bruto: unknown): PrazoCarona | undefined {
  if (!bruto || typeof bruto !== "object") return undefined;
  const p = bruto as Partial<PrazoCarona>;
  const hora = normalizarHora(String(p.hora ?? "")) || "18h";
  return { ativo: p.ativo === true, hora };
}

/** Limite de caronas por dia (12.43): o máximo nunca fica abaixo da base. */
function lerLimite(bruto: unknown): LimiteCarona | undefined {
  if (!bruto || typeof bruto !== "object") return undefined;
  const l = bruto as Partial<LimiteCarona>;
  const base = inteiro(l.base, 0, 99, 0);
  return { ativo: l.ativo === true, base, maximo: Math.max(base, inteiro(l.maximo, 0, 99, 6)) };
}

// ---------- Ações ----------

/** Ações que apagam dados: ganham cópia automática antes (no máximo uma a cada 10 min). */
export const ACOES_DESTRUTIVAS: Record<string, string> = {
  "pessoa.remover": "remover pessoa",
  "config.salvar": "salvar configurações",
};

export const TIPOS_ACAO = [
  "carona.atribuir",
  "dia.responsavel",
  "motorista.confirmar",
  "motorista.escalar",
  "pessoa.status",
  "pessoa.marcar",
  "pessoa.remover",
  "pessoa.criar",
  "pessoa.editar",
  "carro.ajustar",
  "carro.fechar",
  "pessoa.ajustar",
  "config.salvar",
  "pessoa.link",
  "aviso.doacao",
  "aviso.cadastro",
  "zap.config",
  "zap.lida",
  "responsavel.salvar",
  "responsavel.remover",
  "doador.adicionar",
  "doador.remover",
  "doador.fora",
] as const;

export function aplicarAcao(db: Db, c: Corpo) {
  const agora = new Date().toISOString();
  switch (c.tipo) {
    case "carona.atribuir": {
      const dia = acharDia(db, c.diaId);
      const p = acharPessoa(db, id(c, "pessoaId"));
      const log = logistica(db, dia.id);
      const mid = c.motoristaId;
      if (mid === null || mid === "" || mid === undefined) {
        delete log.caronas[p.id];
        break;
      }
      if (typeof mid !== "string") throw new ErroGestao("Motorista inválido.");
      if (p.diaMarcado !== dia.id || p.soMotorista) throw new ErroGestao(`${p.nome} não está marcado para doar nesse dia.`);
      if (p.id === mid) throw new ErroGestao("A pessoa não pode ir de carona com ela mesma.");
      if (dirigeNoDia(p, dia.id)) throw new ErroGestao(`${p.nome} leva o próprio carro nesse dia: não dá para ir de carona.`);
      const carro = resumoDoDia(db, dia.id).carros.find((x) => x.motorista.id === mid);
      if (!carro) throw new ErroGestao("Esse carro não está escalado nesse dia.");
      const jaEsta = log.caronas[p.id] === mid;
      if (!jaEsta && carro.livres <= 0) throw new ErroGestao(`O carro de ${carro.motorista.nome} já está cheio.`);
      log.caronas[p.id] = mid;
      p.atualizadoEm = agora;
      break;
    }

    case "dia.responsavel": {
      const dia = acharDia(db, c.diaId);
      dia.responsavel = texto(c.responsavel, 80);
      break;
    }

    case "motorista.confirmar": {
      const dia = acharDia(db, c.diaId);
      const p = acharPessoa(db, id(c));
      if (!p.diasDirige.includes(dia.id)) throw new ErroGestao(`${p.nome} não está escalado para dirigir nesse dia.`);
      p.diasConfirmados = bool(c.confirmado)
        ? unicos([...p.diasConfirmados, dia.id])
        : p.diasConfirmados.filter((x) => x !== dia.id);
      p.atualizadoEm = agora;
      break;
    }

    case "motorista.escalar": {
      const dia = acharDia(db, c.diaId);
      const p = acharPessoa(db, id(c));
      if (bool(c.escalado)) {
        if (!ofereceCarona(p)) throw new ErroGestao(`${p.nome} não está cadastrado como quem dá carona.`);
        if (p.diaMarcado === dia.id)
          throw new ErroGestao(p.precisaCarona ? `${p.nome} doa nesse dia e precisa de carona: mude o transporte na ficha.` : `${p.nome} já doa nesse dia e leva o carro.`);
        if (p.disponibilidade === "fixo") p.diasFora = (p.diasFora ?? []).filter((x) => x !== dia.id);
        else p.diasDirige = unicos([...p.diasDirige, dia.id]);
      } else {
        // Fixo (ex.: Transporte Municipal): tirar do dia = "não vai nesse dia".
        if (p.disponibilidade === "fixo") p.diasFora = unicos([...(p.diasFora ?? []), dia.id]);
        p.diasDirige = p.diasDirige.filter((x) => x !== dia.id);
        p.diasConfirmados = p.diasConfirmados.filter((x) => x !== dia.id);
        // As caronas desse carro caem em consertar().
      }
      p.atualizadoEm = agora;
      break;
    }

    case "pessoa.status": {
      const p = acharPessoa(db, id(c));
      if (typeof c.confirmado === "boolean") {
        p.confirmado = c.confirmado;
        if (!c.confirmado) p.doou = false;
      }
      if (typeof c.doou === "boolean") {
        if (c.doou && p.soMotorista) throw new ErroGestao("Quem só dirige não doa.");
        p.doou = c.doou;
        if (c.doou) p.confirmado = true;
      }
      p.atualizadoEm = agora;
      break;
    }

    case "pessoa.marcar": {
      const p = acharPessoa(db, id(c));
      const novo = c.diaId === null || c.diaId === "" ? null : acharDia(db, c.diaId).id;
      if (novo && p.soMotorista) throw new ErroGestao(`${p.nome} só dirige: escale como motorista em vez de marcar o dia.`);
      if (novo === p.diaMarcado) break;
      // 12.52: se já levava o carro no novo dia, continua levando (deixa de ir por conta / pedir carona nesse dia).
      if (novo) marcarDiaEmQueDirige(p, novo);
      p.diaMarcado = novo;
      p.confirmado = false; // a confirmação era para o outro dia
      p.doou = false;
      if (novo) p.cancelado = false;
      if (novo) {
        p.dias = unicos([...p.dias, novo]);
        // Se dirigia nesse dia sem doar, agora doa e continua levando o carro.
        p.diasDirige = p.diasDirige.filter((x) => x !== novo);
      }
      p.atualizadoEm = agora;
      break;
    }

    case "pessoa.remover": {
      const pid = id(c);
      acharPessoa(db, pid);
      db.pessoas = db.pessoas.filter((x) => x.id !== pid);
      break;
    }

    case "pessoa.criar": {
      const dados = lerDadosPessoa(db, c.pessoa);
      const nova: Pessoa = {
        id: novoId("p"),
        ...dados,
        caronaDesde: dados.precisaCarona ? agora : undefined,
        diasConfirmados: [],
        fonte: "gestao",
        criadoEm: agora,
      };
      db.pessoas.push(nova);
      return { id: nova.id };
    }

    case "pessoa.editar": {
      const p = acharPessoa(db, id(c));
      // Não deixa a gestão desfazer, sem saber, o que a pessoa mudou pelo site enquanto a janela estava aberta.
      if (typeof c.visto === "string" && (p.atualizadoEm ?? p.criadoEm) !== c.visto)
        throw new ErroGestao(
          `${p.nome} teve o cadastro alterado enquanto você editava (talvez pelo próprio site). Feche, clique em Atualizar e edite de novo.`,
          409,
        );
      const dados = lerDadosPessoa(db, c.pessoa);
      // "dias" quer dizer "pode doar" para quem doa e "pode dirigir" para quem só dirige.
      if (dados.soMotorista !== p.soMotorista) {
        if (dados.soMotorista) {
          dados.dias = unicos([...(p.diasPodeDirigir ?? []), ...dados.diasDirige]);
          dados.diasPodeDirigir = [];
        } else {
          dados.diasPodeDirigir = unicos([...p.dias]);
          dados.dias = dados.diaMarcado ? [dados.diaMarcado] : [];
        }
      }
      // A confirmação era para o dia antigo: trocou o dia, volta a "a confirmar".
      if (dados.diaMarcado !== p.diaMarcado) {
        dados.confirmado = false;
        dados.doou = false;
      }
      const passouAPedir = dados.precisaCarona && !p.precisaCarona;
      Object.assign(p, dados, { atualizadoEm: agora });
      if (passouAPedir) p.caronaDesde = agora;
      for (const k of ["cidade", "disponibilidade", "diasFora", "vagasDia", "veiculo", "vaiPorConta"] as const) if (dados[k] === undefined) delete p[k];
      // Horários agora ficam na ficha: tira os ajustes antigos feitos no cartão do carro.
      for (const log of Object.values(db.logistica)) limparAjusteAntigo(log, p.id);
      break;
    }

    case "carro.ajustar": {
      // O horário do carro fica no próprio motorista, por dia (o mesmo que aparece na ficha dele).
      const dia = acharDia(db, c.diaId);
      const mid = id(c, "motoristaId");
      const m = acharPessoa(db, mid);
      if (!dirigeNoDia(m, dia.id))
        throw new ErroGestao(`${m.nome} não está levando carro nesse dia.`);
      const hora = normalizarHora(String(c.horario ?? "").replace(/^às\s*/i, ""));
      const horarios = { ...(m.horarios ?? {}) };
      if (hora) horarios[dia.id] = hora;
      else delete horarios[dia.id];
      m.horarios = horarios;
      limparAjusteAntigo(logistica(db, dia.id), mid);
      m.atualizadoEm = new Date().toISOString();
      break;
    }

    case "carro.fechar": {
      // Fechar = a gestão confirma o carro: o site passa a mostrar a carona a quem está nele (12.43).
      const dia = acharDia(db, c.diaId);
      const mid = id(c, "motoristaId");
      const carro = resumoDoDia(db, dia.id).carros.find((x) => x.motorista.id === mid);
      if (!carro) throw new ErroGestao("Esse carro não está nesse dia. Clique em Atualizar.");
      const log = logistica(db, dia.id);
      if (bool(c.fechado)) {
        if (carro.passageiros.length === 0) throw new ErroGestao("Ponha alguém no carro antes de fechar.");
        log.carros[mid] = { ...(log.carros[mid] ?? {}), fechado: { em: agora, passageiros: carro.passageiros.map((p) => p.id), hora: carro.hora } };
      } else if (log.carros[mid]) {
        delete log.carros[mid].fechado;
        if (!log.carros[mid].periodo && !log.carros[mid].horario) delete log.carros[mid];
      }
      break;
    }

    case "config.salvar": {
      const novo = lerConfig(db, c.config);
      const ficam = new Set(novo.dias.map((d) => d.id));
      const presos = db.config.dias.filter((d) => !ficam.has(d.id) && db.pessoas.some((p) => p.diaMarcado === d.id));
      if (presos.length) {
        const [d] = presos;
        const n = db.pessoas.filter((p) => p.diaMarcado === d.id).length;
        throw new ErroGestao(
          `Não dá para remover ${ddmm(d.data)}: ${n} ${n === 1 ? "pessoa está marcada" : "pessoas estão marcadas"} nesse dia (o histórico de doações se perderia). Mude as pessoas de dia antes, ou deixe o dia (dias passados já ficam ocultos).`,
        );
      }
      // 12.53: campos de configuração que esta versão não conhece (ex.: os que o site no ar acrescentou)
      // continuam como estavam, em vez de sumirem ao salvar.
      db.config = { ...db.config, ...novo };
      break;
    }

    case "pessoa.ajustar": {
      // Ajustes rápidos do menu da lista (12.44), sem abrir a ficha.
      const p = acharPessoa(db, id(c));
      const k = (c.campos ?? {}) as Record<string, unknown>;
      if (typeof k.precisaCarona === "boolean") {
        if (p.soMotorista) throw new ErroGestao(`${p.nome} só dirige.`);
        if (k.precisaCarona && !p.precisaCarona) p.caronaDesde = agora;
        p.precisaCarona = k.precisaCarona;
        p.aDefinir = false;
        if (p.precisaCarona) {
          // quem pede carona não leva o próprio carro no dia da doação
          if (p.diaMarcado) delete logistica(db, p.diaMarcado).carros[p.id];
          delete p.vaiPorConta;
          // 12.50: sem dia futuro, disponibilidade nem oferta, deixa de ser motorista (antes ficava com os dois).
          if (!p.soMotorista && !p.disponibilidade && !diasFuturos(db, [...p.diasDirige, ...(p.diasPodeDirigir ?? [])]).length) {
            p.daCarona = false;
            p.temCarro = false;
            p.vagas = 0;
          }
        } else if (p.daCarona) {
          // Não pede mais carona e dá carona em outros dias: no dia dele vai por conta.
          p.vaiPorConta = true;
        }
      }
      if (k.disponibilidade !== undefined) {
        if (!ofereceCarona(p)) throw new ErroGestao(`${p.nome} não está cadastrado como quem dá carona.`);
        if (k.disponibilidade === "fixo" || k.disponibilidade === "combinar") p.disponibilidade = k.disponibilidade;
        else delete p.disponibilidade;
      }
      p.atualizadoEm = agora;
      break;
    }

    case "pessoa.link": {
      // Link pessoal: gerar um novo desliga os anteriores (versão sobe).
      const p = acharPessoa(db, id(c));
      if (!p.whatsapp) throw new ErroGestao(`${p.nome} não tem WhatsApp cadastrado.`);
      const mesmos = db.pessoas.filter((x) => x.whatsapp === p.whatsapp);
      const versao = Math.max(0, ...mesmos.map((x) => x.linkVersao ?? 0)) + 1;
      for (const x of mesmos) x.linkVersao = versao;
      return { link: `/api/minha/link?t=${encodeURIComponent(tokenLink(p.whatsapp, versao))}` };
    }

    case "aviso.doacao": {
      // Marca que o aviso do dia (checklist) foi aberto no WhatsApp para essas pessoas, para ninguém da gestão repetir.
      const dia = acharDia(db, c.diaId);
      const ids = Array.isArray(c.ids) ? c.ids.filter((x): x is string => typeof x === "string").slice(0, 200) : [];
      const por = texto(c.por, 40);
      for (const pid of ids) {
        const p = db.pessoas.find((x) => x.id === pid);
        if (!p) continue;
        p.avisoDoacao = { ...(p.avisoDoacao ?? {}), [dia.id]: agora };
        registrar(p, `aviso do dia ${ddmm(dia.data)} (checklist) aberto no WhatsApp${por ? ` por ${por}` : ""}`);
      }
      break;
    }

    case "aviso.cadastro": {
      // Marca que a confirmação do cadastro foi aberta no WhatsApp para essas pessoas: saem da fila e ninguém da gestão repete.
      const ids = Array.isArray(c.ids) ? c.ids.filter((x): x is string => typeof x === "string").slice(0, 500) : [];
      for (const pid of ids) {
        const p = db.pessoas.find((x) => x.id === pid);
        if (!p || p.avisoCadastro) continue;
        p.avisoCadastro = agora;
        registrar(p, "confirmação do cadastro aberta no WhatsApp");
      }
      break;
    }

    case "zap.config": {
      // Liga/desliga o que o WhatsApp oficial manda sozinho (só vale com as chaves da Meta na Vercel).
      db.config.zap = { cadastro: c.cadastro === true, lembrete: c.lembrete === true };
      break;
    }

    case "zap.lida": {
      const ids = Array.isArray(c.ids) ? c.ids.filter((x): x is string => typeof x === "string").slice(0, 500) : [];
      for (const pid of ids) {
        const p = db.pessoas.find((x) => x.id === pid);
        for (const r of p?.respostas ?? []) r.lida = true;
      }
      break;
    }

    case "responsavel.salvar": {
      const r = (c.responsavel ?? {}) as { id?: string; nome?: string; whatsapp?: string };
      const nome = texto(r.nome, 80).replace(/\s+/g, " ");
      if (!nome) throw new ErroGestao("Informe o nome do responsável.");
      const whatsapp = normalizarFone(String(r.whatsapp ?? ""));
      if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 11)) throw new ErroGestao("WhatsApp do responsável incompleto.");
      const lista = (db.responsaveis ??= []);
      const igual = lista.find((x) => x.nome.toLowerCase() === nome.toLowerCase() && x.id !== r.id);
      if (igual) throw new ErroGestao(`Já existe um responsável chamado ${igual.nome}.`);
      const atual = r.id ? lista.find((x) => x.id === r.id) : undefined;
      if (atual) {
        // Renomear atualiza quem já apontava para o nome antigo.
        // 12.52: compara sem diferença de maiúsculas e espaços (como na leitura do banco).
        const era = mesmoNome(atual.nome);
        for (const p of db.pessoas) if (era(p.contato)) p.contato = nome;
        for (const d of db.config.dias) if (era(d.responsavel)) d.responsavel = nome;
        Object.assign(atual, { nome, whatsapp });
        return { id: atual.id };
      }
      const novo = { id: novoId("r"), nome, whatsapp };
      lista.push(novo);
      return { id: novo.id };
    }

    case "responsavel.remover": {
      const lista = db.responsaveis ?? [];
      const r = lista.find((x) => x.id === c.id);
      if (!r) throw new ErroGestao("Responsável não encontrado.");
      db.responsaveis = lista.filter((x) => x !== r);
      const era = mesmoNome(r.nome);
      for (const p of db.pessoas) if (era(p.contato)) p.contato = "";
      for (const d of db.config.dias) if (era(d.responsavel)) d.responsavel = "";
      break;
    }

    // Mural de nomes: gente que já doou e a organização cadastra à mão.
    case "doador.adicionar": {
      const bruto = Array.isArray(c.nomes) ? c.nomes : [];
      if (bruto.length > 500) throw new ErroGestao("Muitos nomes de uma vez. Adicione até 500 por vez.");
      const data = isoValida(c.data) ? c.data : undefined;
      const lista = (db.manuais ??= []);
      const chave = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const vistos = new Set(lista.map((m) => chave(m.nome)));
      let repetidos = 0;
      const novos: string[] = [];
      for (const n of bruto) {
        const nome = texto(n, 60).replace(/\s+/g, " ");
        if (!nome) continue;
        if (vistos.has(chave(nome))) {
          repetidos++;
          continue;
        }
        vistos.add(chave(nome));
        lista.push({ id: novoId("m"), nome, ...(data ? { data } : {}), criadoEm: agora });
        novos.push(nome);
      }
      if (lista.length > 3000) throw new ErroGestao("A lista de nomes chegou ao limite (3000).");
      if (!novos.length) {
        if (!lista.length) delete db.manuais;
        throw new ErroGestao(repetidos ? "Esses nomes já estão na lista." : "Escreva pelo menos um nome.");
      }
      return { adicionados: novos.length, repetidos };
    }

    case "doador.remover": {
      const lista = db.manuais ?? [];
      if (!lista.some((m) => m.id === c.id)) throw new ErroGestao("Esse nome não está mais na lista. Clique em Atualizar.");
      db.manuais = lista.filter((m) => m.id !== c.id);
      if (!db.manuais.length) delete db.manuais;
      break;
    }

    case "doador.fora": {
      const total = inteiro(c.total, 0, 9999, 0);
      if (total > 0) db.foraDoSite = total;
      else delete db.foraDoSite;
      break;
    }

    default:
      throw new ErroGestao("Ação desconhecida.");
  }
  consertar(db);
  return null;
}
