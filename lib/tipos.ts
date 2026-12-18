// Modelo de dados, igual ao do site original (reconstruído a partir do bundle da gestão).

export type Periodo = "manha" | "tarde" | "qualquer";
export type Fonte = "site" | "planilha" | "gestao";
export type Cidade = "saida" | "destino" | "outra";

export interface Dia {
  id: string;
  data: string; // AAAA-MM-DD
  meta: number;
  responsavel: string;
}

export interface Orientacao {
  titulo: string;
  texto: string;
}

export interface Config {
  dias: Dia[];
  local: string;
  endereco: string;
  horario: string;
  contato: string;
  /** WhatsApp da organização (só dígitos): vira o botão "Falar com a organização" no site. */
  whatsappOrganizacao?: string;
  orientacoes: Orientacao[];
  maxPorDia: number; // meta padrão para dias novos
  pontoEncontro?: string; // onde os carros saem na cidade de saída
  assinatura?: string; // nome que assina as mensagens de WhatsApp (ex.: "João")
  modeloMotorista?: string; // texto padrão de "Avisar motorista" (com [NOME], [PASSAGEIROS]…)
  modeloPassageiro?: string; // texto padrão de "Avisar passageiros" (com [NOME], [MOTORISTA], [CONTATO]…)
  zap?: ConfigZap; // WhatsApp oficial: o que sai sozinho
  modeloCadastro?: string; // texto padrão da confirmação do cadastro novo (com [NOME], [DIA]…)
  modeloDoador?: string; // texto padrão do aviso do dia da doação (com [NOME], [CHECKLIST]…)
  checklistDoacao?: string; // itens do checklist do aviso, um por linha (vazio = o padrão do código)
  limiteCarona?: LimiteCarona; // 12.43
  diasNovos?: DiasNovos; // 12.44: como o calendário de "Adicionar dias" escolhe e quanto é a meta
  prazoCarona?: PrazoCarona; // 12.44
  recadoCarona?: string; // 12.44: recado para quem vai de carona (site e mensagem dos passageiros)
  modeloLembrete?: string; // 12.44: texto do lembrete ao doador (com [NOME], [DIA]…)
}

/** Ao adicionar dias por período (12.44): quais dias entram e a meta de fim de semana. A meta dos dias úteis é `maxPorDia`. */
export interface DiasNovos {
  sabado: boolean;
  metaSabado: number;
  domingo: boolean;
  metaDomingo: number;
  feriados: boolean;
}

/** Até quando aceita pedido de carona (12.44): na véspera do dia, até a hora. */
export interface PrazoCarona {
  ativo: boolean;
  hora: string; // "18h"
}

/**
 * Limite de caronas por dia (12.43). Carona certa = base + lugares dos carros do dia;
 * máximo = o maior entre `maximo` e a carona certa. Entre os dois, a pessoa fica em "espera de carona";
 * acima do máximo, o dia não aceita mais quem precisa de carona.
 */
export interface LimiteCarona {
  ativo: boolean;
  base: number; // lugares garantidos sem motorista voluntário (além dos carros fixos)
  maximo: number; // até quantos pedidos aceita, contando a espera, enquanto faltam carros
}

/** Como o motorista está disponível (12.43). Sem valor = "dias" (o de sempre). */
export type Disponibilidade = "fixo" | "dias" | "combinar";

/** Carro do motorista (12.45): tudo opcional. Só os passageiros de carro fechado veem. */
export interface Veiculo {
  /** Modelo e cor, ex.: "Gol prata". */
  modelo: string;
  placa: string;
}

/** Uma mensagem automática enviada pela API oficial do WhatsApp. */
export interface MensagemZap {
  /** Id da mensagem na Meta (wamid…): é por ele que o webhook atualiza o estado. */
  id: string;
  /** Nome do modelo aprovado (ex.: cadastro_doador). */
  modelo: string;
  em: string;
  estado: "enviada" | "entregue" | "lida" | "falhou";
  erro?: string;
  /** Dia a que a mensagem se refere (lembrete). */
  dia?: string;
}

/** Resposta recebida pelo número da campanha. */
export interface RespostaZap {
  id: string;
  em: string;
  texto: string;
  lida?: boolean;
}

/** Liga e desliga o envio automático (só vale se as chaves da Meta estiverem na Vercel). */
export interface ConfigZap {
  /** Confirmação do cadastro logo depois que a pessoa se cadastra. */
  cadastro: boolean;
  /** Lembrete na véspera da doação (roda uma vez por dia no fim da tarde). */
  lembrete: boolean;
}

export interface Pessoa {
  id: string;
  nome: string;
  whatsapp: string; // só dígitos, com DDD
  dias: string[]; // ids dos dias em que pode ir
  diaMarcado: string | null;
  diasDirige: string[];
  diasConfirmados: string[];
  confirmado: boolean;
  doou: boolean;
  soMotorista: boolean;
  precisaCarona: boolean;
  temCarro: boolean;
  daCarona: boolean;
  /** 12.50: no dia em que DOA vai por conta (sem levar o carro), mesmo dando carona em outros dias. */
  vaiPorConta?: boolean;
  aDefinir: boolean;
  vagas: number;
  /** Dias em que pode dirigir (disponível). Escalado de fato = diasDirige. */
  diasPodeDirigir?: string[];
  /** Cancelou a doação pelo site (o cadastro fica guardado). */
  cancelado?: boolean;
  /** Dia em que a carona caiu (motorista saiu ou o carro encheu). Some quando ganha carro de novo. */
  caronaCaiu?: string;
  /** Versão do link pessoal: gerar um link novo invalida os anteriores. */
  linkVersao?: number;
  /** Última vez que a própria pessoa mudou algo pelo site (Minha doação / novo cadastro). */
  mudouPeloSite?: string;
  /** Quem precisa de carona: onde o motorista busca a pessoa na cidade de saída ("em frente à rodoviária"). Vazio = ponto de encontro geral. */
  pontoBusca?: string;
  /** Quando a própria pessoa marcou, pelo site, que doou ("Já doei"). Some se o "doou" for desmarcado. */
  doouPeloSite?: string;
  /** Se o primeiro nome pode aparecer no agradecimento: a pessoa responde ao marcar que doou. Sem valor = ninguém perguntou. */
  nomeNoAgradecimento?: boolean;
  /** Hora padrão que sai da cidade de saída quando dá carona (de preferência entre 14h e 15h), ex.: "14h30". */
  /** Fixo (todos os dias, menos `diasFora`), dias escolhidos ou a combinar com a organização (12.43). */
  disponibilidade?: Disponibilidade;
  /** Fixo: dias em que NÃO vai. */
  diasFora?: string[];
  /** Lugares por dia (id do dia → lugares), quando muda do padrão `vagas`. */
  vagasDia?: Record<string, number>;
  /** Quando passou a precisar de carona (ordem da fila de espera). */
  caronaDesde?: string;
  /** Hora padrão que sai da cidade de saída quando dá carona (sugerido 14h30), ex.: "14h30". */
  horaSaida?: string;
  /** Hora de saída por dia (id do dia → "14h30"): vale para os dias em que dirige ou disse que pode. */
  horarios?: Record<string, string>;
  /** Dias em que a gestão abriu o aviso do dia da doação (checklist) no WhatsApp: id do dia → ISO. */
  avisoDoacao?: Record<string, string>;
  /** Quando a gestão abriu a mensagem de confirmação do cadastro no WhatsApp (some da fila "Confirmar cadastros novos"). */
  avisoCadastro?: string;
  /** WhatsApp oficial (automático): o que foi enviado a esta pessoa e em que pé está (enviada, entregue, lida, falhou). */
  mensagens?: MensagemZap[];
  /** WhatsApp oficial: respostas que a pessoa mandou para o número da campanha. */
  respostas?: RespostaZap[];
  /** Pediu para parar de receber mensagens automáticas (respondeu “parar”). */
  semZap?: boolean;
  /** O que aconteceu com o cadastro (mudanças pelo site, carona que caiu…). Fica fora da observação. */
  historico?: EventoHistorico[];
  origem: string;
  cidade?: Cidade; // novo: cidade de saída
  horario: Periodo;
  horarioObs: string;
  contato: string; // responsável pelo contato
  obs: string;
  /** Recado que a própria pessoa deixa em "Minha doação" (12.45), ex.: onde prefere ser buscada. */
  recado?: string;
  /** Motorista (12.45, opcional): foto guardada à parte (valor = versão, ISO) e o veículo. */
  retrato?: string;
  veiculo?: Veiculo;
  /** "Compartilhe seu momento": foto de quem doou, que só vai à galeria pública depois de aprovada pela gestão. */
  momento?: Momento;
  fonte: Fonte;
  criadoEm: string;
  atualizadoEm?: string;
}

/** Foto do momento da doação. A imagem fica à parte (`momentos/<pid>.txt`); aqui só os dados. */
export interface Momento {
  /** Código público (aleatório) da foto: o que vai na URL da galeria, sem expor o id da pessoa. */
  pid: string;
  frase: string;
  /** Como o nome aparece na galeria: só o primeiro nome ou sem nome. */
  nome: "primeiro" | "anonimo";
  status: "pendente" | "aprovado" | "recusado";
  /** Versão da foto (ISO do último envio): muda o endereço da imagem e derruba o cache. */
  enviadoEm: string;
  /** Largura e altura da foto, para a galeria reservar o espaço antes de carregar. */
  l?: number;
  a?: number;
  moderadoEm?: string;
  moderadoPor?: string;
}

export interface CarroDia {
  periodo?: Periodo;
  horario?: string;
  /** Carro fechado pela gestão (12.43): quando e com quem. Só quem estava na lista vê a carona no site. */
  fechado?: { em: string; passageiros: string[]; hora: string };
}

export interface LogisticaDia {
  caronas: Record<string, string>; // passageiroId -> motoristaId
  carros: Record<string, CarroDia>; // motoristaId -> saída
}

export interface EventoHistorico {
  em: string; // ISO
  texto: string;
  site?: boolean; // feito pela própria pessoa
}

/** Pessoa da organização que cuida do contato com doadores (e responde pelo dia). */
export interface Responsavel {
  id: string;
  nome: string;
  whatsapp: string;
}

/** Quem já doou e a organização cadastrou à mão (antes do site ou fora dele): entra no mural de nomes. */
export interface DoadorManual {
  id: string;
  /** Como aparece no mural (de preferência só o primeiro nome). */
  nome: string;
  /** Dia em que doou (AAAA-MM-DD), se souberem. */
  data?: string;
  criadoEm: string;
  criadoPor?: string;
}

export interface Db {
  versao: number;
  config: Config;
  pessoas: Pessoa[];
  logistica: Record<string, LogisticaDia>;
  responsaveis?: Responsavel[];
  /** Nomes cadastrados à mão pela gestão (mural de agradecimento). */
  manuais?: DoadorManual[];
  /** Total de pessoas que doaram fora do site (inclui as que têm nome em `manuais`). Aparece no contador público. */
  foraDoSite?: number;
}

export interface Copia {
  id: string;
  criadaEm: string;
  motivo: string;
  pessoas: number;
}

/** Linha do histórico geral da gestão (12.44). */
export interface EntradaHistorico {
  id: string;
  em: string; // ISO
  usuario: string;
  tipo: string; // tipo da ação
  texto: string; // o que mudou, em português
  marca: string; // impressão digital do banco logo depois (para saber se ainda dá para desfazer)
  desfeitaEm?: string;
}
