// Exigências para doar, num formato fixo e fácil de ler (lista com ✓ / ✕), e o destaque
// "Na recepção, diga: o paciente".
// Ficam no código (e não nas "Orientações" editáveis da gestão) para aparecerem iguais em todo lugar:
// etapa "Você pode doar?" do Doar, comprovante, "Minha doação" e "O que preciso saber para doar".
// As regras finais são sempre as da triagem do hemocentro.
import { NOME_PACIENTE } from "@/lib/util";
import ContatoBanco, { lerContato } from "./ContatoBanco";

export const PODE = [
  "Ter de 16 a 60 anos (menores de 18, com autorização do responsável)",
  "Pesar 50 kg ou mais",
  "Estar bem de saúde",
  "Levar documento oficial com foto",
];
export const NO_DIA = [
  "Dormir pelo menos 6 horas na noite anterior",
  "Não ir em jejum: coma normalmente, evitando comida gordurosa nas horas antes",
  "Beber bastante água",
  "Não tomar bebida alcoólica nas 12 horas antes",
];
// Prazos conferidos em 12/2026 (Portaria GM/MS nº 11.685/2026 e orientações de hemocentros para plaquetas por aférese).
export const AGORA_NAO = [
  "Gripe, resfriado ou febre: 7 dias depois de melhorar",
  "Aspirina (AAS) ou anti-inflamatório (ibuprofeno, diclofenaco, nimesulida…): 3 dias sem tomar",
  "Antibiótico: 2 semanas depois de terminar",
  "Tatuagem, piercing ou maquiagem definitiva: 7 dias se o estúdio comprova a segurança; se não, 4 meses",
];
export const AVISE = "Toma remédio todo dia (pressão, tireoide, anticoncepcional…)? Pode ser que libere, mas confirme antes.";

/** Títulos das "Orientações" antigas da gestão que este bloco já cobre (para não repetir). */
export const TITULOS_COBERTOS = ["na recepção", "quem pode doar", "antes de doar", "quem não pode doar agora"];

function Lista({ itens, sinal }: { itens: string[]; sinal: "sim" | "nao" }) {
  return (
    <ul className={`req-lista req-${sinal}`}>
      {itens.map((t) => (
        <li key={t}>
          <i aria-hidden="true">{sinal === "sim" ? "✓" : "✕"}</i>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** Caixa de destaque: o nome que a pessoa diz na recepção do hemocentro. */
export function DigaNaRecepcao() {
  return (
    <div className="req-recepcao">
      <span className="rotulo">Na recepção, diga que a doação é para</span>
      <b>{NOME_PACIENTE}</b>
    </div>
  );
}

/** As exigências. `so="pode"`: etapa do Doar (sem "No dia da doação"). `contato`: texto de Configurações → Hemocentro. */
export default function Requisitos({ so, contato }: { so?: "pode"; contato?: string }) {
  return (
    <div className="req">
      <section>
        <span className="rotulo">Pode doar quem</span>
        <Lista itens={PODE} sinal="sim" />
      </section>
      {so !== "pode" && (
        <section>
          <span className="rotulo">No dia da doação</span>
          <Lista itens={NO_DIA} sinal="sim" />
        </section>
      )}
      <section>
        <span className="rotulo">Precisa esperar</span>
        <Lista itens={AGORA_NAO} sinal="nao" />
      </section>
      <p className="req-avise">
        {AVISE} {contato && Object.values(lerContato(contato)).some(Boolean) ? <ContatoBanco contato={contato} /> : "Pergunte na triagem."}
      </p>
    </div>
  );
}
