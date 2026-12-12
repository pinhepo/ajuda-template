import type { Metadata } from "next";
import FluxoDoar from "@/components/FluxoDoar";
import { Topo } from "@/components/Topo";
import { infoPublica } from "@/lib/regras";
import { dbVazio, lerDb } from "@/lib/store";
import { NOME_DO_SITE } from "@/lib/campanha";

// regenerada a cada 30 s e na hora quando alguém se cadastra (os dias lotados somem da grade)
export const revalidate = 30;
export const metadata: Metadata = { title: `Quero doar · ${NOME_DO_SITE}` };

export default async function Pagina() {
  const info = infoPublica(await lerDb().catch(() => dbVazio()));
  return (
    <main className="m-pagina">
      <Topo />
      <FluxoDoar info={info} />
    </main>
  );
}
