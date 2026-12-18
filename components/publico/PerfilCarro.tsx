"use client";
// Foto, carro e placa do motorista (12.45). Tudo opcional: dá tranquilidade a quem vai junto.
import { EscolherFoto, formatarPlaca } from "@/components/comum/Retrato";

export interface Perfil {
  foto: string | null;
  modelo: string;
  placa: string;
}
export const PERFIL_VAZIO: Perfil = { foto: null, modelo: "", placa: "" };

/** `solto`: dentro da janela de "Minha doação", sem a moldura e o título do cadastro. */
export default function PerfilCarro({ valor, aoMudar, nome, solto }: { valor: Perfil; aoMudar: (p: Perfil) => void; nome: string; solto?: boolean }) {
  return (
    <div className={`perfil-carro${solto ? " solto" : ""}`}>
      {!solto && (
        <div className="perfil-carro-cab">
          <b>Sua foto e o carro</b>
          <span className="chip-opcional">opcional</span>
          <small>Quem vai com você fica mais tranquilo.</small>
        </div>
      )}
      <EscolherFoto grande valor={valor.foto} nome={nome} aoMudar={(foto) => aoMudar({ ...valor, foto })} />
      <div className="perfil-carro-campos">
        <label className="campo">
          <span>Carro e cor</span>
          <input type="text" value={valor.modelo} maxLength={40} placeholder="Ex.: Gol prata" onChange={(e) => aoMudar({ ...valor, modelo: e.target.value })} />
        </label>
        <label className="campo">
          <span>Placa</span>
          <input
            type="text"
            value={valor.placa}
            maxLength={8}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="ABC1D23"
            onChange={(e) => aoMudar({ ...valor, placa: formatarPlaca(e.target.value) })}
          />
        </label>
      </div>
    </div>
  );
}
