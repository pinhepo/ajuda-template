"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Rascunho do cadastro: guarda o que a pessoa já preencheu nesta aba (sessionStorage), para que voltar,
 * recarregar ou sair da página e entrar de novo não apague nada. Some quando a aba fecha ou o cadastro é enviado.
 *
 * `restaurar` recebe o que estava guardado (ou null, se não havia nada) uma única vez, logo depois de montar.
 */
export function useRascunho(chave: string, atual: Record<string, unknown>, restaurar: (salvo: Record<string, unknown> | null) => void) {
  const [pronto, setPronto] = useState(false);
  const aoRestaurar = useRef(restaurar);
  const desligado = useRef(false);

  useEffect(() => {
    let salvo: Record<string, unknown> | null = null;
    try {
      const v = JSON.parse(sessionStorage.getItem(chave) ?? "null");
      if (v && typeof v === "object" && !Array.isArray(v)) salvo = v;
    } catch {
      /* sem acesso ao armazenamento ou rascunho estragado: começa em branco */
    }
    aoRestaurar.current(salvo);
    setPronto(true);
  }, [chave]);

  // Só começa a gravar depois de restaurar, para o estado vazio do início não passar por cima do rascunho.
  const texto = JSON.stringify(atual);
  useEffect(() => {
    if (!pronto || desligado.current) return;
    try {
      sessionStorage.setItem(chave, texto);
    } catch {
      /* armazenamento cheio ou bloqueado: segue sem rascunho */
    }
  }, [chave, pronto, texto]);

  /** Cadastro enviado: apaga o rascunho e para de gravar. */
  const limpar = useCallback(() => {
    desligado.current = true;
    try {
      sessionStorage.removeItem(chave);
    } catch {
      /* nada a apagar */
    }
  }, [chave]);

  return { limpar };
}

export const textoSalvo = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
export const listaSalva = (v: unknown, validos: Set<string>) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && validos.has(x)) : []);
export function horariosSalvos(v: unknown, validos: Set<string>): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((par): par is [string, string] => validos.has(par[0]) && typeof par[1] === "string").map(([d, h]) => [d, h.slice(0, 10)]));
}
