# Ajuda: site pronto para campanhas de doação de sangue e plaquetas

Um site para organizar uma campanha de doação de **sangue ou plaquetas** para um parente ou amigo. As pessoas entram pelo
celular, escolhem o dia em que podem ir ao hemocentro, pedem ou oferecem carona e acompanham a própria doação. Você, na
organização, vê tudo numa área só sua: quem vai em cada dia, quem já doou, quem leva quem, e manda as mensagens de WhatsApp
com o texto já pronto.

- Pensado para **celular** e para quem **não é programador**.
- **Grátis** para começar (planos gratuitos do GitHub e da Vercel).
- Os cadastros ficam num armazenamento **privado**, nunca neste repositório.
- Nasceu de uma campanha real (a de um irmão que precisava de plaquetas todos os dias) e já vem com o que ela aprendeu na prática.

> **Guia completo, passo a passo e com soluções de problemas: [COMECE-AQUI.md](COMECE-AQUI.md).**
> **O que mudou em cada versão: [CHANGELOG.md](CHANGELOG.md).**

## Como colocar o seu no ar (resumo)

Leva uns 30 a 40 minutos. Você precisa de um e-mail e de um computador.

### 1. Crie as contas (grátis)

- **GitHub**: [github.com](https://github.com) → *Sign up*. Guarda os arquivos do seu site.
- **Vercel**: [vercel.com](https://vercel.com) → *Sign Up* → *Continue with GitHub*. Coloca o site na internet.

### 2. Faça a sua cópia

Nesta página, clique no botão verde **Use this template** → **Create a new repository**. Dê um nome (por exemplo
`ajuda-maria`), deixe **Private** e confirme.

### 3. Coloque os dados da sua campanha

Na sua cópia, abra o arquivo **`campanha.config.ts`**, clique no lápis (✏️) e troque o que estiver **entre aspas**:
nome da pessoa, "o" ou "a", sangue ou plaquetas, hemocentro e endereço, cidade de saída das caronas e ponto de encontro,
datas, meta por dia, WhatsApp da organização e quem administra. O arquivo explica cada item. Clique em **Commit changes**
para salvar.

### 4. Publique na Vercel

1. Na Vercel: **Add New… → Project** → escolha a sua cópia → **Import**.
2. Em **Environment Variables**, crie a variável `GESTAO_SENHA` com a senha da gestão (mínimo de 10 caracteres,
   por exemplo `casa-azul-rio-2027`).
3. Clique em **Deploy**.

### 5. Ligue o armazenamento dos cadastros

1. No projeto, aba **Storage** → **Create Database** → **Blob**.
2. Escolha acesso **Private** (privado). É importante.
3. Conecte ao projeto e faça um **Redeploy** (em *Deployments*, nos três pontinhos do último deploy).

### 6. Entre na gestão e teste

Abra `https://SEU-SITE.vercel.app/gestao`, entre com o usuário que você pôs em `organizadores` e a senha `GESTAO_SENHA`.
Faça um cadastro de teste pelo celular e apague depois.

### 7. Termine

No `campanha.config.ts`, mude `exemplo: true` para `exemplo: false` e salve. Compartilhe o endereço do site (sem o
`/gestao`) no WhatsApp.

## O que o site faz

**Para quem quer ajudar**
- **Cadastro em etapas curtas** (uma pergunta por tela), para quem vai doar e para quem só quer dar carona. Se a pessoa
  volta ou fecha a tela, o que ela já preencheu não se perde.
- **"Seu lugar está garantido":** quem marca um dia não precisa esperar resposta para ir. A organização confirma pelo
  WhatsApp e manda um lembrete na véspera.
- **Minha doação:** a pessoa entra só com o número de WhatsApp e vê ou muda o dia, avisa que não vai, diz onde quer ser
  buscada e salva a doação na agenda do celular.
- **Caronas:** quem mora longe pede carona; quem tem carro diz quantas vagas tem e em quais dias. Quando a organização
  **fecha o carro**, o passageiro vê o motorista e o carro, o motorista vê quem vai com ele, e cada um tem o contato do outro
  com a mensagem pronta. É ida e volta no mesmo dia.
- **"Já doei":** a própria pessoa marca que doou.
- **Compartilhe seu momento:** quem doou manda uma foto, a organização aprova, e ela aparece na página de agradecimento
  (`/obrigado`) junto com o mural de nomes. Cada foto vira um **cartão para postar** em Stories ou Feed.

**Para a organização (área `/gestao`, boa no celular)**
- **Visão geral:** os dias da campanha, quantos já se cadastraram, quem falta.
- **Confirmar cadastros novos:** uma fila numa tela só. Você vê a mensagem pronta para cada pessoa, toca em *Abrir no
  WhatsApp* e ela já fica marcada como avisada.
- **Avisar quem vai doar:** o lembrete do dia da doação, com o checklist (documento, o que levar, o que evitar), uma pessoa
  por vez.
- **Pessoas:** busca, filtros, edição, cadastro de quem veio por fora do site e planilha para baixar.
- **Motoristas:** escala de quem dirige em cada dia, carros, lugares e quem vai com quem.
- **Agradecimento:** os números da campanha, os nomes de quem já doou (inclusive os que você digita à mão) e os cartões.
- **Configurações:** dias e metas, informações públicas, orientações, caronas, mensagens de WhatsApp, responsáveis e
  cópias de segurança.
- **WhatsApp oficial (opcional):** com a API da Meta ligada, a confirmação do cadastro sai **sozinha** assim que a pessoa
  se cadastra, o lembrete sai na véspera e as respostas aparecem no painel. Sem ligar, tudo continua pela fila manual.
  Passo a passo em [`docs/WHATSAPP-OFICIAL.md`](docs/WHATSAPP-OFICIAL.md).
- **Histórico e Desfazer:** tudo o que alguém fez fica registrado, e a maioria das ações pode ser desfeita.
- **Cópias de segurança** automáticas, com restauração.

## O que dá para personalizar

Tudo parte de **[`campanha.config.ts`](campanha.config.ts)**: a pessoa, o tipo de doação, o local, as **caronas** (dá
para desligar), o ponto de encontro e o horário sugerido de saída, as datas, a meta por dia, o endereço do site, o WhatsApp
da organização e os organizadores. O restante do dia a dia (dias, metas, horários, textos das mensagens, caronas, cópias de
segurança) você muda pelo próprio site, em **Gestão → Configurações**.

---

## Para quem programa

Next.js 16 (App Router), TypeScript, Three.js na página inicial. Os dados ficam em **um único JSON** num store **privado**
do Vercel Blob, com escrita condicional por ETag (duas gravações ao mesmo tempo nunca se atropelam). Sem o Blob conectado,
em desenvolvimento os dados ficam em `.data/db.json` (ignorado pelo git).

```bash
npm install
cp .env.example .env.local   # defina GESTAO_SENHA (mínimo 10 caracteres)
npm run dev                  # site em localhost:3000, gestão em /gestao
```

- **Variáveis**: veja [`.env.example`](.env.example). Só `GESTAO_SENHA` é obrigatória.
- **Textos do site**: montados a partir do `campanha.config.ts` em [`lib/campanha.ts`](lib/campanha.ts) (nome, artigo
  o/a, cidades, doação, endereço). Quando um texto citar a pessoa ou uma cidade, use as constantes de lá em vez de
  escrever o nome no código.
- **Configuração inicial**: `dbInicial()` em [`lib/db.ts`](lib/db.ts) monta dias e orientações a partir do config na
  primeira abertura. Depois disso tudo é editado em Gestão → Configurações e mudar o arquivo não altera o que já foi salvo.
- **Regras de negócio**: [`lib/regras.ts`](lib/regras.ts) (dias, vagas, carros), [`lib/gestao.ts`](lib/gestao.ts) (mensagens
  de WhatsApp, checklist, resumos) e [`app/api/gestao/acao/acoes.ts`](app/api/gestao/acao/acoes.ts) (todas as ações da gestão,
  com histórico e Desfazer).
- **Cuidado com os dados**: os cadastros são dados pessoais. Nunca versione `.data/`, `.env*` nem arquivos exportados.
- **Classes CSS**: não use `ad`, `ads`, `banner` ou `sponsor` como nome de classe. Bloqueadores de anúncio escondem
  elementos com esses nomes (uma janela da gestão ficou invisível e congelou a tela por causa de uma classe `g-ad`).
- Este Next.js tem mudanças em relação ao que a maioria dos modelos conhece: leia `node_modules/next/dist/docs/` antes de
  alterar código.
