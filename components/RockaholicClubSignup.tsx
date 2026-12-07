"use client";

import { useState, type FormEvent } from "react";

export default function RockaholicClubSignup() {
  const [email, setEmail] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [sucesso, setSucesso] = useState(false);

  async function inscrever(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEnviando(true);
    setMensagem("");
    setSucesso(false);

    try {
      const response = await fetch("/api/rockaholic-club/inscrever", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consentimento }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.erro || "Não foi possível concluir a inscrição.");
      }

      setMensagem(result.mensagem);
      setSucesso(true);
      setConsentimento(false);
    } catch (error) {
      setMensagem(error instanceof Error ? error.message : "Não foi possível concluir a inscrição.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={inscrever} className="mx-auto mt-8 max-w-lg">
      <div className="flex flex-col gap-3">
        <input
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Seu melhor e-mail"
          aria-label="E-mail para entrar no Rock-a-Holic Club"
          className="w-full bg-white px-5 py-4 text-black outline-none focus:ring-2 focus:ring-black"
        />
      </div>

      <label className="mt-4 flex cursor-pointer items-start gap-3 text-left text-xs leading-5 text-red-100">
        <input
          type="checkbox"
          required
          checked={consentimento}
          onChange={(event) => setConsentimento(event.target.checked)}
          className="mt-1 accent-black"
        />
        <span>
          Quero participar do clube e aceito receber por e-mail avisos da minha
          recompensa e novidades da Rock-a-Holic.
        </span>
      </label>

      <button
        type="submit"
        disabled={enviando}
        className="mt-4 w-full bg-black px-7 py-4 font-black uppercase tracking-wider text-white transition hover:bg-neutral-900 disabled:cursor-wait disabled:opacity-50"
      >
        {enviando ? "Inscrevendo..." : "Quero entrar"}
      </button>

      {mensagem && (
        <p aria-live="polite" className={sucesso ? "mt-4 text-sm font-bold text-white" : "mt-4 text-sm font-bold text-black"}>
          {mensagem}
        </p>
      )}
    </form>
  );
}
