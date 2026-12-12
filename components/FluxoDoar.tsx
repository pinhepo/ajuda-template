"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { soDigitos } from "@/lib/format";
import type { Cidade, InfoPublica, MinhaDoacao } from "@/lib/types";
import Pronto from "./Pronto";
import { CampoTexto, CampoWhats, GradeDias, Isca, Moldura, Opcao, Vagas, validaWhats } from "./passos";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL } from "@/lib/campanha";

type Transporte = "carona" | "levo" | "conta";
type Passo = "cidade" | "transporte" | "contato" | "dias";

// Sem caronas na campanha, o cadastro pula as perguntas de cidade e de transporte.

/** Cadastro para doar: um passo por tela. */
export default function FluxoDoar({ info }: { info: InfoPublica }) {
  const router = useRouter();
  const [passo, setPasso] = useState<Passo>(CARONAS_ATIVAS ? "cidade" : "contato");
  const [cidade, setCidade] = useState<Cidade>("");
  const [transporte, setTransporte] = useState<Transporte | null>(null);
  const [vagas, setVagas] = useState(3);
  const [nome, setNome] = useState("");
  const [whats, setWhats] = useState("");
  const [dias, setDias] = useState<string[]>([]);
  const [indefinido, setIndefinido] = useState(false);
  const [isca, setIsca] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [jaTem, setJaTem] = useState(false);
  const [pronta, setPronta] = useState<MinhaDoacao | null | undefined>(undefined);

  const daSaida = cidade === "saida";
  const passos: Passo[] = !CARONAS_ATIVAS ? ["contato", "dias"] : daSaida ? ["cidade", "transporte", "contato", "dias"] : ["cidade", "contato", "dias"];
  const n = passos.indexOf(passo) + 1;
  // antes de escolher a cidade ainda não dá para saber se são 3 ou 4 passos: começa pelo maior
  const total = CARONAS_ATIVAS && cidade === "" ? 4 : passos.length;
  const voltar = n > 1 ? () => (setErro(""), setPasso(passos[n - 2])) : undefined;
  const avancar = () => (setErro(""), setPasso(passos[n]));

  // dia que bateu a meta fecha: some da grade (a pessoa pode entrar sem dia, como reserva)
  const abertos = info.dias.filter((d) => !d.cheio);
  const escolhidos = dias.filter((id) => abertos.some((d) => d.id === id));

  const alternarDia = (id: string) => {
    setIndefinido(false);
    setDias((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  };

  const escolherCidade = (c: Cidade) => {
    setCidade(c);
    if (c !== "saida") setTransporte("conta");
    else if (transporte === "conta") setTransporte(null);
    setErro("");
    setPasso(c === "saida" ? "transporte" : "contato");
  };

  const continuarContato = () => {
    if (nome.trim().length < 2) return setErro("Informe o seu nome.");
    if (!validaWhats(whats)) return setErro("Informe o WhatsApp com DDD.");
    avancar();
  };

  const enviar = async () => {
    setErro("");
    setJaTem(false);
    if (!indefinido && escolhidos.length === 0) return setErro("Escolha pelo menos um dia ou marque que ainda não sabe.");
    setEnviando(true);
    try {
      const r = await fetch("/api/cadastro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tipo: "doar",
          nome,
          whatsapp: soDigitos(whats),
          cidade,
          transporte: daSaida ? transporte : "conta",
          vagas,
          dias: indefinido ? [] : escolhidos,
          diaIndefinido: indefinido,
          site: isca,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.jaTemCadastro) {
          setJaTem(true);
          try {
            sessionStorage.setItem("lht_whats", whats);
          } catch {
            /* sem sessionStorage: a pessoa digita o número de novo */
          }
        }
        throw new Error(j.erro || "Não deu para enviar agora. Tente de novo.");
      }
      setPronta(j.pessoa ?? null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para enviar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  };

  if (pronta !== undefined) {
    if (pronta) return <Pronto p={pronta} tipo="doar" />;
    return (
      <section className="m-passo m-pronto">
        <p className="m-selo">Pronto!</p>
        <h1 className="m-titulo">Recebemos o seu cadastro</h1>
        <Link className="m-botao" href="/">
          Voltar ao início
        </Link>
      </section>
    );
  }

  const Erro = () =>
    erro ? (
      <div className="m-erro" role="alert">
        <p>{erro}</p>
        {jaTem && (
          <button type="button" className="m-botao" onClick={() => router.push("/minha")}>
            Ver minha doação
          </button>
        )}
      </div>
    ) : null;

  if (passo === "cidade") {
    return (
      <Moldura passo={n} total={total} aoVoltar={voltar} titulo="De onde você vem?">
        <div className="m-opcoes">
          <Opcao rotulo={CIDADE_DE_SAIDA} detalhe={`tem carona até ${CIDADE_DO_LOCAL || "o local"}`} aoEscolher={() => escolherCidade("saida")} marcada={cidade === "saida"} />
          {CIDADE_DO_LOCAL && <Opcao rotulo={CIDADE_DO_LOCAL} aoEscolher={() => escolherCidade("local")} marcada={cidade === "local"} />}
          <Opcao rotulo="Outra cidade" aoEscolher={() => escolherCidade("outra")} marcada={cidade === "outra"} />
        </div>
      </Moldura>
    );
  }

  if (passo === "transporte") {
    return (
      <Moldura passo={n} total={total} aoVoltar={voltar} titulo="Como você vai?" avisoSaida>
        <div className="m-opcoes">
          <Opcao
            rotulo="Preciso de carona"
            marcada={transporte === "carona"}
            aoEscolher={() => {
              setTransporte("carona");
              avancar();
            }}
          />
          <Opcao rotulo="Vou de carro e posso levar gente" marcada={transporte === "levo"} aoEscolher={() => setTransporte("levo")} />
          <Opcao
            rotulo="Vou por conta"
            marcada={transporte === "conta"}
            aoEscolher={() => {
              setTransporte("conta");
              avancar();
            }}
          />
        </div>
        {transporte === "levo" && (
          <div className="m-bloco">
            <span className="m-rotulo">Quantas vagas sobram no carro?</span>
            <Vagas valor={vagas} aoMudar={setVagas} />
            <button type="button" className="m-botao" onClick={avancar}>
              Continuar
            </button>
          </div>
        )}
      </Moldura>
    );
  }

  if (passo === "contato") {
    return (
      <Moldura passo={n} total={total} aoVoltar={voltar} titulo="Seu nome e WhatsApp" ajuda="A organização confirma com você pelo WhatsApp na véspera." avisoSaida={daSaida}>
        <form
          className="m-form"
          onSubmit={(e) => {
            e.preventDefault();
            continuarContato();
          }}
        >
          <CampoTexto rotulo="Seu nome" valor={nome} aoMudar={setNome} autoComplete="name" />
          <CampoWhats valor={whats} aoMudar={setWhats} />
          <Isca valor={isca} aoMudar={setIsca} />
          <Erro />
          <button type="submit" className="m-botao">
            Continuar
          </button>
        </form>
      </Moldura>
    );
  }

  return (
    <Moldura passo={n} total={total} aoVoltar={voltar} titulo="Em quais dias você pode ir?" ajuda="Marque quantos quiser. A gente escolhe o dia em que mais precisam de gente." avisoSaida={daSaida}>
      {abertos.length === 0 ? (
        <p className="m-ajuda">Todos os dias já bateram a meta. Você pode entrar na lista de reserva e escolher o dia depois.</p>
      ) : (
        <GradeDias dias={abertos} escolhidos={escolhidos} alternar={alternarDia} />
      )}
      <button type="button" className={`m-link-botao${indefinido ? " on" : ""}`} aria-pressed={indefinido} onClick={() => (setDias([]), setIndefinido((v) => !v))}>
        {indefinido ? "✓ Ainda não sei o dia (escolho depois)" : "Ainda não sei o dia"}
      </button>
      <div className="m-fixo-grupo">
        <Erro />
        <button type="button" className="m-botao" disabled={enviando || (!indefinido && escolhidos.length === 0)} onClick={() => void enviar()}>
          {enviando ? "Enviando…" : "Enviar"}
        </button>
      </div>
    </Moldura>
  );
}
