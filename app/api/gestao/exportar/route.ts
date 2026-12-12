import { NextResponse } from "next/server";
import { usuarioDaSessao } from "@/lib/auth";
import { paraCsv } from "@/lib/exportar";
import { NOME_DO_SITE } from "@/lib/campanha";
import { hojeIso } from "@/lib/format";
import { lerCopia, lerDb } from "@/lib/store";

export const dynamic = "force-dynamic";

// nome do arquivo baixado: "operacao-ajuda-a-maria"
const ARQUIVO = NOME_DO_SITE.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campanha";

const baixar = (corpo: string, tipo: string, nome: string) =>
  new Response(corpo, {
    headers: {
      "content-type": `${tipo}; charset=utf-8`,
      "content-disposition": `attachment; filename="${nome}"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });

/** ?formato=csv (planilha), ?formato=json (banco completo) ou ?copia=<nome> (uma cópia de segurança). */
export async function GET(req: Request) {
  if (!(await usuarioDaSessao())) return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  const parametros = new URL(req.url).searchParams;
  try {
    const copia = parametros.get("copia");
    if (copia) {
      const texto = await lerCopia(copia);
      if (!texto) return NextResponse.json({ erro: "Cópia não encontrada." }, { status: 404 });
      return baixar(texto, "application/json", `${ARQUIVO}-${copia}`);
    }
    const db = await lerDb();
    if (parametros.get("formato") === "json") {
      return baixar(JSON.stringify(db, null, 2), "application/json", `${ARQUIVO}-${hojeIso()}.json`);
    }
    return baixar(paraCsv(db), "text/csv", `${ARQUIVO}-${hojeIso()}.csv`);
  } catch (e) {
    console.error("gestao.exportar", e);
    return NextResponse.json({ erro: "Não deu para gerar o arquivo agora." }, { status: 500 });
  }
}
