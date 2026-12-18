// Galeria de agradecimento: as fotos que quem doou mandou ("Compartilhe seu momento") e a gestão aprovou.
import type { Metadata } from "next";
import Link from "next/link";
import Galeria from "@/components/publico/Galeria";
import MuralNomes from "@/components/publico/MuralNomes";
import { Topo } from "@/components/publico/Passos";
import { lerDb } from "@/lib/db";
import { fotosDaGaleria, nomesDoMural, totalDoaram } from "@/lib/galeria";
import { SITE_URL } from "@/lib/campanha";
import { DOACAO, MARCA, O_PACIENTE, PELO_PACIENTE } from "@/lib/campanha";

export const dynamic = "force-dynamic";

type Busca = Promise<{ f?: string | string[] }>;
const pidDaBusca = async (b: Busca) => {
  const f = (await b).f;
  return typeof f === "string" && /^[A-Za-z0-9_-]{6,40}$/.test(f) ? f : null;
};

export async function generateMetadata({ searchParams }: { searchParams: Busca }): Promise<Metadata> {
  const pid = await pidDaBusca(searchParams);
  const foto = pid ? fotosDaGaleria(await lerDb()).find((f) => f.pid === pid) : null;
  const titulo = foto?.nome ? `${foto.nome} doou ${DOACAO} ${PELO_PACIENTE}` : `Quem já doou ${PELO_PACIENTE}`;
  const descricao = foto?.frase || `Cada doação conta. Veja quem já ajudou ${O_PACIENTE} e venha doar também.`;
  return {
    metadataBase: new URL(SITE_URL),
    title: `${titulo} · ${MARCA}`,
    description: descricao,
    openGraph: {
      title: titulo,
      description: descricao,
      type: "website",
      locale: "pt_BR",
      ...(foto ? { images: [{ url: `/api/momento/${foto.pid}/card?v=${encodeURIComponent(foto.v)}`, width: 1200, height: 630 }] } : {}),
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function PaginaObrigado({ searchParams }: { searchParams: Busca }) {
  const db = await lerDb();
  const fotos = fotosDaGaleria(db);
  const doaram = totalDoaram(db);
  const nomes = nomesDoMural(db);
  const aberta = await pidDaBusca(searchParams);
  return (
    <main className="obrigado">
      <div className="obrigado-topo">
        <Topo titulo="Obrigado" />
      </div>
      <header className="obrigado-heroi">
        <span className="rotulo">Galeria de agradecimento</span>
        <h1>
          Cada doação <em>conta.</em>
        </h1>
        <p>Elas e eles tiraram um tempo para doar {DOACAO} {PELO_PACIENTE}. Obrigado por cada gesto — e por mostrar que dá.</p>
        {(doaram > 0 || fotos.length > 0) && (
          <ul className="obrigado-numeros">
            {doaram > 0 && (
              <li>
                <b>{doaram}</b>
                <span>{doaram === 1 ? "pessoa já doou aqui" : "pessoas já doaram aqui"}</span>
              </li>
            )}
            {fotos.length > 0 && (
              <li>
                <b>{fotos.length}</b>
                <span>{fotos.length === 1 ? "momento compartilhado" : "momentos compartilhados"}</span>
              </li>
            )}
          </ul>
        )}
      </header>

      {fotos.length > 0 ? (
        <Galeria fotos={fotos} abrirPid={aberta} />
      ) : (
        <p className="obrigado-vazio">As primeiras fotos chegam em breve. Quem já doou pode mandar a sua em “Minha doação”.</p>
      )}

      {nomes.length > 0 && <MuralNomes nomes={nomes} />}

      <footer className="obrigado-rodape">
        <b>Quer aparecer aqui?</b>
        <p>Marque seu dia, doe e conte como foi. Seu gesto pode ser o que falta para outra pessoa vir.</p>
        <Link href="/doar" className="botao">
          Quero doar <span aria-hidden="true">→</span>
        </Link>
        <Link href="/minha" className="g-link">
          Já doei: mandar minha foto
        </Link>
      </footer>
    </main>
  );
}
