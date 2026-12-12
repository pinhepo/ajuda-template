import type { Metadata } from "next";
import Login from "@/components/gestao/Login";
import Painel from "@/components/gestao/Painel";
import { usuarioDaSessao } from "@/lib/auth";
import { lerDb } from "@/lib/store";
import type { DB } from "@/lib/types";
import { NOME_DO_SITE } from "@/lib/campanha";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: NOME_DO_SITE, robots: { index: false, follow: false, nocache: true } };

export default async function Gestao() {
  const usuario = await usuarioDaSessao();
  if (!usuario) return <Login />;

  let db: DB | null = null;
  try {
    db = await lerDb();
  } catch (e) {
    console.error("gestao: não foi possível ler os dados", e);
  }
  if (!db) {
    return (
      <main className="g-login">
        <div className="ticket g-login-caixa">
          <header>
            <strong>{NOME_DO_SITE}</strong>
            <span>Gestão</span>
          </header>
          <p className="erro">Não deu para carregar os dados. Confira se o armazenamento está conectado ao projeto.</p>
        </div>
      </main>
    );
  }
  return <Painel inicial={db} usuario={usuario.nome} />;
}
