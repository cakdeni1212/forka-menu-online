"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, MapPin, Sparkles, Store, UserRound, Fingerprint, BookOpen } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import type { Outlet } from "@/lib/types";
import { OUTLET_COLS } from "@/lib/types";

export default function Home() {
  const [outlets, setOutlets] = useState<Outlet[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase()
      .from("outlets").select(OUTLET_COLS).eq("is_active", true).order("name")
      .then(({ data, error }) => (error ? setError(errMsg(error)) : setOutlets(data ?? [])));
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <span className="text-[15px] font-extrabold tracking-tight">forka<span className="text-accent">.</span></span>

      <section className="mt-14 animate-rise">
        <p className="text-sm font-medium text-accent">Coffe &amp; Space</p>
        <h1 className="mt-2 text-[40px] font-extrabold leading-[1.05] tracking-tight">Kopi enak,<br />tempat nyaman.</h1>
        <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-ink-2">Lihat menu, pesan dari meja, dan kumpulin poin tiap kali mampir.</p>
      </section>

      <section className="mt-10">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">Pilih outlet</p>
        {error && <p className="mt-3 rounded-xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        {!outlets && !error && <div className="mt-3 h-[76px] animate-pulse rounded-[var(--radius-card)] bg-line" />}
        <ul className="mt-3 space-y-2.5">
          {outlets?.map((o, i) => (
            <li key={o.id} className="animate-rise" style={{ animationDelay: `${100 + i * 60}ms` }}>
              <Link
                href={`/menu/${o.slug}`}
                className="group flex items-center gap-4 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line transition hover:ring-primary active:scale-[0.99]"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent"><Store size={22} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{o.name}</span>
                  {o.address && <span className="mt-0.5 flex items-center gap-1 truncate text-sm text-ink-3"><MapPin size={12} />{o.address}</span>}
                </span>
                <ArrowUpRight size={20} className="text-ink-3 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {outlets?.[0] && (
        <Link
          href={`/menu/${outlets[0].slug}/buku`}
          className="mt-2.5 flex items-center gap-4 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line transition hover:ring-primary active:scale-[0.99]"
        >
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary-soft text-primary-strong"><BookOpen size={22} /></span>
          <span className="flex-1">
            <span className="block font-bold">Lihat buku menu</span>
            <span className="text-sm text-ink-3">Menu minuman lengkap dengan foto</span>
          </span>
          <ArrowUpRight size={20} className="text-ink-3" />
        </Link>
      )}

      <Link
        href="/poin"
        className="mt-4 flex items-center gap-4 rounded-[var(--radius-card)] bg-primary p-4 text-white transition active:scale-[0.99]"
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 text-white"><Sparkles size={22} /></span>
        <span className="flex-1">
          <span className="block font-bold">Cek poin member</span>
          <span className="text-sm text-white/60">Cukup pakai nomor HP</span>
        </span>
        <ArrowUpRight size={20} className="text-white/60" />
      </Link>

      <footer className="mt-auto flex items-center justify-center gap-5 pt-12 text-xs text-ink-3">
        <Link href="/kasir" className="flex items-center gap-1 hover:text-ink"><Store size={13} />Kasir</Link>
        <Link href="/absen" className="flex items-center gap-1 hover:text-ink"><Fingerprint size={13} />Absen</Link>
        <Link href="/admin" className="flex items-center gap-1 hover:text-ink"><UserRound size={13} />Admin</Link>
      </footer>
    </main>
  );
}
