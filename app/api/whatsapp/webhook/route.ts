import { NextResponse } from "next/server";
import { assinaturaValida, processarAviso } from "@/lib/zap";

export const dynamic = "force-dynamic";

/** A Meta confirma o endereço uma vez: devolve o desafio se o código de verificação bate. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const esperado = (process.env.WHATSAPP_VERIFY_TOKEN ?? "").trim();
  if (esperado && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === esperado) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("Proibido", { status: 403 });
}

/** Estado das mensagens (entregue, lida, falhou) e respostas das pessoas. Só aceita o que a Meta assinou. */
export async function POST(req: Request) {
  const bruto = await req.text();
  if (!assinaturaValida(bruto, req.headers.get("x-hub-signature-256"))) return new Response("Assinatura inválida", { status: 401 });
  try {
    await processarAviso(JSON.parse(bruto));
  } catch (e) {
    // Responder 200 mesmo assim: se a Meta recebe erro, reenvia o mesmo aviso por horas.
    console.error("[zap] webhook", e);
  }
  return NextResponse.json({ ok: true });
}
