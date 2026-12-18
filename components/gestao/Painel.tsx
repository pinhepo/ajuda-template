"use client";

import { useEffect, useRef, useState } from "react";
import type { Acao, DadosPessoa } from "@/lib/gestao";
import type { Db, Pessoa } from "@/lib/tipos";
import { Icone, ultimoErro, useHoje, type NomeIcone } from "./comum";
import { Avisos, type Feito } from "./Avisos";
import HistoricoGeral from "./HistoricoGeral";
import Agradecimento from "./Agradecimento";
import FotosMomento, { fotosPendentes } from "./FotosMomento";
import NomesDoadores from "./NomesDoadores";
import Configuracoes from "./Configuracoes";
import DiaADia from "./DiaADia";
import DialogoPessoa from "./DialogoPessoa";
import Motoristas from "./Motoristas";
import Pessoas from "./Pessoas";
import VisaoGeral from "./VisaoGeral";
import { ZapContexto } from "./zap";
import { CARONAS_ATIVAS, EXEMPLO, MARCA } from "@/lib/campanha";

type Aba = "geral" | "dia" | "pessoas" | "motoristas" | "obrigado" | "config"; // "dia" = um dia aberto (sem aba própria: fica dentro de Visão geral)
const ABAS: { id: Aba; rotulo: string; icone: NomeIcone }[] = [
  { id: "geral", rotulo: "Visão geral", icone: "painel" },
  { id: "pessoas", rotulo: "Pessoas", icone: "pessoas" },
  ...(CARONAS_ATIVAS ? [{ id: "motoristas" as Aba, rotulo: "Motoristas", icone: "carro" as NomeIcone }] : []),
  { id: "obrigado", rotulo: "Agradecimento", icone: "coracao" },
  { id: "config", rotulo: "Configurações", icone: "engrenagem" },
];

/** O que está aberto no diálogo: pessoa existente, nova pessoa ou novo motorista. */
export type Edicao = Pessoa | "nova" | "motorista" | null;

export default function Painel({ inicial, usuario, zapConectado = false }: { inicial: Db; usuario: string; zapConectado?: boolean }) {
  const hoje = useHoje();
  const [db, setDbBruto] = useState(inicial);
  // 12.52: toda troca do banco na tela conta; a atualização automática descarta resposta mais velha que ela.
  const geracao = useRef(0);
  const setDb = (d: Db) => {
    geracao.current++;
    setDbBruto(d);
  };
  const [aba, setAba] = useState<Aba>("geral");
  const [diaId, setDiaId] = useState(
    () => (inicial.config.dias.find((d) => d.data >= hoje) ?? inicial.config.dias[inicial.config.dias.length - 1])?.id ?? "",
  );
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [edicao, setEdicao] = useState<Edicao>(null);
  // 12.50: erro antigo (de outra ação) não aparece dentro da ficha que se abre.
  const abrirFicha = (e: Edicao) => {
    setErro("");
    setEdicao(e);
  };
  // Balões "o que mudou · Desfazer" (12.44) e o histórico geral.
  const [feitos, setFeitos] = useState<Feito[]>([]);
  const [verHistorico, setVerHistorico] = useState(false);
  // 12.50: só a mudança mais recente pode ser desfeita; os balões anteriores perdem o "Desfazer".
  const avisar = (f: Feito) =>
    setFeitos((l) => [...l.filter((x) => x.id !== f.id).map((x) => (f.desfazer || !f.erro ? { ...x, desfazer: false } : x)), f].slice(-3));

  async function desfazer(id: string) {
    setOcupado(true);
    try {
      const r = await fetch("/api/gestao/historico", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ desfazer: id }) });
      const j = await r.json().catch(() => ({}));
      setFeitos((l) => l.filter((x) => x.id !== id));
      if (!r.ok) {
        avisar({ id: `erro-${Date.now()}`, texto: j.erro || "Não deu para desfazer.", erro: true });
        return false;
      }
      setDb(j.db);
      avisar({ id: j.feito.id, texto: j.feito.texto });
      return true;
    } finally {
      setOcupado(false);
    }
  }

  /** Sem corpo: só atualiza. Com corpo: aplica a ação. Em ambos troca o estado pelo db devolvido. */
  async function chamar(init?: RequestInit) {
    setOcupado(true);
    setErro("");
    ultimoErro.texto = "";
    geracao.current++;
    try {
      const r = await fetch("/api/gestao/acao", init);
      if (r.status === 401) {
        window.location.reload();
        return false;
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || "Não deu para salvar agora.");
      setDb(j.db);
      if (j.feito) avisar({ id: j.feito.id, texto: j.feito.texto, desfazer: true });
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Não deu para salvar agora.";
      setErro(msg);
      ultimoErro.texto = msg;
      return false;
    } finally {
      setOcupado(false);
    }
  }

  // Atualiza sozinho a cada minuto (mudanças feitas pelas pessoas no site),
  // sem atrapalhar quem está salvando ou editando alguém.
  const parado = useRef(true);
  parado.current = !ocupado && !edicao;
  useEffect(() => {
    const t = window.setInterval(async () => {
      if (!parado.current || document.hidden) return;
      const g = geracao.current;
      const r = await fetch("/api/gestao/acao", { cache: "no-store" }).catch(() => null);
      const j = r?.ok ? await r.json().catch(() => null) : null;
      if (j?.db && parado.current && g === geracao.current) setDb(j.db);
    }, 60_000);
    return () => window.clearInterval(t);
  }, []);

  const agir = (acao: Acao) =>
    chamar({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(acao) });

  const abrirDia = (id: string) => {
    setDiaId(id);
    setAba("dia");
    window.scrollTo({ top: 0 });
  };
  // 12.47: "Ver carona" abre o dia já em "Quem vai com quem"; "Ver como motorista" abre a aba Motoristas na pessoa.
  const verCarona = (id: string) => {
    setDiaId(id);
    setAba("dia");
    setTimeout(() => document.getElementById("g-caronas")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };
  const [focoMotorista, setFocoMotorista] = useState<string | null>(null);
  const verMotorista = (p: { id: string }) => {
    setFocoMotorista(p.id);
    setAba("motoristas");
    window.scrollTo({ top: 0 });
  };

  const diaAtual = db.config.dias.find((d) => d.id === diaId) ?? db.config.dias[0];

  async function salvarPessoa(dados: DadosPessoa) {
    if (!edicao) return;
    const ok = await agir(
      typeof edicao === "string"
        ? { tipo: "pessoa.criar", pessoa: dados }
        : { tipo: "pessoa.editar", id: edicao.id, pessoa: dados, visto: edicao.atualizadoEm ?? edicao.criadoEm },
    );
    if (ok) setEdicao(null);
  }

  return (
    <ZapContexto.Provider value={{ conectado: zapConectado, receberDb: setDb }}>
      <div className="g">
        <header className="g-topo">
          <a className="marca" href="/">
            <i aria-hidden="true" /> {MARCA}
          </a>
          <span className="rotulo">Gestão · {usuario}</span>
          <div className="g-topo-acoes">
            <span className={`g-estado${ocupado ? " on" : ""}`} aria-live="polite">
              {ocupado ? "Salvando…" : ""}
            </span>
            <button type="button" className="g-link g-topo-hist" onClick={() => setVerHistorico(true)} title="Histórico de mudanças">
              <Icone nome="relogio" tam={16} /> <span>Histórico</span>
            </button>
            <button type="button" className="g-link" onClick={() => chamar()} disabled={ocupado}>
              Atualizar
            </button>
            <button
              type="button"
              className="g-link"
              onClick={async () => {
                await fetch("/api/gestao/login", { method: "DELETE" });
                window.location.reload();
              }}
            >
              Sair
            </button>
          </div>
        </header>

        <nav className="g-abas" aria-label="Seções da gestão">
          {ABAS.map((a) => (
            <button key={a.id} type="button" className={aba === a.id || (a.id === "geral" && aba === "dia") ? "on" : ""} onClick={() => {
                setFocoMotorista(null);
                setAba(a.id);
              }}>
              <Icone nome={a.icone} tam={18} />
              <span>{a.rotulo}</span>
              {a.id === "pessoas" && <em>{db.pessoas.length}</em>}
              {a.id === "obrigado" && fotosPendentes(db) > 0 && <em title="Fotos para conferir">{fotosPendentes(db)}</em>}
            </button>
          ))}
        </nav>

        {erro && (
          <p className="erro g-erro" role="alert">
            {erro}
            <button type="button" onClick={() => setErro("")} aria-label="Fechar aviso">
              ×
            </button>
          </p>
        )}

        <main className="g-corpo">
          {EXEMPLO && (
            <p className="g-exemplo" role="note">
              Este site ainda está com textos de exemplo. Quando terminar de personalizar o arquivo <b>campanha.config.ts</b>, mude <b>exemplo</b> para <b>false</b>.
            </p>
          )}
          {aba === "geral" && (
            <VisaoGeral
              db={db}
              hoje={hoje}
              usuario={usuario}
              agir={agir}
              abrirDia={(id) => {
                setDiaId(id);
                setAba("dia");
              }}
              irConfig={() => setAba("config")}
            />
          )}
          {aba === "dia" && (
            <DiaADia
              db={db}
              hoje={hoje}
              usuario={usuario}
              agir={agir}
              ocupado={ocupado}
              diaId={diaAtual?.id ?? ""}
              setDiaId={setDiaId}
              editar={abrirFicha}
              irConfig={() => setAba("config")}
              voltar={() => setAba("geral")}
            />
          )}
          {aba === "pessoas" && <Pessoas db={db} usuario={usuario} agir={agir} ocupado={ocupado} editar={abrirFicha} abrirDia={abrirDia} verCarona={verCarona} verMotorista={verMotorista} />}
          {aba === "motoristas" && <Motoristas key={focoMotorista ?? ""} db={db} hoje={hoje} usuario={usuario} agir={agir} editar={abrirFicha} abrirDia={abrirDia} verCarona={verCarona} foco={focoMotorista} />}
          {aba === "obrigado" && (
            <>
              <FotosMomento db={db} receberDb={setDb} />
              <NomesDoadores db={db} agir={agir} ocupado={ocupado} />
              <Agradecimento db={db} />
            </>
          )}
          {aba === "config" && <Configuracoes db={db} agir={agir} ocupado={ocupado} receberDb={setDb} usuario={usuario} hoje={hoje} />}
        </main>

        {edicao && (
          <DialogoPessoa
            db={db}
            pessoa={typeof edicao === "string" ? null : edicao}
            comoMotorista={edicao === "motorista"}
            diaSugerido={aba === "dia" ? (diaAtual?.id ?? null) : null}
            ocupado={ocupado}
            erro={erro}
            agir={agir}
            fechar={() => setEdicao(null)}
            salvar={salvarPessoa}
            receberDb={setDb}
          />
        )}
        {verHistorico && <HistoricoGeral fechar={() => setVerHistorico(false)} desfazer={desfazer} />}
        <Avisos feitos={feitos} desfazer={desfazer} fechar={(id) => setFeitos((l) => l.filter((x) => x.id !== id))} />
      </div>
    </ZapContexto.Provider>
  );
}
