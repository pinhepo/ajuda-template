import { NextResponse } from "next/server";
import { lerDb } from "@/lib/db";
import { lembrarDia, zapLigado } from "@/lib/zap";
import { hojeSP } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const amanha = (hoje: string) => {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Roda todo fim de tarde (vercel.json): manda o lembrete de amanhã. A Vercel assina o pedido com CRON_SECRET. */
export async function GET(req: Request) {
  const segredo = (process.env.CRON_SECRET ?? "").trim();
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) return new Response("Não autorizado", { status: 401 });
  const db = await lerDb();
  if (!zapLigado(db, "lembrete")) return NextResponse.json({ ok: true, enviados: 0, motivo: "lembrete automático desligado" });
  const dia = db.config.dias.find((d) => d.data === amanha(hojeSP()));
  if (!dia) return NextResponse.json({ ok: true, enviados: 0, motivo: "amanhã não tem doação" });
  const r = await lembrarDia(dia.id);
  return NextResponse.json({ ok: true, enviados: r.filter((x) => x.ok).length, falhas: r.filter((x) => !x.ok).length });
}
