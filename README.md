# Ajuda: site pronto para campanhas de doação de sangue e plaquetas

Um site para organizar uma campanha de doação de **sangue ou plaquetas** para um parente ou amigo. As pessoas entram pelo
celular, escolhem o dia em que podem ir ao hemocentro, pedem ou oferecem carona e acompanham a própria doação. Você, na
organização, vê tudo numa área só sua: quem vai em cada dia, quem já doou, quem leva quem, e manda as mensagens de WhatsApp.

- Pensado para **celular** e para quem **não é programador**.
- **Grátis** para começar (planos gratuitos do GitHub e da Vercel).
- Os cadastros ficam num armazenamento **privado**, nunca neste repositório.

> **Guia completo, com todos os detalhes e soluções de problemas: [COMECE-AQUI.md](COMECE-AQUI.md).**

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
nome da pessoa, "o" ou "a", sangue ou plaquetas, hemocentro e endereço, datas, meta por dia, WhatsApp da organização e quem
administra. O arquivo explica cada item. Clique em **Commit changes** para salvar.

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

Abra `https://SEU-SITE.vercel.app/gestao`, entre com o usuário que você pôs em `organizadores` e a senha `GESTAO_SENHA`. Faça um
cadastro de teste pelo celular e apague depois.

### 7. Termine

No `campanha.config.ts`, mude `exemplo: true` para `exemplo: false` e salve. Compartilhe o endereço do site (sem o
`/gestao`) no WhatsApp.

## O que dá para personalizar

Tudo parte de **[`campanha.config.ts`](campanha.config.ts)**: a pessoa, o tipo de doação, o local, as **caronas** (dá
para desligar), as datas, a meta por dia, o WhatsApp e os organizadores. O restante do dia a dia (dias, metas, horários,
caronas, cópias de segurança) você muda pelo próprio site, em **Gestão → Configurações**.

---

## Para quem programa

Next.js 16 (App Router), TypeScript, Three.js na página inicial. Os dados ficam em **um único JSON** num store **privado**
do Vercel Blob, com escrita condicional por ETag. Sem o Blob conectado, em desenvolvimento os dados ficam em `.data/db.json`
(ignorado pelo git).

```bash
npm install
cp .env.example .env.local   # defina GESTAO_SENHA (mínimo 10 caracteres)
npm run dev                  # gestão em /gestao
```

- **Variáveis**: veja [`.env.example`](.env.example). Só `GESTAO_SENHA` é obrigatória.
- **Textos do site**: montados a partir do `campanha.config.ts` em [`lib/campanha.ts`](lib/campanha.ts). O arquivo
  define só o ponto de partida. Na primeira abertura os dias e o local vão para o banco.
- **Cuidado com os dados**: os cadastros são dados pessoais. Nunca versione `.data/`, `.env*` nem arquivos exportados.
- Este Next.js tem mudanças em relação ao que a maioria dos modelos conhece: leia `node_modules/next/dist/docs/` antes de alterar código.

## Licença

[MIT](LICENSE): use, copie e adapte à vontade.
