"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { arquivoAgenda, eventoDoacao, linkGoogle, linkOutlook } from "@/lib/agenda";
import type { Contato, MinhaDoacao as Doacao, MotoristaVisto, VisaoMinha } from "@/lib/minha";
import type { InfoPublica } from "@/lib/publico";
import type { Veiculo } from "@/lib/tipos";
import { curta, ddmm, diaDaSemana, hojeSP, linkTel, linkWhats, mascaraFone, normalizarFone, normalizarHora, pontoCurto, primeiroNome, SAIDA_PADRAO, soDigitos } from "@/lib/util";
import { Avatar, reduzirFotoMomento } from "@/components/comum/Retrato";
import CartaoFoto from "./CartaoFoto";
import FaleComOrganizacao from "./FaleComOrganizacao";
import Folha, { OpcaoFolha } from "./Folha";
import { Combinar, Topo, Vagas } from "./Passos";
import PerfilCarro, { type Perfil } from "./PerfilCarro";
import SeletorDias from "./SeletorDias";
import DiasComHora from "./DiasComHora";
import { DigaNaRecepcao } from "./Requisitos";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, DOACAO, DO_PACIENTE, LOCAL_NOME, O_PACIENTE, PELO_PACIENTE, SITE_URL } from "@/lib/campanha";

// 12.45: a tela mostra só o que a pessoa precisa saber. Tudo o que muda fica numa janela só
// ("Mudar ou cancelar" / "Mudar"), com opções grandes, uma de cada vez (pensando nos mais velhos).
type Janela = "doacao" | "dia" | "carona" | "recado" | "cancelar" | "agenda" | "motorista" | "diasCarro" | "perfil" | "parar" | "busca" | "doei" | "momento";

export default function MinhaDoacao({
  inicial,
  info,
  linkInvalido = false,
}: {
  inicial: VisaoMinha | null;
  info: InfoPublica;
  linkInvalido?: boolean;
}) {
  const [visao, setVisao] = useState<VisaoMinha | null>(inicial);
  const [whats, setWhats] = useState("");
  const [erro, setErro] = useState(linkInvalido && !inicial ? "Esse link não vale mais (a organização gerou um novo). Entre com o seu WhatsApp." : "");
  const [ocupado, setOcupado] = useState(false);
  const [janela, setJanela] = useState<Janela | null>(null);
  // 12.50: de onde a janela veio (para o "voltar" não levar a um menu que a pessoa nunca abriu).
  const [origem, setOrigem] = useState<Janela | null>(null);
  const abrir = (j: Janela) => {
    setErro("");
    setOrigem(null);
    setJanela(j);
  };
  const ir = (j: Janela) => {
    setErro("");
    setOrigem(janela);
    setJanela(j);
  };

  async function chamar(metodo: string, corpo?: object) {
    setErro("");
    setOcupado(true);
    try {
      // `ver`: mantém na tela o mesmo cadastro quando o número é de mais de uma pessoa
      const ver = visao?.doacao?.id;
      const trocar = metodo === "GET" ? (corpo as { ver?: string } | undefined)?.ver : undefined;
      const r = await fetch(trocar ? `/api/minha?ver=${encodeURIComponent(trocar)}` : "/api/minha", {
        method: metodo,
        headers: { "content-type": "application/json" },
        body: corpo && metodo !== "GET" ? JSON.stringify(metodo === "PATCH" && ver ? { ver, ...corpo } : corpo) : undefined,
      });
      const b = await r.json().catch(() => ({}));
      if (r.status === 401) {
        setVisao(null);
        setJanela(null); // 12.52: depois de entrar de novo, nenhuma janela antiga volta sozinha
        setErro("Entre de novo com o seu WhatsApp.");
        return false;
      }
      if (!r.ok) throw new Error(b.erro || "Não deu para salvar agora.");
      if (metodo === "DELETE") setVisao(null);
      else setVisao(b.visao);
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para salvar agora.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  if (!visao)
    return (
      <main className="app fluxo">
        <Topo titulo="Minha doação" />
        <form
          className="ticket cartao"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (normalizarFone(whats).length < 10) return setErro("Informe o WhatsApp com DDD.");
            chamar("POST", { whatsapp: normalizarFone(whats) });
          }}
        >
          <h2>Entre com seu WhatsApp</h2>
          <p className="nota">
            Use o mesmo número do cadastro. Você vê o seu dia, se a carona já está definida e pode trocar a data. Quem dá carona vê quem vai no carro e chama cada
            um pelo WhatsApp.
          </p>
          <label className="campo">
            <span>WhatsApp</span>
            <input
              type="tel"
              inputMode="numeric"
              value={whats}
              onChange={(e) => setWhats(mascaraFone(e.target.value))}
              autoComplete="tel-national"
              placeholder="(11) 90000-0000"
              autoFocus
            />
          </label>
          {erro && (
            <p className="erro" role="alert">
              {erro}
            </p>
          )}
          <button type="submit" className="botao" disabled={ocupado}>
            {ocupado ? "Procurando…" : "Entrar"} <span aria-hidden="true">→</span>
          </button>
          <p className="nota centro">
            Ainda não se cadastrou? <Link href="/doar">Quero doar</Link> · <Link href="/carona">Quero dar carona</Link>
          </p>
        </form>
        <div className="rodape-fale">
          <FaleComOrganizacao numero={info.whatsappOrganizacao} />
        </div>
      </main>
    );

  const d = visao.doacao;
  const c = visao.carona;
  const fechar = () => {
    setErro("");
    setJanela(null);
  };
  const feito = async (metodo: string, corpo?: object) => (await chamar(metodo, corpo)) && fechar();

  return (
    <main className="app fluxo minha">
      <Topo titulo="Minha doação" />
      <p className="minha-ola">
        Oi, <b>{primeiroNome(visao.nome)}</b>!
      </p>
      {visao.cadastros.length > 1 && (
        <div className="minha-cadastros" role="group" aria-label="Cadastros deste número">
          <span className="rotulo">Este número tem {visao.cadastros.length} cadastros</span>
          <div>
            {visao.cadastros.map((x) => (
              <button
                key={x.id}
                type="button"
                className={`chip${x.id === d?.id ? " ativo" : ""}`}
                aria-pressed={x.id === d?.id}
                disabled={ocupado}
                onClick={() => {
                  setJanela(null);
                  if (x.id !== d?.id) chamar("GET", { ver: x.id });
                }}
              >
                {primeiroNome(x.nome)}
              </button>
            ))}
          </div>
        </div>
      )}
      {erro && !janela && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}

      {d && <CartaoDoacao d={d} visao={visao} info={info} abrir={abrir} chamar={chamar} ocupado={ocupado} />}
      {c && <CartaoCaronas visao={visao} info={info} abrir={abrir} />}

      {!d && (
        <p className="nota centro">
          Também quer doar? <Link href="/doar">Fazer cadastro de doação</Link>
        </p>
      )}
      {!c && d && d.cidade === "saida" && d.transporte !== "carona" && (
        <p className="nota centro">
          Tem carro? <Link href="/carona">Ofereça carona em outros dias</Link>
        </p>
      )}

      <div className="rodape-fale">
        <FaleComOrganizacao numero={info.whatsappOrganizacao} />
      </div>
      <button type="button" className="g-link sair" onClick={() => chamar("DELETE")}>
        Sair deste número
      </button>

      {janela && (
        <Janelas
          janela={janela}
          key={janela}
          ir={ir}
          origem={origem}
          fechar={fechar}
          visao={visao}
          info={info}
          ocupado={ocupado}
          erro={erro}
          feito={feito}
        />
      )}
    </main>
  );
}

// ---------- Mensagem pronta do motorista para cada passageiro ----------

const quando = (data: string) => {
  const hoje = hojeSP();
  const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const dia = `${diaDaSemana(data)}, ${ddmm(data)}`;
  // 12.52: "no sábado", "no domingo", "na quarta".
  const artigo = /^(s[áa]bado|domingo)/i.test(diaDaSemana(data)) ? "no" : "na";
  return data === hoje ? `hoje (${dia})` : data === amanha ? `amanhã (${dia})` : `${artigo} ${dia}`;
};
const textoCarro = (v: Veiculo | null) => (v ? [v.modelo, v.placa && `placa ${v.placa}`].filter(Boolean).join(", ") : "");

function mensagemMotorista(o: { passageiro: string; motorista: string; data: string; hora: string; ponto: string; busca?: string; veiculo: Veiculo | null }) {
  const carro = textoCarro(o.veiculo);
  return [
    `Olá, ${primeiroNome(o.passageiro)}! Aqui é ${primeiroNome(o.motorista)}.`,
    `Vou ser seu motorista ${quando(o.data)} para a doação de ${DOACAO} ${DO_PACIENTE}.`,
    // Quem disse onde quer ser buscado não precisa ir até o ponto de encontro.
    o.busca ? `Saída de ${CIDADE_DE_SAIDA} às ${o.hora || SAIDA_PADRAO}. Te busco em: ${o.busca}.` : `Saída de ${CIDADE_DE_SAIDA} às ${o.hora || SAIDA_PADRAO}, em ${o.ponto}. Se preferir ser buscado em outro lugar, me diz onde.`,
    carro ? `Vou de ${carro}.` : "",
    "Qualquer dúvida, me chama por aqui.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Mensagem que o passageiro manda para o motorista (ele já diz onde quer ser buscado, se disse). */
function paraMotorista(motorista: string, eu: string, data: string, busca: string) {
  return [
    `Oi, ${primeiroNome(motorista)}! Aqui é ${primeiroNome(eu)}. Vou de carona com você para a doação de ${DOACAO} ${DO_PACIENTE} ${quando(data)}.`,
    busca ? `Pode me buscar em: ${busca}?` : "Onde a gente se encontra?",
  ].join("\n");
}

/** Convite que quem já doou manda para os contatos dele. */
const CONVITE =
  `Doei ${DOACAO} ${PELO_PACIENTE}, no ${LOCAL_NOME}. Ainda falta gente para doar: dá para escolher o dia${CARONAS_ATIVAS ? " e pedir carona" : ""} em ${SITE_URL}`;

/** Lista de quem vai no carro, com "Avisar" (WhatsApp com a mensagem pronta). */
function Passageiros({ lista, data, hora, visao, info, livres }: { lista: Contato[]; data: string; hora: string; visao: VisaoMinha; info: InfoPublica; livres?: number }) {
  return (
    <ul className="passageiros">
      {lista.map((p) => (
        <li key={p.whatsapp + p.nome}>
          <span className="carro-quem">
            <b>{p.nome}</b>
            {p.busca ? <small>Buscar em: {p.busca}</small> : <small className="falta">Ainda não disse onde buscar: o encontro é em {pontoCurto(info.ponto)}.</small>}
          </span>
          {p.whatsapp && (
            <span className="carro-acoes">
              <a
                className="botao botao-mini"
                href={linkWhats(p.whatsapp, mensagemMotorista({ passageiro: p.nome, motorista: visao.nome, data, hora, ponto: info.ponto, busca: p.busca, veiculo: visao.perfil?.veiculo ?? null }))}
                target="_blank"
                rel="noopener noreferrer"
              >
                Avisar ↗
              </a>
              <a className="g-link" href={linkTel(p.whatsapp)}>
                Ligar
              </a>
            </span>
          )}
        </li>
      ))}
      {!!livres && livres > 0 && (
        <li className="nota">
          {livres} {livres === 1 ? "lugar livre" : "lugares livres"}
        </li>
      )}
    </ul>
  );
}

/** Carona pedida e carro ainda não fechado: em que pé está, com recado e conversa com a organização (12.46). */
function StatusCarona({ d, visao, info, abrir }: { d: Doacao; visao: VisaoMinha; info: InfoPublica; abrir: (j: Janela) => void }) {
  const alerta = d.caronaCaiu || d.esperaCarona;
  const meio = d.caronaCaiu ? "A carona caiu: procurando outro motorista" : d.esperaCarona ? "Na fila de espera por um lugar" : "Procurando motorista";
  const org = visao.organizacao;
  return (
    <div className="status-carona">
      <ol className={`carona-passos${alerta ? " alerta" : ""}`}>
        <li className="feito">Pedido recebido</li>
        <li className="agora">{meio}</li>
        <li>Carona confirmada</li>
      </ol>
      <p className="nota">
        Saída por volta das {SAIDA_PADRAO}, da {pontoCurto(info.ponto)}. Quando a carona for confirmada, o motorista e o carro aparecem aqui.
      </p>
      <div className="status-acoes">
        <button type="button" className="botao botao-claro botao-mini" onClick={() => abrir("recado")}>
          {d.recado ? "Mudar recado" : "Deixar um recado"}
        </button>
        {org && (
          <a className="botao botao-claro botao-mini" href={linkWhats(org.whatsapp, `Olá, ${primeiroNome(org.nome)}! Aqui é ${primeiroNome(visao.nome)}, sobre a minha carona para doar no dia ${ddmm(d.diaMarcado!)}.`)} target="_blank" rel="noopener noreferrer">
            Falar com a organização ↗
          </a>
        )}
      </div>
    </div>
  );
}

/** Foto, nome e carro do motorista (o passageiro vê depois que o carro fecha). */
function CartaoMotorista({ m }: { m: MotoristaVisto }) {
  const carro = textoCarro(m.veiculo);
  return (
    <div className="motorista-cartao">
      <Avatar src={m.retrato} nome={m.nome} tam={60} />
      <span>
        <b>{m.nome}</b>
        {carro && <small>{carro}</small>}
      </span>
    </div>
  );
}

// ---------- Cartão da doação ----------

function CartaoDoacao({ d, visao, info, abrir, chamar, ocupado }: { d: Doacao; visao: VisaoMinha; info: InfoPublica; abrir: (j: Janela) => void; chamar: (m: string, c?: object) => Promise<boolean>; ocupado: boolean }) {
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(info.endereco)}`;
  const ativa = !!d.diaMarcado && !d.doou && !d.cancelado;
  return (
    <section className="ticket cartao">
      <header>
        <strong>Sua doação</strong>
        <span className={d.confirmado ? "ok" : ""}>{d.doou ? "Feita ♥" : d.confirmado ? "Confirmada ✓" : d.diaMarcado ? "Marcada" : d.cancelado ? "Cancelada" : "Reserva"}</span>
      </header>

      {d.doou ? (
        <p>Você já doou. Muito obrigado por ajudar {O_PACIENTE}!</p>
      ) : d.diaMarcado ? (
        <>
          <div className="dia-previsto">
            <span className="rotulo">Seu dia</span>
            <b>{ddmm(d.diaMarcado)}</b>
            <span>{diaDaSemana(d.diaMarcado)}</span>
          </div>
          {!d.confirmado && <p className="nota minha-confirma">Seu dia está garantido. A organização confirma o cadastro pelo WhatsApp e manda um lembrete na véspera.</p>}
        </>
      ) : (
        <p>
          {d.cancelado
            ? "Você cancelou a doação. Se puder ir, escolha um dia novo."
            : "Você está na lista de reserva: os dias que escolheu já estão completos. Se abrir vaga, a gente te chama."}
        </p>
      )}

      {!d.doou && d.chegou && (
        <div className="doei-chamada">
          <p>
            <b>Já doou?</b> Conta pra gente: ajuda a organização a saber quem já foi e a agradecer.
          </p>
          <button type="button" className="botao" onClick={() => abrir("doei")}>
            Já doei <span aria-hidden="true">♥</span>
          </button>
        </div>
      )}

      {!d.doou && d.diaMarcado && (
        <ul className="estado">
          <li className={d.transporte !== "carona" || d.carona ? "ok" : d.caronaCaiu || d.esperaCarona ? "alerta" : "espera"}>
            <span className="rotulo">{d.transporte === "levo" ? "Seu carro" : d.transporte === "carona" ? "Carona" : "Ida"}</span>
            <div className="estado-texto">
              {d.transporte === "carona" ? (
                d.carona ? (
                  <>
                    <CartaoMotorista m={d.carona.motorista} />
                    <p>
                      Saída de {CIDADE_DE_SAIDA} {d.carona.saida ? d.carona.saida.replace(/^saída /, "") : `às ${SAIDA_PADRAO}`}, da {pontoCurto(info.ponto)}.
                      {d.carona.companheiros.length > 0 && <> No mesmo carro: {d.carona.companheiros.join(", ")}.</>}
                    </p>
                    {d.carona.motorista.whatsapp && (
                      <div className="minha-contato">
                        <a className="botao" href={linkWhats(d.carona.motorista.whatsapp, paraMotorista(d.carona.motorista.nome, d.nome, d.diaMarcado, d.pontoBusca))} target="_blank" rel="noopener noreferrer">
                          Chamar no WhatsApp ↗
                        </a>
                        <a className="g-link" href={`tel:+55${soDigitos(d.carona.motorista.whatsapp)}`}>
                          Ligar
                        </a>
                      </div>
                    )}
                    {info.recadoCarona && <p className="recado-carona">{info.recadoCarona}</p>}
                  </>
                ) : (
                  <StatusCarona d={d} visao={visao} info={info} abrir={abrir} />
                )
              ) : d.transporte === "levo" ? (
                d.passageiros.length > 0 ? (
                  <>
                    <p>Saída de {CIDADE_DE_SAIDA} às {d.horaSaida || SAIDA_PADRAO}. Quem vai com você:</p>
                    <Passageiros lista={d.passageiros} data={d.diaMarcado} hora={d.horaSaida} visao={visao} info={info} />
                  </>
                ) : (
                  <p>
                    Você vai de carro{d.horaSaida ? `, saindo às ${d.horaSaida}` : ""}. Quem vai com você aparece aqui quando o carro fechar.
                  </p>
                )
              ) : (
                <p>{d.cidade === "destino" ? `Você vai direto, de ${CIDADE_DO_LOCAL}.` : "Você vai por conta própria."}</p>
              )}
            </div>
          </li>
          {d.transporte === "carona" && !d.passou && (
            <li className={d.pontoBusca ? "ok" : "espera"}>
              <span className="rotulo">Te buscar</span>
              <div className="estado-texto">
                <p>
                  {d.pontoBusca ? (
                    <>
                      <b>{d.pontoBusca}</b>.{" "}
                    </>
                  ) : (
                    <>Você ainda não disse onde. Sem isso, o encontro é em {pontoCurto(info.ponto)}. </>
                  )}
                  <button type="button" className="g-link" onClick={() => abrir("busca")}>
                    {d.pontoBusca ? "Trocar" : "Dizer onde me buscar"}
                  </button>
                </p>
              </div>
            </li>
          )}
          <li className="ok">
            <span className="rotulo">Onde</span>
            <div className="estado-texto">
              <a className="onde-link" href={mapa} target="_blank" rel="noopener noreferrer">
                {info.local}
              </a>
              {/* 12.47: mapa na própria tela; tocar abre no Google Maps. */}
              <a className="onde-mapa" href={mapa} target="_blank" rel="noopener noreferrer" aria-label="Abrir no Google Maps">
                <iframe
                  title={`Mapa: ${info.local}`}
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(info.endereco)}&z=16&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  tabIndex={-1}
                />
                <span>Abrir no mapa ↗</span>
              </a>
            </div>
          </li>
          {d.recado && (
            <li className="ok">
              <span className="rotulo">Seu recado</span>
              <div className="estado-texto">
                <p>“{d.recado}”</p>
              </div>
            </li>
          )}
        </ul>
      )}

      {ativa && <DigaNaRecepcao />}

      {d.doou && (
        <div className="doei-feito">
          <MomentoCartao d={d} abrir={abrir} chamar={chamar} ocupado={ocupado} />
          <a className="botao" href={`https://wa.me/?text=${encodeURIComponent(CONVITE)}`} target="_blank" rel="noopener noreferrer">
            Chamar mais alguém <span aria-hidden="true">↗</span>
          </a>
          <p className="nota">
            {d.nomeNoAgradecimento === false ? "Seu nome não aparece no agradecimento da campanha." : "Seu primeiro nome pode aparecer no agradecimento que a campanha publica."}{" "}
            <button type="button" className="g-link" disabled={ocupado} onClick={() => chamar("PATCH", { acao: "nomeAgradecimento", pessoaId: d.id, pode: d.nomeNoAgradecimento === false })}>
              {d.nomeNoAgradecimento === false ? "Pode aparecer" : "Não quero aparecer"}
            </button>
          </p>
          {d.doouPeloSite && (
            <button type="button" className="g-link" disabled={ocupado} onClick={() => chamar("PATCH", { acao: "naoDoei", pessoaId: d.id })}>
              Marquei por engano
            </button>
          )}
        </div>
      )}

      {!d.doou && (
        <div className="minha-botoes">
          {ativa ? (
            <>
              <button type="button" className="botao" onClick={() => abrir("doacao")}>
                Mudar ou cancelar
              </button>
              <button type="button" className="botao botao-claro" onClick={() => abrir("agenda")}>
                Salvar na agenda
              </button>
            </>
          ) : (
            <button type="button" className="botao" onClick={() => abrir("dia")}>
              Escolher um dia
            </button>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- Cartão de quem dá carona em outros dias ----------

function CartaoCaronas({ visao, info, abrir }: { visao: VisaoMinha; info: InfoPublica; abrir: (j: Janela) => void }) {
  const c = visao.carona!;
  const perfil = visao.perfil;
  const carro = textoCarro(perfil?.veiculo ?? null);
  const hora = (x: { saida: string; hora: string }) => (x.saida || x.hora).replace(/^saída /, "").replace(/^às /, "");
  const algumAberto = c.dias.some((d) => d.situacao === "escalado" && d.passageiros.length === 0);
  return (
    <section className="ticket cartao">
      <header>
        <strong>{c.doa ? "Carona em outros dias" : "Suas caronas"}</strong>
      </header>
      {/* Quem dirige: foto, nome, carro e um botão só para ajustar tudo. */}
      <div className="eu-motorista">
        <button type="button" className="eu-motorista-foto" aria-label="Sua foto e o carro" onClick={() => abrir("perfil")}>
          <Avatar src={perfil?.retrato} nome={c.nome} tam={56} />
          {!perfil?.retrato && <span className="mais-foto" aria-hidden="true">+</span>}
        </button>
        <span className="eu-motorista-texto">
          <b>{c.nome}</b>
          {carro ? (
            <small>{carro}</small>
          ) : (
            <button type="button" className="link-texto" onClick={() => abrir("perfil")}>
              Pôr foto e carro
            </button>
          )}
          <small>
            {c.vagas} {c.vagas === 1 ? "lugar" : "lugares"}
          </small>
        </span>
        <button type="button" className="botao-ajustes" onClick={() => abrir("motorista")}>
          {Ic.ajustes}
          <span>Ajustar</span>
        </button>
      </div>

      {c.fixo && <p className="nota">Você leva gente em todos os dias da campanha.</p>}
      {c.combinar && <p className="nota">A organização combina os dias com você pelo WhatsApp.</p>}
      {c.dias.length === 0 ? (
        c.combinar || c.fixo ? null : <p className="nota">Nenhum dia marcado para levar gente.</p>
      ) : (
        <ul className="meus-dias">
          {c.dias.map((d) => (
            <li key={d.diaId} className={d.situacao === "disponivel" ? "talvez" : d.passageiros.length ? "com-gente" : ""}>
              <div className="meus-dias-linha">
                <span className="meus-dias-data">
                  <b>{curta(d.data)}</b>
                  {hora(d) && <small>sai {hora(d)}</small>}
                </span>
                <em>
                  {d.situacao === "disponivel"
                    ? "se precisar, te chamamos"
                    : d.passageiros.length
                      ? `${d.passageiros.length} ${d.passageiros.length === 1 ? "pessoa" : "pessoas"}`
                      : d.confirmado
                        ? "confirmado · sem passageiros ainda"
                        : "sem passageiros ainda"}
                </em>
              </div>
              {d.situacao === "escalado" && d.passageiros.length > 0 && (
                <Passageiros lista={d.passageiros} data={d.data} hora={hora(d)} visao={visao} info={info} livres={d.livres} />
              )}
            </li>
          ))}
        </ul>
      )}
      {algumAberto && <p className="nota">Quem vai com você aparece no dia assim que o carro fechar. Aí é só tocar em “Avisar”.</p>}
    </section>
  );
}

// ---------- Janelas ----------

function AvisoCarro({ n }: { n: number }) {
  return (
    <p className="aviso">
      {n === 1 ? "A pessoa que ia no seu carro fica" : `As ${n} pessoas que iam no seu carro ficam`} sem carona. A organização é avisada.
    </p>
  );
}

const Ic = {
  ajustes: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  ),
  dia: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  ),
  carro: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 16V11l2-5h10l2 5v5M3.5 16h17M7 16v2M17 16v2" />
      <circle cx="8" cy="13" r=".6" fill="currentColor" />
      <circle cx="16" cy="13" r=".6" fill="currentColor" />
    </svg>
  ),
  recado: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M4 5h16v11H9l-5 4z" />
    </svg>
  ),
  foto: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="9" r="4" />
      <path d="M4.5 20c1.5-3.5 4.2-5 7.5-5s6 1.5 7.5 5" strokeLinecap="round" />
    </svg>
  ),
  pino: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  ),
  feito: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.5l2.4 2.4 4.6-5" />
    </svg>
  ),
  nao: (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" />
    </svg>
  ),
  google: (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" />
      <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z" />
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z" />
    </svg>
  ),
  outlook: (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="2" y="5" width="12" height="14" rx="2" fill="#0A64C9" />
      <ellipse cx="8" cy="12" rx="3" ry="3.6" fill="none" stroke="#fff" strokeWidth="1.8" />
      <path d="M14 8h7.5v9H14z" fill="#28A8EA" />
      <path d="M14 8l3.75 3L21.5 8" fill="none" stroke="#fff" strokeWidth="1.2" />
    </svg>
  ),
};

function Janelas({
  janela,
  ir,
  origem,
  fechar,
  visao,
  info,
  ocupado,
  erro,
  feito,
}: {
  janela: Janela;
  ir: (j: Janela) => void;
  origem: Janela | null;
  fechar: () => void;
  visao: VisaoMinha;
  info: InfoPublica;
  ocupado: boolean;
  erro: string;
  feito: (metodo: string, corpo?: object) => Promise<unknown>;
}) {
  const d = visao.doacao;
  const c = visao.carona;
  const msgErro = erro ? (
    <p className="erro" role="alert">
      {erro}
    </p>
  ) : null;

  if (janela === "doacao" && d)
    return (
      <Folha titulo="O que você quer mudar?" aoFechar={fechar}>
        <div className="opcoes-folha">
          <OpcaoFolha icone={Ic.dia} titulo="Trocar de dia" detalhe={d.diaMarcado ? `Agora: ${curta(d.diaMarcado)}` : undefined} onClick={() => ir("dia")} />
          {d.podePedirCarona && d.transporte !== "levo" && (
            <OpcaoFolha
              icone={Ic.carro}
              titulo={d.transporte === "carona" ? "Não preciso mais de carona" : "Preciso de carona"}
              detalhe={d.transporte === "carona" ? "Vou por conta" : `Saída de ${CIDADE_DE_SAIDA} por volta das ${SAIDA_PADRAO}`}
              onClick={() => ir("carona")}
            />
          )}
          {d.transporte === "levo" && <OpcaoFolha icone={Ic.foto} titulo="Minha foto e o carro" detalhe="Para quem vai com você" onClick={() => ir("perfil")} />}
          {d.transporte === "carona" && !d.passou && (
            <OpcaoFolha icone={Ic.pino} titulo={d.pontoBusca ? "Trocar onde me buscam" : "Dizer onde me buscar"} detalhe={d.pontoBusca || `Em ${CIDADE_DE_SAIDA}, para o motorista te achar`} onClick={() => ir("busca")} />
          )}
          <OpcaoFolha icone={Ic.recado} titulo={d.recado ? "Mudar meu recado" : "Deixar um recado"} detalhe="Para a organização ler" onClick={() => ir("recado")} />
          {!d.chegou && visao.diasPassados.length > 0 && (
            <OpcaoFolha icone={Ic.feito} titulo="Já doei em outro dia" detalhe="Conte em que dia foi" onClick={() => ir("doei")} />
          )}
          <OpcaoFolha
            icone={Ic.nao}
            titulo={d.passou ? "Não fui e não vou poder ir" : "Não vou poder ir"}
            detalhe="Seu lugar fica livre para outra pessoa"
            perigo
            onClick={() => ir("cancelar")}
          />
        </div>
      </Folha>
    );

  if (janela === "dia" && d) return <JanelaDia d={d} visao={visao} ocupado={ocupado} erro={msgErro} voltar={d.diaMarcado && !d.cancelado ? () => ir("doacao") : undefined} fechar={fechar} feito={feito} />;

  if (janela === "carona" && d) {
    const pedir = d.transporte !== "carona";
    return (
      <Folha
        titulo={pedir ? "Preciso de carona" : "Não preciso mais de carona"}
        voltar={() => ir("doacao")}
        aoFechar={fechar}
        rodape={
          <button type="button" className="botao" disabled={ocupado} onClick={() => feito("PATCH", { acao: "carona", pessoaId: d.id, precisa: pedir })}>
            {pedir ? "Sim, preciso de carona" : "Sim, vou por conta"}
          </button>
        }
      >
        <p>
          {pedir
            ? `A saída é de ${CIDADE_DE_SAIDA}, por volta das ${SAIDA_PADRAO}, da ${pontoCurto(info.ponto)}. Quem te leva aparece aqui quando o carro fechar.`
            : "Você sai da lista de carona deste dia e vai por conta própria."}
        </p>
        {msgErro}
      </Folha>
    );
  }

  if (janela === "busca" && d) return <JanelaBusca d={d} info={info} ocupado={ocupado} erro={msgErro} voltar={origem ? () => ir(origem) : undefined} fechar={fechar} feito={feito} />;

  if (janela === "momento" && d) return <JanelaMomento d={d} ocupado={ocupado} erro={msgErro} voltar={origem ? () => ir(origem) : undefined} fechar={fechar} feito={feito} />;

  if (janela === "doei" && d) return <JanelaDoei d={d} visao={visao} ocupado={ocupado} erro={msgErro} voltar={origem ? () => ir(origem) : undefined} fechar={fechar} feito={feito} />;

  if (janela === "recado" && d) return <JanelaRecado d={d} ocupado={ocupado} erro={msgErro} voltar={origem ? () => ir(origem) : undefined} fechar={fechar} feito={feito} />;

  if (janela === "cancelar" && d)
    return (
      <Folha
        titulo="Não vou poder ir"
        voltar={() => ir("doacao")}
        aoFechar={fechar}
        rodape={
          <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => feito("PATCH", { acao: "cancelar", pessoaId: d.id })}>
            Sim, cancelar minha doação
          </button>
        }
      >
        <p>
          Seu lugar em <b>{d.diaMarcado && curta(d.diaMarcado)}</b> fica livre para outra pessoa. Se der, escolha outro dia em vez de cancelar.
        </p>
        {d.levaAgora > 0 && <AvisoCarro n={d.levaAgora} />}
        <button type="button" className="g-link" onClick={() => ir("dia")}>
          Prefiro trocar de dia
        </button>
        {msgErro}
      </Folha>
    );

  if (janela === "agenda" && d?.diaMarcado) {
    const e = eventoDoacao({
      data: d.diaMarcado,
      carona: d.transporte === "carona" || d.transporte === "levo",
      hora: d.carona?.saida.match(/\d{1,2}h\d{0,2}/)?.[0] ?? (d.transporte === "levo" ? d.horaSaida : ""),
      local: info.local,
      endereco: info.endereco,
      ponto: info.ponto,
      motorista: d.carona ? `${d.carona.motorista.nome} · ${mascaraFone(d.carona.motorista.whatsapp)}` : undefined,
    });
    return (
      <Folha titulo="Salvar na agenda" aoFechar={fechar}>
        <div className="opcoes-folha">
          <OpcaoFolha icone={Ic.google} titulo="Agenda do Google" detalhe="Gmail e celulares Android" href={linkGoogle(e)} onClick={fechar} />
          <OpcaoFolha icone={Ic.outlook} titulo="Outlook ou Hotmail" href={linkOutlook(e)} onClick={fechar} />
          <OpcaoFolha icone={Ic.dia} titulo="iPhone ou outra agenda" detalhe="Baixa um arquivo de agenda" href={arquivoAgenda(e)} baixar="doacao.ics" onClick={fechar} />
        </div>
      </Folha>
    );
  }

  if (janela === "motorista" && c) {
    const levam = c.dias.reduce((s, x) => s + x.levaAgora, 0);
    return (
      <Folha titulo="O que você quer mudar?" aoFechar={fechar}>
        <div className="opcoes-folha">
          {!c.fixo && <OpcaoFolha icone={Ic.dia} titulo="Dias, horários e lugares" detalhe={`${c.vagas} ${c.vagas === 1 ? "lugar" : "lugares"} no carro`} onClick={() => ir("diasCarro")} />}
          <OpcaoFolha icone={Ic.foto} titulo="Minha foto e o carro" detalhe="Para quem vai com você" onClick={() => ir("perfil")} />
          {!c.fixo && (c.dias.length > 0 || c.combinar) && (
            <OpcaoFolha icone={Ic.nao} titulo="Não posso mais dar carona" detalhe={levam ? `${levam} ${levam === 1 ? "pessoa fica" : "pessoas ficam"} sem carona` : undefined} perigo onClick={() => ir("parar")} />
          )}
        </div>
      </Folha>
    );
  }

  if (janela === "diasCarro" && c) return <JanelaDiasCarro visao={visao} ocupado={ocupado} erro={msgErro} voltar={() => ir("motorista")} fechar={fechar} feito={feito} />;

  if (janela === "perfil" && visao.perfil)
    return <JanelaPerfil visao={visao} ocupado={ocupado} erro={msgErro} voltar={origem ? () => ir(origem) : undefined} fechar={fechar} feito={feito} />;

  if (janela === "parar" && c) {
    const levam = c.dias.reduce((s, x) => s + x.levaAgora, 0);
    return (
      <Folha
        titulo="Não posso mais dar carona"
        voltar={() => ir("motorista")}
        aoFechar={fechar}
        rodape={
          <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => feito("PATCH", { acao: "pararCarona", pessoaId: c.id })}>
            Sim, não posso mais
          </button>
        }
      >
        <p>A organização deixa de te chamar para levar gente.</p>
        {levam > 0 && <AvisoCarro n={levam} />}
        {msgErro}
      </Folha>
    );
  }
  return null;
}

type PropsJanela = { ocupado: boolean; erro: React.ReactNode; voltar?: () => void; fechar: () => void; feito: (m: string, c?: object) => Promise<unknown> };

function JanelaDia({ d, visao, ocupado, erro, voltar, fechar, feito }: PropsJanela & { d: Doacao; visao: VisaoMinha }) {
  const atual = d.cancelado ? null : d.diaId;
  const [escolha, setEscolha] = useState<string[]>(atual ? [atual] : []);
  const dias = visao.diasAbertos.map((x) => ({ id: x.id, data: x.data, meta: 10, marcados: 10 - x.faltam, cheio: x.cheio, semCarona: x.semCarona }));
  return (
    <Folha
      titulo={atual ? "Trocar de dia" : "Escolher um dia"}
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button type="button" className="botao" disabled={ocupado || !escolha[0] || escolha[0] === atual} onClick={() => feito("PATCH", { acao: "trocarDia", pessoaId: d.id, diaId: escolha[0] })}>
          {escolha[0] && escolha[0] !== atual ? `Mudar para ${curta(visao.diasAbertos.find((x) => x.id === escolha[0])?.data ?? "")}` : "Escolha o novo dia"}
        </button>
      }
    >
      <div className="dias-carona-grade">
        <SeletorDias dias={dias} marcados={escolha} aoMudar={setEscolha} modo="doar" unico carona={d.transporte === "carona"} />
      </div>
      {d.levaAgora > 0 && <AvisoCarro n={d.levaAgora} />}
      {erro}
    </Folha>
  );
}

/** Quem pede carona diz onde o motorista pode buscar (ou deixa em branco para usar o ponto de encontro). */
function JanelaBusca({ d, info, ocupado, erro, voltar, fechar, feito }: PropsJanela & { d: Doacao; info: InfoPublica }) {
  const [ponto, setPonto] = useState(d.pontoBusca);
  return (
    <Folha
      titulo="Onde o motorista te busca?"
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button type="button" className="botao" disabled={ocupado || ponto.trim() === d.pontoBusca} onClick={() => feito("PATCH", { acao: "pontoBusca", pessoaId: d.id, ponto: ponto.trim() })}>
          Salvar
        </button>
      }
    >
      <label className="campo">
        <span className="sr-only">Onde o motorista te busca em {CIDADE_DE_SAIDA}</span>
        <input type="text" value={ponto} onChange={(e) => setPonto(e.target.value)} maxLength={120} placeholder="Ex.: em frente à rodoviária, Rua X nº 123" autoFocus />
      </label>
      <p className="nota">Um lugar fácil de achar ajuda o motorista. Em branco, o encontro é na {pontoCurto(info.ponto)}.</p>
      {erro}
    </Folha>
  );
}

/** "Compartilhe seu momento": a foto que vai (depois de aprovada) para a galeria de agradecimento. */
function MomentoCartao({ d, abrir, chamar, ocupado }: { d: Doacao; abrir: (j: Janela) => void; chamar: (m: string, c?: object) => Promise<boolean>; ocupado: boolean }) {
  const m = d.momento;
  const [card, setCard] = useState(false);
  if (!m)
    return (
      <div className="momento-chamada">
        <b>Compartilhe seu momento ♥</b>
        <p>Mande uma foto da sua doação. Com o seu OK, ela entra na galeria de agradecimento e ajuda a chamar mais gente.</p>
        <button type="button" className="botao" onClick={() => abrir("momento")}>
          Mandar minha foto
        </button>
      </div>
    );
  const texto =
    m.status === "aprovado"
      ? `Sua foto está na galeria de agradecimento. Obrigado por ajudar ${O_PACIENTE}!`
      : m.status === "recusado"
        ? "Não conseguimos publicar essa foto. Se quiser, mande outra."
        : "Recebemos sua foto! A organização confere antes de publicar.";
  return (
    <div className={`momento-cartao ${m.status}`}>
      <img src={m.url} alt="Sua foto" width={72} height={72} />
      <div>
        <b>{m.status === "aprovado" ? "Na galeria ♥" : m.status === "recusado" ? "Não publicada" : "Em conferência"}</b>
        <p>{texto}</p>
        <span className="momento-acoes">
          {m.status === "aprovado" && (
            <>
              <button type="button" className="g-link" onClick={() => setCard(true)}>
                Card para postar
              </button>
              <Link className="g-link" href="/obrigado">
                Ver a galeria
              </Link>
            </>
          )}
          <button type="button" className="g-link" onClick={() => abrir("momento")}>
            {m.status === "recusado" ? "Mandar outra" : "Mudar"}
          </button>
          <button
            type="button"
            className="g-link perigo"
            disabled={ocupado}
            onClick={() => {
              if (window.confirm("Tirar sua foto da galeria? Ela é apagada.")) void chamar("PATCH", { acao: "momentoRemover", pessoaId: d.id });
            }}
          >
            Tirar
          </button>
        </span>
      </div>
      {card && <CartaoFoto src={m.url} nome={m.nome === "primeiro" ? primeiroNome(d.nome) : null} frase={m.frase} aoFechar={() => setCard(false)} />}
    </div>
  );
}

function JanelaMomento({ d, ocupado, erro, voltar, fechar, feito }: PropsJanela & { d: Doacao }) {
  const ant = d.momento;
  const [foto, setFoto] = useState<{ dados: string; l: number; a: number } | null>(null); // foto nova; null = a de antes
  const [frase, setFrase] = useState(ant?.frase ?? "");
  const [nome, setNome] = useState<"primeiro" | "anonimo">(ant?.nome ?? "primeiro");
  const [ok, setOk] = useState(!!ant);
  const [lendo, setLendo] = useState(false);
  const [erroFoto, setErroFoto] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  const mostrar = foto?.dados ?? ant?.url ?? null;
  return (
    <Folha
      titulo="Compartilhe seu momento"
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button
          type="button"
          className="botao"
          disabled={ocupado || lendo || !mostrar || !ok}
          onClick={() => feito("PATCH", { acao: "momento", pessoaId: d.id, ...(foto ? { foto: foto.dados, l: foto.l, a: foto.a } : {}), frase, nome, autorizo: ok })}
        >
          {ocupado ? "Enviando…" : ant ? "Salvar" : "Enviar para aprovação"} <span aria-hidden="true">♥</span>
        </button>
      }
    >
      <p className="nota">Uma foto sua no dia da doação. A organização confere antes de publicar na galeria.</p>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setErroFoto("");
          setLendo(true);
          try {
            setFoto(await reduzirFotoMomento(f));
          } catch (x) {
            setErroFoto(x instanceof Error ? x.message : "Não deu para usar essa foto.");
          } finally {
            setLendo(false);
          }
        }}
      />
      <button type="button" className={`momento-foto${mostrar ? " tem" : ""}`} onClick={() => entrada.current?.click()} aria-label={mostrar ? "Trocar a foto" : "Escolher uma foto"}>
        {mostrar ? (
          <img src={mostrar} alt="Prévia da sua foto" />
        ) : (
          <span>
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            {lendo ? "Preparando…" : "Escolher ou tirar uma foto"}
          </span>
        )}
      </button>
      {mostrar && (
        <button type="button" className="link-texto" onClick={() => entrada.current?.click()}>
          Trocar a foto
        </button>
      )}
      {erroFoto && (
        <p className="erro" role="alert">
          {erroFoto}
        </p>
      )}
      <label className="campo">
        <span>
          Uma frase <small className="opcional">(opcional)</small>
        </span>
        <textarea rows={2} maxLength={140} value={frase} placeholder={`Ex.: Doei ${PELO_PACIENTE}. Vem você também!`} onChange={(e) => setFrase(e.target.value)} />
        <small className="momento-conta">{frase.length}/140</small>
      </label>
      <fieldset className="momento-nome">
        <legend>Como seu nome aparece</legend>
        <label>
          <input type="radio" name="momento-nome" checked={nome === "primeiro"} onChange={() => setNome("primeiro")} />
          <span>Meu primeiro nome</span>
        </label>
        <label>
          <input type="radio" name="momento-nome" checked={nome === "anonimo"} onChange={() => setNome("anonimo")} />
          <span>Sem nome</span>
        </label>
      </fieldset>
      <label className="doei-nome">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>
          Autorizo a campanha a publicar esta foto e a frase na galeria de agradecimento (no site e nas redes). Se quem aparece tem menos de 18 anos, o responsável concorda. Posso tirar a
          foto quando quiser.
        </span>
      </label>
      <p className="nota">Evite mostrar outras pessoas, como pacientes e funcionários do hospital.</p>
      {erro}
    </Folha>
  );
}

/** "Já doei": a própria pessoa conta em que dia doou e se o primeiro nome pode aparecer no agradecimento. */
function JanelaDoei({ d, visao, ocupado, erro, voltar, fechar, feito }: PropsJanela & { d: Doacao; visao: VisaoMinha }) {
  const dias = visao.diasPassados;
  const [dia, setDia] = useState(d.diaId && dias.some((x) => x.id === d.diaId) ? d.diaId : (dias[0]?.id ?? ""));
  const [nome, setNome] = useState(true);
  return (
    <Folha
      titulo="Já doei"
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button type="button" className="botao" disabled={ocupado || !dia} onClick={() => feito("PATCH", { acao: "doei", pessoaId: d.id, diaId: dia, nome })}>
          Confirmar que doei <span aria-hidden="true">♥</span>
        </button>
      }
    >
      <label className="campo">
        <span>Em que dia você doou?</span>
        <select value={dia} onChange={(e) => setDia(e.target.value)}>
          {dias.map((x) => (
            <option key={x.id} value={x.id}>
              {diaDaSemana(x.data)}, {ddmm(x.data)}
            </option>
          ))}
        </select>
      </label>
      <label className="doei-nome">
        <input type="checkbox" checked={nome} onChange={(e) => setNome(e.target.checked)} />
        <span>Pode aparecer meu primeiro nome no agradecimento que a campanha publica nas redes</span>
      </label>
      {erro}
    </Folha>
  );
}

function JanelaRecado({ d, ocupado, erro, voltar, fechar, feito }: PropsJanela & { d: Doacao }) {
  const [texto, setTexto] = useState(d.recado);
  return (
    <Folha
      titulo="Recado para a organização"
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button type="button" className="botao" disabled={ocupado || texto.trim() === d.recado} onClick={() => feito("PATCH", { acao: "recado", pessoaId: d.id, texto })}>
          {texto.trim() ? "Salvar recado" : "Apagar recado"}
        </button>
      }
    >
      <label className="campo">
        <span className="sr-only">Recado</span>
        <textarea rows={4} maxLength={300} value={texto} autoFocus onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: moro perto do posto, posso esperar lá; vou com minha filha…" />
      </label>
      {erro}
    </Folha>
  );
}

function JanelaPerfil({ visao, ocupado, erro, voltar, fechar, feito }: PropsJanela & { visao: VisaoMinha }) {
  const p = visao.perfil!;
  const [perfil, setPerfil] = useState<Perfil>({ foto: p.retrato, modelo: p.veiculo?.modelo ?? "", placa: p.veiculo?.placa ?? "" });
  const mudouFoto = perfil.foto !== p.retrato;
  return (
    <Folha
      titulo="Sua foto e o carro"
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button
          type="button"
          className="botao"
          disabled={ocupado}
          onClick={() => feito("PATCH", { acao: "perfil", pessoaId: p.id, veiculo: { modelo: perfil.modelo, placa: perfil.placa }, ...(mudouFoto ? { retrato: perfil.foto } : {}) })}
        >
          Salvar
        </button>
      }
    >
      <PerfilCarro solto valor={perfil} aoMudar={setPerfil} nome={visao.nome} />
      <p className="nota centro">Só quem vai no seu carro vê.</p>
      {erro}
    </Folha>
  );
}

function JanelaDiasCarro({ visao, ocupado, erro, voltar, fechar, feito }: PropsJanela & { visao: VisaoMinha }) {
  const c = visao.carona!;
  const [dias, setDias] = useState<string[]>(c.dias.map((d) => d.diaId));
  const [vagas, setVagas] = useState(c.vagas);
  const [horarios, setHorarios] = useState<Record<string, string>>(Object.fromEntries(c.dias.filter((d) => d.hora).map((d) => [d.diaId, d.hora])));
  const [combinar, setCombinar] = useState(c.combinar);
  const [erroLocal, setErroLocal] = useState("");
  // O dia em que a pessoa doa não entra aqui: no dia da doação ela já vai de carro.
  const diaDoacao = visao.doacao?.diaId ?? null;
  const todos = visao.diasAbertos.filter((x) => x.id !== diaDoacao).map((x) => ({ id: x.id, data: x.data, meta: 10, marcados: 10 - x.faltam, cheio: x.cheio }));
  function salvar() {
    setErroLocal("");
    // Só cobra horário dos dias que aparecem no formulário (hoje, depois das 13h, já não aparece).
    if (!combinar && dias.some((d) => visiveis.has(d) && !normalizarHora(horarios[d] ?? ""))) return setErroLocal(`Diga o horário que sai de ${CIDADE_DE_SAIDA} em cada dia.`);
    // 12.50: "a organização combina comigo" mantém os dias em que já tem gente no carro.
    const comGente = c.dias.filter((x) => x.levaAgora > 0);
    const corpo = combinar
      ? { dias: comGente.map((x) => x.diaId), horarios: Object.fromEntries(comGente.filter((x) => x.hora).map((x) => [x.diaId, x.hora])) }
      : { dias, horarios };
    void feito("PATCH", { acao: "motorista", pessoaId: c.id, vagas, combinar, ...corpo });
  }
  // Quem fica sem carona se salvar assim: dias tirados que já tinham gente no carro (só os que aparecem aqui;
  // hoje depois das 13h não sai) e, com menos lugares, quem passa do novo número (12.52).
  const visiveis = new Set(todos.map((x) => x.id));
  const ficam = combinar ? c.dias.filter((x) => x.levaAgora > 0) : c.dias.filter((x) => dias.includes(x.diaId) || !visiveis.has(x.diaId));
  const sobra = (n: number, dia: string) => (c.vagasDia[dia] !== undefined ? 0 : Math.max(0, n - vagas));
  const perdem =
    c.dias.filter((x) => !ficam.includes(x)).reduce((s, x) => s + x.levaAgora, 0) +
    ficam.reduce((s, x) => s + sobra(x.levaAgora, x.diaId), 0) +
    (visao.doacao?.transporte === "levo" && diaDoacao ? sobra(visao.doacao.levaAgora, diaDoacao) : 0);
  return (
    <Folha
      titulo="Dias, horários e lugares"
      voltar={voltar}
      aoFechar={fechar}
      rodape={
        <button type="button" className="botao" disabled={ocupado} onClick={salvar}>
          Salvar
        </button>
      }
    >
      <Vagas valor={vagas} aoMudar={setVagas} />
      <Combinar valor={combinar} aoMudar={setCombinar} />
      {!combinar && (
        <DiasComHora
          dias={todos}
          marcados={dias}
          horarios={horarios}
          aoMudar={(m, h) => {
            setDias(m);
            setHorarios(h);
          }}
        />
      )}
      {perdem > 0 && <AvisoCarro n={perdem} />}
      {erroLocal && (
        <p className="erro" role="alert">
          {erroLocal}
        </p>
      )}
      {erro}
    </Folha>
  );
}
