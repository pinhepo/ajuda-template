import Link from "next/link";
import Coracao from "@/components/Coracao";
import FolhaSaber from "@/components/FolhaSaber";
import { Topo } from "@/components/Topo";
import { diaExtenso, diaNumero } from "@/lib/format";
import { infoPublica } from "@/lib/regras";
import { dbVazio, lerDb } from "@/lib/store";
import { CARONAS_ATIVAS, CIDADE_DE_SAIDA, TITULO_DA_HOME } from "@/lib/campanha";

// A página é regenerada no máximo a cada 30 s, e na hora quando alguém se cadastra ou a gestão salva algo.
export const revalidate = 30;

async function carregar() {
  try {
    return infoPublica(await lerDb());
  } catch (e) {
    console.error("home: não foi possível ler os dados", e);
    return infoPublica(dbVazio());
  }
}

export default async function Pagina() {
  const info = await carregar();
  const proximo = info.dias.find((d) => !d.cheio);
  const faltam = proximo && proximo.meta > 0 ? Math.max(0, proximo.meta - proximo.marcados) : 0;
  const meta = info.dias.find((d) => d.meta > 0)?.meta ?? 0;

  return (
    <main className="m-pagina m-home">
      <Topo />

      <Coracao />

      <div className="m-home-texto">
        <h1 className="m-titulo">{TITULO_DA_HOME}</h1>
        <p className="m-ajuda">
          Doe no {info.local || "hemocentro"}
          {meta > 0 ? `. A meta é ter ${meta} doadores por dia` : ""}.
        </p>
      </div>

      <p className="m-etiqueta">
        {proximo ? (
          <>
            Próximo dia aberto: <b>{diaExtenso(proximo.data)}</b>
            {faltam > 0 ? ` · faltam ${faltam} ${faltam === 1 ? "doador" : "doadores"}` : ` · ${diaNumero(proximo.data)} tem vaga`}
          </>
        ) : (
          "Todos os dias já bateram a meta. Entre na lista de reserva."
        )}
      </p>

      <nav className="m-home-acoes" aria-label="O que você quer fazer">
        <Link className="m-botao m-botao-grande" href="/doar">
          Doar
        </Link>
        {CARONAS_ATIVAS ? (
          <div className="m-duplo">
            <Link className="m-botao m-botao-claro m-botao-duplo" href="/minha">
              <b>Minha doação</b>
              <small>dia marcado e carona</small>
            </Link>
            <Link className="m-botao m-botao-claro m-botao-duplo" href="/carona">
              <b>Quero dar carona</b>
              <small>saída de {CIDADE_DE_SAIDA}</small>
            </Link>
          </div>
        ) : (
          <Link className="m-botao m-botao-claro m-botao-duplo" href="/minha">
            <b>Minha doação</b>
            <small>ver ou mudar o dia marcado</small>
          </Link>
        )}
      </nav>

      <FolhaSaber info={info} />
    </main>
  );
}
