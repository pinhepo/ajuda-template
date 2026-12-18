// Modelos (templates) do WhatsApp oficial. Sem importações: serve ao site e ao script que cria os modelos na Meta.
//
// A Meta só deixa uma empresa puxar conversa com um texto JÁ APROVADO (modelo). Cada {{n}} é preenchido na hora do envio.
// Regras da Meta que valem aqui: o texto não começa nem termina com variável; o valor de uma variável não pode ter
// quebra de linha, tabulação nem mais de 4 espaços seguidos; precisa haver texto suficiente em volta das variáveis.
// Os nomes só podem ter letras minúsculas, números e "_".

export interface ModeloZap {
  nome: string;
  idioma: "pt_BR";
  categoria: "UTILITY";
  /** Texto do corpo, com {{1}}, {{2}}… */
  corpo: string;
  /** Um exemplo por variável (a Meta pede para aprovar). */
  exemplos: string[];
  /** Para o guia: o que vai em cada variável. */
  variaveis: string[];
}

export interface TextosDaCampanha {
  /** nome da campanha, ex.: "Ajude a Maria" */
  campanha: string;
  /** "plaquetas" ou "sangue" */
  doacao: string;
  /** "a Maria" / "o João" */
  oPaciente: string;
}

export function modelosZap(t: TextosDaCampanha): ModeloZap[] {
  const abre = `Oi, {{1}}! Aqui é a organização da campanha ${t.campanha}.`;
  const sai = "Se não puder ir, é só responder esta mensagem.";
  const fecha = `Muito obrigado por ajudar ${t.oPaciente}!`;
  const exNome = "Maria";
  const exDia = "segunda, 21/12";
  const exLocal = "Hemocentro de Exemplo · Rua Exemplo, 123, Centro, Sua Cidade - UF";
  const exSite = "seusite.com.br/minha";
  const exCarona = "Sua carona é com Carlos, WhatsApp (00) 99999-0000. Saída de Cidade Vizinha às 14h30, em frente à praça.";
  return [
    {
      nome: "cadastro_doador",
      idioma: "pt_BR",
      categoria: "UTILITY",
      corpo: `${abre}\n\nRecebi o seu cadastro: sua doação de ${t.doacao} está marcada para {{2}}. Seu lugar está garantido.\n\nLocal: {{3}}\n\nNa véspera eu te mando um lembrete com o que levar. Para ver ou mudar o seu dia: {{4}}\n\n${sai}\n\n${fecha}`,
      exemplos: [exNome, exDia, exLocal, exSite],
      variaveis: ["primeiro nome", "dia (ex.: segunda, 21/12)", "local e endereço", "endereço da página Minha doação"],
    },
    {
      nome: "cadastro_doador_carona",
      idioma: "pt_BR",
      categoria: "UTILITY",
      corpo: `${abre}\n\nRecebi o seu cadastro: sua doação de ${t.doacao} está marcada para {{2}}. Seu lugar está garantido.\n\nLocal: {{3}}\n\nCarona: {{4}}\n\nNa véspera eu te mando um lembrete com o que levar. Para ver ou mudar o seu dia: {{5}}\n\n${sai}\n\n${fecha}`,
      exemplos: [exNome, exDia, exLocal, exCarona, exSite],
      variaveis: ["primeiro nome", "dia", "local e endereço", "situação da carona em uma linha", "endereço da página Minha doação"],
    },
    {
      nome: "cadastro_reserva",
      idioma: "pt_BR",
      categoria: "UTILITY",
      corpo: `${abre}\n\nRecebi o seu cadastro para doar ${t.doacao}. O dia que você escolheu já estava completo, então você está na lista de reserva: eu te chamo assim que abrir vaga.\n\nSe preferir, dá para escolher outro dia em {{2}}\n\n${fecha}`,
      exemplos: [exNome, exSite],
      variaveis: ["primeiro nome", "endereço da página Minha doação"],
    },
    {
      nome: "cadastro_motorista",
      idioma: "pt_BR",
      categoria: "UTILITY",
      corpo: `${abre}\n\nRecebi o seu cadastro para dar carona: {{2}}\n\nQuando o carro fechar, quem vai com você aparece em {{3}} e eu também aviso por aqui.\n\nMuito obrigado por levar o pessoal e ajudar ${t.oPaciente}!`,
      exemplos: [exNome, "segunda, 21/12; terça, 22/12. Saída de Cidade Vizinha por volta das 14h30.", exSite],
      variaveis: ["primeiro nome", "dias e horário de saída", "endereço da página Minha doação"],
    },
    {
      nome: "lembrete_doacao",
      idioma: "pt_BR",
      categoria: "UTILITY",
      corpo: `Oi, {{1}}! Passando para lembrar da sua doação de ${t.doacao} em {{2}}.\n\nLocal: {{3}}\n\nPara levar e conferir antes de sair: {{4}}\n\nQuem decide se pode doar é a triagem do banco de sangue. Se tiver qualquer imprevisto, responda esta mensagem.\n\n${fecha}`,
      exemplos: [exNome, exDia, exLocal, "documento com foto; ter dormido bem; estar bem alimentado; beber bastante água"],
      variaveis: ["primeiro nome", "dia", "local e endereço", "o que levar (itens separados por “;”)"],
    },
    {
      nome: "lembrete_doacao_carona",
      idioma: "pt_BR",
      categoria: "UTILITY",
      corpo: `Oi, {{1}}! Passando para lembrar da sua doação de ${t.doacao} em {{2}}.\n\nLocal: {{3}}\n\nCarona: {{4}}\n\nPara levar e conferir antes de sair: {{5}}\n\nQuem decide se pode doar é a triagem do banco de sangue. Se tiver qualquer imprevisto, responda esta mensagem.\n\n${fecha}`,
      exemplos: [exNome, exDia, exLocal, exCarona, "documento com foto; ter dormido bem; estar bem alimentado; beber bastante água"],
      variaveis: ["primeiro nome", "dia", "local e endereço", "situação da carona em uma linha", "o que levar (itens separados por “;”)"],
    },
  ];
}
