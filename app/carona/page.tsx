import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FluxoCarona from "@/components/FluxoCarona";
import { Topo } from "@/components/Topo";
import { infoPublica } from "@/lib/regras";
import { dbVazio, lerDb } from "@/lib/store";
import { CARONAS_ATIVAS, NOME_DO_SITE } from "@/lib/campanha";

export const revalidate = 30;
export const metadata: Metadata = { title: `Quero dar carona · ${NOME_DO_SITE}` };

export default async function Pagina() {
  if (!CARONAS_ATIVAS) notFound();
  const info = infoPublica(await lerDb().catch(() => dbVazio()));
  return (
    <main className="m-pagina">
      <Topo />
      <FluxoCarona info={info} />
    </main>
  );
}
