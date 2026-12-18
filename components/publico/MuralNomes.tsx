"use client";
// Mural de nomes: cada pessoa que já doou, em ordem alfabética. Com muita gente, mostra uma parte e abre o resto.
import { useState } from "react";
import { O_PACIENTE } from "@/lib/campanha";

const PRIMEIROS = 90;

export default function MuralNomes({ nomes }: { nomes: string[] }) {
  const [todos, setTodos] = useState(false);
  const mostrar = todos ? nomes : nomes.slice(0, PRIMEIROS);
  return (
    <section className="nomes" aria-labelledby="nomes-titulo">
      <span className="rotulo">Mural de nomes</span>
      <h2 id="nomes-titulo">
        Obrigado, <em>um por um.</em>
      </h2>
      <p>Cada nome aqui é uma doação que ajudou {O_PACIENTE}.</p>
      <ul>
        {mostrar.map((n, i) => (
          <li key={`${n}-${i}`} style={{ ["--i" as string]: Math.min(i, 30) }}>
            {n}
          </li>
        ))}
      </ul>
      {nomes.length > PRIMEIROS && !todos && (
        <button type="button" className="botao botao-claro" onClick={() => setTodos(true)}>
          Ver os {nomes.length} nomes
        </button>
      )}
    </section>
  );
}
