"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import FaleComOrganizacao from "@/components/FaleComOrganizacao";
import { diaExtenso, diaNumero, formatarWhats, linkWhats, soDigitos } from "@/lib/format";
import type { MinhaDoacao, MudancaMinha } from "@/lib/types";
import { ComoVai, Local, SalvarNaAgenda } from "./Pronto";
import { CampoWhats, GradeDias, Vagas, validaWhats } from "./passos";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, DOACAO, SAIDA_PADRAO } from "@/lib/campanha";

type Estado = { tipo: "carregando" } | { tipo: "entrar" } | { tipo: "pessoa"; p: MinhaDoacao };

async function chamar(metodo: string, corpo?: unknown) {
  const r = await fetch("/api/minha", {
    method: metodo,
    headers: corpo ? { "content-type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  return { r, j };
}

export default function MinhaDoacaoApp({ whatsappOrganizacao }: { whatsappOrganizacao: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [entradaLigada, setEntradaLigada] = useState(true);
  const [linkInvalido, setLinkInvalido] = useState(false);

  useEffect(() => {
    setLinkInvalido(new URLSearchParams(window.location.search).get("link") === "invalido");
    chamar("GET")
      .then(({ j }) => {
        setEntradaLigada(j.entrada !== false);
        setEstado(j.pessoa ? { tipo: "pessoa", p: j.pessoa } : { tipo: "entrar" });
      })
      .catch(() => setEstado({ tipo: "entrar" }));
  }, []);

  const sair = async () => {
    await chamar("DELETE").catch(() => undefined);
    setEstado({ tipo: "entrar" });
  };

  if (estado.tipo === "carregando") return <p className="m-ajuda m-carregando">Abrindo…</p>;
  if (estado.tipo === "entrar") {
    return (
      <Entrar
        ligada={entradaLigada}
        linkInvalido={linkInvalido}
        whatsappOrganizacao={whatsappOrganizacao}
        aoEntrar={(p) => setEstado({ tipo: "pessoa", p })}
      />
    );
  }
  return <Painel p={estado.p} atualizar={(p) => setEstado({ tipo: "pessoa", p })} sair={sair} voltarAoLogin={() => setEstado({ tipo: "entrar" })} whatsappOrganizacao={whatsappOrganizacao} />;
}

// ---------- entrar com o WhatsApp ----------

function Entrar({
  ligada,
  linkInvalido,
  whatsappOrganizacao,
  aoEntrar,
}: {
  ligada: boolean;
  linkInvalido: boolean;
  whatsappOrganizacao: string;
  aoEntrar: (p: MinhaDoacao) => void;
}) {
  const [whats, setWhats] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [escolher, setEscolher] = useState<{ id: string; nome: string }[] | null>(null);

  useEffect(() => {
    try {
      const guardado = sessionStorage.getItem("lht_whats");
      if (guardado) {
        setWhats(guardado);
        sessionStorage.removeItem("lht_whats");
      }
    } catch {
      /* sem sessionStorage */
    }
  }, []);

  const entrar = async (id?: string) => {
    setErro("");
    if (!validaWhats(whats)) return setErro("Informe o WhatsApp com DDD.");
    setEnviando(true);
    try {
      const { r, j } = await chamar("POST", { whatsapp: soDigitos(whats), id });
      if (!r.ok) throw new Error(j.erro || "Não deu para entrar agora. Tente de novo.");
      if (j.escolher) return setEscolher(j.escolher);
      if (j.pessoa) return aoEntrar(j.pessoa);
      throw new Error("Não deu para entrar agora. Tente de novo.");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para entrar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="m-passo">
      <Link className="m-voltar" href="/" aria-label="Voltar para o início">
        <span aria-hidden="true">←</span>
      </Link>
      <h1 className="m-titulo">Minha doação</h1>
      {linkInvalido && (
        <p className="m-erro" role="alert">
          Esse link não funciona mais. Entre com o seu WhatsApp ou peça um novo para a organização.
        </p>
      )}
      {!ligada ? (
        <p className="m-ajuda">Entrar com o WhatsApp está indisponível agora. Fale com a organização.</p>
      ) : escolher ? (
        <>
          <p className="m-ajuda">Esse número tem mais de um cadastro. Quem é você?</p>
          <div className="m-opcoes">
            {escolher.map((e) => (
              <button key={e.id} type="button" className="m-opcao" onClick={() => void entrar(e.id)} disabled={enviando}>
                <span>
                  <b>{e.nome}</b>
                </span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
        </>
      ) : (
        <form
          className="m-form"
          onSubmit={(e) => {
            e.preventDefault();
            void entrar();
          }}
        >
          <p className="m-ajuda">Digite o WhatsApp que você usou no cadastro para ver o seu dia, a carona e mudar o que precisar.</p>
          <CampoWhats valor={whats} aoMudar={setWhats} rotulo="Seu WhatsApp" />
          {erro && (
            <p className="m-erro" role="alert">
              {erro}
            </p>
          )}
          <button type="submit" className="m-botao" disabled={enviando}>
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>
      )}
      <div className="m-rodape-acoes">
        <Link className="m-link" href="/doar">
          Ainda não me cadastrei
        </Link>
        <FaleComOrganizacao numero={whatsappOrganizacao} />
      </div>
    </section>
  );
}

// ---------- a pessoa logada ----------

type Confirmando = "cancelar" | "parar" | null;

function Painel({
  p,
  atualizar,
  sair,
  voltarAoLogin,
  whatsappOrganizacao,
}: {
  p: MinhaDoacao;
  atualizar: (p: MinhaDoacao) => void;
  sair: () => void;
  voltarAoLogin: () => void;
  whatsappOrganizacao: string;
}) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [trocando, setTrocando] = useState(false);
  const [novoDia, setNovoDia] = useState<string[]>([]);
  const [editandoCarro, setEditandoCarro] = useState(false);
  const [diasCarro, setDiasCarro] = useState<string[]>([]);
  const [vagas, setVagas] = useState(p.vagas || 3);
  const [confirmando, setConfirmando] = useState<Confirmando>(null);

  const aplicar = useCallback(
    async (m: MudancaMinha, ok: string) => {
      setErro("");
      setAviso("");
      setSalvando(true);
      try {
        const { r, j } = await chamar("PATCH", m);
        if (r.status === 401) return voltarAoLogin();
        if (!r.ok) throw new Error(j.erro || "Não deu para salvar agora. Tente de novo.");
        atualizar(j.pessoa);
        setAviso(ok);
        window.scrollTo({ top: 0, behavior: "smooth" });
        setTrocando(false);
        setEditandoCarro(false);
        setConfirmando(null);
        setNovoDia([]);
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.");
      } finally {
        setSalvando(false);
      }
    },
    [atualizar, voltarAoLogin],
  );

  const doador = !p.soMotorista;
  const daCidadeDeSaida = p.cidade === "saida" || p.cidade === "";
  const atual = p.diaMarcado;
  // dias que a pessoa pode escolher para doar: os abertos, menos o atual
  const abertos = p.dias.filter((d) => !d.cheio && d.id !== atual?.id);
  const diasParaCarro = p.dias.filter((d) => d.id !== atual?.id);

  const abrirEdicaoCarro = () => {
    setDiasCarro(p.carros.map((c) => c.dia.id).filter((id) => id !== atual?.id));
    setVagas(p.vagas || 3);
    setEditandoCarro(true);
    setErro("");
  };

  return (
    <section className="m-passo m-minha">
      <div className="m-minha-topo">
        <Link className="m-voltar" href="/" aria-label="Voltar para o início">
          <span aria-hidden="true">←</span>
        </Link>
        <button type="button" className="m-link-botao" onClick={sair}>
          Sair deste número
        </button>
      </div>
      <h1 className="m-titulo">Oi, {p.nome}</h1>

      {aviso && (
        <p className="m-ok" role="status">
          {aviso}
        </p>
      )}
      {erro && (
        <p className="m-erro" role="alert">
          {erro}
        </p>
      )}

      {doador && (
        <div className="m-bloco m-cartao">
          <span className="m-rotulo">{atual ? "Seu dia marcado" : "Seu dia"}</span>
          {atual ? (
            <>
              <p className="m-dia-grande">{diaExtenso(atual.data)}</p>
              <p className={`m-status${p.doou || p.confirmado ? " ok" : ""}`}>
                {p.doou ? "Doação registrada. Obrigado!" : p.confirmado ? "Confirmado pela organização ✓" : "Ainda não confirmado: a organização confirma com você na véspera."}
              </p>
            </>
          ) : (
            <p>Você ainda não tem dia marcado.</p>
          )}
          {!p.doou && (
            <div className="m-acoes">
              {atual && <SalvarNaAgenda p={p} />}
              <button type="button" className="m-botao m-botao-claro" onClick={() => (setTrocando((v) => !v), setNovoDia([]), setErro(""))}>
                {trocando ? "Fechar" : atual ? "Trocar de dia" : "Escolher um dia"}
              </button>
            </div>
          )}
          {trocando && !p.doou && (
            <div className="m-troca">
              <p className="m-ajuda">
                {atual ? "Trocar de dia tira você da carona de agora e zera a confirmação." : "Escolha o dia em que vai doar."}
              </p>
              {abertos.length === 0 ? (
                <p className="m-ajuda">Nenhum outro dia aberto agora.</p>
              ) : (
                <GradeDias dias={abertos} escolhidos={novoDia} alternar={(id) => setNovoDia([id])} />
              )}
              <button
                type="button"
                className="m-botao"
                disabled={salvando || novoDia.length === 0}
                onClick={() => void aplicar({ op: "dia", dia: novoDia[0] }, "Pronto, o dia foi trocado.")}
              >
                {salvando ? "Salvando…" : novoDia.length ? `Ir em ${diaNumero(p.dias.find((d) => d.id === novoDia[0])?.data ?? "")}` : "Escolha um dia"}
              </button>
            </div>
          )}
        </div>
      )}

      {doador && CARONAS_ATIVAS && (
        <div className="m-bloco m-cartao">
          <span className="m-rotulo">Carona</span>
          {p.transporte === "carona" ? (
            p.carona?.motorista ? (
              <>
                <ComoVai p={p} />
                <a className="m-botao m-botao-claro" href={linkWhats(p.carona.motorista.whatsapp, `Oi, ${p.carona.motorista.nome.split(" ")[0]}! Vou de carona com você para doar ${DOACAO}.`)} target="_blank" rel="noopener noreferrer">
                  Falar com {p.carona.motorista.nome.split(" ")[0]}
                </a>
              </>
            ) : (
              <>
                <p>
                  <b>Ainda procurando motorista.</b>
                </p>
                <p className="m-pequeno">Assim que tiver carro para você, aparece aqui. As caronas saem de {CIDADE_DE_SAIDA} {p.carona?.saida ?? SAIDA_PADRAO}.</p>
              </>
            )
          ) : p.transporte === "levando" ? (
            <ComoVai p={p} />
          ) : (
            <p>{daCidadeDeSaida ? "Você vai por conta própria." : `Você vai por conta própria. As caronas saem de ${CIDADE_DE_SAIDA}.`}</p>
          )}
          {p.transporte === "carona" && !p.doou && (
            <button type="button" className="m-link-botao" disabled={salvando} onClick={() => void aplicar({ op: "carona", precisa: false }, "Combinado: você não precisa mais de carona.")}>
              Não preciso mais de carona
            </button>
          )}
          {p.transporte === "conta" && daCidadeDeSaida && !p.doou && (
            <button type="button" className="m-botao m-botao-claro" disabled={salvando} onClick={() => void aplicar({ op: "carona", precisa: true }, "Pedido feito: a organização procura um motorista.")}>
              Preciso de carona
            </button>
          )}
        </div>
      )}

      {p.temCarro && (
        <div className="m-bloco m-cartao">
          <span className="m-rotulo">Você leva gente de carro</span>
          <p>
            <b>{p.vagas}</b> {p.vagas === 1 ? "vaga" : "vagas"} · saída de {CIDADE_DE_SAIDA} {SAIDA_PADRAO}
          </p>
          {p.carros.length === 0 && <p className="m-pequeno">Você ainda não tem dias de carona marcados.</p>}
          <ul className="m-carros">
            {p.carros.map((c) => (
              <li key={c.dia.id}>
                <header>
                  <b>{diaExtenso(c.dia.data)}</b>
                  <small>{c.confirmado ? "confirmado ✓" : "a confirmar"}</small>
                </header>
                {c.passageiros.length === 0 ? (
                  <p className="m-pequeno">Ninguém ainda · {c.livres} {c.livres === 1 ? "vaga livre" : "vagas livres"}</p>
                ) : (
                  <>
                    <ul className="m-passageiros">
                      {c.passageiros.map((x) => (
                        <li key={x.whatsapp + x.nome}>
                          <span>{x.nome}</span>
                          {x.whatsapp ? (
                            <a href={linkWhats(x.whatsapp, `Oi, ${x.nome.split(" ")[0]}! Sou o(a) motorista da sua carona.`)} target="_blank" rel="noopener noreferrer">
                              {formatarWhats(x.whatsapp)} ↗
                            </a>
                          ) : (
                            <small>sem WhatsApp</small>
                          )}
                        </li>
                      ))}
                    </ul>
                    <p className="m-pequeno">
                      {c.livres} {c.livres === 1 ? "vaga sobra" : "vagas sobram"}
                    </p>
                  </>
                )}
              </li>
            ))}
          </ul>
          {!editandoCarro ? (
            <div className="m-acoes">
              <button type="button" className="m-botao m-botao-claro" onClick={abrirEdicaoCarro}>
                Editar dias e vagas
              </button>
              <button type="button" className="m-link-botao perigo" onClick={() => setConfirmando("parar")}>
                Parar de dar carona
              </button>
            </div>
          ) : (
            <div className="m-troca">
              <span className="m-rotulo">Vagas no carro</span>
              <Vagas valor={vagas} aoMudar={setVagas} />
              <span className="m-rotulo">Dias em que leva{atual ? " (o dia da sua doação já entra)" : ""}</span>
              <GradeDias
                dias={diasParaCarro}
                escolhidos={diasCarro}
                alternar={(id) => setDiasCarro((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]))}
                legenda="marcados"
              />
              <div className="m-acoes">
                <button
                  type="button"
                  className="m-botao"
                  disabled={salvando || (diasCarro.length === 0 && !atual)}
                  onClick={() => void aplicar({ op: "motorista", dias: diasCarro, vagas }, "Pronto, a carona foi atualizada.")}
                >
                  {salvando ? "Salvando…" : "Salvar"}
                </button>
                <button type="button" className="m-botao m-botao-claro" onClick={() => setEditandoCarro(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {confirmando === "parar" && (
            <div className="m-confirma" role="alertdialog" aria-label="Confirmar">
              <p>
                <b>Parar de dar carona?</b> Quem estava no seu carro volta a ficar sem carona.
              </p>
              <div className="m-acoes">
                <button type="button" className="m-botao m-perigo" disabled={salvando} onClick={() => void aplicar({ op: "parar" }, "Você parou de dar carona.")}>
                  Sim, parar
                </button>
                <button type="button" className="m-botao m-botao-claro" onClick={() => setConfirmando(null)}>
                  Voltar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <Local p={p} />

      {doador && atual && !p.doou && (
        <div className="m-bloco">
          {confirmando !== "cancelar" ? (
            <button type="button" className="m-link-botao perigo" onClick={() => setConfirmando("cancelar")}>
              Cancelar minha doação
            </button>
          ) : (
            <div className="m-confirma" role="alertdialog" aria-label="Confirmar">
              <p>
                <b>Cancelar a doação de {diaExtenso(atual.data)}?</b> Você sai do dia e da carona. Seu cadastro continua na lista, e você pode escolher outro dia quando quiser.
              </p>
              <div className="m-acoes">
                <button type="button" className="m-botao m-perigo" disabled={salvando} onClick={() => void aplicar({ op: "cancelar" }, "Doação cancelada. Se mudar de ideia, escolha um dia.")}>
                  Sim, cancelar
                </button>
                <button type="button" className="m-botao m-botao-claro" onClick={() => setConfirmando(null)}>
                  Voltar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="m-rodape-acoes">
        <FaleComOrganizacao numero={whatsappOrganizacao || p.whatsappOrganizacao} />
      </div>
    </section>
  );
}
