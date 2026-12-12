import Link from "next/link";
import { NOME_DO_SITE } from "@/lib/campanha";

/** Marca no alto das telas de celular. */
export function Topo() {
  return (
    <header className="m-topo">
      <Link className="marca" href="/">
        <i aria-hidden="true" /> {NOME_DO_SITE}
      </Link>
    </header>
  );
}
