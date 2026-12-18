import MinhaDoacao from "@/components/publico/MinhaDoacao";
import { lerDb } from "@/lib/db";
import { montarVisao } from "@/lib/minha";
import { infoPublica } from "@/lib/publico";
import { whatsappDaSessao } from "@/lib/sessao";
import { hojeSP } from "@/lib/util";
import { MARCA } from "@/lib/campanha";

export const dynamic = "force-dynamic";
export const metadata = { title: `Minha doação · ${MARCA}` };

export default async function Minha({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const { link } = await searchParams;
  const w = await whatsappDaSessao();
  const visao = w ? montarVisao(await lerDb(), w, hojeSP()) : null;
  const info = await infoPublica();
  return <MinhaDoacao inicial={visao} info={info} linkInvalido={link === "invalido"} />;
}
