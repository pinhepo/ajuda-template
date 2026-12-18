"use client";

import { useState } from "react";
import { cadastrosParaConfirmar, classeNivel, resumoDoDia } from "@/lib/gestao";
import { doadoresDoDia } from "@/lib/regras";
import type { Db } from "@/lib/tipos";
import { ddmm, diaDaSemana } from "@/lib/util";
import { BotaoPassados, Icone, Legenda } from "./comum";
import ConfirmarCadastros from "./ConfirmarCadastros";
import { ehMotorista } from "./Motoristas";
import { RespostasZap } from "./zap";
import type { Agir } from "./comum";

export default function VisaoGeral({
  db,
  hoje,
  usuario,
  agir,
  abrirDia,
  irConfig,
}: {
  db: Db;
  hoje: string;
  usuario: string;
  agir: Agir;
  abrirDia: (id: string) => void;
  irConfig: () => void;
}) {
  const soDirigem = db.pessoas.filter((p) => p.soMotorista).length;
  const cancelaram = db.pessoas.filter((p) => p.cancelado && !p.diaMarcado && !p.soMotorista).length;
  const doadores = db.pessoas.length - soDirigem - cancelaram;
  const perderamCarona = db.pessoas.filter((p) => p.caronaCaiu && p.caronaCaiu >= hoje).length;
  const motoristas = db.pessoas.filter(ehMotorista).length; // 12.50: mesma conta da aba Motoristas
  const proximos = db.config.dias.filter((d) => d.data >= hoje);
  const vagasDe = (d: (typeof proximos)[number]) => Math.max(0, d.meta - doadoresDoDia(db, d.id).length);
  const abertas = proximos.slice(0, 5).reduce((s, d) => s + vagasDe(d), 0);
  const abertasTotal = proximos.reduce((s, d) => s + vagasDe(d), 0);
  const [verPassados, setVerPassados] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const novos = cadastrosParaConfirmar(db, hoje).length;
  const passados = db.config.dias.filter((d) => d.data < hoje);
  const dias = verPassados ? db.config.dias : proximos;

  return (
    <>
      <RespostasZap db={db} agir={agir} />
      {novos > 0 && (
        <div className="g-novos-cad" role="status">
          <span>
            <b>{novos}</b> {novos === 1 ? "cadastro novo espera" : "cadastros novos esperam"} a confirmação pelo WhatsApp
          </span>
          <button type="button" className="botao botao-mini" onClick={() => setConfirmando(true)}>
            Confirmar agora
          </button>
        </div>
      )}
      {confirmando && <ConfirmarCadastros db={db} hoje={hoje} usuario={usuario} agir={agir} fechar={() => setConfirmando(false)} />}
      <div className="g-numeros">
        <div>
          <Icone nome="gota" tam={26} />
          <b>{doadores}</b>
          <span>{doadores === 1 ? "doador na lista" : "doadores na lista"}</span>
        </div>
        <div>
          <Icone nome="carro" tam={26} />
          <b>{motoristas}</b>
          <span>{motoristas === 1 ? "pessoa dá carona" : "pessoas dão carona"}</span>
        </div>
        <div className={abertas ? "alerta" : ""}>
          <Icone nome="pessoa" tam={26} />
          <b>{abertas}</b>
          <span>vagas abertas nos próximos 5 dias</span>
        </div>
        <div className={abertasTotal ? "alerta" : ""}>
          <Icone nome="calendario" tam={26} />
          <b>{abertasTotal}</b>
          <span>
            vagas abertas no total ({proximos.length} {proximos.length === 1 ? "dia" : "dias"})
          </span>
        </div>
        {perderamCarona > 0 && (
          <div className="alerta">
            <Icone nome="carro" tam={26} />
            <b>{perderamCarona}</b>
            <span>{perderamCarona === 1 ? "pessoa perdeu a carona" : "pessoas perderam a carona"}: abra o dia para ver</span>
          </div>
        )}
      </div>

      <div className="g-titulo-linha g-secao">
        <h2 className="g-titulo g-titulo-dica">
          Como estão os dias <Legenda />
        </h2>
        <BotaoPassados n={passados.length} ver={verPassados} aoMudar={setVerPassados} />
      </div>

      {db.config.dias.length === 0 ? (
        <div className="g-vazio">
          <p>Nenhum dia cadastrado ainda.</p>
          <button type="button" className="botao botao-mini" onClick={irConfig}>
            Cadastrar dias <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : (
        <div className="g-dias">
          {dias.map((d) => {
            const r = resumoDoDia(db, d.id);
            const n = r.marcados.length;
            const pct = d.meta > 0 ? Math.min(100, (n / d.meta) * 100) : 0;
            return (
              <button
                key={d.id}
                type="button"
                className={`g-dia${d.data < hoje ? " passado" : ""}${d.data === hoje ? " hoje" : ""}${classeNivel(n, d.meta)}`}
                onClick={() => abrirDia(d.id)}
              >
                <span className="rotulo">
                  {diaDaSemana(d.data)}
                  {d.data === hoje ? " · hoje" : ""}
                </span>
                <strong>{ddmm(d.data)}</strong>
                <div className="g-dia-conta">
                  <b>{n}</b>
                  {d.meta > 0 && <span>de {d.meta}</span>}
                  {d.meta > 0 && <em className={r.faltam ? "falta" : "ok"}>{r.faltam ? `faltam ${r.faltam}` : "meta batida"}</em>}
                </div>
                {d.meta > 0 && (
                  <div className="g-barra" aria-hidden="true">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                )}
                <dl>
                  <div className={r.semCarona.length ? "alerta" : ""}>
                    <dt>Sem carona</dt>
                    <dd>
                      {r.semCarona.length}
                      {r.carona.espera.length > 0 && <small className="g-espera"> · {r.carona.espera.length} esp.</small>}
                    </dd>
                  </div>
                  <div>
                    <dt>Carros</dt>
                    <dd>{r.carros.length}</dd>
                  </div>
                  <div>
                    <dt>Vagas</dt>
                    <dd>{r.vagasLivres}</dd>
                  </div>
                </dl>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

