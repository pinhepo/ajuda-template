/**
 * ============================================================
 *  COMECE POR AQUI: os dados da SUA campanha
 * ============================================================
 *
 *  Este é o único arquivo que você precisa editar para o site ficar com a cara da sua campanha.
 *  Mexa só no que está entre aspas "assim" (ou nos números e listas). Não apague as vírgulas
 *  no fim das linhas nem as chaves { }. Se errar, é só desfazer: nada se perde.
 *
 *  Depois de editar, salve (no GitHub: botão verde "Commit changes"). O site se atualiza sozinho em
 *  1 ou 2 minutos.
 *
 *  Tudo o que muda no dia a dia (dias, metas, locais, quem está cadastrado, caronas) você faz
 *  depois, pelo próprio site, na área de gestão. Aqui ficam só os dados de partida.
 */

export const campanha = {
  /**
   * Quando você terminar de personalizar tudo, mude para false.
   * Enquanto estiver true, a área de gestão mostra um aviso lembrando que ainda são textos de exemplo.
   */
  exemplo: true,

  // ----------------------------------------------------------
  // 1. PARA QUEM É A CAMPANHA
  // ----------------------------------------------------------
  paciente: {
    /** Primeiro nome, como todo mundo chama. Aparece nos títulos do site. */
    nome: "Maria",
    /** Sobrenome (pode deixar "" se preferir não mostrar). */
    sobrenome: "Silva",
    /** "o" se for homem ("o Pedro"), "a" se for mulher ("a Maria"). */
    artigo: "a",
  },

  /**
   * Nome do site (aparece no topo e na aba do navegador).
   * Deixe "" para o site montar sozinho, por exemplo: "Ajude a Maria".
   */
  nomeDoSite: "",

  /** O que vocês estão pedindo: "plaquetas" ou "sangue". */
  doacao: "plaquetas",

  /**
   * Frase grande da página inicial. Deixe "" para o site montar sozinho,
   * por exemplo: "A Maria precisa de plaquetas todos os dias".
   */
  tituloDaHome: "",

  /**
   * Endereço público do site, sem barra no fim (ex.: "https://ajudemaria.com.br").
   * Pode deixar "": na Vercel o site usa sozinho o endereço do projeto (termina em .vercel.app).
   * Preencha quando você ligar um domínio próprio. Aparece nas imagens para compartilhar e nos links das mensagens.
   */
  siteUrl: "",

  // ----------------------------------------------------------
  // 2. ONDE SE DOA
  // ----------------------------------------------------------
  local: {
    /** Nome do hemocentro ou banco de sangue. */
    nome: "Hemocentro de Exemplo",
    /** Endereço completo (o botão "abrir no mapa" usa isso). */
    endereco: "Rua Exemplo, 123, Centro, Sua Cidade - UF",
    /** Só a cidade onde fica o local. */
    cidade: "Sua Cidade",
    /** Dias e horários de atendimento. Confirme com o hemocentro. */
    horario: "Segunda a sexta, das 8h às 16h. Confirme o horário por telefone antes de ir. Fim de semana não tem coleta.",
    /** Telefone/e-mail do hemocentro, para quem tiver dúvida de saúde. */
    contato: "(00) 0000-0000",
    /** O que o doador deve falar na recepção. Deixe "" se não houver nada de especial. (Dá para mudar depois na gestão.) */
    recepcao: "Avise que a doação é para a Maria Silva.",
  },

  // ----------------------------------------------------------
  // 3. CARONAS (opcional)
  // ----------------------------------------------------------
  caronas: {
    /**
     * true  = o site organiza caronas de uma cidade até o hemocentro.
     * false = sem caronas: o cadastro fica mais curto e os botões de carona somem.
     */
    ativas: true,
    /** Cidade de onde saem os carros. */
    cidadeDeSaida: "Cidade Vizinha",
    /** Horário sugerido de saída dos carros, no formato "14h30". A gestão pode ajustar um carro por vez. */
    saida: "14h30",
    /**
     * Ponto de encontro das caronas. O que vem ANTES dos dois-pontos é o nome curto (usado nas frases:
     * "saída da Praça Central"); depois dos dois-pontos, o endereço. Dá para mudar depois em Gestão → Configurações.
     */
    pontoDeEncontro: "Praça Central: em frente à prefeitura, Rua Exemplo, 100, Centro",
  },

  // ----------------------------------------------------------
  // 4. QUANDO
  // ----------------------------------------------------------
  /** Primeiro dia da campanha, no formato ANO-MÊS-DIA. */
  inicio: "2027-03-01",
  /** Último dia da campanha. */
  fim: "2027-04-02",
  /** Em quais dias da semana há coleta: 0 = domingo, 1 = segunda, 2 = terça ... 6 = sábado. */
  diasDaSemana: [1, 2, 3, 4, 5],
  /** Datas em que NÃO há coleta (feriados, por exemplo), no formato ANO-MÊS-DIA. */
  semColeta: ["2027-04-02"],
  /** Quantas pessoas vocês querem por dia. Quando bate esse número, o dia fecha para novos cadastros. */
  metaPorDia: 10,

  // ----------------------------------------------------------
  // 5. CONTATO DA ORGANIZAÇÃO
  // ----------------------------------------------------------
  /**
   * WhatsApp de quem organiza a campanha, só números, com 55 + DDD + número.
   * Exemplo: "5551999998888". Deixe "" para esconder o botão "Falar com a organização".
   */
  whatsappOrganizacao: "",

  // ----------------------------------------------------------
  // 6. QUEM ADMINISTRA O SITE
  // ----------------------------------------------------------
  /**
   * As pessoas que vão entrar na área de gestão (endereço do seu site + /gestao).
   * "id" é o nome de usuário (minúsculo, sem espaço nem acento). "nome" aparece nos registros.
   * A senha NÃO fica aqui: você cria na Vercel, na hora de publicar (o guia explica).
   */
  organizadores: [
    { id: "organizador", nome: "Organização" },
    // { id: "joao", nome: "João da Silva" },
  ],
};
