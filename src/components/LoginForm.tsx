"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, Mail, Lock } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";

export default function LoginForm({ title }: { title: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError(error.message === "Invalid login credentials" ? "Email atau password salah" : errMsg(error));
  }

  const field = "flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 ring-1 ring-line transition focus-within:ring-2 focus-within:ring-primary";
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col px-6 py-8">
      <Link href="/" className="flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft size={16} /> Beranda</Link>
      <form onSubmit={submit} className="my-auto animate-rise py-10">
        <span className="text-[15px] font-extrabold tracking-tight">forka<span className="text-accent">.</span></span>
        <h1 className="mt-6 text-[32px] font-extrabold leading-tight tracking-tight">{title}</h1>
        <p className="mt-1 text-[15px] text-ink-2">Masuk pakai akun staff kamu.</p>
        <div className="mt-8 space-y-3">
          <label className={field}>
            <Mail size={18} className="text-ink-3" />
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
          </label>
          <label className={field}>
            <Lock size={18} className="text-ink-3" />
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
          </label>
        </div>
        {error && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <button disabled={busy} className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 font-bold text-white transition active:scale-[0.98] disabled:opacity-70">
          {busy && <Loader2 size={18} className="animate-spin" />}
          {busy ? "Masuk..." : "Masuk"}
        </button>
      </form>
    </main>
  );
}
