"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ROTULO_CIDADE, avisoTrocaDia, passageirosDe, textoTransporte, type DadosPessoa } from "@/lib/gestao";
import { doadoresDoDia } from "@/lib/regras";
import type { Cidade, Db, Pessoa } from "@/lib/tipos";
import { curta, ddmm, hojeSP, mascaraFone, normalizarHora, primeiroNome, soDigitos } from "@/lib/util";
import CampoHora from "@/components/comum/CampoHora";
import { EscolherFoto, formatarPlaca } from "@/components/comum/Retrato";
import { ChipsDias, DiasHorarios, Escolha, HistoricoLista, SeletorResponsavel, type Agir } from "./comum";
import type { Disponibilidade } from "@/lib/tipos";
import { confirmar } from "./confirmar";
import { CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, DOACAO } from "@/lib/campanha";

// Transporte resumido: precisa / não precisa / dá carona. "indef" só aparece para cadastros antigos sem resposta.
type TransporteEscolha = "indef" | "pede" | "nao" | "oferece";

function transporteInicial(p: Pessoa | null): TransporteEscolha {
  if (!p) return "pede";
  if (p.precisaCarona) return "pede";
  if (p.vaiPorConta) return "nao";
  if (p.daCarona) return "oferece";
  if (p.aDefinir) return "indef";
  return "nao";
}

export default function DialogoPessoa({
  db,
  pessoa,
  comoMotorista,
  diaSugerido,
  ocupado,
  erro,
  agir,
  fechar,
  salvar,
  receberDb,
}: {
  db: Db;
  pessoa: Pessoa | null;
  comoMotorista: boolean;
  diaSugerido: string | null;
  ocupado: boolean;
  erro?: string;
  agir: Agir;
  fechar: () => void;
  salvar: (dados: DadosPessoa) => void;
  receberDb?: (db: Db) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [nome, setNome] = useState(pessoa?.nome ?? "");
  const [whats, setWhats] = useState(pessoa ? mascaraFone(pessoa.whatsapp) : "");
  const [diaMarcado, setDiaMarcado] = useState(pessoa ? (pessoa.diaMarcado ?? "") : comoMotorista ? "" : (diaSugerido ?? ""));
  const [diasDirige, setDiasDirige] = useState<string[]>(
    pessoa?.diasDirige ?? (comoMotorista && diaSugerido ? [diaSugerido] : []),
  );
  const [soMotorista, setSoMotorista] = useState(pessoa?.soMotorista ?? comoMotorista);
  const [transporte, setTransporte] = useState<TransporteEscolha>(transporteInicial(pessoa));
  const [cidade, setCidade] = useState<Cidade | "">(pessoa?.cidade ?? (pessoa ? "" : "saida"));
  // Horário livre (o sugerido é 14h30): o padrão vale para o dia da doação; cada dia extra tem o seu.
  const [horaSaida, setHoraSaida] = useState(pessoa?.horaSaida ?? "");
  const [pontoBusca, setPontoBusca] = useState(pessoa?.pontoBusca ?? "");
  const [horarios, setHorarios] = useState<Record<string, string>>(pessoa?.horarios ?? {});
  const [vagas, setVagas] = useState(pessoa?.vagas || 3);
  // 12.43: fixo (todos os dias, ex.: Transporte Municipal), dias escolhidos ou a combinar.
  const [disp, setDisp] = useState<Disponibilidade>(pessoa?.disponibilidade ?? "dias");
  const [diasFora, setDiasFora] = useState<string[]>(pessoa?.diasFora ?? []);
  const [vagasDia, setVagasDia] = useState<Record<string, number>>(pessoa?.vagasDia ?? {});
  const [contato, setContato] = useState(pessoa?.contato ?? "");
  const [obs, setObs] = useState(pessoa?.obs ?? "");
  const [modelo, setModelo] = useState(pessoa?.veiculo?.modelo ?? "");
  const [placa, setPlaca] = useState(pessoa?.veiculo?.placa ?? "");
  const [foto, setFoto] = useState<string | null>(pessoa?.retrato ? `/api/retrato/${pessoa.id}?v=${encodeURIComponent(pessoa.retrato)}` : null);
  const [erroFoto, setErroFoto] = useState("");
  // A foto vai na hora (fica fora do banco); o resto só ao salvar a ficha.
  async function mudarFoto(nova: string | null) {
    if (!pessoa) return;
    setErroFoto("");
    const r = await fetch("/api/gestao/retrato", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: pessoa.id, foto: nova }) });
    if (!r.ok) return setErroFoto((await r.json().catch(() => ({}))).erro ?? "Não deu para salvar a foto.");
    setFoto(nova);
    // 12.50: a lista (avatares) já mostra a foto nova.
    const j = await r.json().catch(() => ({}));
    if (j.db) receberDb?.(j.db);
  }

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const destino = cidade === "destino";
  // Quem mora na cidade do hemocentro não precisa de carona.
  useEffect(() => {
    if (destino && transporte === "pede") setTransporte("nao");
  }, [destino, transporte]);

  const oferece = transporte === "oferece";
  // Dias em que dirige (sem doar). Para quem doa e dá carona, o dia da doação já conta sozinho.
  const diasExtras = diasDirige.filter((d) => soMotorista || d !== diaMarcado);
  // 12.48/12.50: abre sozinho se ainda vai dirigir num dia que vem ou se pede carona / vai por conta
  // mas dá carona em outros dias (a combinar, fixo ou disse que pode). Dias passados não contam.
  const hojeAbre = hojeSP();
  const futuro = (ids: string[]) => ids.some((id) => (db.config.dias.find((d) => d.id === id)?.data ?? "") >= hojeAbre);
  const [verExtras, setVerExtras] = useState(
    !soMotorista &&
      (futuro(diasExtras) ||
        (!!pessoa?.daCarona && (pessoa.precisaCarona || !!pessoa.vaiPorConta) && (!!pessoa.disponibilidade || futuro(pessoa.diasPodeDirigir ?? [])))),
  );
  // Precisa de carona (ou vai por conta) no dia em que doa, mas tem carro e leva gente em outros dias.
  const carroOutrosDias = !soMotorista && (transporte === "pede" || transporte === "nao") && verExtras;
  const dirige = soMotorista || oferece || carroOutrosDias;
  // Dias que a pessoa disse pelo site que pode dirigir: só uma dica (•) nos chips.
  // Só dias que ainda vêm (e os já marcados), para a lista não ficar enorme.
  const hoje = hojeSP();
  const diasChips = db.config.dias.filter((d) => d.data >= hoje || diasDirige.includes(d.id));
  const disse = new Set(soMotorista ? (pessoa?.dias ?? []) : (pessoa?.diasPodeDirigir ?? []));

  function montar(): DadosPessoa {
    const dirigeEm = dirige && disp !== "fixo" ? diasExtras : [];
    const vd = Object.fromEntries(Object.entries(vagasDia).filter(([k, v]) => v !== vagas && (dirigeEm.includes(k) || k === diaMarcado)));
    const hs: Record<string, string> = {};
    for (const [k, v] of Object.entries(horarios)) {
      const n = normalizarHora(v);
      if (n && dirigeEm.includes(k)) hs[k] = n;
    }
    // 12.50: os dias editados aqui valem como estão (apagar o horário apaga); os outros ficam como estavam.
    const hsFora = Object.fromEntries(Object.entries(pessoa?.horarios ?? {}).filter(([k]) => !dirigeEm.includes(k)));
    return {
      nome: nome.trim(),
      whatsapp: soDigitos(whats),
      // O dia da doação é o único que a gestão escolhe aqui; os outros dias que a pessoa marcou no site ficam guardados.
      dias: pessoa?.dias ?? (diaMarcado ? [diaMarcado] : diasExtras),
      diaMarcado: soMotorista ? null : diaMarcado || null,
      diasDirige: dirigeEm,
      confirmado: pessoa?.confirmado ?? false,
      doou: pessoa?.doou ?? false,
      soMotorista,
      precisaCarona: !soMotorista && transporte === "pede",
      temCarro: dirige,
      daCarona: dirige,
      vaiPorConta: !soMotorista && transporte === "nao" && dirige,
      aDefinir: !soMotorista && transporte === "indef",
      vagas,
      origem: pessoa?.origem ?? "",
      cidade,
      horario: pessoa?.horario ?? "qualquer",
      horarioObs: pessoa?.horarioObs ?? "",
      horaSaida: oferece ? normalizarHora(horaSaida) : (pessoa?.horaSaida ?? ""),
      horarios: { ...hsFora, ...hs },
      pontoBusca: !soMotorista && transporte === "pede" ? pontoBusca.replace(/\s+/g, " ").trim() : "",
      disponibilidade: dirige && disp !== "dias" ? disp : undefined,
      diasFora: dirige && disp === "fixo" ? diasFora : undefined,
      vagasDia: dirige && Object.keys(vd).length ? vd : undefined,
      contato,
      obs,
      veiculo: modelo.trim() || placa.trim() ? { modelo: modelo.trim(), placa: placa.trim() } : undefined,
    };
  }

  const nomeDia = (id: string | null) => {
    const d = db.config.dias.find((x) => x.id === id);
    return d ? curta(d.data) : "sem dia";
  };
  const listaDias = (ids: string[], hs: Record<string, string> = {}) =>
    ids
      .map((id) => db.config.dias.find((x) => x.id === id))
      .filter((d): d is NonNullable<typeof d> => !!d)
      .sort((x, y) => x.data.localeCompare(y.data))
      .map((d) => `${ddmm(d.data)}${hs[d.id] ? ` (${hs[d.id]})` : ""}`)
      .join(", ") || "nenhum";

  /** O que muda em relação à ficha atual, em frases curtas para a janela de confirmação. */
  function mudancas(novo: DadosPessoa): string[] {
    if (!pessoa) return [];
    const m: string[] = [];
    const ant = pessoa;
    if (novo.nome !== ant.nome) m.push(`Nome: ${ant.nome} → ${novo.nome}`);
    if (novo.whatsapp !== ant.whatsapp) m.push(`WhatsApp: ${mascaraFone(ant.whatsapp) || "—"} → ${mascaraFone(novo.whatsapp) || "—"}`);
    if (novo.soMotorista !== ant.soMotorista) m.push(`Papel: ${novo.soMotorista ? "só dirige" : "doa"}`);
    const disp = (x?: string) => (x === "fixo" ? "fixo" : x === "combinar" ? "a combinar" : "dias escolhidos");
    if ((novo.disponibilidade ?? "") !== (ant.disponibilidade ?? "")) m.push(`Disponibilidade: ${disp(ant.disponibilidade)} → ${disp(novo.disponibilidade)}`);
    if (novo.diaMarcado !== ant.diaMarcado) m.push(`Dia da doação: ${nomeDia(ant.diaMarcado)} → ${nomeDia(novo.diaMarcado)}`);
    if ((novo.cidade || "") !== (ant.cidade || "")) m.push(`Cidade: ${ant.cidade ? ROTULO_CIDADE[ant.cidade] : "—"} → ${novo.cidade ? ROTULO_CIDADE[novo.cidade] : "—"}`);
    const tNovo = textoTransporte({ ...ant, ...novo, cidade: novo.cidade || undefined, cancelado: false });
    const tAnt = textoTransporte({ ...ant, cancelado: false });
    if (tNovo !== tAnt) m.push(`Transporte: ${tAnt} → ${tNovo}`);
    const hsAnt = Object.fromEntries(ant.diasDirige.map((d) => [d, ant.horarios?.[d] ?? ""]));
    const hsNovo = Object.fromEntries(novo.diasDirige.map((d) => [d, novo.horarios?.[d] ?? ""]));
    if (JSON.stringify(hsAnt) !== JSON.stringify(hsNovo) || ant.diasDirige.length !== novo.diasDirige.length)
      m.push(`Dias que dirige: ${listaDias(ant.diasDirige, ant.horarios)} → ${listaDias(novo.diasDirige, novo.horarios)}`);
    if (novo.precisaCarona && (novo.pontoBusca ?? "") !== (ant.pontoBusca ?? "")) m.push(`Buscar em: ${ant.pontoBusca || "—"} → ${novo.pontoBusca || "—"}`);
    if (novo.contato !== ant.contato) m.push(`Responsável: ${ant.contato || "—"} → ${novo.contato || "—"}`);
    if (novo.obs !== ant.obs) m.push(novo.obs ? `Observação: “${novo.obs}”` : "Observação apagada");
    const carro = (v?: { modelo: string; placa: string }) => (v ? [v.modelo, v.placa].filter(Boolean).join(" · ") : "—");
    if (carro(novo.veiculo) !== carro(ant.veiculo)) m.push(`Carro: ${carro(ant.veiculo)} → ${carro(novo.veiculo)}`);
    return m;
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const novo = montar();
    const avisos: string[] = [];
    if (pessoa) {
      // Avisa antes de desfazer escala/caronas sem querer.
      if (!dirige && pessoa.diasDirige.length > 0)
        avisos.push(`${pessoa.nome} sai da escala de motorista em ${pessoa.diasDirige.length} ${pessoa.diasDirige.length === 1 ? "dia" : "dias"}.`);
      const perdem = pessoa.diaMarcado && (!dirige || novo.diaMarcado !== pessoa.diaMarcado) ? passageirosDe(db, pessoa, pessoa.diaMarcado) : [];
      if (perdem.length) avisos.push(`${perdem.map((x) => x.nome).join(", ")} ${perdem.length === 1 ? "fica" : "ficam"} sem carona.`);
      if (novo.diaMarcado && novo.diaMarcado !== pessoa.diaMarcado) {
        const aviso = avisoTrocaDia(db, { ...pessoa, diaMarcado: null }, novo.diaMarcado);
        if (aviso) avisos.push(aviso.replace(/\n\nContinuar\?$/, ""));
      }
      const itens = mudancas(novo);
      if (itens.length === 0 && avisos.length === 0) return fechar();
      const ok = await confirmar({ titulo: `Salvar as mudanças de ${pessoa.nome}?`, itens, avisos, botao: "Salvar" });
      if (!ok) return;
    } else {
      const resumo = [
        novo.soMotorista ? "Só dirige" : `Doa · ${nomeDia(novo.diaMarcado)}`,
        novo.whatsapp ? `WhatsApp ${mascaraFone(novo.whatsapp)}` : "Sem WhatsApp",
        novo.daCarona ? `Dá carona · ${novo.vagas} lugares` : novo.precisaCarona ? "Precisa de carona" : "Não precisa de carona",
        ...(novo.disponibilidade === "fixo" ? ["Fixo: todos os dias da campanha"] : novo.disponibilidade === "combinar" ? ["Dias a combinar"] : []),
        ...(novo.diasDirige.length ? [`Dirige em: ${listaDias(novo.diasDirige, novo.horarios)}`] : []),
      ];
      const ok = await confirmar({ titulo: `Adicionar ${novo.nome || "pessoa"}?`, itens: resumo, botao: "Adicionar" });
      if (!ok) return;
    }
    salvar(novo);
  }

  async function excluir() {
    if (!pessoa) return;
    const perdem = pessoa.diaMarcado ? passageirosDe(db, pessoa, pessoa.diaMarcado) : [];
    const ok = await confirmar({
      titulo: `Excluir ${pessoa.nome}?`,
      texto: "Sai do dia e das caronas.",
      avisos: perdem.length ? [`${perdem.map((x) => x.nome).join(", ")} ${perdem.length === 1 ? "fica" : "ficam"} sem carona.`] : [],
      botao: "Excluir",
      perigo: true,
    });
    if (ok && (await agir({ tipo: "pessoa.remover", id: pessoa.id }))) fechar();
  }

  // 12.52: Esc, Fechar ou Cancelar com algo mudado perguntam antes de jogar fora.
  const inicial = useRef<string | null>(null);
  if (inicial.current === null) inicial.current = JSON.stringify(montar());
  const fechando = useRef(false);
  async function tentarFechar() {
    if (fechando.current) return;
    if (JSON.stringify(montar()) === inicial.current) return fechar();
    fechando.current = true;
    const ok = await confirmar({ titulo: "Descartar o que mudou?", itens: [], botao: "Descartar", perigo: true });
    fechando.current = false;
    if (ok) fechar();
  }

  const titulo = pessoa ? `Editar ${primeiroNome(pessoa.nome) || "pessoa"}` : comoMotorista ? "Cadastrar motorista" : "Adicionar pessoa";

  return (
    <dialog
      ref={ref}
      className="g-dialogo g-ficha-dialogo"
      onClose={fechar}
      onCancel={(e) => {
        e.preventDefault();
        void tentarFechar();
      }}
    >
      <form onSubmit={enviar}>
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="g-link" onClick={() => void tentarFechar()} aria-label="Fechar">
            Fechar ×
          </button>
        </header>

        {/* 1. Quem é */}
        <section className="g-bloco">
          <h3>Quem é</h3>
          <div className="g-dialogo-grade g-grade-3">
            <label className="campo">
              <span>Nome</span>
              <input type="text" value={nome} maxLength={80} required onChange={(e) => setNome(e.target.value)} />
            </label>
            <label className="campo">
              <span>WhatsApp</span>
              <input type="tel" value={whats} placeholder="(11) 90000-0000" onChange={(e) => setWhats(mascaraFone(e.target.value))} />
            </label>
            <label className="campo">
              <span>Sai de</span>
              <select value={cidade} onChange={(e) => setCidade(e.target.value as Cidade | "")}>
                <option value="">Não informado</option>
                {(Object.keys(ROTULO_CIDADE) as Cidade[]).map((c) => (
                  <option key={c} value={c}>
                    {ROTULO_CIDADE[c]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* 2. O que vai fazer */}
        <section className="g-bloco">
          <h3>Na campanha</h3>
          <Escolha
            rotulo="O que a pessoa faz"
            valor={soMotorista}
            opcoes={[
              { valor: false, rotulo: `Doa ${DOACAO}` },
              { valor: true, rotulo: "Só dirige (não doa)" },
            ]}
            aoMudar={setSoMotorista}
          />
          {!soMotorista && (
            <>
              <label className="campo">
                <span>Dia que vai doar</span>
                <select value={diaMarcado} onChange={(e) => setDiaMarcado(e.target.value)}>
                  <option value="">Ainda sem dia</option>
                  {db.config.dias.map((d) => {
                    const n = doadoresDoDia(db, d.id).length;
                    return (
                      <option key={d.id} value={d.id}>
                        {curta(d.data)} · {n}
                        {d.meta > 0 ? `/${d.meta}${n >= d.meta ? " (meta batida)" : ""}` : ""}
                      </option>
                    );
                  })}
                </select>
              </label>
              <Escolha
                rotulo={`Como vai até ${CIDADE_DO_LOCAL}`}
                valor={transporte === "indef" ? ("indef" as TransporteEscolha) : transporte}
                opcoes={[
                  { valor: "pede" as TransporteEscolha, rotulo: "Precisa de carona" },
                  { valor: "nao" as TransporteEscolha, rotulo: "Vai por conta" },
                  { valor: "oferece" as TransporteEscolha, rotulo: "Vai de carro e leva gente" },
                ]}
                aoMudar={setTransporte}
              />
              {transporte === "pede" && !destino && (
                <label className="campo">
                  <span>Onde o motorista busca (em {CIDADE_DE_SAIDA})</span>
                  <input
                    type="text"
                    value={pontoBusca}
                    maxLength={120}
                    placeholder="Em branco = ponto de encontro geral"
                    onChange={(e) => setPontoBusca(e.target.value)}
                  />
                </label>
              )}
              {transporte === "indef" && <p className="g-mudo">Ainda não informou como vai.</p>}
              {destino && <p className="g-mudo">Quem está em {CIDADE_DO_LOCAL} não precisa de carona.</p>}
            </>
          )}
        </section>

        {/* 3. Carro (só para quem dirige) */}
        {dirige && (
          <section className="g-bloco g-bloco-carro">
            {carroOutrosDias ? (
              <div className="g-bloco-cab">
                <h3>{transporte === "nao" ? "Dá carona em outros dias" : "Também dá carona em outros dias"}</h3>
                <button
                  type="button"
                  className="g-link"
                  onClick={() => {
                    setVerExtras(false);
                    setDiasDirige(diasDirige.filter((d) => d === diaMarcado));
                  }}
                >
                  Não dá carona
                </button>
              </div>
            ) : (
              <h3>Carro</h3>
            )}
            <div className="g-dialogo-grade">
              <div className="campo">
                <span>Lugares para passageiros</span>
                <div className="g-passo" role="group" aria-label="Lugares para passageiros">
                  <button type="button" aria-label="Menos um lugar" disabled={vagas <= 1} onClick={() => setVagas(Math.max(1, vagas - 1))}>
                    −
                  </button>
                  <b aria-live="polite">{vagas}</b>
                  <button type="button" aria-label="Mais um lugar" disabled={vagas >= 8} onClick={() => setVagas(Math.min(8, vagas + 1))}>
                    +
                  </button>
                </div>
              </div>
              {oferece && (
                <div className="campo">
                  <span>{diaMarcado ? `Em ${nomeDia(diaMarcado)}, sai de ${CIDADE_DE_SAIDA} às` : `Sai de ${CIDADE_DE_SAIDA} às`}</span>
                  <CampoHora valor={horaSaida} rotulo="Horário de saída" aoMudar={setHoraSaida} />
                </div>
              )}
            </div>

            {(soMotorista || verExtras) && db.config.dias.length > 0 && (
              <Escolha
                rotulo={soMotorista ? "Quando dirige" : "Em outros dias"}
                valor={disp}
                opcoes={[
                  { valor: "dias", rotulo: "Escolhidos" },
                  { valor: "fixo", rotulo: "Fixo" },
                  { valor: "combinar", rotulo: "A combinar" },
                ]}
                aoMudar={setDisp}
              />
            )}
            {(soMotorista || verExtras) && disp === "fixo" && (
              <div className="campo">
                <span>Vai em todos os dias, menos</span>
                <ChipsDias
                  dias={diasChips.filter((d) => d.id !== diaMarcado)}
                  marcados={diasFora}
                  aoMudar={setDiasFora}
                />
              </div>
            )}
            {(soMotorista || verExtras) && disp === "combinar" && diasExtras.length === 0 && (
              <p className="g-mudo">Ligue antes: a pessoa não disse os dias. Ela aparece em “+ Carro” como “a combinar”.</p>
            )}
            {soMotorista && disp !== "fixo" && db.config.dias.length > 0 && (
              <div className="campo">
                <span>{disp === "combinar" ? "Dias já combinados" : "Dias que vai dirigir"}</span>
                <DiasHorarios
                  lugares={{ padrao: vagas, valores: vagasDia, aoMudar: setVagasDia }}
                  dias={diasChips}
                  marcados={diasDirige}
                  horarios={horarios}
                  padrao={pessoa?.horaSaida}
                  disse={disse}
                  aoMudar={(m, h) => {
                    setDiasDirige(m);
                    setHorarios(h);
                  }}
                />
              </div>
            )}
            {!soMotorista &&
              db.config.dias.length > 0 &&
              (verExtras ? (
                disp !== "fixo" && <div className="campo">
                  <span>{carroOutrosDias ? "Leva gente nestes dias (sem doar)" : "Também dirige nestes dias (sem doar)"}</span>
                  <DiasHorarios
                    lugares={{ padrao: vagas, valores: vagasDia, aoMudar: setVagasDia }}
                    dias={diasChips.filter((d) => d.id !== diaMarcado)}
                    marcados={diasExtras}
                    horarios={horarios}
                    padrao={normalizarHora(horaSaida) || undefined}
                    disse={disse}
                    aoMudar={(m, h) => {
                      setDiasDirige(m);
                      setHorarios(h);
                    }}
                  />
                </div>
              ) : (
                <button type="button" className="g-link g-link-mais" onClick={() => setVerExtras(true)}>
                  + Também vai dirigir em outro dia
                </button>
              ))}
            <div className="g-perfil-carro">
              {pessoa ? <EscolherFoto valor={foto} nome={nome} aoMudar={mudarFoto} /> : <span className="g-mudo">Foto: depois de salvar.</span>}
              {erroFoto && <p className="erro">{erroFoto}</p>}
              <div className="g-dialogo-grade">
                <label className="campo">
                  <span>Carro e cor</span>
                  <input type="text" value={modelo} maxLength={40} placeholder="Ex.: Gol prata" onChange={(e) => setModelo(e.target.value)} />
                </label>
                <label className="campo">
                  <span>Placa</span>
                  <input type="text" value={placa} maxLength={8} placeholder="ABC1D23" onChange={(e) => setPlaca(formatarPlaca(e.target.value))} />
                </label>
              </div>
            </div>
          </section>
        )}

        {!soMotorista && (transporte === "pede" || transporte === "nao") && !verExtras && db.config.dias.length > 0 && (
          <button type="button" className="g-link g-link-mais" onClick={() => setVerExtras(true)}>
            + Tem carro e leva gente em outros dias
          </button>
        )}

        {/* 4. Contato e notas */}
        <section className="g-bloco">
          <h3>Contato e notas</h3>
          <div className="campo">
            <span>Responsável pelo contato</span>
            <SeletorResponsavel db={db} valor={contato} aoMudar={setContato} agir={agir} rotulo="Responsável pelo contato" />
          </div>
          {pessoa?.recado && (
            <div className="campo">
              <span>Recado da pessoa (pelo site)</span>
              <p className="g-recado">“{pessoa.recado}”</p>
            </div>
          )}
          <label className="campo">
            <span>Observação</span>
            <textarea value={obs} maxLength={300} rows={2} placeholder="Ex.: só pode à tarde, leva acompanhante…" onChange={(e) => setObs(e.target.value)} />
          </label>
          {pessoa && <HistoricoLista p={pessoa} />}
        </section>

        {/* O aviso da página fica atrás do modal: o erro aparece aqui dentro. */}
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <footer>
          {pessoa && (
            <button type="button" className="g-link perigo g-excluir" onClick={excluir} disabled={ocupado}>
              Excluir cadastro
            </button>
          )}
          <button type="button" className="botao botao-mini botao-claro" onClick={() => void tentarFechar()}>
            Cancelar
          </button>
          <button type="submit" className="botao botao-mini" disabled={ocupado}>
            {ocupado ? "Salvando…" : pessoa ? "Salvar" : "Adicionar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
