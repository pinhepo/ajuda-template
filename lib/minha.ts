// Visão "Minha doação": só o que a própria pessoa precisa ver.
import { urlMomento } from "./galeria";
import type { Db, Pessoa, Veiculo } from "./tipos";
import { acharPorWhatsapp, diasPublicos, fixoNoDia, podeDirigir, saiDaCidadeDeSaida } from "./regras";
import { horaDoMotorista, pontoDeEncontro, resumoDoDia } from "./gestao";
import { primeiroDiaAberto } from "./util";

export interface Contato {
  nome: string;
  /** Vazio depois que o dia passou: o contato só aparece enquanto serve para combinar a carona. */
  whatsapp: string;
  /** Só para passageiros: onde a pessoa pediu para ser buscada. */
  busca?: string;
}

/** Motorista como o passageiro vê (12.45): foto e carro só quando a pessoa cadastrou. */
export interface MotoristaVisto extends Contato {
  retrato: string | null;
  veiculo: Veiculo | null;
}

/** Endereço da foto (protegido: só quem pode ver recebe). */
export const urlRetrato = (p: Pessoa) => (p.retrato ? `/api/retrato/${p.id}?v=${encodeURIComponent(p.retrato)}` : null);

export interface MinhaDoacao {
  id: string;
  nome: string;
  cidade: string;
  origem: string;
  diaMarcado: string | null; // data AAAA-MM-DD
  diaId: string | null;
  diasEscolhidos: string[];
  confirmado: boolean;
  doou: boolean;
  doouPeloSite: boolean; // foi a própria pessoa que marcou (pode desfazer)
  nomeNoAgradecimento: boolean | null; // null = ainda não respondeu
  /** "Compartilhe seu momento": a foto que a pessoa mandou para a galeria (só para ela). */
  momento: null | { status: "pendente" | "aprovado" | "recusado"; frase: string; nome: "primeiro" | "anonimo"; url: string };
  chegou: boolean; // o dia marcado é hoje ou já passou: dá para marcar que doou
  passou: boolean; // o dia marcado já passou
  cancelado: boolean;
  transporte: "carona" | "levo" | "conta";
  /** Só aparece depois que a gestão FECHA o carro (12.43). */
  carona: null | { motorista: MotoristaVisto; saida: string; companheiros: string[] };
  /** Recado que a pessoa deixou para a organização (12.45). */
  recado: string;
  caronaCaiu: boolean; // o carro anterior caiu e a organização está procurando outro
  pontoBusca: string; // quem pede carona: onde pediu para ser buscado (vazio = ainda não disse)
  pontoEncontro: string; // ponto de encontro geral dos carros
  /** Passou da carona certa do dia: "espera de carona" (12.43). */
  esperaCarona: boolean;
  /** Pode pedir carona (só quem sai da cidade de saída). */
  podePedirCarona: boolean;
  passageiros: Contato[]; // se leva gente no próprio dia (carro fechado)
  /** Quantos estão no carro dele agora, fechado ou não (para avisar antes de trocar de dia ou cancelar). */
  levaAgora: number;
  vagas: number;
  horaSaida: string; // se vai de carro: que horas sai da cidade de saída no dia da doação
}

export interface MinhaCarona {
  id: string;
  nome: string;
  vagas: number;
  /** 12.52: lugares próprios de um dia (a gestão pode mudar por dia); esses dias não seguem "vagas". */
  vagasDia: Record<string, number>;
  doa: boolean; // também é doador (o dia em que doa aparece no cartão da doação)
  pontoEncontro: string; // ponto de encontro geral dos carros
  /** "A organização combina os dias comigo" (12.43). */
  combinar: boolean;
  /** Fixo: vai em todos os dias (cadastrado pela gestão). */
  fixo: boolean;
  /** escalado = a organização chamou para levar gente; disponivel = disse que pode, ainda sem chamado. */
  dias: {
    diaId: string;
    data: string;
    situacao: "escalado" | "disponivel";
    confirmado: boolean;
    passageiros: Contato[];
    /** Quantos estão no carro agora (fechado ou não). */
    levaAgora: number;
    livres: number;
    saida: string;
    /** Horário que a pessoa disse que sai da cidade de saída nesse dia (editável). */
    hora: string;
  }[];
}

export interface VisaoMinha {
  nome: string;
  doacao: MinhaDoacao | null;
  carona: MinhaCarona | null;
  /** Quando mais de uma pessoa doa com o mesmo WhatsApp (família): os cadastros desse número, para escolher qual ver. */
  cadastros: { id: string; nome: string }[];
  /** Dias da campanha que já chegaram (do mais recente ao mais antigo): para dizer em que dia doou. */
  diasPassados: { id: string; data: string }[];
  /** Quem leva carro (em outros dias ou no dia da doação): a própria foto e o carro, para mudar (12.45). */
  perfil: { id: string; retrato: string | null; veiculo: Veiculo | null } | null;
  diasAbertos: { id: string; data: string; faltam: number; cheio: boolean; semCarona: boolean }[];
  /** Com quem falar na organização: o responsável pelo contato da pessoa ou, se não tiver, o primeiro da lista (12.46). */
  organizacao: Contato | null;
}

const contato = (p: Pessoa, aberto = true): Contato => ({ nome: p.nome, whatsapp: aberto ? p.whatsapp : "" });
const passageiro = (p: Pessoa, aberto = true): Contato => ({ ...contato(p, aberto), ...(p.pontoBusca ? { busca: p.pontoBusca } : {}) });

/** Quem estava no carro quando a gestão fechou (e continua nele). Carro aberto: ninguém ainda. */
function fechadosDoCarro(db: Db, diaId: string, motoristaId: string, atuais: Pessoa[]) {
  const f = db.logistica[diaId]?.carros[motoristaId]?.fechado;
  return f ? atuais.filter((p) => f.passageiros.includes(p.id)) : [];
}

export function montarVisao(db: Db, whatsapp: string, hoje: string, ver?: string): VisaoMinha | null {
  const minhas = acharPorWhatsapp(db, whatsapp);
  if (minhas.length === 0) return null;
  const dataDe = (id: string | null) => db.config.dias.find((d) => d.id === id)?.data ?? null;

  const doadores = minhas.filter((p) => !p.soMotorista);
  // `ver` só escolhe entre os cadastros do próprio número
  const doador = doadores.find((p) => p.id === ver) ?? doadores[0] ?? null;
  let doacao: MinhaDoacao | null = null;
  if (doador) {
    let carona: MinhaDoacao["carona"] = null;
    let passageiros: Contato[] = [];
    let levaAgora = 0;
    let esperaCarona = false;
    const data = dataDe(doador.diaMarcado);
    // Telefones só enquanto o dia não passou: depois disso não há mais o que combinar.
    const aberto = !!data && data >= hoje;
    if (doador.diaMarcado) {
      const r = resumoDoDia(db, doador.diaMarcado);
      const m = r.vaiCom[doador.id];
      if (m) {
        const carro = r.carros.find((c) => c.motorista.id === m.id);
        const fechado = carro ? fechadosDoCarro(db, r.diaId, m.id, carro.passageiros) : [];
        if (carro && fechado.some((p) => p.id === doador.id)) {
          const f = db.logistica[r.diaId]?.carros[m.id]?.fechado;
          carona = {
            motorista: { ...contato(m, aberto), retrato: urlRetrato(m), veiculo: m.veiculo ?? null },
            saida: f?.hora ? `às ${f.hora}` : carro.horario,
            companheiros: fechado.filter((p) => p.id !== doador.id).map((p) => p.nome.split(" ")[0]),
          };
        }
      }
      const meuCarro = r.carros.find((c) => c.motorista.id === doador.id);
      if (meuCarro) {
        levaAgora = meuCarro.passageiros.length;
        passageiros = fechadosDoCarro(db, r.diaId, doador.id, meuCarro.passageiros).map((x) => passageiro(x, aberto));
      }
      esperaCarona = !m && r.carona.espera.includes(doador.id);
    }
    doacao = {
      id: doador.id,
      nome: doador.nome,
      cidade: doador.cidade ?? "",
      origem: doador.origem,
      diaId: doador.diaMarcado,
      diaMarcado: data,
      diasEscolhidos: doador.dias,
      confirmado: doador.confirmado,
      doou: doador.doou,
      doouPeloSite: doador.doou && !!doador.doouPeloSite,
      nomeNoAgradecimento: doador.nomeNoAgradecimento ?? null,
      momento: doador.momento ? { status: doador.momento.status, frase: doador.momento.frase, nome: doador.momento.nome, url: urlMomento(doador.momento) } : null,
      chegou: !!data && data <= hoje,
      passou: !!data && data < hoje,
      cancelado: !!doador.cancelado && !doador.diaMarcado,
      transporte: doador.precisaCarona ? "carona" : doador.daCarona && !doador.vaiPorConta ? "levo" : "conta",
      carona,
      recado: doador.recado ?? "",
      caronaCaiu: !!doador.caronaCaiu && !carona,
      pontoBusca: doador.precisaCarona ? (doador.pontoBusca ?? "") : "",
      pontoEncontro: pontoDeEncontro(db),
      esperaCarona,
      podePedirCarona: saiDaCidadeDeSaida(doador),
      passageiros,
      levaAgora,
      vagas: doador.vagas,
      // 12.50: o mesmo horário que os passageiros veem (carro fechado > horário do dia > padrão).
      horaSaida:
        (doador.diaMarcado && db.logistica[doador.diaMarcado]?.carros?.[doador.id]?.fechado?.hora) ||
        horaDoMotorista(doador, doador.diaMarcado ?? undefined),
    };
  }

  // Quem dá carona em outros dias: o cadastro "só motorista" ou o doador que também se ofereceu.
  const motorista =
    minhas.find((p) => p.soMotorista) ??
    (doador && doador.daCarona && (podeDirigir(doador).length > 0 || doador.diasDirige.length > 0 || !!doador.disponibilidade) ? doador : null);
  let carona: MinhaCarona | null = null;
  if (motorista) {
    const ids = new Set([
      ...podeDirigir(motorista),
      ...motorista.diasDirige,
      ...db.config.dias.filter((d) => fixoNoDia(motorista, d.id)).map((d) => d.id),
    ]);
    carona = {
      id: motorista.id,
      nome: motorista.nome,
      vagas: motorista.vagas,
      vagasDia: motorista.vagasDia ?? {},
      doa: !motorista.soMotorista,
      pontoEncontro: pontoDeEncontro(db),
      combinar: motorista.disponibilidade === "combinar",
      fixo: motorista.disponibilidade === "fixo",
      dias: db.config.dias
        .filter((d) => ids.has(d.id) && d.id !== motorista.diaMarcado && d.data >= hoje)
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((d) => {
          const escalado = motorista.diasDirige.includes(d.id) || fixoNoDia(motorista, d.id);
          const carro = escalado ? resumoDoDia(db, d.id).carros.find((c) => c.motorista.id === motorista.id) : undefined;
          return {
            diaId: d.id,
            data: d.data,
            situacao: escalado ? ("escalado" as const) : ("disponivel" as const),
            confirmado: motorista.diasConfirmados.includes(d.id),
            passageiros: carro ? fechadosDoCarro(db, d.id, motorista.id, carro.passageiros).map((x) => passageiro(x, true)) : [],
            levaAgora: carro?.passageiros.length ?? 0,
            livres: carro?.livres ?? motorista.vagas,
            saida: carro?.horario ?? "",
            hora: motorista.horarios?.[d.id] || motorista.horaSaida || "",
          };
        }),
    };
  }

  // 12.50: foto e carro só para quem de fato leva gente (no dia dele, em outros dias ou a combinar).
  const levaGente = (p: Pessoa) =>
    p.daCarona && p.vagas > 0 && (!p.precisaCarona || !!p.disponibilidade || p.diasDirige.length > 0 || (p.diasPodeDirigir ?? []).length > 0);
  const dono = motorista ?? (doador && levaGente(doador) ? doador : null);
  const resp = (db.responsaveis ?? []).filter((r) => r.whatsapp);
  const meu = (doador?.contato || motorista?.contato || "").trim().toLowerCase();
  const org = resp.find((r) => meu && (r.id === meu || r.nome.trim().toLowerCase() === meu)) ?? resp[0] ?? null;
  const zap = (db.config.whatsappOrganizacao ?? "").replace(/\D/g, "");
  return {
    // 12.46: o responsável da pessoa; senão o WhatsApp da organização (Configurações); senão o primeiro responsável da lista.
    organizacao: org && meu && (org.id === meu || org.nome.trim().toLowerCase() === meu) ? { nome: org.nome, whatsapp: org.whatsapp } : zap ? { nome: "Organização", whatsapp: zap } : org ? { nome: org.nome, whatsapp: org.whatsapp } : null,
    nome: (doador ?? motorista)!.nome,
    doacao,
    carona,
    cadastros: doadores.length > 1 ? doadores.map((p) => ({ id: p.id, nome: p.nome })) : [],
    diasPassados: db.config.dias
      .filter((d) => d.data <= hoje)
      .sort((a, b) => b.data.localeCompare(a.data))
      .map((d) => ({ id: d.id, data: d.data })),
    perfil: dono ? { id: dono.id, retrato: urlRetrato(dono), veiculo: dono.veiculo ?? null } : null,
    diasAbertos: diasPublicos(db, primeiroDiaAberto()).map((d) => ({
      id: d.id,
      data: d.data,
      faltam: Math.max(0, d.meta - d.marcados),
      cheio: d.cheio,
      semCarona: !!d.semCarona,
    })),
  };
}
