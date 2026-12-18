import FluxoCarona from "@/components/publico/FluxoCarona";
import { infoPublica } from "@/lib/publico";
import { notFound } from "next/navigation";
import { CARONAS_ATIVAS, MARCA } from "@/lib/campanha";

export const dynamic = "force-dynamic";
export const metadata = { title: `Quero dar carona · ${MARCA}` };

export default async function Carona() {
  if (!CARONAS_ATIVAS) notFound();
  return <FluxoCarona info={await infoPublica()} />;
}
