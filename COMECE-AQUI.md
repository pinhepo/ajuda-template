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
| Nome da pessoa | `paciente` → `nome` e `sobrenome` | `"Lucas"`, `"Pinheiro"` |
| "o" ou "a" | `paciente` → `artigo` | `"o"` para homem, `"a"` para mulher |
| O que se doa | `doacao` | `"plaquetas"` ou `"sangue"` |
| Hemocentro | `local` → `nome`, `endereco`, `cidade`, `horario`, `contato` | veja o arquivo |
| Tem carona? | `caronas` → `ativas` | `true` (sim) ou `false` (não) |
| Cidade de onde saem os carros | `caronas` → `cidadeDeSaida` | `"Canguçu"` |
| Datas | `inicio` e `fim` | `"2027-03-01"` (ano-mês-dia) |
| Dias sem coleta (feriados) | `semColeta` | `["2027-04-02"]` |
| Meta por dia | `metaPorDia` | `10` |
| WhatsApp da organização | `whatsappOrganizacao` | `"5551999998888"` (55 + DDD + número) |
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
3. Em **Config.**, confira o local, o horário e os dias.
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
4. Se quiser que os links de WhatsApp da gestão usem o endereço novo, crie a variável `SITE_URL` com o endereço completo (`https://ajudemaria.com.br`) e faça um **Redeploy**.

---

## No dia a dia: o que você faz na gestão

Tudo em `seu-site/gestao`. No celular também funciona bem.

- **Geral:** resumo de quantos já se cadastraram e quais dias ainda precisam de gente.
- **Dias:** veja quem vai em cada dia, confirme presença, marque quem **já doou** e organize as caronas (quem leva quem).
- **Pessoas:** lista de todo mundo. Dá para buscar, filtrar, editar, adicionar alguém que veio por fora do site e **mandar mensagem pelo WhatsApp** (o texto já vem pronto).
- **Config.:** muda local, horários, dias abertos e a meta de cada dia.

**Backups:** o site guarda cópias automáticas dos dados. Em **Config.** você baixa uma cópia completa quando quiser, e também pode **restaurar** uma cópia anterior se alguém apagar algo sem querer.

**Quando alguém perde o acesso:** a pessoa entra em "Minha doação" só com o número de WhatsApp que cadastrou. Se ela não lembra qual número usou, procure pelo nome em **Pessoas**.

---

## Deu algum problema?

| O que aconteceu | O que fazer |
|---|---|
| Aparece **"Não deu para carregar os dados"** | O armazenamento não está ligado ou não é **Private**. Refaça o Passo 5 e depois um **Redeploy**. |
| **Não consigo entrar** na gestão | Confira se a senha tem 10 caracteres ou mais, se o usuário é o mesmo de `organizadores` (minúsculas, sem espaço) e se você fez **Redeploy** depois de criar `GESTAO_SENHA`. Ao copiar a senha, cuidado para não levar um espaço junto. |
| O site ainda mostra **"Maria", "Hemocentro de Exemplo"** | Você salvou o arquivo `campanha.config.ts`? Espere 2 minutos. Se continuar, na Vercel abra **Deployments** e veja se o último deploy deu **Ready**. |
| O deploy aparece com **erro vermelho** | Quase sempre é uma vírgula ou aspas que sumiram no `campanha.config.ts`. Abra o arquivo no GitHub, clique em **History** e volte para a versão anterior. |
| Mudei as **datas** no arquivo e nada mudou | Depois que o site começa a ser usado, as datas passam a ser editadas em **Gestão → Config.** O arquivo só vale na primeira vez. |
| Quero **começar do zero** (apagar os testes) | Apague os cadastros de teste em **Pessoas**. Se preferir recomeçar de verdade, crie um novo armazenamento Blob (Passo 5) e conecte ao projeto no lugar do antigo. |

Ficou travado? Tire um print da tela do erro e peça ajuda a alguém de confiança que entenda de computador, mostrando este guia.

Boa campanha! 💛
