export type Periodo = "manha" | "tarde" | "qualquer";

/** De onde a pessoa vem. Vazio nos cadastros antigos. */
/** "saida" = cidade de onde saem as caronas; "local" = cidade do hemocentro; os nomes vêm de campanha.config.ts */
export type Cidade = "" | "saida" | "local" | "outra";

export type Dia = {
  id: string;
  /** Data no formato AAAA-MM-DD */
  data: string;
  /** Quantos doadores são necessários nesse dia (0 = sem meta) */
  meta: number;
  /** Quem confirma os doadores na véspera */
  responsavel: string;
};

export type Bloco = { titulo: string; texto: string };

export type Config = {
  local: string;
  endereco: string;
  horario: string;
  contato: string;
  /** WhatsApp da organização da campanha (só dígitos, com DDD): "fale com a gente" no site */
  whatsappOrganizacao: string;
  /** Orientações mostradas na página pública */
  blocos: Bloco[];
  /** Máximo de doadores por dia (0 = sem limite) */
  maximo: number;
  dias: Dia[];
};

export type Pessoa = {
  id: string;
  criadoEm: string;
  via: "site" | "gestao" | "planilha";
  nome: string;
  /** Só dígitos, com DDD (pode estar vazio em cadastros feitos pela organização) */
  whatsapp: string;
  /** ids dos dias em que a pessoa pode ir */
  dias: string[];
  /** dia em que a pessoa está escalada para doar (cada um doa uma vez só) */
  diaMarcado: string | null;
  /** Não doa: só leva gente de carro. Fica fora da meta e do limite de doadores do dia. */
  soMotorista: boolean;
  /**
   * Dias em que a pessoa leva gente de carro sem doar (pode ser mais de um).
   * Vale para quem só dirige e para o doador com carro que também ajuda em outros dias.
   * O dia da própria doação não entra aqui: nele o doador com carro já aparece como motorista.
   */
  diasDirige: string[];
  /** entre os `diasDirige`, os que a pessoa já confirmou */
  diasConfirmados: string[];
  /** hash do link pessoal ("" = ainda não tem). Nunca o link em si. */
  acesso: string;
  /** reservado para um código de 4 dígitos no "Minha doação" (hash; hoje não é usado) */
  pin: string;
  cidade: Cidade;
  confirmado: boolean;
  doou: boolean;
  precisaCarona: boolean;
  /** transporte ainda não combinado */
  aDefinir: boolean;
  /** Cidade/bairro de onde a pessoa sai */
  origem: string;
  horario: Periodo;
  horarioObs: string;
  temCarro: boolean;
  daCarona: boolean;
  vagas: number;
  /** Quem da organização fez o contato */
  contato: string;
  obs: string;
};

export type CarroDia = {
  periodo: Periodo;
  horario: string;
};

export type LogisticaDia = {
  /** pessoaId -> motoristaId */
  caronas: Record<string, string>;
  /** motoristaId -> ajustes do carro naquele dia */
  carros: Record<string, CarroDia>;
};

export type DB = {
  config: Config;
  pessoas: Pessoa[];
  logistica: Record<string, LogisticaDia>;
};

/** O que a página pública pode saber */
export type InfoPublica = {
  local: string;
  endereco: string;
  horario: string;
  contato: string;
  whatsappOrganizacao: string;
  blocos: Bloco[];
  inicio: string;
  fim: string;
  /** só os dias de hoje em diante */
  /** `cheio`: bateu a meta (ou o máximo) e não aceita mais cadastro pelo site. */
  dias: { id: string; data: string; meta: number; marcados: number; cheio: boolean }[];
};

export type CadastroEntrada = {
  nome: string;
  whatsapp: string;
  dias: string[];
  /** não doa, só leva gente de carro */
  soMotorista?: boolean;
  precisaCarona: boolean;
  aDefinir?: boolean;
  origem?: string;
  horario?: Periodo;
  horarioObs?: string;
  temCarro?: boolean;
  daCarona?: boolean;
  vagas?: number;
  obs?: string;
  // só pela gestão:
  contato?: string;
  diaMarcado?: string | null;
  confirmado?: boolean;
  doou?: boolean;
  diasDirige?: string[];
  /** site: a pessoa ainda não sabe o dia; entra sem data e escolhe depois em "Minha doação" */
  diaIndefinido?: boolean;
  cidade?: Cidade;
  /** site, só para quem é da cidade de saída das caronas */
  transporte?: "carona" | "levo" | "conta";
};

type DiaRef = { id: string; data: string };

/** O que a pessoa vê (e pode mudar) em "Minha doação". Só dados dela e de quem anda no mesmo carro. */
export type MinhaDoacao = {
  nome: string;
  cidade: Cidade;
  soMotorista: boolean;
  doou: boolean;
  diaMarcado: DiaRef | null;
  confirmado: boolean;
  /** como vai: pede carona, leva gente ou vai por conta */
  transporte: "carona" | "levando" | "conta";
  /** quem pede carona: motorista (se já foi escolhido) e a saída */
  carona: { motorista: { nome: string; whatsapp: string } | null; saida: string } | null;
  temCarro: boolean;
  vagas: number;
  /** dias em que leva gente, de hoje em diante (inclui o dia da própria doação) */
  carros: { dia: DiaRef; confirmado: boolean; saida: string; livres: number; passageiros: { nome: string; whatsapp: string }[] }[];
  /** dias de hoje em diante, com a situação de cada um */
  dias: InfoPublica["dias"];
  local: string;
  endereco: string;
  whatsappOrganizacao: string;
  /** orientação de chegada ("Na recepção"), se existir na configuração */
  recepcao: string;
};

/** Mudança pedida pela própria pessoa em "Minha doação". */
export type MudancaMinha =
  | { op: "dia"; dia: string }
  | { op: "carona"; precisa: boolean }
  | { op: "cancelar" }
  | { op: "motorista"; dias: string[]; vagas: number }
  | { op: "parar" };

export type Acao =
  | { tipo: "pessoa.criar"; pessoa: CadastroEntrada }
  | { tipo: "pessoa.editar"; id: string; pessoa: CadastroEntrada }
  | { tipo: "pessoa.remover"; id: string }
  | { tipo: "pessoa.marcar"; id: string; diaId: string | null }
  | { tipo: "pessoa.status"; id: string; confirmado?: boolean; doou?: boolean }
  | { tipo: "motorista.escalar"; id: string; diaId: string; escalado: boolean }
  | { tipo: "motorista.confirmar"; id: string; diaId: string; confirmado: boolean }
  | { tipo: "dia.responsavel"; diaId: string; responsavel: string }
  | { tipo: "config.salvar"; config: Config }
  | { tipo: "carona.atribuir"; diaId: string; pessoaId: string; motoristaId: string | null }
  | { tipo: "carro.ajustar"; diaId: string; motoristaId: string; periodo: Periodo; horario: string };
