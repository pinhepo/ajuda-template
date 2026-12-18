# WhatsApp oficial: confirmação e lembrete automáticos

O site já está preparado para mandar mensagens pelo **WhatsApp Business Platform** (a API oficial da Meta). Enquanto as chaves
da Meta não estiverem na Vercel, **nada muda**: a fila manual “Confirmar cadastros novos” e o “Avisar quem vai doar” continuam
funcionando como hoje.

## O que passa a sair sozinho

| Quando | O que a pessoa recebe | Modelo |
| --- | --- | --- |
| Logo depois do cadastro (doador com dia) | “Recebi seu cadastro, seu lugar está garantido”, dia, local e carona | `cadastro_doador` / `cadastro_doador_carona` |
| Logo depois do cadastro (lista de reserva) | “Você está na lista de reserva, chamo quando abrir vaga” | `cadastro_reserva` |
| Logo depois do cadastro (motorista) | Dias, horário de saída e onde ver os passageiros | `cadastro_motorista` |
| Véspera da doação, às 17h | Lembrete com dia, local, carona e o que levar | `lembrete_doacao` / `lembrete_doacao_carona` |

Também dá para mandar pela gestão, de uma vez: **Confirmar cadastros novos → “Enviar os N pelo WhatsApp oficial”** (fila
atrasada) e **Avisar quem vai doar → “Enviar o lembrete para os N…”**.

Quem falhar (número sem WhatsApp, por exemplo) **continua na fila manual**. Quem responder “parar” deixa de receber mensagens
automáticas. As respostas das pessoas aparecem na Visão geral (“N pessoas responderam”), com um botão para responder.

## Antes de começar: três decisões

1. **Qual número vai mandar as mensagens.** Um número que a campanha usa só para isso, que **receba SMS ou ligação** (para
   verificar) e que **não esteja em outra conta do WhatsApp**. Importante: um número ligado à API **deixa de funcionar no
   aplicativo do celular**, a não ser que a Meta ofereça o modo “coexistência” (usar o app e a API no mesmo número) para o seu
   número. A Meta mostra essa opção no cadastro; se aparecer, dá para usar o número de hoje. Se não, use um número novo.
   As respostas chegam de qualquer jeito no painel (Visão geral → Ver respostas).
2. **Quem é a “empresa” na Meta.** Precisa de um **portfólio empresarial** (Meta Business). Pode ser em nome de uma pessoa ou da
   campanha. Sem verificar a empresa, a Meta limita a **250 pessoas novas por dia** (suficiente para esta campanha; dá para
   verificar depois e subir o limite).
3. **Cartão para o custo.** A Meta cobra por mensagem enviada. São **centavos por mensagem** (o valor exato em reais está na
   [tabela de preços da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)); para umas
   centenas de pessoas o total é pequeno. É preciso cadastrar uma forma de pagamento no WhatsApp Manager.

## Passo a passo na Meta

Os nomes dos menus da Meta mudam de tempos em tempos. Se algo estiver diferente, mande um print que eu ajusto o passo.

1. Em [business.facebook.com](https://business.facebook.com), crie o **portfólio empresarial** (nome, e-mail e dados da empresa).
2. Em [developers.facebook.com](https://developers.facebook.com) → **Criar app** → tipo **Empresa (Business)** → dê o nome da
   campanha → escolha o portfólio do passo 1.
3. No app, adicione o produto **WhatsApp**. Ele cria uma conta do WhatsApp Business (**WABA**).
4. Em **WhatsApp → Configuração da API**, **adicione o seu número**, confirme o código (SMS ou ligação) e defina o **nome de
   exibição** (ex.: o nome da sua campanha). A Meta analisa o nome em minutos ou horas.
5. No **WhatsApp Manager → Configurações de pagamento**, adicione o cartão.
6. Em **Configurações do negócio → Usuários → Usuários do sistema**, crie um usuário do sistema (função *Administrador*),
   **atribua o app e a conta do WhatsApp** a ele com controle total e **gere um token** que **não expira**, marcando as
   permissões `whatsapp_business_management` e `whatsapp_business_messaging`. **Copie o token e guarde: ele só aparece uma vez.**
7. Anote também: o **ID do número de telefone** (em Configuração da API), o **ID da conta do WhatsApp Business** (mesma tela) e
   o **Segredo do app** (Configurações do app → Básico → Mostrar).

## Colocar as chaves na Vercel (os valores nunca vão para o GitHub nem para o chat)

Cada comando abaixo pergunta o valor; cole e aperte Enter. Escolha **Production**.

```bash
vercel env add WHATSAPP_TOKEN production
vercel env add WHATSAPP_PHONE_ID production
vercel env add WHATSAPP_WABA_ID production
vercel env add WHATSAPP_APP_SECRET production
vercel env add WHATSAPP_VERIFY_TOKEN production   # invente uma frase longa qualquer
vercel env add CRON_SECRET production             # invente outra frase longa
```

Depois, **faça um novo deploy** (qualquer commit ou *Redeploy* na Vercel) para as chaves valerem.

## Criar os modelos de mensagem

A Meta só deixa o site puxar conversa com **textos pré-aprovados** (“modelos”). O script abaixo cria os seis de uma vez, com a
categoria correta (*utilidade*), e depois você confere o estado:

```bash
vercel env pull .env.meta --environment production --yes
set -a; source .env.meta; set +a
node --experimental-strip-types scripts/modelos-whatsapp.mjs --criar
node --experimental-strip-types scripts/modelos-whatsapp.mjs      # confere (APPROVED / PENDING)
rm .env.meta
```

A aprovação costuma levar de minutos a um dia. Os textos exatos estão em [`lib/zapModelos.ts`](../lib/zapModelos.ts). Se a Meta
recusar algum, a mensagem de motivo aparece no WhatsApp Manager → Modelos de mensagem; dá para ajustar o texto lá e no arquivo.

## Avisar o site das respostas (webhook)

No app da Meta → **WhatsApp → Configuração** → **Webhook**:

- **URL de retorno de chamada**: `https://SEU-SITE/api/whatsapp/webhook`
- **Token de verificação**: o mesmo texto que você usou em `WHATSAPP_VERIFY_TOKEN`
- Depois de verificar, **assine o campo `messages`**.

Isso faz o site saber quando a mensagem foi **entregue/lida/falhou** e receber as **respostas** das pessoas.

## Ligar

1. Gestão → **Configurações → WhatsApp automático**: deve aparecer “Conectado à Meta”.
2. Digite o **seu** WhatsApp e clique em **Enviar teste** (com os modelos já aprovados).
3. Marque **Confirmar o cadastro sozinho** e **Mandar o lembrete na véspera**.
4. Para a fila atrasada: Visão geral → **Confirmar agora** → **Enviar os N pelo WhatsApp oficial**.

## Se algo der errado

| Sinal | O que costuma ser |
| --- | --- |
| `(190)` | Token errado ou expirado: gere de novo (passo 6) e atualize `WHATSAPP_TOKEN`. |
| `(132001)` | O modelo ainda não existe ou não foi aprovado: rode o script de conferência. |
| `(132000)` / `(132018)` | Variáveis do modelo não batem (texto com quebra de linha, por exemplo). Me avise com o número da pessoa. |
| `(131030)` | Número não autorizado: enquanto o app está em modo de teste, só números cadastrados recebem. |
| `(131026)` | Esse número não tem WhatsApp ou não pode receber agora. A pessoa continua na fila manual. |
| `(131047)` / `(130429)` | Limite de envios da Meta: espere ou verifique a empresa. |

## Privacidade

- O formulário de cadastro avisa que a pessoa receberá mensagens da organização no WhatsApp, e **“parar”** interrompe.
- As mensagens ficam registradas na ficha da pessoa (Histórico) e no resumo de **Configurações → WhatsApp automático**.
- Nenhuma chave fica no repositório; só na Vercel.
