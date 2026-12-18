import { after, NextResponse } from "next/server";
import { excedeu } from "@/lib/limite";
import { horaDoMotorista, passageirosDe } from "@/lib/gestao";
import { alterarDb, gravarRetrato, novoId, validarRetrato } from "@/lib/db";
import { aceitaCarona, consertar, diasFuturos, diasPublicos, escolherDia, lerVeiculo } from "@/lib/regras";
import { entrarPessoa } from "@/lib/sessao";
import { confirmarCadastroAgora } from "@/lib/zap";
import type { Cidade, Pessoa } from "@/lib/tipos";
import { lerHorarios, normalizarFone, normalizarHora, primeiroDiaAberto, registrar, SAIDA_PADRAO } from "@/lib/util";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, CIDADE_DO_LOCAL } from "@/lib/campanha";

export const dynamic = "force-dynamic";

const erro = (msg: string, status = 400) => NextResponse.json({ erro: msg }, { status });
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  if (excedeu(req, "cadastro", 15, 10 * 60_000)) return erro("Muitos cadastros seguidos deste aparelho. Espere alguns minutos.", 429);
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return erro("Pedido inválido.");
  if (texto(b.site, 200)) return NextResponse.json({ ok: true }); // isca para robôs

  const tipo = b.tipo === "carona" ? "carona" : "doar";
  const nome = texto(b.nome, 80);
  const whatsapp = normalizarFone(texto(b.whatsapp, 30));
  if (nome.length < 2) return erro("Informe o seu nome.");
  if (whatsapp.length < 10 || whatsapp.length > 11) return erro("Informe o WhatsApp com DDD.");
  const diasPedidos: string[] = Array.isArray(b.dias) ? b.dias.filter((d: unknown) => typeof d === "string").slice(0, 60) : [];
  const vagas = Math.min(8, Math.max(1, Number(b.vagas) || 3));
  // Recado opcional para a organização: vai para a Observação da ficha.
  const recado = texto(b.recado, 300);
  // a observação tem teto: recados repetidos pelo site não fazem a ficha crescer sem fim
  const juntarObs = (antes: string) => (!recado || antes.includes(recado) || antes.length + recado.length > 1500 ? antes : antes ? `${antes} · ${recado}` : recado);
  const hoje = primeiroDiaAberto();
  // Foto e carro do motorista (12.45, opcionais). Num cadastro que já existia, só preenchem o que estava vazio
  // (quem souber o número de alguém não troca a foto dessa pessoa por aqui).
  const retrato = validarRetrato(b.retrato);
  const veiculo = lerVeiculo(b.veiculo);
  let fotoDe: string | null = null;
  const perfil = (p: Pessoa, agora: string) => {
    if (veiculo && !p.veiculo) p.veiculo = veiculo;
    if (retrato && !p.retrato) {
      p.retrato = agora;
      fotoDe = p.id;
    }
  };

  try {
    const { resultado } = await alterarDb((db) => {
      const futuros = new Set(diasPublicos(db, hoje).map((d) => d.id));
      const dias = diasPedidos.filter((d) => futuros.has(d));
      const agora = new Date().toISOString();
      const base: Pessoa = {
        id: novoId("p"),
        nome,
        whatsapp,
        dias: [],
        diaMarcado: null,
        diasDirige: [],
        diasConfirmados: [],
        confirmado: false,
        doou: false,
        soMotorista: false,
        precisaCarona: false,
        temCarro: false,
        daCarona: false,
        aDefinir: false,
        vagas: 0,
        origem: "",
        horario: "qualquer",
        horarioObs: "",
        contato: "",
        obs: recado,
        fonte: "site",
        criadoEm: agora,
      };

      // "Não sei os dias certos: a organização combina comigo" (12.43).
      const combinar = b.combinar === true;
      if (tipo === "carona") {
        // Os dias oferecidos são DISPONIBILIDADE: a organização escala depois (diasDirige).
        if (dias.length === 0 && !combinar) return { erro: "Escolha pelo menos um dia." } as const;
        // Horário que sai da cidade de saída em cada dia (livre; o sugerido é 14h30).
        const horarios = lerHorarios(b.horarios, new Set(dias)) ?? {};
        const mesmoNumero = db.pessoas.filter((p) => p.whatsapp === whatsapp);
        const existente = mesmoNumero.find((p) => p.soMotorista) ?? mesmoNumero.find((p) => !p.soMotorista);
        if (existente) {
          // Uma pessoa por WhatsApp: quem já doa só ganha "também dou carona".
          if (existente.soMotorista) existente.dias = Array.from(new Set([...existente.dias, ...dias]));
          else existente.diasPodeDirigir = Array.from(new Set([...(existente.diasPodeDirigir ?? []), ...dias]));
          existente.vagas = vagas;
          if (combinar && existente.disponibilidade !== "fixo") existente.disponibilidade = "combinar";
          existente.horarios = { ...(existente.horarios ?? {}), ...horarios };
          // Quem doa só ganha "pode levar gente nesses dias": o transporte do dia da doação
          // (inclusive se precisa de carona ou vai por conta) continua como estava (12.50: vaiPorConta).
          if (!existente.soMotorista && !existente.daCarona && !existente.precisaCarona) existente.vaiPorConta = true;
          existente.daCarona = existente.temCarro = true;
          if (!existente.soMotorista) existente.aDefinir = false;
          existente.obs = juntarObs(existente.obs);
          perfil(existente, agora);
          existente.atualizadoEm = agora;
          existente.mudouPeloSite = agora;
          registrar(existente, "ofereceu carona", true);
          consertar(db);
          return { pessoa: existente, dia: null, atualizado: true } as const;
        }
        const p: Pessoa = {
          ...base,
          soMotorista: true,
          temCarro: true,
          daCarona: true,
          vagas,
          dias, // quem só dirige: dias = disse que pode
          disponibilidade: combinar ? "combinar" : undefined,
          horarios,
          origem: CIDADE_DE_SAIDA,
          cidade: "saida",
          horario: "tarde",
          horarioObs: `saída às ${SAIDA_PADRAO}`,
        };
        perfil(p, agora);
        db.pessoas.push(p);
        return { pessoa: p, dia: null, atualizado: false } as const;
      }

      // Doação
      const jaDoa = db.pessoas.find((p) => p.whatsapp === whatsapp && !p.soMotorista);
      if (jaDoa && !(jaDoa.cancelado && !jaDoa.diaMarcado)) return { jaExiste: true } as const;
      const cidade: Cidade = ["saida", "destino", "outra"].includes(b.cidade) ? b.cidade : "outra";
      const transporte = cidade === "saida" ? (["carona", "levo", "conta"].includes(b.transporte) ? b.transporte : "conta") : "conta";
      // Sem datas divulgadas: fica na reserva. Com datas, precisa de um dia que ainda esteja aberto.
      if (futuros.size > 0 && diasPedidos.length === 0) return { erro: "Escolha o dia em que vai doar." } as const;
      if (futuros.size > 0 && dias.length === 0)
        return { erro: "Esse dia fechou para inscrições (depois das 13h só aparecem os dias a partir de amanhã). Escolha outro." } as const;
      // Quem precisa de carona só entra em dia que ainda aceita carona (limite de caronas, 12.43).
      const pedeCarona = transporte === "carona";
      const diasOk = pedeCarona ? dias.filter((d) => aceitaCarona(db, d, jaDoa?.id)) : dias;
      if (pedeCarona && dias.length > 0 && diasOk.length === 0)
        return { erro: "Nesse dia não tem mais lugar nas caronas. Escolha outro dia ou vá por conta." } as const;
      // O site manda um dia só; se vierem vários (versão antiga), continua valendo o que mais precisa.
      const dia = escolherDia(db, diasOk, hoje);
      // Quem vai de carro pode oferecer carona em outros dias (sem doar): fica como "disse que pode dirigir".
      const levaCarro = transporte === "levo";
      const diasCarona = levaCarro && Array.isArray(b.diasCarona)
        ? (b.diasCarona as unknown[]).filter((d): d is string => typeof d === "string" && futuros.has(d) && d !== dia?.id).slice(0, 60)
        : [];
      const horariosCarona = lerHorarios(b.horariosCarona, new Set(diasCarona)) ?? {};
      // Disse que leva gente: no dia dele (vai de carro), em outros dias ou "a organização combina comigo".
      const oferece = transporte === "levo" || diasCarona.length > 0 || (levaCarro && b.combinar === true);
      const dados: Partial<Pessoa> = {
        nome,
        cidade,
        origem: cidade === "saida" ? CIDADE_DE_SAIDA : cidade === "destino" ? CIDADE_DO_LOCAL : texto(b.origem, 120) || (CARONAS_ATIVAS ? "Outra cidade" : ""),
        dias,
        diaMarcado: dia?.id ?? null,
        confirmado: false,
        doou: false,
        cancelado: false,
        precisaCarona: transporte === "carona",
        caronaDesde: transporte === "carona" ? agora : undefined,
        temCarro: transporte === "levo",
        daCarona: transporte === "levo",
        aDefinir: false,
        vagas: transporte === "levo" ? vagas : 0,
        horaSaida: transporte === "levo" ? normalizarHora(b.horaSaida) || undefined : undefined,
        pontoBusca: transporte === "carona" ? texto(b.pontoBusca, 200).replace(/\s+/g, " ").slice(0, 120) || undefined : undefined,
        horario: cidade === "saida" ? "tarde" : "qualquer",
        horarioObs: cidade === "saida" && transporte !== "conta" ? `saída às ${SAIDA_PADRAO}` : "",
        diasPodeDirigir: diasCarona,
        disponibilidade: levaCarro && b.combinar === true ? "combinar" : undefined,
        horarios: horariosCarona,
      };
      if (jaDoa) {
        // Quem tinha cancelado e voltou: reaproveita o cadastro.
        // Junta (em vez de apagar) o que já havia de carona em outros dias; quem está escalado continua com carro.
        // 12.46: quem respondeu que não leva ninguém deixa de dar carona; só ficam os dias em que já tem gente no carro.
        const futuro = new Set(diasFuturos(db, jaDoa.diasDirige));
        const comGente = jaDoa.diasDirige.filter((d) => !futuro.has(d) || passageirosDe(db, jaDoa, d).length > 0);
        const escalado = comGente.some((d) => futuro.has(d));
        Object.assign(jaDoa, dados, {
          atualizadoEm: agora,
          obs: juntarObs(jaDoa.obs),
          diasDirige: oferece ? jaDoa.diasDirige : comGente,
          diasPodeDirigir: oferece ? Array.from(new Set([...(jaDoa.diasPodeDirigir ?? []), ...diasCarona])) : comGente,
          horarios: { ...(jaDoa.horarios ?? {}), ...horariosCarona },
          daCarona: dados.daCarona || escalado,
          temCarro: dados.temCarro || escalado,
          // 12.52: quem continua dando carona mantém "fixo"/"a combinar" e o horário de saída de antes.
          disponibilidade: oferece ? (dados.disponibilidade ?? jaDoa.disponibilidade) : undefined,
          horaSaida: dados.horaSaida ?? (oferece || escalado ? jaDoa.horaSaida : undefined),
          vagas: dados.daCarona || !escalado ? dados.vagas : jaDoa.vagas,
        });
        if (transporte === "conta" && jaDoa.daCarona) jaDoa.vaiPorConta = true;
        else delete jaDoa.vaiPorConta;
        registrar(jaDoa, "voltou a se cadastrar", true);
        jaDoa.mudouPeloSite = agora;
        consertar(db);
        return { pessoa: jaDoa, dia: dia?.data ?? null, atualizado: true } as const;
      }
      const soDirigia = db.pessoas.find((p) => p.whatsapp === whatsapp && p.soMotorista);
      if (soDirigia) {
        // Já dava carona e agora também vai doar: vira um cadastro só.
        // Continua com carro se vai de carro no dia, se precisa de carona só no dia dele (leva em outros) ou se já está escalado.
        // 12.46: só continua dando carona se disse que leva gente (no dia ou em outros) ou se já tem gente no carro.
        const futuro = new Set(diasFuturos(db, soDirigia.diasDirige));
        const comGente = soDirigia.diasDirige.filter((d) => !futuro.has(d) || passageirosDe(db, soDirigia, d).length > 0);
        const levaCarroAgora = oferece || comGente.some((d) => futuro.has(d));
        const podia = soDirigia.dias.filter((d) => !dias.includes(d));
        Object.assign(soDirigia, dados, {
          soMotorista: false,
          diasDirige: oferece ? soDirigia.diasDirige : comGente,
          diasPodeDirigir: oferece ? Array.from(new Set([...(soDirigia.diasPodeDirigir ?? []), ...podia, ...diasCarona])) : comGente,
          horarios: { ...(soDirigia.horarios ?? {}), ...horariosCarona },
          daCarona: levaCarroAgora,
          temCarro: levaCarroAgora,
          disponibilidade: oferece ? (dados.disponibilidade ?? soDirigia.disponibilidade) : undefined,
          horaSaida: dados.horaSaida ?? (levaCarroAgora ? soDirigia.horaSaida : undefined),
          vagas: levaCarroAgora ? Math.max(soDirigia.vagas, dados.vagas ?? 0) : 0,
          obs: juntarObs(soDirigia.obs),
          atualizadoEm: agora,
          mudouPeloSite: agora,
        });
        if (transporte === "conta" && soDirigia.daCarona) soDirigia.vaiPorConta = true;
        else delete soDirigia.vaiPorConta;
        registrar(soDirigia, "também vai doar", true);
        consertar(db);
        return { pessoa: soDirigia, dia: dia?.data ?? null, atualizado: true } as const;
      }
      const p: Pessoa = { ...base, ...dados };
      if (levaCarro) perfil(p, agora);
      db.pessoas.push(p);
      return { pessoa: p, dia: dia?.data ?? null, atualizado: false } as const;
    }, async (r, db) => {
      if ("erro" in r || "jaExiste" in r) return false;
      // 12.51: a foto é gravada dentro da trava, antes do banco. Se falhar, a pessoa fica sem a marca de foto.
      if (fotoDe && retrato)
        await gravarRetrato(fotoDe, retrato).catch(() => {
          const p = db.pessoas.find((x) => x.id === fotoDe);
          if (p) delete p.retrato;
        });
      return true;
    });

    if ("erro" in resultado) return erro(resultado.erro as string);
    // Número que já tinha cadastro: não abre a sessão (senão bastaria saber o número para entrar).
    if ("jaExiste" in resultado)
      return NextResponse.json({ jaExiste: true, erro: "Esse WhatsApp já tem cadastro de doação." }, { status: 409 });
    // Só abre a sessão para cadastro novo; quem já existia entra em "Minha doação" pelo caminho normal.
    if (!resultado.atualizado) await entrarPessoa(whatsapp);
    // WhatsApp oficial (se ligado na gestão): a confirmação sai depois da resposta, sem atrasar o cadastro.
    if (!resultado.atualizado) after(() => confirmarCadastroAgora(resultado.pessoa.id));
    // 12.52: a confirmação mostra a hora e os lugares que ficaram gravados.
    const pr = resultado.pessoa;
    const diaId = pr.diaMarcado ?? undefined;
    return NextResponse.json({ ok: true, dia: resultado.dia, atualizado: resultado.atualizado, hora: pr.daCarona ? horaDoMotorista(pr, diaId) : "", vagas: pr.vagas });
  } catch (e) {
    console.error("[cadastro]", e);
    return erro("Não deu para salvar agora. Tente de novo.", 500);
  }
}
