import type { Metadata } from "next";
import { lerDb } from "@/lib/db";
import { usuarioGestao } from "@/lib/sessao";
import Login from "@/components/gestao/Login";
import Painel from "@/components/gestao/Painel";
import { MARCA } from "@/lib/campanha";
import { zapConectado } from "@/lib/zap";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Gestão · ${MARCA}`,
  robots: { index: false, follow: false, nocache: true },
};

export default async function PaginaGestao() {
  const usuario = await usuarioGestao();
  if (!usuario) return <Login />;
  return <Painel inicial={await lerDb()} usuario={usuario} zapConectado={zapConectado()} />;
}
