import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { usuarioDaSessao } from "@/lib/auth";
import { ErroDeUso } from "@/lib/regras";
import { importarCopia, listarCopias, restaurarCopia } from "@/lib/store";

export const dynamic = "force-dynamic";

const negado = () => NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });

/** Lista as cópias de segurança, mais recentes primeiro. */
export async function GET() {
  if (!(await usuarioDaSessao())) return negado();
  try {
    return NextResponse.json({ copias: await listarCopias() });
  } catch (e) {
    console.error("gestao.copias", e);
    return NextResponse.json({ erro: "Não deu para listar as cópias." }, { status: 500 });
  }
}

/** Restaura uma cópia: { nome }. O estado atual é guardado antes, para poder desfazer. */
export async function POST(req: Request) {
  const usuario = await usuarioDaSessao();
  if (!usuario) return negado();
  const corpo = (await req.json().catch(() => null)) as { nome?: unknown } | null;
  if (!corpo || typeof corpo.nome !== "string") return NextResponse.json({ erro: "Cópia inválida." }, { status: 400 });
  try {
    const db = await restaurarCopia(corpo.nome);
    if (!db) return NextResponse.json({ erro: "Cópia não encontrada." }, { status: 404 });
    console.warn("gestao.restaurar", usuario.id, corpo.nome);
    revalidatePath("/");
    return NextResponse.json({ db, copias: await listarCopias() });
  } catch (e) {
    console.error("gestao.restaurar", e);
    return NextResponse.json({ erro: "Não deu para restaurar agora. Nada foi alterado." }, { status: 500 });
  }
}

/**
 * Importa uma cópia completa (o JSON de "Baixar cópia completa"): o corpo é o próprio arquivo.
 * O estado atual é guardado antes ("antes-de-importar"), então dá para desfazer pela lista de cópias.
 */
export async function PUT(req: Request) {
  const usuario = await usuarioDaSessao();
  if (!usuario) return negado();
  const texto = await req.text().catch(() => "");
  if (!texto || texto.length > 4_000_000) return NextResponse.json({ erro: "Arquivo vazio ou grande demais." }, { status: 400 });
  try {
    const r = await importarCopia(texto);
    console.warn("gestao.importar", usuario.id, r.pessoas, r.dias);
    revalidatePath("/");
    return NextResponse.json({ db: r.db, pessoas: r.pessoas, dias: r.dias, copias: await listarCopias() });
  } catch (e) {
    if (e instanceof ErroDeUso) return NextResponse.json({ erro: e.message }, { status: 400 });
    console.error("gestao.importar", e);
    return NextResponse.json({ erro: "Não deu para importar agora. Nada foi alterado." }, { status: 500 });
  }
}
