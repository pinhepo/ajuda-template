import { formatarWhats, linkWhats } from "@/lib/format";
import { NOME_DO_SITE } from "@/lib/campanha";

/** Botão "falar com a organização" pelo WhatsApp; some se a gestão não cadastrou o número. */
export default function FaleComOrganizacao({
  numero,
  texto = `Oi! Vim pelo site da ${NOME_DO_SITE} e preciso de ajuda com a minha inscrição.`,
  rotulo = "Falar com a organização",
  claro = true,
}: {
  numero?: string;
  texto?: string;
  rotulo?: string;
  claro?: boolean;
}) {
  if (!numero) return null;
  return (
    <a
      className={`botao botao-mini fale${claro ? " botao-claro" : ""}`}
      href={linkWhats(numero, texto)}
      target="_blank"
      rel="noopener noreferrer"
      title={formatarWhats(numero)}
    >
      {rotulo} · WhatsApp
    </a>
  );
}
