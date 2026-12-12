import type { Metadata } from "next";
import MinhaDoacaoApp from "@/components/MinhaDoacaoApp";
import { Topo } from "@/components/Topo";
import { dbVazio, lerDb } from "@/lib/store";
import { NOME_DO_SITE } from "@/lib/campanha";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: `Minha doação · ${NOME_DO_SITE}`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Pagina() {
  const db = await lerDb().catch(() => dbVazio());
  return (
    <main className="m-pagina">
      <Topo />
      <MinhaDoacaoApp whatsappOrganizacao={db.config.whatsappOrganizacao ?? ""} />
    </main>
  );
}
