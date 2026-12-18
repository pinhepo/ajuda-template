"use client";

// Configurações → Mensagens (12.44): quem assina e os textos prontos de WhatsApp, com campos e prévia.
import { useRef, useState } from "react";
import { CAMPOS_MENSAGEM, MODELO_LEMBRETE, MODELO_MOTORISTA, MODELO_PASSAGEIRO, nomeDoDia, pontoDeEncontro, preencherMensagem } from "@/lib/gestao";
import type { Config, Db } from "@/lib/tipos";
import { SAIDA_PADRAO } from "@/lib/util";
import { CIDADE_DE_SAIDA } from "@/lib/campanha";

type Tipo = "lembrete" | "motorista" | "passageiro";
const TIPOS: { id: Tipo; rotulo: string; chave: "modeloLembrete" | "modeloMotorista" | "modeloPassageiro"; padrao: string }[] = [
  { id: "lembrete", rotulo: "Lembrete ao doador", chave: "modeloLembrete", padrao: MODELO_LEMBRETE },
  { id: "motorista", rotulo: "Aviso ao motorista", chave: "modeloMotorista", padrao: MODELO_MOTORISTA },
  { id: "passageiro", rotulo: "Aviso aos passageiros", chave: "modeloPassageiro", padrao: MODELO_PASSAGEIRO },
];

export default function ConfigMensagens({ db, cfg, mudar, usuario }: { db: Db; cfg: Config; mudar: (m: Partial<Config>) => void; usuario: string }) {
  const [tipo, setTipo] = useState<Tipo>("lembrete");
  const area = useRef<HTMLTextAreaElement>(null);
  const t = TIPOS.find((x) => x.id === tipo)!;
  // 12.51: dá para apagar tudo e escrever do zero. O que está na caixa fica guardado aqui enquanto
  // bate com o que vai ser salvo; vazio (ou igual ao padrão) salva como "usar o texto padrão".
  const [escrito, setEscrito] = useState<Partial<Record<Tipo, string>>>({});
  const efetivo = (v: string) => (!v.trim() || v.trim() === t.padrao.trim() ? "" : v);
  const salvoAgora = cfg[t.chave] ?? "";
  const r = escrito[tipo];
  const texto = r !== undefined && efetivo(r) === salvoAgora ? r : salvoAgora.trim() ? salvoAgora : t.padrao;
  const proprio = !!salvoAgora.trim() && salvoAgora.trim() !== t.padrao.trim();
  const setTexto = (v: string) => {
    setEscrito((e) => ({ ...e, [tipo]: v }));
    mudar({ [t.chave]: efetivo(v) });
  };

  const dbAtual = { ...db, config: cfg };
  const dia = cfg.dias.find((d) => d.data >= new Date().toISOString().slice(0, 10)) ?? cfg.dias[0];
  const assina = (cfg.assinatura ?? "").trim() || usuario.split(" ")[0];
  const destino = [cfg.local.trim(), cfg.endereco.trim()].filter(Boolean).join(" · ") || "hemocentro";
  const exemplo: Record<string, string> = {
    "[NOME]": tipo === "motorista" ? "Carlos" : "Maria",
    "[ASSINA]": assina,
    "[DIA]": dia ? nomeDoDia(dia) : "quarta, 16/12",
    "[DESTINO]": destino,
    "[CARONA]": `Sua carona é com Carlos, WhatsApp (11) 90000-0000. Saída de ${CIDADE_DE_SAIDA} às 14h30.`,
    "[SITE]": typeof window !== "undefined" ? window.location.origin : "",
    "[MOTORISTA]": "Carlos Souza",
    "[CONTATO]": "(11) 90000-0000",
    "[HORARIO]": `às ${SAIDA_PADRAO}`,
    "[PONTO]": pontoDeEncontro(dbAtual),
    "[PASSAGEIROS]": "1. Maria Silva · (11) 90000-1111\n2. João Lima · (11) 90000-2222",
    "[RECADO]": (cfg.recadoCarona ?? "").trim(),
  };

  function inserir(campo: string) {
    const el = area.current;
    if (!el) return setTexto(texto + campo);
    const ini = el.selectionStart ?? texto.length;
    const fim = el.selectionEnd ?? texto.length;
    setTexto(texto.slice(0, ini) + campo + texto.slice(fim));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(ini + campo.length, ini + campo.length);
    });
  }

  return (
    <section>
      <h2 className="g-titulo">Mensagens</h2>
      <label className="campo">
        <span>Quem assina</span>
        <input type="text" value={cfg.assinatura ?? ""} maxLength={40} placeholder={`${usuario.split(" ")[0]} (nome do login)`} onChange={(e) => mudar({ assinatura: e.target.value })} />
      </label>

      <div className="g-segmento g-seg-largo" role="group" aria-label="Qual mensagem">
        {TIPOS.map((x) => (
          <button key={x.id} type="button" className={tipo === x.id ? "on" : ""} aria-pressed={tipo === x.id} onClick={() => setTipo(x.id)}>
            {x.rotulo}
            {cfg[x.chave]?.trim() && <i className="g-config-ponto" title="Texto próprio" />}
          </button>
        ))}
      </div>

      <div className="g-msg-editor">
        <div>
          <label className="campo">
            <span>Texto</span>
            <textarea ref={area} rows={12} value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} />
          </label>
          <div className="g-msg-campos" aria-label="Campos">
            {CAMPOS_MENSAGEM[tipo].map((c) => (
              <button key={c.campo} type="button" className="g-chip" title={c.explica} onClick={() => inserir(c.campo)}>
                {c.campo}
              </button>
            ))}
          </div>
          {!texto.trim() && <p className="nota">Vazio: fica o texto padrão.</p>}
          {proprio && (
            <button type="button" className="g-link" onClick={() => setTexto(t.padrao)}>
              Voltar ao texto padrão
            </button>
          )}
        </div>
        <div className="g-msg-previa" aria-label="Prévia">
          <span className="g-pf-titulo">Prévia</span>
          <p>{preencherMensagem(texto, exemplo)}</p>
        </div>
      </div>
    </section>
  );
}
