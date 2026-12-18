import Link from "next/link";
import BotaoCarona from "@/components/publico/BotaoCarona";
import BotaoDoar from "@/components/publico/BotaoDoar";
import Coracao from "@/components/publico/Coracao";
import SaibaMais from "@/components/publico/SaibaMais";
import { infoPublica } from "@/lib/publico";
import { curta } from "@/lib/util";
import { campanha } from "@/campanha.config";
import { CARONAS_ATIVAS, DOACAO, LOCAL_NOME, MARCA, O_PACIENTE_MAIUSCULO } from "@/lib/campanha";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const info = await infoPublica();
  const proximo = info.dias.find((d) => !d.cheio);
  const faltam = proximo ? Math.max(0, proximo.meta - proximo.marcados) : 0;
  return (
    <main className="app inicio">
      <header className="app-topo">
        <span className="marca">
          <i aria-hidden="true" /> {MARCA}
        </span>
      </header>

      <section className="inicio-heroi">
        <Coracao />
        <h1>
          {O_PACIENTE_MAIUSCULO} precisa de <em>{DOACAO}</em> todos os dias.
        </h1>
        <p>Doe no {LOCAL_NOME}. A meta é {info.dias[0]?.meta ?? campanha.metaPorDia} doadores por dia.</p>
        {proximo && (
          <p className="inicio-proximo">
            <span className="ponto" aria-hidden="true" />
            <span>
              Próximo dia: <b>{curta(proximo.data)}</b> · {faltam > 0 ? `faltam ${faltam}` : "tem vaga"}
            </span>
          </p>
        )}
      </section>

      <nav className="inicio-acoes" aria-label="O que você quer fazer">
        <BotaoDoar />
        <div className="inicio-secundarias">
          <Link href="/minha" className="botao-sec">
            <b>Minha doação</b>
            <small>Ver ou mudar meu dia</small>
          </Link>
          {CARONAS_ATIVAS && <BotaoCarona />}
        </div>
      </nav>

      <SaibaMais info={info} />
    </main>
  );
}
