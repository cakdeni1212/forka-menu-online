"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, Sparkles, TrendingUp, TrendingDown } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";

type PointInfo = {
  name: string | null; phone_masked: string; points: number; point_value_rupiah: number;
  rupiah_per_point: number; min_redeem_points: number; member_since: string;
  history: { type: "earn" | "redeem" | "adjust" | "reversal"; points: number; created_at: string; outlet_name: string | null }[];
};

const TX_LABEL = { earn: "Dapat poin", redeem: "Tukar poin", adjust: "Koreksi", reversal: "Pembatalan" };

export default function PoinPage() {
  const [phone, setPhone] = useState("");
  const [info, setInfo] = useState<PointInfo | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotFound(false);
    setErr("");
    setInfo(null);
    const { data, error } = await supabase().rpc("check_member_points", { p_phone: phone });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    if (!data) setNotFound(true);
    else setInfo(data as PointInfo);
  }

  const progress = info ? Math.min(100, (info.points / info.min_redeem_points) * 100) : 0;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <Link href="/" className="flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft size={16} /> Beranda</Link>

      <h1 className="mt-8 text-[32px] font-extrabold leading-tight tracking-tight">Poin member</h1>
      <p className="mt-1 text-[15px] text-ink-2">Masukkan nomor HP yang kamu sebut ke kasir.</p>

      <form onSubmit={check} className="mt-6 flex gap-2">
        <input
          value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required
          placeholder="0812 3456 7890"
          className="tabular min-w-0 flex-1 rounded-2xl bg-surface px-4 py-3.5 text-[15px] outline-none ring-1 ring-line placeholder:text-ink-3 focus:ring-2 focus:ring-primary"
        />
        <button disabled={busy} className="grid w-20 place-items-center rounded-2xl bg-primary font-bold text-white transition active:scale-95 disabled:opacity-70">
          {busy ? <Loader2 size={18} className="animate-spin" /> : "Cek"}
        </button>
      </form>

      {err && <p className="mt-4 rounded-xl bg-danger-soft p-3 text-sm text-danger">{err}</p>}
      {notFound && (
        <div className="mt-6 animate-rise rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
          <p className="font-bold">Belum terdaftar</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">Sebut nomor HP kamu ke kasir waktu bayar, poin langsung mulai terkumpul.</p>
        </div>
      )}

      {info && (
        <>
          <section className="relative mt-6 animate-rise overflow-hidden rounded-[1.75rem] bg-primary p-6 text-white">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
            <div className="relative flex items-center justify-between text-sm">
              <span className="font-extrabold tracking-tight">forka<span className="text-white/60">.</span> member</span>
              <span className="tabular text-white/60">{info.phone_masked}</span>
            </div>
            <p className="relative mt-8 text-sm text-white/60">Halo{info.name ? `, ${info.name}` : ""}</p>
            <p className="tabular relative text-6xl font-extrabold tracking-tight">{info.points}<span className="ml-2 text-lg font-semibold text-white/60">poin</span></p>
            <p className="relative mt-1 text-sm">Senilai <b>{rupiah(info.points * info.point_value_rupiah)}</b></p>

            <div className="relative mt-6">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-white/60">
                <Sparkles size={12} />
                {info.points >= info.min_redeem_points
                  ? "Poin kamu udah bisa ditukar di kasir!"
                  : `${info.min_redeem_points - info.points} poin lagi bisa ditukar`}
              </p>
            </div>
          </section>

          <p className="mt-3 px-1 text-xs text-ink-3">Belanja {rupiah(info.rupiah_per_point)} = 1 poin · berlaku di semua outlet</p>

          {info.history.length > 0 && (
            <section className="mt-6 animate-rise rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line" style={{ animationDelay: "100ms" }}>
              <p className="text-sm font-bold">Riwayat terakhir</p>
              <ul className="mt-3 space-y-3.5 text-sm">
                {info.history.map((h, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <span className={`grid h-9 w-9 place-items-center rounded-full ${h.points > 0 ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
                      {h.points > 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                    </span>
                    <span className="flex-1">
                      <span className="block font-semibold">{TX_LABEL[h.type]}</span>
                      <span className="text-xs text-ink-3">
                        {new Date(h.created_at).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })}
                        {h.outlet_name ? ` · ${h.outlet_name}` : ""}
                      </span>
                    </span>
                    <span className={`tabular font-bold ${h.points > 0 ? "text-ok" : "text-danger"}`}>{h.points > 0 ? "+" : ""}{h.points}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
