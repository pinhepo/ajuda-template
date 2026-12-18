import FluxoDoar from "@/components/publico/FluxoDoar";
import { infoPublica } from "@/lib/publico";
import { MARCA } from "@/lib/campanha";

export const dynamic = "force-dynamic";
export const metadata = { title: `Doar · ${MARCA}` };

export default async function Doar() {
  return <FluxoDoar info={await infoPublica()} />;
}
