"use client";
import SubirCoracoes from "@/components/comum/SubirCoracoes";
import Link from "next/link";
import { useState } from "react";
import type { InfoPublica } from "@/lib/publico";
import { curta, mascaraFone, normalizarFone, normalizarHora, pontoCurto, primeiroNome, SAIDA_PADRAO } from "@/lib/util";
import { Combinar, enterVaiPara, Topo, usePassoNoEndereco, Vagas } from "./Passos";
import DiasComHora from "./DiasComHora";
import PerfilCarro, { PERFIL_VAZIO, type Perfil } from "./PerfilCarro";
import { horariosSalvos, listaSalva, textoSalvo, useRascunho } from "./useRascunho";
import { CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, MARCA } from "@/lib/campanha";

// Em 4 etapas (a última, foto e carro, é opcional), uma coisa por tela (pensando nos mais velhos), como o "Vou de carro e levo gente" do Doar:
// 1. quem é você (nome, WhatsApp, recado) · 2. seu carro (vagas e ida e volta) · 3. dias e horários · 4. foto e carro.
const PASSOS = ["voce", "carro", "dias", "perfil"] as const;

export default function FluxoCarona({ info }: { info: InfoPublica }) {
  const [nome, setNome] = useState("");
  const [whats, setWhats] = useState("");
  const [recado, setRecado] = useState("");
  const [dias, setDias] = useState<string[]>([]);
  const [vagas, setVagas] = useState(3);
  const [horarios, setHorarios] = useState<Record<string, string>>({});
  const [volta, setVolta] = useState(false);
  const [combinar, setCombinar] = useState(false);
  const [perfil, setPerfil] = useState<Perfil>(PERFIL_VAZIO);
  const [isca, setIsca] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(false);
  const { passo, avancar: proximaEtapa, voltar, retomar } = usePassoNoEndereco(() => setErro(""));
  const atual = PASSOS[passo];

  // Rascunho: sair da página e voltar (ou recarregar) não apaga o que já foi preenchido.
  const { limpar } = useRascunho("ajuda.rascunho.carona", { nome, whats, recado, dias, vagas, horarios, volta, combinar, modelo: perfil.modelo, placa: perfil.placa }, (s) => {
    if (!s) {
      // Endereço com passo mas sem nada preenchido (link antigo, outra aba): começa do início.
      if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    const todos = new Set(info.dias.map((d) => d.id));
    setNome(textoSalvo(s.nome, 80));
    setWhats(mascaraFone(textoSalvo(s.whats, 30)));
    setRecado(textoSalvo(s.recado, 300));
    setDias(listaSalva(s.dias, todos));
    if (typeof s.vagas === "number") setVagas(Math.min(8, Math.max(1, Math.round(s.vagas) || 1)));
    setHorarios(horariosSalvos(s.horarios, todos));
    setVolta(s.volta === true);
    setCombinar(s.combinar === true);
    setPerfil({ foto: null, modelo: textoSalvo(s.modelo, 60), placa: textoSalvo(s.placa, 12) });
    // Sem dia válido (e sem "a combinar"): volta para a etapa dos dias.
    retomar(s.combinar === true || listaSalva(s.dias, todos).length > 0 ? undefined : PASSOS.indexOf("dias"));
  });

  async function avancar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (atual === "voce") {
      if (nome.trim().length < 2) return setErro("Informe o seu nome.");
      if (normalizarFone(whats).length < 10) return setErro("Informe o WhatsApp com DDD.");
    }
    if (atual === "carro" && !volta) return setErro(`Confirme que você sai de ${CIDADE_DE_SAIDA}, leva e traz de volta.`);
    if (atual === "dias") {
      if (!combinar && dias.length === 0) return setErro("Escolha pelo menos um dia.");
      if (!combinar && dias.some((d) => !normalizarHora(horarios[d] ?? ""))) return setErro(`Diga o horário que sai de ${CIDADE_DE_SAIDA} em cada dia.`);
    }
    if (atual === "perfil") return enviar();
    proximaEtapa();
  }

  async function enviar() {
    setEnviando(true);
    try {
      const r = await fetch("/api/cadastro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tipo: "carona", nome, whatsapp: normalizarFone(whats), dias: combinar ? [] : dias, vagas, horarios: combinar ? {} : horarios, combinar, recado, retrato: perfil.foto, veiculo: { modelo: perfil.modelo, placa: perfil.placa }, site: isca }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.erro || "Não deu para salvar agora. Tente de novo.");
      limpar();
      setFeito(true);
      requestAnimationFrame(() => window.scrollTo(0, 0));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para salvar agora.");
    } finally {
      setEnviando(false);
    }
  }

  if (feito) {
    const escolhidos = info.dias.filter((d) => dias.includes(d.id));
    return (
      <main className="app fluxo">
        <Topo titulo="Carona" />
        <SubirCoracoes />
        <div className="ticket cartao recebido" role="status">
          <header>
            <strong>{MARCA}</strong>
          </header>
          <div className="carimbo">Anotado</div>
          <h2>Valeu, {primeiroNome(nome)}!</h2>
          <p>
            Você está <b>disponível</b> para levar e trazer de volta até <b>{vagas} {vagas === 1 ? "pessoa" : "pessoas"}</b>
            {combinar ? ". A organização combina os dias com você pelo WhatsApp." : ", nestes dias:"}
          </p>
          {!combinar && <ul className="chips">
            {escolhidos.map((d) => (
              <li key={d.id}>
                {curta(d.data)} · sai {normalizarHora(horarios[d.id] ?? "")}
              </li>
            ))}
          </ul>}
          <p className="nota">Isso ainda não é um compromisso: quando um desses dias precisar de carro, a organização te chama pelo WhatsApp. Em “Minha doação” você vê em quais dias foi chamado e quem vai com você.</p>
          <div className="barras" />
          <Link href="/minha" className="botao">
            Ver minhas caronas <span aria-hidden="true">→</span>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="app fluxo">
      <Topo titulo="Quero dar carona" passo={passo + 1} total={PASSOS.length} voltar={passo > 0 ? () => (setErro(""), voltar()) : undefined} />
      <form className="ticket cartao" onSubmit={avancar} noValidate>
        {atual === "voce" && (
          <>
            <h2>Quem é você?</h2>
            <p className="nota">Você leva doadores de {CIDADE_DE_SAIDA} até o hemocentro, em {CIDADE_DO_LOCAL}, e traz de volta. Não precisa doar para ajudar.</p>
            <label className="campo">
              <span>Nome</span>
              <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} onKeyDown={enterVaiPara(() => document.getElementById("carona-whats"))} enterKeyHint="next" autoComplete="name" maxLength={80} placeholder="Como te chamam" />
            </label>
            <label className="campo">
              <span>WhatsApp</span>
              <input id="carona-whats" enterKeyHint="next" type="tel" inputMode="numeric" value={whats} onChange={(e) => setWhats(mascaraFone(e.target.value))} autoComplete="tel-national" placeholder="(11) 90000-0000" />
            </label>
            <label className="campo">
              <span>
                Recado para a organização <small className="opcional">(opcional)</small>
              </span>
              <textarea value={recado} onChange={(e) => setRecado(e.target.value)} maxLength={300} rows={2} placeholder="Ex.: só posso em dias de semana, carro com cadeirinha…" />
            </label>
          </>
        )}

        {atual === "carro" && (
          <>
            <h2>Seu carro</h2>
            <Vagas valor={vagas} aoMudar={setVagas} />
            <p className="nota">
              A saída é de {CIDADE_DE_SAIDA}, da {pontoCurto(info.ponto)}. Horário sugerido: {SAIDA_PADRAO}.
            </p>
            <p className="aviso aviso-forte">
              <b>É ida e volta:</b> quem leva também espera a doação e traz o pessoal de volta para {CIDADE_DE_SAIDA} no mesmo dia.
            </p>
            <label className="confirma-volta">
              <input type="checkbox" checked={volta} onChange={(e) => (setErro(""), setVolta(e.target.checked))} />
              <span>Entendi: saio de {CIDADE_DE_SAIDA}, levo e trago de volta no mesmo dia.</span>
            </label>
          </>
        )}

        {atual === "perfil" && (
          <>
            <h2>Sua foto e o carro</h2>
            <p className="nota">Opcional. Ajuda quem vai com você a te reconhecer. Só essas pessoas veem.</p>
            <PerfilCarro solto valor={perfil} aoMudar={setPerfil} nome={nome} />
          </>
        )}

        {atual === "dias" && (
          <>
            <h2>Em quais dias você pode levar?</h2>
            <p className="nota">Um dia antes, a organização te chama no WhatsApp para confirmar quem vai contigo.</p>
            {!combinar && (
              <DiasComHora
                dias={info.dias}
                marcados={dias}
                horarios={horarios}
                padrao={SAIDA_PADRAO}
                aoMudar={(m, h) => {
                  setDias(m);
                  setHorarios(h);
                }}
              />
            )}
            <Combinar valor={combinar} aoMudar={(v) => (setErro(""), setCombinar(v))} />
          </>
        )}

        <div className="isca" aria-hidden="true">
          <label>
            Site
            <input type="text" tabIndex={-1} autoComplete="off" value={isca} onChange={(e) => setIsca(e.target.value)} />
          </label>
        </div>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" className="botao" disabled={enviando}>
          {atual === "perfil" ? (enviando ? "Enviando…" : "Oferecer carona") : "Continuar"} <span aria-hidden="true">→</span>
        </button>
        {atual === "perfil" && <p className="nota centro">Ao confirmar, você aceita receber mensagens da organização no WhatsApp sobre a carona (para parar, responda “parar”).</p>}
        {atual === "perfil" && !perfil.foto && !perfil.modelo.trim() && !perfil.placa.trim() && (
          <p className="nota centro">Dá para pôr depois, em “Minha doação”.</p>
        )}
      </form>
    </main>
  );
}
