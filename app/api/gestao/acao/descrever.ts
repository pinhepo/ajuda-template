// Texto curto do que cada ação da gestão mudou (balão "Desfazer" e histórico geral, 12.44).
import "server-only";
import type { Config, Db } from "@/lib/tipos";
import { ddmm } from "@/lib/util";

type Corpo = Record<string, unknown>;

const nome = (db: Db, id: unknown) => db.pessoas.find((p) => p.id === id)?.nome ?? "alguém";
const dia = (db: Db, id: unknown) => {
  const d = db.config.dias.find((x) => x.id === id);
  return d ? ddmm(d.data) : "";
};

const PARTES_CONFIG: [string, (keyof Config)[]][] = [
  ["dias da campanha", ["dias", "maxPorDia", "diasNovos"]],
  ["informações públicas", ["local", "endereco", "horario", "contato", "whatsappOrganizacao"]],
  ["orientações", ["orientacoes"]],
  ["caronas", ["pontoEncontro", "limiteCarona", "prazoCarona", "recadoCarona"]],
  ["mensagens", ["assinatura", "modeloMotorista", "modeloPassageiro", "modeloLembrete", "modeloDoador", "modeloCadastro", "checklistDoacao"]],
];

function partesConfig(a: Config, b: Config) {
  // Vazio, ausente e "" contam como a mesma coisa.
  const v = (x: unknown) => (x === "" || x === undefined ? null : x);
  const igual = (x: unknown, y: unknown) => JSON.stringify(v(x)) === JSON.stringify(v(y));
  return PARTES_CONFIG.filter(([, ks]) => ks.some((k) => !igual(a[k], b[k]))).map(([r]) => r);
}

export function descreverAcao(antes: Db, depois: Db, c: Corpo): string {
  switch (c.tipo) {
    case "carona.atribuir": {
      const quem = nome(antes, c.pessoaId);
      return c.motoristaId
        ? `${quem} no carro de ${nome(antes, c.motoristaId)} (${dia(antes, c.diaId)})`
        : `${quem} saiu do carro (${dia(antes, c.diaId)})`;
    }
    case "dia.responsavel":
      return `Responsável de ${dia(antes, c.diaId)}: ${String(c.responsavel || "ninguém")}`;
    case "motorista.confirmar":
      return `${nome(antes, c.id)} ${c.confirmado ? "confirmou que dirige" : "sem confirmação"} em ${dia(antes, c.diaId)}`;
    case "motorista.escalar":
      return c.escalado
        ? `${nome(antes, c.id)} chamado para dirigir em ${dia(antes, c.diaId)}`
        : `${nome(antes, c.id)} fora de ${dia(antes, c.diaId)}`;
    case "pessoa.status": {
      const n = nome(antes, c.id);
      if (typeof c.doou === "boolean") return c.doou ? `${n}: doou` : `${n}: doação desmarcada`;
      return c.confirmado ? `${n}: presença confirmada` : `${n}: confirmação desmarcada`;
    }
    case "pessoa.marcar": {
      const p = antes.pessoas.find((x) => x.id === c.id);
      const de = p?.diaMarcado ? dia(antes, p.diaMarcado) : "sem dia";
      return c.diaId ? `${nome(antes, c.id)}: ${de} → ${dia(antes, c.diaId)}` : `${nome(antes, c.id)} foi para a reserva (sem dia)`;
    }
    case "pessoa.remover":
      return `Cadastro de ${nome(antes, c.id)} excluído`;
    case "pessoa.criar": {
      const nova = depois.pessoas.find((p) => !antes.pessoas.some((x) => x.id === p.id));
      return `${nova?.nome ?? "Pessoa"} cadastrado`;
    }
    case "pessoa.editar":
      return `Ficha de ${nome(antes, c.id)} editada`;
    case "pessoa.ajustar": {
      const n = nome(antes, c.id);
      const k = c.campos as Record<string, unknown>;
      if (k?.precisaCarona === true) return `${n}: precisa de carona`;
      if (k?.precisaCarona === false) return `${n}: vai por conta`;
      if (k?.disponibilidade) return `${n}: motorista ${k.disponibilidade === "fixo" ? "fixo" : k.disponibilidade === "combinar" ? "a combinar" : "de dias escolhidos"}`;
      return `${n}: ficha ajustada`;
    }
    case "carro.ajustar":
      return `Horário do carro de ${nome(antes, c.motoristaId)} (${dia(antes, c.diaId)}): ${String(c.horario || "padrão")}`;
    case "carro.fechar":
      return `Carro de ${nome(antes, c.motoristaId)} ${c.fechado ? "fechado" : "reaberto"} (${dia(antes, c.diaId)})`;
    case "config.salvar": {
      const p = partesConfig(antes.config, depois.config);
      return p.length ? `Configurações: ${p.join(", ")}` : "";
    }
    case "pessoa.link":
      return `Link pessoal de ${nome(antes, c.id)} gerado`;
    case "responsavel.salvar": {
      const r = (c.responsavel ?? {}) as { id?: string; nome?: string };
      return r.id ? `Responsável ${r.nome} editado` : `Responsável ${r.nome} cadastrado`;
    }
    case "responsavel.remover":
      return `Responsável ${antes.responsaveis?.find((r) => r.id === c.id)?.nome ?? ""} removido`;
    case "doador.adicionar": {
      const n = (depois.manuais?.length ?? 0) - (antes.manuais?.length ?? 0);
      const primeiro = depois.manuais?.[depois.manuais.length - 1]?.nome;
      return n === 1 ? `Nome ${primeiro} adicionado ao mural` : `${n} nomes adicionados ao mural`;
    }
    case "doador.remover":
      return `Nome ${antes.manuais?.find((m) => m.id === c.id)?.nome ?? ""} tirado do mural`;
    case "doador.fora":
      return `Total de doações fora do site: ${depois.foraDoSite ?? 0}`;
    // Só marca que o aviso do dia da doação foi aberto no WhatsApp: não vale um "Desfazer" a cada clique.
    case "aviso.doacao":
    case "aviso.cadastro":
    case "zap.lida":
      return "";
    case "zap.config":
      return `WhatsApp automático: confirmação do cadastro ${depois.config.zap?.cadastro ? "ligada" : "desligada"}, lembrete da véspera ${depois.config.zap?.lembrete ? "ligado" : "desligado"}`;
    default:
      return "Alteração na gestão";
  }
}
