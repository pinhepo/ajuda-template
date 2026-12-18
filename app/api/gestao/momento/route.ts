// Gestão confere as fotos do "Compartilhe seu momento": aprovar, recusar, tirar da galeria ou apagar.
import { NextResponse } from "next/server";
import { alterarDb, gravarMomento } from "@/lib/db";
import { usuarioGestao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const usuario = await usuarioGestao();
  if (!usuario) return NextResponse.json({ erro: "Entre de novo na gestão." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { pessoaId?: unknown; acao?: unknown };
  const acao = b.acao;
  if (acao !== "aprovar" && acao !== "recusar" && acao !== "pendente" && acao !== "apagar") return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  let apagar: string | null = null;
  const { db, resultado } = await alterarDb(
    (db) => {
      apagar = null;
      const p = db.pessoas.find((x) => x.id === b.pessoaId);
      if (!p?.momento) return "Essa foto não existe mais. Clique em Atualizar.";
      const agora = new Date().toISOString();
      if (acao === "apagar") {
        apagar = p.momento.pid;
        delete p.momento;
        return null;
      }
      p.momento.status = acao === "aprovar" ? "aprovado" : acao === "recusar" ? "recusado" : "pendente";
      p.momento.moderadoEm = agora;
      p.momento.moderadoPor = usuario;
      return null;
    },
    async (r) => {
      if (r) return false;
      if (apagar) await gravarMomento(apagar, null);
      return true;
    },
  );
  if (resultado) return NextResponse.json({ erro: resultado }, { status: 404 });
  return NextResponse.json({ db });
}
