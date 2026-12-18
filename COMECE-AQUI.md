# Comece aqui: como colocar o site da sua campanha no ar

Este guia é para quem **não é programador**. Você vai criar um site para organizar doações de **sangue ou plaquetas** para um parente ou amigo: as pessoas escolhem o dia em que podem ir, pedem ou oferecem carona, e você acompanha tudo numa área só sua.

**Quanto custa?** Nada para começar: GitHub e Vercel têm plano gratuito, que costuma bastar para uma campanha de família. Um endereço próprio (tipo `ajudemaria.com.br`) é opcional e custa em torno de R$ 40 por ano.

**Quanto tempo leva?** Uns 30 a 40 minutos na primeira vez.

**O que você precisa:** um computador (de preferência) e um e-mail. Tenha à mão: o nome da pessoa, o nome e o endereço do hemocentro, as datas da campanha e o WhatsApp de quem organiza.

> **Sobre privacidade.** Os nomes e telefones que as pessoas cadastram ficam guardados num armazenamento **privado** da Vercel. Eles **nunca** vão para o GitHub. Mesmo assim, peça só o que é preciso (nome e WhatsApp) e use os dados apenas para a campanha.

---

## Passo 1. Crie suas duas contas (grátis)

1. **GitHub**: entre em [github.com](https://github.com) e clique em **Sign up**. É onde ficam guardados os arquivos do seu site.
2. **Vercel**: entre em [vercel.com](https://vercel.com) e clique em **Sign Up** → **Continue with GitHub**. É quem coloca o site na internet.

Se você já tem as duas, pule para o Passo 2.

## Passo 2. Faça a sua cópia do modelo

1. Abra a página do modelo: **[github.com/pinhepo/ajuda-template](https://github.com/pinhepo/ajuda-template)**.
2. Clique no botão verde **Use this template** → **Create a new repository**.
3. Em **Repository name**, escreva um nome sem espaços, por exemplo `ajuda-maria`.
4. Deixe marcado **Private** (só você vê os arquivos) e clique em **Create repository**.

Pronto: agora você tem uma cópia só sua.

## Passo 3. Coloque os dados da sua campanha

1. Na página da sua cópia, clique no arquivo **`campanha.config.ts`**.
2. Clique no **lápis** (✏️ "Edit this file"), no canto de cima à direita.
3. Troque o que estiver **entre aspas** pelos seus dados. O arquivo explica cada item. Os principais:

| O que trocar | Onde está | Exemplo |
|---|---|---|
| Nome da pessoa | `paciente` → `nome` e `sobrenome` | `"Pedro"`, `"Alves"` |
| "o" ou "a" | `paciente` → `artigo` | `"o"` para homem, `"a"` para mulher |
| O que se doa | `doacao` | `"plaquetas"` ou `"sangue"` |
| Hemocentro | `local` → `nome`, `endereco`, `cidade`, `horario`, `contato` | veja o arquivo |
| Tem carona? | `caronas` → `ativas` | `true` (sim) ou `false` (não) |
| Cidade de onde saem os carros | `caronas` → `cidadeDeSaida` | `"Cidade Vizinha"` |
| Horário sugerido de saída | `caronas` → `saida` | `"14h30"` |
| Ponto de encontro dos carros | `caronas` → `pontoDeEncontro` | `"Praça Central: em frente à prefeitura, Rua Exemplo, 100"` (o que vem antes dos dois-pontos é o nome curto) |
| Datas | `inicio` e `fim` | `"2027-03-01"` (ano-mês-dia) |
| Dias sem coleta (feriados) | `semColeta` | `["2027-04-02"]` |
| Meta por dia | `metaPorDia` | `10` |
| WhatsApp da organização | `whatsappOrganizacao` | `"5511999998888"` (55 + DDD + número) |
| Endereço do site | `siteUrl` | `"https://ajudemaria.com.br"`. Pode deixar `""` enquanto usa o endereço da Vercel |
| Quem administra | `organizadores` | `{ id: "joao", nome: "João da Silva" }` |

> **Dica:** mexa só no que está entre aspas e **não apague** as vírgulas no fim das linhas nem as chaves `{ }`. Se algo der errado, o GitHub deixa desfazer: nada se perde.

4. Quando terminar, clique no botão verde **Commit changes…** e depois em **Commit changes** de novo.

> Deixe `exemplo: true` por enquanto. Você muda para `false` no último passo.

## Passo 4. Coloque o site no ar

1. Entre na Vercel e clique em **Add New… → Project**.
2. Ache a sua cópia (`ajuda-maria`) e clique em **Import**.
3. Antes de publicar, abra a seção **Environment Variables** e crie **uma** variável:
   - **Name:** `GESTAO_SENHA`
   - **Value:** a senha de entrada da gestão. Use **pelo menos 10 caracteres**, de preferência 3 palavras e um número, tipo `casa-azul-rio-2027`. Anote num lugar seguro.
   - Clique em **Add**.
4. Clique em **Deploy** e espere (1 a 2 minutos). Quando aparecer a tela de parabéns, o site já existe, mas ainda **não consegue guardar dados**. É o próximo passo.

## Passo 5. Ligue o armazenamento (onde ficam os cadastros)

1. No seu projeto na Vercel, abra a aba **Storage**.
2. Clique em **Create Database** (ou **Create Store**) e escolha **Blob**.
3. Dê um nome (pode ser `cadastros`) e, **muito importante**, escolha acesso **Private** (privado).
4. Conecte ao projeto (**Connect Project**) deixando marcadas todas as opções de ambiente (Production, Preview e Development).
5. Agora vá em **Deployments**, clique nos três pontinhos **⋯** do deploy mais recente e em **Redeploy**.

Depois de 1 a 2 minutos, o site está pronto e guardando dados.

## Passo 6. Entre na gestão e teste

1. Abra o endereço do seu site (aparece no alto do projeto na Vercel, termina em `.vercel.app`) e coloque `/gestao` no final. Exemplo: `https://ajuda-maria.vercel.app/gestao`.
2. Entre com o **usuário** que você pôs em `organizadores` (por exemplo `organizador`) e a **senha** `GESTAO_SENHA`.
3. Em **Configurações**, confira o local, o horário e os dias.
4. Volte para a página inicial do site no **celular** e faça um cadastro de teste. Depois apague esse cadastro em **Pessoas**.

> Quer que cada organizador tenha a **própria senha**? Na Vercel, em *Environment Variables*, crie `GESTAO_SENHA_` + o id em maiúsculas. Para o id `joao`, o nome é `GESTAO_SENHA_JOAO`. Depois faça um **Redeploy**.

## Passo 7. Tire o aviso de "exemplo" e divulgue

1. Volte ao arquivo `campanha.config.ts` no GitHub, mude `exemplo: true` para `exemplo: false` e salve (**Commit changes**).
2. Em 1 a 2 minutos o aviso amarelo some da gestão.
3. Compartilhe o endereço do site (**sem** o `/gestao`) no WhatsApp, Instagram e onde mais quiser. A prévia do link já sai com o nome da campanha.

**Pronto! 🎉**

---

## Endereço próprio (opcional)

Se quiser `ajudemaria.com.br` em vez de `ajuda-maria.vercel.app`:

1. Compre o domínio em [registro.br](https://registro.br) (para `.com.br`) ou em outro lugar.
2. Na Vercel, abra o projeto → **Settings → Domains**, escreva o domínio e clique em **Add**.
3. A Vercel mostra os registros de DNS para você copiar no painel de quem vendeu o domínio. Pode levar de alguns minutos a algumas horas para funcionar.
4. Depois que o domínio funcionar, escreva o endereço novo em `siteUrl` no arquivo `campanha.config.ts` (por exemplo `"https://ajudemaria.com.br"`). Ele aparece nas imagens para compartilhar e nos links das mensagens de WhatsApp. (Se preferir, crie na Vercel a variável `NEXT_PUBLIC_SITE_URL` com o mesmo valor e faça um **Redeploy**.)

---

## O que o site faz

### Para quem quer ajudar

- **Cadastro em etapas curtas.** Uma pergunta por tela, para quem vai doar e para quem só quer dar carona. Se a pessoa volta ou fecha a tela, o que ela já preencheu **não se perde**.
- **"Seu lugar está garantido".** Quem marca um dia não precisa esperar resposta para ir. A organização confirma o cadastro pelo WhatsApp e manda um lembrete na véspera.
- **Minha doação.** A pessoa entra só com o número de WhatsApp. Ali ela vê o dia marcado, muda de dia, avisa que não vai, diz onde quer ser buscada e salva a doação na agenda do celular.
- **Caronas.** Quem mora longe pede carona; quem tem carro diz quantas vagas tem e em quais dias. Quando a organização **fecha o carro**, o passageiro passa a ver o motorista e o carro, e o motorista vê quem vai com ele. Cada um tem o contato do outro, com a mensagem pronta. É sempre ida e volta no mesmo dia.
- **"Já doei".** A própria pessoa marca que doou.
- **Compartilhe seu momento.** Quem doou pode mandar uma foto em "Minha doação". Você aprova antes (para evitar fotos com paciente, funcionários ou crianças identificáveis) e ela aparece na página de agradecimento, `seu-site/obrigado`, junto com o mural de nomes. Cada foto vira um **cartão para postar** em Stories ou no Feed.

### Para a organização (`seu-site/gestao`)

Funciona no celular também.

- **Visão geral.** Os dias da campanha, quantos já se cadastraram e quais dias ainda precisam de gente. Clique num dia para ver quem vai, marcar quem **já doou** e organizar os carros.
- **Confirmar cadastros novos.** Quando chega gente nova, aparece um aviso amarelo no alto. Ao tocar em **Confirmar agora**, você vê uma fila numa tela só: a lista de pessoas de um lado e, do outro, a mensagem já pronta para a pessoa selecionada. Toque em **Abrir no WhatsApp**: a mensagem abre pronta, a pessoa fica marcada como avisada e a tela passa sozinha para a próxima. Dá para ajustar a mensagem de uma pessoa, pular alguém e mudar o modelo para todos.
- **Avisar quem vai doar.** Dentro de cada dia, o lembrete da doação (com o checklist: documento, o que levar, o que evitar), também uma pessoa por vez. Quem já foi avisado fica marcado.
- **Pessoas.** Lista de todo mundo, com busca e filtros. Dá para editar, adicionar alguém que veio por fora do site, mandar mensagem pelo WhatsApp e baixar a planilha.
- **Motoristas.** Quem dirige em cada dia, quantas vagas, o horário do carro e quem vai com quem. Ao **fechar o carro**, passageiros e motorista passam a se ver em "Minha doação".
- **Agradecimento.** Os números da campanha, os nomes de quem já doou (você pode digitar à mão quem doou fora do site), as fotos para aprovar e os cartões para postar.
- **Configurações.** Dias e metas, informações públicas (local, horário, contato), orientações, caronas, textos das mensagens de WhatsApp, responsáveis (quem acessa a gestão) e cópias de segurança.
- **Histórico e Desfazer.** O botão **Histórico** mostra tudo o que cada pessoa da organização fez, e a maioria das ações pode ser desfeita.

**Cópias de segurança.** O site guarda cópias automáticas dos dados. Em **Configurações → Cópias de segurança** você baixa uma cópia completa quando quiser e também pode **restaurar** uma cópia anterior se alguém apagar algo sem querer.

**Quando alguém perde o acesso.** A pessoa entra em "Minha doação" só com o número de WhatsApp que cadastrou. Se ela não lembra qual número usou, procure pelo nome em **Pessoas**.

**Sem caronas?** Em `campanha.config.ts`, deixe `caronas` → `ativas: false`. O cadastro fica mais curto, o botão de carona some do site e a página de carona deixa de existir. (Na gestão, as telas de carros continuam existindo, só que vazias.)

---

## WhatsApp automático (opcional)

Se quiser que a confirmação do cadastro e o lembrete da véspera saiam **sozinhos**, dá para ligar a API oficial do WhatsApp
da Meta. É um passo extra, com conta na Meta, e **não é preciso para o site funcionar**: sem ele você manda as mensagens
pela fila da gestão, com um toque por pessoa. O passo a passo está em [`docs/WHATSAPP-OFICIAL.md`](docs/WHATSAPP-OFICIAL.md).

## Deu algum problema?

| O que aconteceu | O que fazer |
|---|---|
| Aparece **"Não deu para carregar os dados"** | O armazenamento não está ligado ou não é **Private**. Refaça o Passo 5 e depois um **Redeploy**. |
| **Não consigo entrar** na gestão | Confira se a senha tem 10 caracteres ou mais, se o usuário é o mesmo de `organizadores` (minúsculas, sem espaço) e se você fez **Redeploy** depois de criar `GESTAO_SENHA`. Ao copiar a senha, cuidado para não levar um espaço junto. |
| O site ainda mostra **"Maria", "Hemocentro de Exemplo"** | Você salvou o arquivo `campanha.config.ts`? Espere 2 minutos. Se continuar, na Vercel abra **Deployments** e veja se o último deploy deu **Ready**. |
| O deploy aparece com **erro vermelho** | Quase sempre é uma vírgula ou aspas que sumiram no `campanha.config.ts`. Abra o arquivo no GitHub, clique em **History** e volte para a versão anterior. |
| Mudei as **datas** no arquivo e nada mudou | Depois que o site começa a ser usado, as datas passam a ser editadas em **Gestão → Configurações**. O arquivo só vale na primeira vez. |
| Uma janela da gestão **não aparece** ou a tela parece **congelada** | Quase sempre é uma extensão de bloqueio de anúncios do navegador. Desligue-a para o site da gestão e recarregue. |
| Quero **começar do zero** (apagar os testes) | Apague os cadastros de teste em **Pessoas**. Se preferir recomeçar de verdade, crie um novo armazenamento Blob (Passo 5) e conecte ao projeto no lugar do antigo. |

Ficou travado? Tire um print da tela do erro e peça ajuda a alguém de confiança que entenda de computador, mostrando este guia.

Boa campanha! 💛
