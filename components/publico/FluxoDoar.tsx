"use client";
import SubirCoracoes from "@/components/comum/SubirCoracoes";
import CampoHora from "@/components/comum/CampoHora";
import Link from "next/link";
import { useEffect, useState } from "react";
import { arquivoAgenda, eventoDoacao } from "@/lib/agenda";
import type { InfoPublica } from "@/lib/publico";
import { ddmm, diaDaSemana, mascaraFone, normalizarFone, normalizarHora, pontoCurto, primeiroNome, SAIDA_PADRAO } from "@/lib/util";
import PerfilCarro, { PERFIL_VAZIO, type Perfil } from "./PerfilCarro";
import { Combinar, enterVaiPara, Opcao, Topo, usePassoNoEndereco, Vagas } from "./Passos";
import FolhaDias from "./FolhaDias";
import DiasComHora from "./DiasComHora";
import Requisitos, { DigaNaRecepcao } from "./Requisitos";
import { horariosSalvos, listaSalva, textoSalvo, useRascunho } from "./useRascunho";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL, MARCA } from "@/lib/campanha";

type Cidade = "saida" | "destino" | "outra";
type Transporte = "carona" | "levo" | "conta";

export default function FluxoDoar({ info }: { info: InfoPublica }) {
  // Com as caronas desligadas, a etapa "De onde você sai?" some e todo mundo vai por conta.
  const [cidade, setCidade] = useState<Cidade | null>(CARONAS_ATIVAS ? null : "outra");
  const [origem, setOrigem] = useState("");
  const [transporte, setTransporte] = useState<Transporte | null>(null);
  const [vagas, setVagas] = useState(3);
  const [horaSaida, setHoraSaida] = useState(SAIDA_PADRAO);
  const [nome, setNome] = useState("");
  const [whats, setWhats] = useState("");
  const [recado, setRecado] = useState("");
  const [pontoBusca, setPontoBusca] = useState("");
  const [dias, setDias] = useState<string[]>([]);
  // Quem vai de carro: pode levar gente também em outros dias (sem doar)?
  const [outrosDias, setOutrosDias] = useState<boolean | null>(null);
  const [diasCarona, setDiasCarona] = useState<string[]>([]);
  const [horariosCarona, setHorariosCarona] = useState<Record<string, string>>({});
  const [combinar, setCombinar] = useState(false);
  const [perfil, setPerfil] = useState<Perfil>(PERFIL_VAZIO);
  const [isca, setIsca] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  // 12.52: hora e lugares que ficaram gravados (num recadastro podem ser os de antes).
  const [feito, setFeito] = useState<{ dia: string | null; hora?: string; vagas?: number } | null>(null);
  const [jaExiste, setJaExiste] = useState(false);
  const { passo: passoSalvo, avancar: proximaEtapa, voltar: voltarPasso, retomar } = usePassoNoEndereco(() => setErro(""));
  const abertos = info.dias.filter((d) => !d.cheio);
  const [escolhendoDia, setEscolhendoDia] = useState(false);
  const existe = (id: string) => info.dias.some((d) => d.id === id);

  const pulaTransporte = cidade !== "saida";
  const leva = !pulaTransporte && transporte === "levo";
  // 12.52: só pergunta de outros dias se existe outro dia além do da doação.
  const haOutros = info.dias.some((d) => !dias.includes(d.id));
  const levaOutros = leva && haOutros && !!outrosDias;
  // Uma pergunta por tela (pensando nos mais velhos): quem leva gente responde o carro
  // (vagas e horário) numa etapa própria, depois de escolher o dia, e os outros dias
  // de carona também ganham a sua etapa.
  const passos = pulaTransporte
    ? ["pode", ...(CARONAS_ATIVAS ? ["cidade"] : []), "voce", "dias"]
    : ["pode", "cidade", "transporte", "voce", "dias", ...(leva ? ["carro", ...(haOutros ? ["outros", ...(outrosDias ? ["outrosDias"] : [])] : []), "perfil"] : [])];
  // 12.50: se a lista de etapas encolheu (ex.: "Não" em outros dias), não passa da última.
  const passo = Math.min(passoSalvo, passos.length - 1);
  const ultimo = passo === passos.length - 1;
  const diaDoacao = info.dias.find((d) => d.id === dias[0]);
  const atual = passos[passo];
  // 12.52: saiu da etapa dos dias (ex.: "voltar" do celular com a janela aberta): a janela não reabre sozinha.
  useEffect(() => {
    if (atual !== "dias") setEscolhendoDia(false);
  }, [atual]);

  // Rascunho: o que já foi preenchido fica guardado nesta aba e volta se a pessoa sair, voltar ou recarregar.
  const { limpar } = useRascunho(
    "ajuda.rascunho.doar",
    { cidade, origem, transporte, vagas, horaSaida, nome, whats, recado, pontoBusca, dias, outrosDias, diasCarona, horariosCarona, combinar, modelo: perfil.modelo, placa: perfil.placa },
    (s) => {
      if (!s) {
        // Endereço com passo mas sem nada preenchido (link antigo, outra aba): começa do início.
        if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
        return;
      }
      const todos = new Set(info.dias.map((d) => d.id));
      const comVaga = new Set(info.dias.filter((d) => !d.cheio).map((d) => d.id));
      if (s.cidade === "saida" || s.cidade === "destino" || s.cidade === "outra") setCidade(s.cidade);
      if (s.transporte === "carona" || s.transporte === "levo" || s.transporte === "conta") setTransporte(s.transporte);
      setOrigem(textoSalvo(s.origem, 120));
      if (typeof s.vagas === "number") setVagas(Math.min(8, Math.max(1, Math.round(s.vagas) || 1)));
      setHoraSaida(textoSalvo(s.horaSaida, 10));
      setNome(textoSalvo(s.nome, 80));
      setWhats(mascaraFone(textoSalvo(s.whats, 30)));
      setRecado(textoSalvo(s.recado, 300));
      setPontoBusca(textoSalvo(s.pontoBusca, 120));
      setDias(listaSalva(s.dias, comVaga).slice(0, 1));
      if (typeof s.outrosDias === "boolean") setOutrosDias(s.outrosDias);
      setDiasCarona(listaSalva(s.diasCarona, todos));
      setHorariosCarona(horariosSalvos(s.horariosCarona, todos));
      setCombinar(s.combinar === true);
      setPerfil({ foto: null, modelo: textoSalvo(s.modelo, 60), placa: textoSalvo(s.placa, 12) });
      // Sem dia válido no rascunho: volta para a etapa de escolher o dia (a foto não é guardada no aparelho).
      const diaOk = listaSalva(s.dias, comVaga).length > 0;
      retomar(diaOk ? undefined : s.cidade && s.cidade !== "saida" ? 3 : 4);
    },
  );

  const voltar = () => {
    setErro("");
    voltarPasso();
  };

  // O que falta em cada etapa (null = ok). 12.52: o "avançar" do navegador pula etapas, então
  // o envio confere todas de novo.
  const problema = (etapa: string): string | null => {
    if (etapa === "cidade") {
      if (!cidade) return "Escolha de onde você sai.";
      if (cidade === "outra" && origem.trim().length < 2) return "Conte de qual cidade você sai.";
    }
    if (etapa === "transporte" && !transporte) return "Escolha como você vai.";
    if (etapa === "voce") {
      if (nome.trim().length < 2) return "Informe o seu nome.";
      if (normalizarFone(whats).length < 10) return "Informe o WhatsApp com DDD.";
    }
    if (etapa === "dias" && info.dias.length > 0 && dias.length === 0) return "Escolha o dia em que vai doar.";
    if (etapa === "outros" && outrosDias === null) return "Responda se pode levar gente em outros dias.";
    if (etapa === "outrosDias" && !combinar) {
      const extras = diasCarona.filter((d) => !dias.includes(d));
      if (extras.length === 0) return "Escolha pelo menos um dia, ou volte e responda “Não”.";
      if (extras.some((d) => !normalizarHora(horariosCarona[d] ?? ""))) return `Diga o horário que sai de ${CIDADE_DE_SAIDA} em cada dia.`;
    }
    return null;
  };

  const avancar = () => {
    setErro("");
    // Sem dia ainda: em vez de só dar erro, abre a janela de escolher o dia.
    if (atual === "dias" && info.dias.length > 0 && dias.length === 0 && abertos.length > 0) return setEscolhendoDia(true);
    const p = problema(atual);
    if (p) return setErro(p);
    if (ultimo) return enviar();
    proximaEtapa();
  };

  async function enviar() {
    for (const etapa of passos) {
      const p = problema(etapa);
      if (p) return setErro(p);
    }
    setEnviando(true);
    try {
      const r = await fetch("/api/cadastro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tipo: "doar",
          nome,
          whatsapp: normalizarFone(whats),
          cidade,
          origem,
          transporte: cidade === "saida" ? transporte : "conta",
          vagas,
          horaSaida: transporte === "levo" ? normalizarHora(horaSaida) : "",
          pontoBusca: cidade === "saida" && transporte === "carona" ? pontoBusca : "",
          dias,
          diasCarona: levaOutros && !combinar ? diasCarona.filter((d) => !dias.includes(d)) : [],
          horariosCarona: levaOutros && !combinar ? horariosCarona : {},
          combinar: levaOutros && combinar,
          recado,
          ...(transporte === "levo" && cidade === "saida" ? { retrato: perfil.foto, veiculo: { modelo: perfil.modelo, placa: perfil.placa } } : {}),
          site: isca,
        }),
      });
      const b = await r.json().catch(() => ({}));
      if (r.status === 409 && b.jaExiste) {
        limpar();
        return setJaExiste(true);
      }
      if (!r.ok) throw new Error(b.erro || "Não deu para salvar agora. Tente de novo.");
      limpar();
      setFeito({ dia: typeof b.dia === "string" ? b.dia : null, hora: typeof b.hora === "string" ? b.hora : undefined, vagas: typeof b.vagas === "number" && b.vagas > 0 ? b.vagas : undefined });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para salvar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  if (jaExiste)
    return (
      <main className="app fluxo">
        <Topo titulo="Doar" />
        <div className="ticket cartao">
          <h2>Você já tem cadastro</h2>
          <p>Esse WhatsApp já está cadastrado para doar. Dá para ver seu dia, trocar a data ou pedir carona em “Minha doação”.</p>
          <Link href="/minha" className="botao">
            Ver minha doação <span aria-hidden="true">→</span>
          </Link>
        </div>
      </main>
    );

  if (feito)
    return (
      <Confirmacao
        info={info}
        nome={nome}
        dia={feito.dia}
        cidade={cidade!}
        transporte={cidade === "saida" ? transporte! : "conta"}
        vagas={feito.vagas ?? vagas}
        horaSaida={feito.hora || horaSaida}
        combinar={levaOutros && combinar}
        outros={levaOutros && !combinar ? info.dias.filter((d) => diasCarona.includes(d.id) && !dias.includes(d.id)).map((d) => `${ddmm(d.data)} (${normalizarHora(horariosCarona[d.id] ?? "")})`) : []}
      />
    );

  return (
    <main className="app fluxo">
      <Topo titulo="Doar" passo={passo + 1} total={passos.length} voltar={passo > 0 ? voltar : undefined} />
      <form
        className="ticket cartao"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          avancar();
        }}
      >
        {atual === "pode" && (
          <>
            <h2>Você pode doar?</h2>
            <p className="nota">Confira antes de marcar o dia. Na dúvida, a triagem do hemocentro confirma.</p>
            <Requisitos so="pode" contato={info.contato} />
            <p className="nota">
              Quem não pode doar também ajuda: {CARONAS_ATIVAS && <><Link href="/carona">dando carona</Link> ou </>}compartilhando a campanha.
            </p>
          </>
        )}

        {atual === "cidade" && (
          <>
            <h2>De onde você sai?</h2>
            <p className="nota">Assim a gente sabe se você precisa de carona.</p>
            <div className="opcoes">
              <Opcao on={cidade === "saida"} titulo={CIDADE_DE_SAIDA} detalhe={`Organizamos carona, por volta das ${SAIDA_PADRAO}`} onClick={() => setCidade("saida")} />
              <Opcao on={cidade === "destino"} titulo={CIDADE_DO_LOCAL} detalhe="Você vai direto ao hemocentro" onClick={() => setCidade("destino")} />
              <Opcao on={cidade === "outra"} titulo="Outra cidade" onClick={() => setCidade("outra")} />
            </div>
            {cidade === "outra" && (
              <label className="campo">
                <span>Qual cidade?</span>
                <input type="text" value={origem} onChange={(e) => setOrigem(e.target.value)} maxLength={120} placeholder="Ex.: nome da cidade" autoFocus />
              </label>
            )}
          </>
        )}

        {atual === "transporte" && (
          <>
            <h2>Como você vai até {CIDADE_DO_LOCAL}?</h2>
            <div className="opcoes">
              {/* Balão fixo em cima de "Preciso de carona", com a ponta para baixo: é a quem mais interessa. Quem leva carro vê o horário na etapa do carro. */}
              <p className="balao-opcao acima">
                Saída de {CIDADE_DE_SAIDA} por volta das <b>{SAIDA_PADRAO}</b>, da {pontoCurto(info.ponto)}. Um dia antes, a gente te chama no WhatsApp para confirmar.
              </p>
              <Opcao on={transporte === "carona"} titulo="Preciso de carona" detalhe="A gente te encaixa num carro" onClick={() => setTransporte("carona")} />
              <Opcao on={transporte === "conta"} titulo="Vou por conta" detalhe="Não preciso de carona" onClick={() => setTransporte("conta")} />
              <Opcao on={transporte === "levo"} titulo="Vou de carro e levo gente" detalhe="Sobra lugar no seu carro" onClick={() => setTransporte("levo")} />
            </div>
            {transporte === "carona" && (
              <>
                <label className="campo">
                  <span>
                    Onde o motorista te busca em {CIDADE_DE_SAIDA}? <small className="opcional">(opcional)</small>
                  </span>
                  <input
                    type="text"
                    value={pontoBusca}
                    onChange={(e) => setPontoBusca(e.target.value)}
                    maxLength={120}
                    placeholder="Ex.: em frente à rodoviária, Rua X nº 123"
                  />
                </label>
                <p className="nota">Se deixar em branco, a gente combina pelo WhatsApp. Dá para mudar depois em “Minha doação”.</p>
              </>
            )}
          </>
        )}

        {atual === "carro" && (
          <>
            <h2>Seu carro no dia da doação</h2>
            {diaDoacao && (
              <p className="nota">
                No dia <b>{ddmm(diaDoacao.data)}</b> ({diaDaSemana(diaDoacao.data)}).
              </p>
            )}
            <Vagas valor={vagas} aoMudar={setVagas} />
            <div className="campo">
              <span>Que horas você sai de {CIDADE_DE_SAIDA}?</span>
              <CampoHora valor={horaSaida} rotulo={`Que horas você sai de ${CIDADE_DE_SAIDA}?`} avisoFora={false} aoMudar={setHoraSaida} />
            </div>
            <p className="nota">
              Saída da {pontoCurto(info.ponto)}. Horário sugerido: {SAIDA_PADRAO}.
            </p>
            <p className="aviso aviso-forte">
              <b>É ida e volta:</b> quem leva gente também traz de volta para {CIDADE_DE_SAIDA} no mesmo dia.
            </p>
          </>
        )}

        {atual === "perfil" && (
          <>
            <h2>Sua foto e o carro</h2>
            <p className="nota">Opcional. Ajuda quem vai com você a te reconhecer. Só essas pessoas veem.</p>
            <PerfilCarro solto valor={perfil} aoMudar={setPerfil} nome={nome} />
          </>
        )}

        {atual === "voce" && (
          <>
            <h2>Quem é você?</h2>
            {cidade === "destino" && <p className="nota">Em {CIDADE_DO_LOCAL} não precisa de carona: é só ir no dia marcado.</p>}
            <label className="campo">
              <span>Nome</span>
              <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} onKeyDown={enterVaiPara(() => document.getElementById("doar-whats"))} enterKeyHint="next" autoComplete="name" maxLength={80} placeholder="Como te chamam" />
            </label>
            <label className="campo">
              <span>WhatsApp</span>
              <input
                type="tel"
                inputMode="numeric"
                value={whats}
                onChange={(e) => setWhats(mascaraFone(e.target.value))}
                autoComplete="tel-national"
                placeholder="(11) 90000-0000"
              />
            </label>
            <p className="nota">É por ele que a gente confirma seu dia e, depois, você entra em “Minha doação”.</p>
            <label className="campo">
              <span>
                Recado para a organização <small className="opcional">(opcional)</small>
              </span>
              <textarea value={recado} onChange={(e) => setRecado(e.target.value)} maxLength={300} rows={2} placeholder="Ex.: só posso depois das 15h, vou com acompanhante…" />
            </label>
          </>
        )}

        {atual === "outros" && (
          <>
            <h2>Pode levar gente em outros dias também?</h2>
            <p className="nota">Mesmo sem doar nesses dias. É ida e volta, como no dia da sua doação. Dá para mudar depois em “Minha doação”.</p>
            <div className="opcoes opcoes-duas">
              <Opcao on={outrosDias === true} titulo="Sim" detalhe="Escolho os dias" onClick={() => (setErro(""), setOutrosDias(true))} />
              <Opcao on={outrosDias === false} titulo="Não" detalhe="Só no dia da doação" onClick={() => (setErro(""), setOutrosDias(false))} />
            </div>
          </>
        )}

        {atual === "outrosDias" && (
          <>
            <h2>Em quais outros dias você pode levar?</h2>
            {!combinar && (
              <DiasComHora
                dias={info.dias.filter((d) => !dias.includes(d.id))}
                marcados={diasCarona}
                horarios={horariosCarona}
                padrao={normalizarHora(horaSaida)}
                aoMudar={(m, h) => {
                  setDiasCarona(m);
                  setHorariosCarona(h);
                }}
              />
            )}
            <Combinar valor={combinar} aoMudar={(v) => (setErro(""), setCombinar(v))} />
          </>
        )}

        {atual === "dias" && (
          <>
            <h2>Qual dia você vai doar?</h2>
            <p className="nota">Se precisar trocar depois, é só ir em “Minha doação”.</p>
            {info.dias.length === 0 ? (
              <p className="nota">As datas ainda vão ser divulgadas. A gente te avisa pelo WhatsApp.</p>
            ) : abertos.length === 0 ? (
              <p className="aviso">Todos os dias já bateram a meta. Fale com a organização.</p>
            ) : (
              <>
                {diaDoacao && (
                  <div className="dia-escolhido">
                    <small>{diaDaSemana(diaDoacao.data)}</small>
                    <b>{ddmm(diaDoacao.data)}</b>
                  </div>
                )}
                <button type="button" className={`botao-dias${diaDoacao ? " leve" : ""}`} onClick={() => setEscolhendoDia(true)} aria-haspopup="dialog">
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="5.5" width="16" height="14" rx="2" />
                    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
                  </svg>
                  {diaDoacao ? "Trocar o dia" : "Escolher o dia"}
                </button>
                {escolhendoDia && (
                  <FolhaDias
                    titulo="Escolha o dia"
                    dica="Toque no dia em que você vai doar. Embaixo de cada dia: quantos doadores ainda faltam."
                    dias={info.dias}
                    marcados={dias}
                    modo="doar"
                    unico
                    carona={transporte === "carona" && cidade === "saida"}
                    aoConfirmar={(ids) => {
                      setErro("");
                      setDias(ids);
                      setEscolhendoDia(false);
                    }}
                    aoFechar={() => setEscolhendoDia(false)}
                  />
                )}
              </>
            )}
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
          {ultimo ? (enviando ? "Enviando…" : "Confirmar cadastro") : "Continuar"} <span aria-hidden="true">→</span>
        </button>
        {ultimo && <p className="nota centro">Seus dados são usados só pela organização da campanha. Ao confirmar, você aceita receber mensagens da organização no WhatsApp sobre a sua doação (para parar, responda “parar”).</p>}
      </form>
    </main>
  );
}

function Confirmacao({
  info,
  nome,
  dia,
  cidade,
  transporte,
  vagas,
  horaSaida,
  outros,
  combinar,
}: {
  info: InfoPublica;
  nome: string;
  dia: string | null;
  cidade: Cidade;
  transporte: Transporte;
  vagas: number;
  horaSaida: string;
  outros: string[];
  combinar: boolean;
}) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(info.endereco)}`;
  const carona =
    transporte === "carona"
      ? `Carona saindo de ${CIDADE_DE_SAIDA} por volta das ${SAIDA_PADRAO}, da ${pontoCurto(info.ponto)}. Quem te leva aparece em “Minha doação” quando o carro fechar.`
      : transporte === "levo"
        ? `Você vai de carro e leva (e traz de volta) até ${vagas} ${vagas === 1 ? "pessoa" : "pessoas"}, saindo de ${CIDADE_DE_SAIDA} ${normalizarHora(horaSaida) ? `às ${normalizarHora(horaSaida)}` : `às ${SAIDA_PADRAO}`}, da ${pontoCurto(info.ponto)}.`
        : cidade === "destino"
          ? `Você mora em ${CIDADE_DO_LOCAL}: é só ir direto ao hemocentro.`
          : "Você vai por conta própria.";
  return (
    <main className="app fluxo">
      <Topo titulo="Cadastro feito" />
      <SubirCoracoes />
      <div className="ticket cartao recebido" role="status">
        <header>
          <strong>{MARCA}</strong>
        </header>
        <div className="carimbo">{dia ? "Dia marcado" : "Reserva"}</div>
        <h2>Valeu, {primeiroNome(nome)}!</h2>
        {dia ? (
          <div className="dia-previsto">
            <span className="rotulo">Seu dia</span>
            <b>{ddmm(dia)}</b>
            <span>{diaDaSemana(dia)}</span>
          </div>
        ) : (
          <p>
            {info.dias.length === 0
              ? "As datas ainda vão ser divulgadas. A gente te avisa pelo WhatsApp."
              : "O dia que você escolheu completou agora há pouco. Você ficou na lista de reserva e a gente te chama se abrir vaga (ou troque o dia em “Minha doação”)."}
          </p>
        )}
        <ul className="resumo">
          <li>
            <span className="rotulo">Onde</span>
            <span>
              {info.local} ·{" "}
              <a href={mapa} target="_blank" rel="noopener noreferrer">
                mapa ↗
              </a>
            </span>
          </li>
          <li>
            <span className="rotulo">Transporte</span>
            <span>{carona}</span>
          </li>
          {(outros.length > 0 || combinar) && (
            <li>
              <span className="rotulo">Outros dias</span>
              <span>{combinar ? "A organização combina com você os outros dias de carona." : `Você também pode levar gente em ${outros.join(", ")}. A organização te chama se precisar.`}</span>
            </li>
          )}
          <li>
            <span className="rotulo">Levar</span>
            <span>Documento oficial com foto.</span>
          </li>
          <li>
            <span className="rotulo">No dia</span>
            <span>Durma bem, não vá em jejum (evite comida gordurosa), beba bastante água e não tome bebida alcoólica nas 12 horas antes.</span>
          </li>
        </ul>
        <DigaNaRecepcao />
        <p className="nota">
          {dia
            ? "Seu dia está marcado e garantido: você não precisa esperar resposta para ir. A organização manda uma mensagem no WhatsApp para confirmar o cadastro e, na véspera, um lembrete com o que levar. Se não puder ir, avise em “Minha doação”."
            : "A organização confirma com você pelo WhatsApp. Se não puder ir, avise em “Minha doação”."}
        </p>

        <div className="barras" />
        {dia && (
          <a
            className="botao botao-claro"
            href={arquivoAgenda(eventoDoacao({ data: dia, carona: cidade === "saida" && (transporte === "carona" || transporte === "levo"), hora: transporte === "levo" ? horaSaida : "", local: info.local, endereco: info.endereco, ponto: info.ponto }))}
            download="doacao.ics"
          >
            Salvar na agenda
          </a>
        )}
        <Link href="/minha" className="botao">
          Ver minha doação <span aria-hidden="true">→</span>
        </Link>
      </div>
    </main>
  );
}
