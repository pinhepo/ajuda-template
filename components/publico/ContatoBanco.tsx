"use client";
// Link "Fale com o hemocentro": abre uma janela com Ligar / WhatsApp / E-mail,
// lidos do texto de contato das Configurações (ex.: "(11) 3000-0000 · WhatsApp (11) 90000-0000 · email@…").
import { useState } from "react";
import Folha, { OpcaoFolha } from "./Folha";

export function lerContato(texto: string) {
  const email = texto.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] ?? "";
  const partes = texto.split(/[·|;,\n]/);
  let telefone = "";
  let whatsapp = "";
  for (const p of partes) {
    const d = p.replace(/\D/g, "");
    if (d.length < 10 || d.length > 13) continue;
    const num = d.length <= 11 ? `55${d}` : d;
    if (/whats|zap/i.test(p)) whatsapp ||= num;
    else telefone ||= num;
  }
  return { telefone, whatsapp, email };
}

const svg = (d: string) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const ICONE = {
  fone: svg("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"),
  whats: svg("M3 21l1.7-5A9 9 0 1 1 8 19.3L3 21M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2L9 9.5"),
  email: svg("M3 6h18v12H3zM3 7l9 6 9-6"),
};

const fone = (n: string) => n.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");

export default function ContatoBanco({ contato, texto = "Fale com o hemocentro" }: { contato: string; texto?: string }) {
  const [aberto, setAberto] = useState(false);
  const c = lerContato(contato);
  if (!c.telefone && !c.whatsapp && !c.email) return null;
  return (
    <>
      <button type="button" className="link-texto" onClick={() => setAberto(true)}>
        {texto}
      </button>
      {aberto && (
        <Folha titulo="Hemocentro" aoFechar={() => setAberto(false)}>
          <div className="opcoes-folha">
            {c.telefone && <OpcaoFolha icone={ICONE.fone} titulo="Ligar" detalhe={fone(c.telefone)} href={`tel:+${c.telefone}`} />}
            {c.whatsapp && <OpcaoFolha icone={ICONE.whats} titulo="WhatsApp" detalhe={fone(c.whatsapp)} href={`https://wa.me/${c.whatsapp}`} />}
            {c.email && <OpcaoFolha icone={ICONE.email} titulo="E-mail" detalhe={c.email} href={`mailto:${c.email}`} />}
          </div>
        </Folha>
      )}
    </>
  );
}
