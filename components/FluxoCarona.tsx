"use client";

import Link from "next/link";
import { useState } from "react";
import { soDigitos } from "@/lib/format";
import type { InfoPublica, MinhaDoacao } from "@/lib/types";
import Pronto from "./Pronto";
import { CampoTexto, CampoWhats, GradeDias, Isca, Moldura, Vagas, validaWhats } from "./passos";

type Passo = "nome" | "whats" | "vagas" | "dias";
const PASSOS: Passo[] = ["nome", "whats", "vagas", "dias"];

/** "Quero dar carona": passos curtos para quem leva gente da cidade de saída das caronas. */
export default function FluxoCarona({ info }: { info: InfoPublica }) {
  const [passo, setPasso] = useState<Passo>("nome");
  const [nome, setNome] = useState("");
  const [whats, setWhats] = useState("");
  const [vagas, setVagas] = useState(3);
  const [dias, setDias] = useState<string[]>([]);
  const [isca, setIsca] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [pronta, setPronta] = useState<{ pessoa: MinhaDoacao | null; junto: boolean } | null>(null);

  const n = PASSOS.indexOf(passo) + 1;
  const voltar = n > 1 ? () => (setErro(""), setPasso(PASSOS[n - 2])) : undefined;
  const avancar = () => (setErro(""), setPasso(PASSOS[n]));
  const alternar = (id: string) => setDias((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  const Erro = () => (erro ? <p className="m-erro" role="alert">{erro}</p> : null);

  const enviar = async () => {
    setErro("");
    if (dias.length === 0) return setErro("Escolha pelo menos um dia em que pode levar gente.");
    setEnviando(true);
    try {
      const r = await fetch("/api/cadastro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tipo: "carona", nome, whatsapp: soDigitos(whats), vagas, dias, site: isca }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para enviar agora. Tente de novo.");
      setPronta({ pessoa: j.pessoa ?? null, junto: j.junto === true });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para enviar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  };

  if (pronta) {
    return pronta.pessoa ? (
      <Pronto p={pronta.pessoa} tipo="carona" junto={pronta.junto} />
    ) : (
      <section className="m-passo m-pronto">
        <p className="m-selo">Pronto!</p>
        <h1 className="m-titulo">Recebemos o seu cadastro</h1>
        <Link className="m-botao" href="/">
          Voltar ao início
        </Link>
      </section>
    );
  }

  if (passo === "nome") {
    return (
      <Moldura passo={n} total={PASSOS.length} aoVoltar={voltar} titulo="Qual é o seu nome?" ajuda="Quem tem vaga no carro ajuda quem precisa de carona.">
        <form className="m-form" onSubmit={(e) => (e.preventDefault(), nome.trim().length < 2 ? setErro("Informe o seu nome.") : avancar())}>
          <CampoTexto rotulo="Seu nome" valor={nome} aoMudar={setNome} autoComplete="name" />
          <Isca valor={isca} aoMudar={setIsca} />
          <Erro />
          <button type="submit" className="m-botao">
            Continuar
          </button>
        </form>
      </Moldura>
    );
  }

  if (passo === "whats") {
    return (
      <Moldura passo={n} total={PASSOS.length} aoVoltar={voltar} titulo="Qual é o seu WhatsApp?" ajuda="É por ele que a organização combina quem vai com você.">
        <form className="m-form" onSubmit={(e) => (e.preventDefault(), validaWhats(whats) ? avancar() : setErro("Informe o WhatsApp com DDD."))}>
          <CampoWhats valor={whats} aoMudar={setWhats} />
          <Erro />
          <button type="submit" className="m-botao">
            Continuar
          </button>
        </form>
      </Moldura>
    );
  }

  if (passo === "vagas") {
    return (
      <Moldura passo={n} total={PASSOS.length} aoVoltar={voltar} titulo="Quantas vagas tem no carro?" ajuda="Sem contar você." avisoSaida>
        <Vagas valor={vagas} aoMudar={setVagas} />
        <button type="button" className="m-botao" onClick={avancar}>
          Continuar
        </button>
      </Moldura>
    );
  }

  return (
    <Moldura passo={n} total={PASSOS.length} aoVoltar={voltar} titulo="Em quais dias pode levar?" ajuda="Marque quantos quiser." avisoSaida>
      <GradeDias dias={info.dias} escolhidos={dias} alternar={alternar} legenda="marcados" />
      <div className="m-fixo-grupo">
        <Erro />
        <button type="button" className="m-botao" disabled={enviando || dias.length === 0} onClick={() => void enviar()}>
          {enviando ? "Enviando…" : "Enviar"}
        </button>
      </div>
    </Moldura>
  );
}
