import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { excedeu } from "@/lib/limite";
import { alterarDb, gravarMomento, gravarRetrato, lerDb, validarFotoMomento, validarRetrato } from "@/lib/db";
import { limparFrase } from "@/lib/galeria";
import { montarVisao } from "@/lib/minha";
import { aceitaCarona, consertar, diasPublicos, dirigeNoDia, lerVeiculo, marcarDiaEmQueDirige, sairDaCarona, saiDaCidadeDeSaida } from "@/lib/regras";
import { entrarPessoa, sairPessoa, whatsappDaSessao } from "@/lib/sessao";
import { ddmm, hojeSP, lerHorarios, normalizarFone, primeiroDiaAberto, registrar, SAIDA_PADRAO } from "@/lib/util";

export const dynamic = "force-dynamic";
const semCache = { "cache-control": "no-store" };
const erro = (msg: string, status = 400) => NextResponse.json({ erro: msg }, { status, headers: semCache });
const medida = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 4000 ? Math.round(v) : 0);
const medidas = (l: unknown, a: unknown) => (medida(l) && medida(a) ? { l: medida(l), a: medida(a) } : {});
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

// Ver os dados da sessão atual
export async function GET(req: Request) {
  const w = await whatsappDaSessao();
  if (!w) return erro("Entre com o seu WhatsApp.", 401);
  // ?ver=<id>: qual cadastro mostrar quando o número é de mais de uma pessoa
  const ver = new URL(req.url).searchParams.get("ver")?.slice(0, 40) || undefined;
  const visao = montarVisao(await lerDb(), w, hojeSP(), ver);
  if (!visao) {
    await sairPessoa();
    return erro("Não achamos cadastro com esse WhatsApp.", 404);
  }
  return NextResponse.json({ visao, whatsapp: w }, { headers: semCache });
}

// Entrar só com o número do WhatsApp
export async function POST(req: Request) {
  if (excedeu(req, "minha", 12, 10 * 60_000)) return erro("Muitas tentativas. Espere alguns minutos e tente de novo.", 429);
  const b = objeto(await req.json().catch(() => null));
  const w = normalizarFone(typeof b.whatsapp === "string" ? b.whatsapp.slice(0, 30) : "");
  if (w.length < 10) return erro("Informe o WhatsApp com DDD.");
  const visao = montarVisao(await lerDb(), w, hojeSP());
  if (!visao) return erro("Não achamos cadastro com esse WhatsApp. Confira o número ou faça o cadastro.", 404);
  await entrarPessoa(w);
  return NextResponse.json({ visao, whatsapp: w }, { headers: semCache });
}

export async function DELETE() {
  await sairPessoa();
  return NextResponse.json({ ok: true });
}

// Alterações feitas pela própria pessoa
export async function PATCH(req: Request) {
  const w = await whatsappDaSessao();
  if (!w) return erro("Entre com o seu WhatsApp.", 401);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b = objeto(await req.json().catch(() => null)) as Record<string, any>;
  const hoje = hojeSP();
  // Foto nova (12.45): validada antes, gravada depois que o banco aceitar a mudança.
  const foto = b.acao === "perfil" && b.retrato !== undefined ? (b.retrato === null ? null : validarRetrato(b.retrato)) : undefined;
  if (b.acao === "perfil" && b.retrato !== undefined && b.retrato !== null && !foto) return erro("Não deu para usar essa foto. Tente outra.");
  // "Compartilhe seu momento": foto maior (até ~1280 px), validada antes e gravada junto com o banco.
  if (b.acao === "momento" && excedeu(req, "momento", 8, 10 * 60_000)) return erro("Muitas tentativas. Espere alguns minutos e tente de novo.", 429);
  const fotoMomento = b.acao === "momento" && b.foto !== undefined ? validarFotoMomento(b.foto) : undefined;
  if (b.acao === "momento" && b.foto !== undefined && !fotoMomento) return erro("Não deu para usar essa foto. Tente outra.");
  // Código da foto e o que fazer com o arquivo depois que o banco aceitar (a função pode rodar mais de uma vez).
  let gravarPid: { pid: string; foto: string | null } | null = null;
  try {
    const { db, resultado } = await alterarDb((db) => {
      gravarPid = null;
      const p = db.pessoas.find((x) => x.id === b.pessoaId && x.whatsapp === w);
      if (!p) return "Cadastro não encontrado.";
      const abertos = diasPublicos(db, primeiroDiaAberto());
      const nota = (t: string) => {
        registrar(p, t, true);
        p.mudouPeloSite = p.atualizadoEm = new Date().toISOString();
      };

      const motoristaOk = p.soMotorista || p.daCarona;
      const r = ((): string | null => {
        switch (b.acao) {
          case "trocarDia": {
            if (p.soMotorista) return "Ação inválida.";
            if (p.doou) return "Você já doou: para outra doação, fale com a organização.";
            const d = abertos.find((x) => x.id === b.diaId);
            if (!d) return "Esse dia não está disponível.";
            if (d.cheio && p.diaMarcado !== d.id) return "Esse dia já bateu a meta. Escolha outro.";
            const dirigia = p.diaMarcado !== d.id && dirigeNoDia(p, d.id);
            if (p.precisaCarona && !dirigia && p.diaMarcado !== d.id && !aceitaCarona(db, d.id))
              return "Nesse dia não tem mais lugar nas caronas. Escolha outro dia.";
            if (p.diaMarcado !== d.id) {
              // 12.52: se já levava o carro nesse dia, continua levando.
              marcarDiaEmQueDirige(p, d.id);
              if (p.diaMarcado) sairDaCarona(db, p.id, p.diaMarcado);
              nota(p.cancelado ? `voltou e escolheu ${ddmm(d.data)}` : `trocou o dia para ${ddmm(d.data)}`);
              p.confirmado = false;
            }
            p.diaMarcado = d.id;
            p.cancelado = false;
            if (!p.dias.includes(d.id)) p.dias.push(d.id);
            return null;
          }
          case "carona": {
            // Carona só sai da cidade de saída.
            if (p.soMotorista || !saiDaCidadeDeSaida(p)) return "Ação inválida.";
            if (b.precisa && !p.precisaCarona && p.diaMarcado && !aceitaCarona(db, p.diaMarcado))
              return "Nesse dia não tem mais lugar nas caronas. Troque de dia ou vá por conta.";
            if (b.precisa && !p.precisaCarona) p.caronaDesde = new Date().toISOString();
            p.precisaCarona = !!b.precisa;
            if (p.precisaCarona) {
              // 12.50: deixa de levar o carro só no dia em que doa (os passageiros desse dia caem e a gestão vê o aviso).
              // Os outros dias em que dá carona continuam, como no cadastro e na gestão.
              delete p.vaiPorConta;
              p.horario = "tarde";
              p.horarioObs = `saída às ${SAIDA_PADRAO}`;
            } else {
              if (p.diaMarcado) sairDaCarona(db, p.id, p.diaMarcado);
              // Dá carona em outros dias: no dia dele vai por conta (não vira "vou de carro").
              if (p.daCarona) p.vaiPorConta = true;
            }
            nota(p.precisaCarona ? "pediu carona" : "não precisa mais de carona");
            return null;
          }
          case "pontoBusca": {
            if (p.soMotorista || !p.precisaCarona) return "Ação inválida.";
            const ponto = typeof b.ponto === "string" ? b.ponto.replace(/\s+/g, " ").trim().slice(0, 120) : "";
            if (ponto === (p.pontoBusca ?? "")) return null;
            p.pontoBusca = ponto || undefined;
            nota(ponto ? `pediu para ser buscado em: ${ponto}` : "tirou o lugar onde queria ser buscado");
            return null;
          }
          case "doei": {
            // A própria pessoa conta que doou: vale para um dia da campanha que já chegou.
            if (p.soMotorista) return "Ação inválida.";
            if (p.doou) return null;
            const d = db.config.dias.find((x) => x.id === (typeof b.diaId === "string" ? b.diaId : p.diaMarcado) && x.data <= hoje);
            if (!d) return "Esse dia ainda não chegou. Marque depois de doar.";
            if (p.diaMarcado !== d.id) {
              if (p.diaMarcado) sairDaCarona(db, p.id, p.diaMarcado);
              p.diaMarcado = d.id;
              if (!p.dias.includes(d.id)) p.dias.push(d.id);
            }
            p.cancelado = false;
            p.doou = true;
            p.confirmado = true;
            p.doouPeloSite = new Date().toISOString();
            p.nomeNoAgradecimento = b.nome !== false;
            nota(`marcou que doou em ${ddmm(d.data)}${p.nomeNoAgradecimento ? "" : " (não quer o nome no agradecimento)"}`);
            return null;
          }
          case "naoDoei": {
            if (p.soMotorista || !p.doou) return "Ação inválida.";
            if (!p.doouPeloSite) return "Quem marcou a sua doação foi a organização: fale com ela para corrigir.";
            p.doou = false;
            delete p.doouPeloSite;
            nota("desfez o “já doei”");
            return null;
          }
          case "nomeAgradecimento": {
            if (p.soMotorista || !p.doou) return "Ação inválida.";
            const pode = !!b.pode;
            if (p.nomeNoAgradecimento === pode) return null;
            p.nomeNoAgradecimento = pode;
            nota(pode ? "liberou o primeiro nome no agradecimento" : "pediu para não aparecer no agradecimento");
            return null;
          }
          case "cancelar": {
            if (p.soMotorista) return "Ação inválida.";
            if (p.doou) return "Você já doou: não há o que cancelar.";
            sairDaCarona(db, p.id);
            nota(`cancelou a doação${p.diaMarcado ? ` de ${ddmm(db.config.dias.find((x) => x.id === p.diaMarcado)?.data ?? p.diaMarcado)}` : ""}`);
            p.diaMarcado = null;
            p.dias = [];
            p.confirmado = false;
            p.cancelado = true;
            return null;
          }
          case "motorista": {
            if (!motoristaOk) return "Ação inválida.";
            const validos = new Set(abertos.map((x) => x.id));
            const dias: string[] = Array.isArray(b.dias) ? b.dias.filter((d: string) => validos.has(d)) : [];
            // Dias que já passaram/fecharam continuam como estavam; os abertos viram o que a pessoa marcou.
            const fora = (lista: string[]) => lista.filter((d) => !validos.has(d));
            if (p.soMotorista) p.dias = [...fora(p.dias), ...dias];
            else p.diasPodeDirigir = [...fora(p.diasPodeDirigir ?? []), ...dias];
            p.diasDirige = p.diasDirige.filter((d) => !validos.has(d) || dias.includes(d));
            p.vagas = Math.min(8, Math.max(1, Number(b.vagas) || p.vagas || 1));
            // "A organização combina os dias comigo" (12.43). Fixo é só pela gestão.
            if (typeof b.combinar === "boolean" && p.disponibilidade !== "fixo") {
              if (b.combinar) p.disponibilidade = "combinar";
              else delete p.disponibilidade;
            }
            // Horários: os dias abertos passam a ter o que a pessoa mandou; os outros ficam como estavam.
            if (b.horarios !== undefined) {
              const novos = lerHorarios(b.horarios, new Set(dias)) ?? {};
              // Mantém o horário do dia da doação (a gestão pode ter ajustado) e dos dias que não estavam no formulário.
              const hs = Object.fromEntries(Object.entries(p.horarios ?? {}).filter(([d]) => !validos.has(d) || d === p.diaMarcado));
              p.horarios = { ...hs, ...novos };
            }
            nota("atualizou dias, horários ou vagas da carona");
            return null;
          }
          case "recado": {
            // Recado para a organização (12.45): substitui o "Te buscar"; a gestão vê na ficha.
            const t = typeof b.texto === "string" ? b.texto.trim().slice(0, 300) : "";
            if ((p.recado ?? "") === t) return null;
            if (t) p.recado = t;
            else delete p.recado;
            nota(t ? `deixou um recado: “${t}”` : "apagou o recado");
            return null;
          }
          case "momento": {
            if (!p.doou) return "Você poderá mandar sua foto depois de marcar que já doou.";
            if (b.autorizo !== true) return "Marque a autorização para a gente poder publicar a foto.";
            const ant = p.momento;
            if (fotoMomento === undefined && !ant) return "Escolha uma foto.";
            const frase = limparFrase(b.frase);
            const nome = b.nome === "anonimo" ? "anonimo" : "primeiro";
            // Foto ou frase nova volta para a conferência; mudar só o nome para "sem nome" não precisa.
            const mudouConteudo = fotoMomento !== undefined || !ant || ant.frase !== frase;
            const agora = new Date().toISOString();
            const pid = ant?.pid ?? randomBytes(9).toString("base64url");
            p.momento = {
              pid,
              frase,
              nome,
              status: mudouConteudo ? "pendente" : ant!.status,
              enviadoEm: fotoMomento !== undefined ? agora : ant!.enviadoEm,
              ...(fotoMomento !== undefined ? medidas(b.l, b.a) : ant?.l && ant.a ? { l: ant.l, a: ant.a } : {}),
              ...(mudouConteudo ? {} : { moderadoEm: ant!.moderadoEm, moderadoPor: ant!.moderadoPor }),
            };
            if (fotoMomento !== undefined) gravarPid = { pid, foto: fotoMomento };
            registrar(p, mudouConteudo ? "mandou a foto para a galeria (aguarda aprovação)" : "mudou como o nome aparece na galeria", true);
            return null;
          }
          case "momentoRemover": {
            const ant = p.momento;
            if (!ant) return null;
            gravarPid = { pid: ant.pid, foto: null };
            delete p.momento;
            registrar(p, "tirou a foto da galeria", true);
            return null;
          }
          case "perfil": {
            if (!motoristaOk) return "Ação inválida.";
            if (b.veiculo !== undefined) {
              const v = lerVeiculo(b.veiculo);
              if (v) p.veiculo = v;
              else delete p.veiculo;
            }
            if (foto !== undefined) {
              if (foto) p.retrato = new Date().toISOString();
              else delete p.retrato;
            }
            nota("atualizou foto ou carro");
            return null;
          }
          case "pararCarona": {
            if (!motoristaOk) return "Ação inválida.";
            p.diasDirige = [];
            p.diasPodeDirigir = [];
            // 12.50: tira também o "fixo" / "a combinar" (senão continuava escalado em todos os dias).
            delete p.disponibilidade;
            delete p.diasFora;
            delete p.vagasDia;
            if (p.soMotorista) p.dias = [];
            // Quem doa e vai de carro no próprio dia continua levando gente nesse dia.
            if (p.soMotorista || p.precisaCarona || p.vaiPorConta) {
              p.daCarona = false;
              p.temCarro = false;
              p.vagas = 0;
              delete p.vaiPorConta;
            }
            nota("não pode mais dar carona");
            return null;
          }
        }
        return "Ação inválida.";
      })();
      if (!r) consertar(db);
      return r;
    }, async (r) => {
      if (r) return false;
      // 12.51: foto gravada dentro da trava, antes do banco; se falhar, nada é salvo.
      if (foto !== undefined) await gravarRetrato(String(b.pessoaId), foto);
      const g = gravarPid as { pid: string; foto: string | null } | null;
      if (g) await gravarMomento(g.pid, g.foto);
      return true;
    });
    if (resultado) return erro(resultado);
    const ver = typeof b.ver === "string" ? b.ver.slice(0, 40) : undefined;
    return NextResponse.json({ visao: montarVisao(db, w, hoje, ver), whatsapp: w }, { headers: semCache });
  } catch (e) {
    console.error("[minha] alterar", e);
    return erro("Não deu para salvar agora. Tente de novo.", 500);
  }
}
