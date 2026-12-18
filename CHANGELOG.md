# Novidades do modelo

## 2.1 (dezembro de 2026)

- **WhatsApp oficial (opcional e desligado por padrão):** confirmação do cadastro e lembrete da véspera automáticos pela
  API da Meta, com seis modelos de mensagem prontos (um script cria todos de uma vez), respostas e estado das mensagens
  (entregue, lida, falhou) no painel, e "parar" para quem não quer receber. Quem falhar continua na fila manual.
  Guia: [`docs/WHATSAPP-OFICIAL.md`](docs/WHATSAPP-OFICIAL.md).
- Os formulários de cadastro avisam que a pessoa vai receber mensagens da organização no WhatsApp.

## 2.0 (dezembro de 2026)

Esta versão traz para o modelo tudo o que a campanha original aprendeu na prática.

**Para quem se cadastra**
- Cadastro em **etapas curtas** (uma pergunta por tela), para doador e para motorista. Se a pessoa volta ou fecha a tela, **o que ela preencheu não se perde**.
- Texto de **"seu lugar está garantido"**: quem marca um dia não precisa esperar resposta para ir.
- **Minha doação** (entra só com o WhatsApp): ver ou mudar o dia, avisar que não vai, dizer onde quer ser buscado, adicionar à agenda do celular.
- **Carro fechado**: quando a organização fecha o carro, o passageiro vê o motorista e o carro, e o motorista vê quem vai com ele. Cada um tem o contato do outro, com mensagem pronta.
- **"Já doei"**: a própria pessoa marca que doou.
- **Compartilhe seu momento**: quem doou pode mandar uma foto (a organização aprova antes), aparecer na página de agradecimento (`/obrigado`) e baixar um **cartão para postar** em Stories ou Feed.

**Para a organização (gestão)**
- **Visão geral** com os dias, quem falta e atalhos.
- **Confirmar cadastros novos**: uma fila numa tela só, com a mensagem pronta para cada pessoa; abrir o WhatsApp já marca como avisado.
- **Avisar quem vai doar**: lembrete do dia da doação com o checklist (documento, o que levar), uma pessoa por vez.
- **Pessoas**, **Motoristas** (escala e carros), **Agradecimento** (números, nomes e cartões da campanha), **Configurações** (dias, orientações, caronas, mensagens, responsáveis, cópias).
- **Histórico** de tudo o que foi feito, com **Desfazer**.
- **Cópias de segurança** automáticas, com restauração, e exportação em planilha.
- Funciona bem no **celular**.

**Mudanças no modelo**
- O `campanha.config.ts` ganhou o endereço do site (`siteUrl`), o ponto de encontro das caronas e o horário sugerido de saída (`"14h30"`).
- Cada organizador entra com a própria senha (`GESTAO_SENHA_<ID>`) ou com a senha compartilhada (`GESTAO_SENHA`).
- O coração da página inicial agora é desenhado pelo próprio site (sem arquivos de modelo 3D).
- Removidos o Pix e o carrinho 3D da versão original.

## 1.0 (dezembro de 2026)

Primeira versão pública: cadastro de doadores e motoristas, escolha de dias, caronas e gestão básica.
