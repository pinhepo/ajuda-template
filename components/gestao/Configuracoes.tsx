"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CHECKLIST_PADRAO } from "@/lib/gestao";
import type { Config, Db, PrazoCarona } from "@/lib/tipos";
import { PONTO_PADRAO, curta, mascaraFone, soDigitos } from "@/lib/util";
import { Dica, Icone, type Agir, type NomeIcone } from "./comum";
import ConfigDias, { DIAS_NOVOS_PADRAO } from "./ConfigDias";
import ConfigMensagens from "./ConfigMensagens";
import ConfigResponsaveis from "./ConfigResponsaveis";
import { confirmar } from "./confirmar";
import Copias from "./Copias";
import { ConfigZap } from "./zap";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA } from "@/lib/campanha";

/** Categorias das configurações (12.42): um menu em vez de uma página longa. */
const CATEGORIAS: readonly { id: string; nome: string; icone: NomeIcone }[] = [
  { id: "dias", nome: "Dias da campanha", icone: "calendario" },
  { id: "banco", nome: "Informações públicas", icone: "info" },
  { id: "orientacoes", nome: "Orientações", icone: "lista" },
  ...(CARONAS_ATIVAS ? [{ id: "caronas", nome: "Caronas", icone: "carro" as NomeIcone }] : []),
  { id: "mensagens", nome: "Mensagens", icone: "whats" },
  { id: "whatsapp", nome: "WhatsApp automático", icone: "whats" },
  { id: "equipe", nome: "Responsáveis", icone: "pessoas" },
  { id: "copias", nome: "Cópias de segurança", icone: "copiar" },
] as const;
type Categoria = "dias" | "banco" | "orientacoes" | "caronas" | "mensagens" | "whatsapp" | "equipe" | "copias";
const PRAZO_PADRAO: PrazoCarona = { ativo: false, hora: "18h" };

// 12.51: o que foi mexido e não salvo não se perde.
// - Se o banco muda por fora (outra pessoa salvou, Atualizar, um responsável novo), só os campos
//   que você não mexeu pegam o valor novo; os seus continuam.
// - Trocar de aba e voltar mantém o rascunho (fica guardado aqui enquanto a página está aberta).
const mesmo = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
function mesclar(base: Config, meu: Config, novo: Config): Config {
  const r: Record<string, unknown> = { ...novo };
  const b = base as unknown as Record<string, unknown>;
  const m = meu as unknown as Record<string, unknown>;
  for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) if (!mesmo(b[k], m[k])) r[k] = m[k];
  return r as unknown as Config;
}
let rascunho: { base: Config; cfg: Config } | null = null;
// 12.52: o aviso ao fechar a página vale também com o rascunho guardado e outra aba aberta.
let ouvindo = false;
function guardarRascunho(r: typeof rascunho) {
  rascunho = r;
  if (r && !ouvindo && typeof window !== "undefined") {
    ouvindo = true;
    window.addEventListener("beforeunload", (e) => {
      if (rascunho) e.preventDefault();
    });
  }
}

export default function Configuracoes({
  db,
  agir,
  ocupado,
  receberDb,
  usuario,
  hoje,
}: {
  db: Db;
  agir: Agir;
  ocupado: boolean;
  receberDb: (db: Db) => void;
  usuario: string;
  hoje: string;
}) {
  const [cfg, setCfg] = useState<Config>(() => (rascunho ? mesclar(rascunho.base, rascunho.cfg, db.config) : db.config));
  const [salvo, setSalvo] = useState(false);
  const [cat, setCat] = useState<Categoria>("dias");
  const mudar = (m: Partial<Config>) => {
    setSalvo(false);
    setCfg((c) => ({ ...c, ...m }));
  };
  const removidos = db.config.dias.filter((d) => !cfg.dias.some((x) => x.id === d.id));
  const prazo = cfg.prazoCarona ?? PRAZO_PADRAO;
  const presos = new Map<string, number>();
  for (const p of db.pessoas) if (p.diaMarcado && !p.soMotorista) presos.set(p.diaMarcado, (presos.get(p.diaMarcado) ?? 0) + 1);
  const salvos = new Set(db.config.dias.map((d) => d.id));
  const LIMITE_VAZIO = { ativo: false, base: 4, maximo: 6 };
  const limite = cfg.limiteCarona ?? LIMITE_VAZIO;
  const mudarLimite = (m: Partial<typeof limite>) => {
    const l = { ...limite, ...m };
    mudar({ limiteCarona: { ...l, maximo: Math.max(l.base, l.maximo) } });
  };
  // Categorias com mudança não salva (ganham um ponto no menu).
  const igual = mesmo;
  const antesCfg = db.config;
  const mudou: Record<Categoria, boolean> = {
    dias: !igual(antesCfg.dias, cfg.dias) || antesCfg.maxPorDia !== cfg.maxPorDia || !igual(antesCfg.diasNovos ?? DIAS_NOVOS_PADRAO, cfg.diasNovos ?? DIAS_NOVOS_PADRAO),
    banco: (["local", "endereco", "horario", "contato", "whatsappOrganizacao"] as const).some((k) => !igual(antesCfg[k], cfg[k])),
    orientacoes: !igual(antesCfg.orientacoes, cfg.orientacoes),
    caronas:
      !igual(antesCfg.pontoEncontro ?? "", cfg.pontoEncontro ?? "") ||
      !igual(antesCfg.recadoCarona ?? "", cfg.recadoCarona ?? "") ||
      !igual(antesCfg.prazoCarona ?? PRAZO_PADRAO, prazo) ||
      !igual(antesCfg.limiteCarona ?? LIMITE_VAZIO, limite),
    mensagens: (["assinatura", "modeloLembrete", "modeloMotorista", "modeloPassageiro", "checklistDoacao"] as const).some((k) => !igual(antesCfg[k] ?? "", cfg[k] ?? "")),
    whatsapp: false,
    equipe: false,
    copias: false,
  };
  const temMudanca = Object.values(mudou).some(Boolean);

  // Se o banco mudar por fora, traz o que mudou sem apagar o que você está editando.
  const assinatura = JSON.stringify(db.config);
  const ultima = useRef(assinatura);
  const base = useRef(db.config);
  // 12.52: depois de salvar, o formulário passa a ser o que o servidor gravou (ele ordena os dias,
  // tira espaços e itens vazios); sem isso a tela ficava "não salvo" para sempre.
  const [salvamentos, setSalvamentos] = useState(0);
  useEffect(() => {
    if (ultima.current !== assinatura) {
      ultima.current = assinatura;
      const antes = base.current;
      base.current = db.config;
      setCfg((c) => mesclar(antes, c, db.config));
    }
  }, [assinatura, db.config]);
  useEffect(() => {
    if (salvamentos) setCfg(db.config);
    // só quando acaba de salvar (db.config já é o que o servidor gravou)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salvamentos]);
  useEffect(() => {
    guardarRascunho(temMudanca ? { base: db.config, cfg } : null);
  }, [temMudanca, cfg, db.config]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    // Resumo do que muda, sempre com confirmação.
    const antes = db.config;
    const itens: string[] = [];
    const novos = cfg.dias.filter((d) => !antes.dias.some((x) => x.id === d.id));
    if (novos.length) itens.push(`Dias novos: ${novos.map((d) => (d.data ? curta(d.data) : "sem data")).join(", ")}`);
    const metas = cfg.dias.filter((d) => antes.dias.some((x) => x.id === d.id && x.meta !== d.meta));
    if (metas.length) itens.push(`Meta alterada: ${metas.map((d) => curta(d.data)).join(", ")}`);
    if (!igual(antes.diasNovos ?? DIAS_NOVOS_PADRAO, cfg.diasNovos ?? DIAS_NOVOS_PADRAO)) itens.push("Padrão dos dias novos alterado");
    const campos: [keyof typeof cfg, string][] = [
      ["local", "Local"],
      ["endereco", "Endereço"],
      ["horario", "Horário"],
      ["contato", "Contato"],
      ["whatsappOrganizacao", "WhatsApp da organização"],
      ["checklistDoacao", "Checklist do dia da doação"],
      ["orientacoes", "Orientações"],
      ["maxPorDia", "Meta dos dias novos"],
      ["pontoEncontro", "Ponto de encontro"],
      ["recadoCarona", "Recado da carona"],
      ["assinatura", "Quem assina"],
      ["modeloLembrete", "Mensagem de lembrete"],
      ["modeloMotorista", "Aviso ao motorista"],
      ["modeloPassageiro", "Aviso aos passageiros"],
    ];
    for (const [k, rotulo] of campos) if (k === "orientacoes" ? !igual(antes[k], cfg[k]) : (antes[k] ?? "") !== (cfg[k] ?? "")) itens.push(`${rotulo}: alterado`);
    if (!igual(antes.prazoCarona ?? PRAZO_PADRAO, prazo)) itens.push(prazo.ativo ? `Prazo da carona: até a véspera, às ${prazo.hora}` : "Prazo da carona desligado");
    if (!igual(antes.limiteCarona ?? LIMITE_VAZIO, limite))
      itens.push(limite.ativo ? `Limite de caronas: ${limite.base} certas sem motorista, até ${limite.maximo} com espera` : "Limite de caronas desligado");
    const avisos = removidos.length
      ? [
          `Você removeu ${removidos.length === 1 ? "o dia" : "os dias"} ${removidos.map((d) => curta(d.data)).join(", ")}: as caronas desses dias são apagadas.`,
        ]
      : [];
    if (itens.length === 0 && avisos.length === 0) return;
    if (!(await confirmar({ titulo: "Salvar as configurações?", itens, avisos, botao: "Salvar", perigo: avisos.length > 0 }))) return;
    const ok = await agir({ tipo: "config.salvar", config: cfg });
    if (ok) setSalvamentos((n) => n + 1);
    setSalvo(ok);
  }

  const ehFormulario = cat !== "equipe" && cat !== "copias" && cat !== "whatsapp";
  return (
    <div className="g-config-layout">
      <nav className="g-config-menu" aria-label="Categorias das configurações">
        {CATEGORIAS.map((c) => (
          <button key={c.id} type="button" className={cat === c.id ? "on" : ""} aria-current={cat === c.id ? "page" : undefined} onClick={(e) => {
              setCat(c.id as Categoria);
              // no celular a faixa rola até a categoria escolhida
              e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
            }}>
            <Icone nome={c.icone} tam={16} />
            <span>{c.nome}</span>
            {mudou[c.id as Categoria] && <i className="g-config-ponto" title="Alteração não salva" aria-label="(não salvo)" />}
          </button>
        ))}
      </nav>
      <div className="g-config-corpo">
        {ehFormulario && (
          <form className="g-config g-config-uma" onSubmit={salvar}>
            {cat === "dias" && <ConfigDias cfg={cfg} mudar={mudar} hoje={hoje} presos={presos} salvos={salvos} />}
            {cat === "banco" && (
              <section>
                <h2 className="g-titulo">Informações públicas</h2>
                <label className="campo">
                  <span>Local</span>
                  <input type="text" value={cfg.local} maxLength={120} onChange={(e) => mudar({ local: e.target.value })} />
                </label>
                <label className="campo">
                  <span>Endereço (vira link para o mapa)</span>
                  <input type="text" value={cfg.endereco} maxLength={200} onChange={(e) => mudar({ endereco: e.target.value })} />
                </label>
                <label className="campo">
                  <span>Horário</span>
                  <textarea rows={3} value={cfg.horario} maxLength={300} onChange={(e) => mudar({ horario: e.target.value })} />
                </label>
                <label className="campo">
                  <span>Contato do hemocentro</span>
                  <input type="text" value={cfg.contato} maxLength={200} onChange={(e) => mudar({ contato: e.target.value })} />
                </label>
                <label className="campo">
                  <span>WhatsApp da organização (botão “Falar com a organização” no site)</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={mascaraFone(cfg.whatsappOrganizacao ?? "")}
                    placeholder="(11) 90000-0000"
                    onChange={(e) => mudar({ whatsappOrganizacao: soDigitos(e.target.value) })}
                  />
                </label>
              </section>
            )}
            {cat === "orientacoes" && (
              <section>
                <div className="g-titulo-linha">
                  <h2 className="g-titulo">Orientações</h2>
                  <button type="button" className="botao botao-mini" onClick={() => mudar({ orientacoes: [...cfg.orientacoes, { titulo: "", texto: "" }] })}>
                    <Icone nome="mais" tam={16} /> Adicionar
                  </button>
                </div>
                {cfg.orientacoes.length === 0 && <p className="g-mudo">Nenhuma orientação.</p>}
                <ol className="g-orientacoes">
                  {cfg.orientacoes.map((o, i) => {
                    const trocar = (j: number) => {
                      const l = [...cfg.orientacoes];
                      [l[i], l[j]] = [l[j], l[i]];
                      mudar({ orientacoes: l });
                    };
                    return (
                      <li key={i}>
                        <span className="g-or-ordem">
                          <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => trocar(i - 1)}>
                            ↑
                          </button>
                          <b>{i + 1}</b>
                          <button type="button" aria-label="Descer" disabled={i === cfg.orientacoes.length - 1} onClick={() => trocar(i + 1)}>
                            ↓
                          </button>
                        </span>
                        <span className="g-or-campos">
                          <input
                            type="text"
                            aria-label="Título"
                            placeholder="Título"
                            value={o.titulo}
                            maxLength={60}
                            onChange={(e) => mudar({ orientacoes: cfg.orientacoes.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)) })}
                          />
                          <textarea
                            rows={3}
                            aria-label="Texto"
                            placeholder="Texto"
                            value={o.texto}
                            maxLength={800}
                            onChange={(e) => mudar({ orientacoes: cfg.orientacoes.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)) })}
                          />
                        </span>
                        <button type="button" className="g-tirar" aria-label={`Remover ${o.titulo || "orientação"}`} onClick={() => mudar({ orientacoes: cfg.orientacoes.filter((_, j) => j !== i) })}>
                          ×
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
            {cat === "caronas" && (
              <section>
                <h2 className="g-titulo">Caronas</h2>
                <label className="campo">
                  <span>Ponto de encontro em {CIDADE_DE_SAIDA}</span>
                  <input type="text" value={cfg.pontoEncontro ?? ""} maxLength={160} placeholder={PONTO_PADRAO} onChange={(e) => mudar({ pontoEncontro: e.target.value })} />
                </label>
                <label className="campo">
                  <span>Recado para quem vai de carona</span>
                  <textarea
                    rows={3}
                    value={cfg.recadoCarona ?? ""}
                    maxLength={400}
                    placeholder="Ex.: Leve documento com foto e chegue 10 minutos antes."
                    onChange={(e) => mudar({ recadoCarona: e.target.value })}
                  />
                </label>

                <div className="g-cartao-opcao">
                  <label className="g-interruptor">
                    <input type="checkbox" checked={prazo.ativo} onChange={(e) => mudar({ prazoCarona: { ...prazo, ativo: e.target.checked } })} />
                    <span>Prazo para pedir carona</span>
                  </label>
                  {prazo.ativo && (
                    <label className="g-linha-campo">
                      <span>Até a véspera, às</span>
                      <select value={prazo.hora} onChange={(e) => mudar({ prazoCarona: { ...prazo, hora: e.target.value } })}>
                        {["8h", "10h", "12h", "14h", "16h", "18h", "20h", "22h"].map((h) => (
                          <option key={h}>{h}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <div className="g-cartao-opcao">
                  <label className="g-interruptor">
                    <input type="checkbox" checked={limite.ativo} onChange={(e) => mudarLimite({ ativo: e.target.checked })} />
                    <span>Limite de caronas por dia</span>
                    <Dica rotulo="Como funciona o limite">
                      Cada motorista do dia soma os lugares dele nas caronas certas. Quem passa das certas fica em espera; no máximo, o dia fecha para quem precisa de carona.
                    </Dica>
                  </label>
                  {limite.ativo && (
                    <>
                      <div className="g-dialogo-grade">
                        <label className="campo">
                          <span>Certas sem motorista</span>
                          <input type="number" inputMode="numeric" min={0} max={99} value={limite.base} onChange={(e) => mudarLimite({ base: Math.max(0, Number(e.target.value) || 0) })} />
                        </label>
                        <label className="campo">
                          <span>Máximo com espera</span>
                          <input type="number" inputMode="numeric" min={0} max={99} value={limite.maximo} onChange={(e) => mudarLimite({ maximo: Math.max(0, Number(e.target.value) || 0) })} />
                        </label>
                      </div>
                      <p className="g-mudo">
                        Ex.: {limite.base} + carro de 4 = {limite.base + 4} certas, até {Math.max(limite.maximo, limite.base + 4)}.
                      </p>
                    </>
                  )}
                </div>
              </section>
            )}
            {cat === "mensagens" && (
              <>
                <ConfigMensagens db={db} cfg={cfg} mudar={mudar} usuario={usuario} />
                <section>
                  <label className="campo">
                    <span>Checklist do dia da doação (um item por linha)</span>
                    <textarea rows={10} value={cfg.checklistDoacao ?? CHECKLIST_PADRAO} maxLength={1500} onChange={(e) => mudar({ checklistDoacao: e.target.value })} />
                  </label>
                  <p className="g-mudo">
                    Entra no aviso “Avisar quem vai doar” (na tela de cada dia), um “-” na frente de cada linha. Confira os itens com o hemocentro antes de usar.
                    {cfg.checklistDoacao && cfg.checklistDoacao.trim() !== CHECKLIST_PADRAO && (
                      <>
                        {" "}
                        <button type="button" className="g-link" onClick={() => mudar({ checklistDoacao: "" })}>
                          Voltar ao texto original
                        </button>
                      </>
                    )}
                  </p>
                </section>
              </>
            )}
            <div className="g-config-rodape">
              <button type="submit" className="botao" disabled={ocupado || !temMudanca}>
                {ocupado ? "Salvando…" : "Salvar configurações"}
              </button>
              {temMudanca ? <span className="g-mudo">Há alterações não salvas.</span> : salvo && <span className="g-ok">Salvo. O site já foi atualizado.</span>}
            </div>
          </form>
        )}
        {cat === "whatsapp" && <ConfigZap db={db} agir={agir} ocupado={ocupado} />}
        {cat === "equipe" && <ConfigResponsaveis db={db} agir={agir} ocupado={ocupado} />}
        {cat === "copias" && <Copias receberDb={receberDb} ocupado={ocupado} />}
      </div>
    </div>
  );
}
