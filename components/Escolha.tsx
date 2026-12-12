"use client";

import { useId } from "react";

/** Grupo de opções em botões de rádio (usado no formulário da gestão). */
export function Escolha<T extends string | number | boolean>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
}: {
  rotulo: string;
  valor: T | null;
  opcoes: { valor: T; rotulo: string }[];
  aoMudar: (v: T) => void;
}) {
  const nome = useId();
  return (
    <fieldset className="campo">
      <legend>{rotulo}</legend>
      <div className="escolha">
        {opcoes.map((o) => (
          <label key={String(o.valor)} className={valor === o.valor ? "on" : ""}>
            <input type="radio" name={nome} checked={valor === o.valor} onChange={() => aoMudar(o.valor)} />
            {o.rotulo}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
