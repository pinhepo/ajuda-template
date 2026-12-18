"use client";

import { useState, type FormEvent } from "react";
import { MARCA } from "@/lib/campanha";

export default function Login() {
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const r = await fetch("/api/gestao/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ usuario, senha }),
      });
      if (r.ok) return window.location.reload();
      const j = await r.json().catch(() => ({}));
      setErro(j.erro || "Não deu para entrar.");
    } catch {
      setErro("Sem conexão. Tente de novo.");
    }
    setEnviando(false);
  }

  return (
    <main className="g-login">
      <form className="ticket g-login-caixa" onSubmit={entrar}>
        <header>
          <strong>{MARCA}</strong>
          <span>Acesso restrito</span>
        </header>
        <h1>Entrar</h1>
        <label className="campo">
          <span>Usuário</span>
          <input
            type="text"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
          />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao" type="submit" disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"} <span aria-hidden="true">→</span>
        </button>
        <a className="nota centro" href="/">
          ← Voltar para o site
        </a>
      </form>
    </main>
  );
}
