"use client";

import { useEffect, useMemo, useState } from "react";
import { Banknote, QrCode, X, Delete, Loader2, CheckCircle2, Sparkles, UserRound, Phone } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah, hariIni, tanggalJam } from "@/lib/format";
import { tableName, type LoyaltySettings, type Member, type Order, type PaymentMethod } from "@/lib/types";

type MemberLookup = { found: boolean; member?: Member; settings: LoyaltySettings };

/** Layar pembayaran: ringkasan + member di kiri, metode bayar + numpad di kanan. */
export function PayDialog({ order, onClose, onPaid }: { order: Order; onClose: () => void; onPaid: (o: Order) => void }) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cash, setCash] = useState(""); // hanya digit
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [phone, setPhone] = useState(order.customer_phone ?? "");
  const [memberName, setMemberName] = useState(order.customer_name ?? "");
  const [lookup, setLookup] = useState<MemberLookup | null>(null);
  const [redeem, setRedeem] = useState(0);

  // Cari member otomatis kalau nomor HP sudah cukup panjang
  useEffect(() => {
    const digits = phone.replace(/\D/g, "");
    setLookup(null);
    setRedeem(0);
    if (digits.length < 9) return;
    const t = setTimeout(async () => {
      const { data } = await supabase().rpc("find_member", { p_phone: phone });
      if (data) setLookup(data as MemberLookup);
    }, 400);
    return () => clearTimeout(t);
  }, [phone]);

  const settings = lookup?.settings;
  const member = lookup?.found ? lookup.member : undefined;
  const maxRedeem = member && settings ? Math.min(member.points, Math.ceil(order.subtotal / settings.point_value_rupiah)) : 0;
  const canRedeem = !!member && !!settings && maxRedeem >= settings.min_redeem_points;
  const discount = settings ? Math.min(redeem * settings.point_value_rupiah, order.subtotal) : 0;
  const total = order.subtotal - discount;
  const earn = settings && phone.replace(/\D/g, "").length >= 9 ? Math.floor(total / settings.rupiah_per_point) : 0;

  const paid = Number(cash) || 0;
  const change = paid - total;
  const quick = useMemo(() => {
    const set = new Set([total, Math.ceil(total / 10000) * 10000, Math.ceil(total / 50000) * 50000, Math.ceil(total / 100000) * 100000]);
    return [...set].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 4);
  }, [total]);
  const ready = method === "qris" || paid >= total;

  async function pay() {
    if (!ready) return setErr("Uang yang diterima kurang");
    setErr("");
    setBusy(true);
    const { data, error } = await supabase().rpc("pay_order", {
      p_order_id: order.id,
      p_method: method,
      p_amount_paid: method === "cash" ? paid : null,
      p_member_phone: phone.trim() || null,
      p_member_name: memberName.trim() || null,
      p_redeem_points: redeem,
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    const o = data as Order;
    onPaid({ ...o, member_points_after: member ? member.points - o.points_redeemed + o.points_earned : o.points_earned } as Order);
  }

  // Keyboard fisik: angka, backspace, Enter = konfirmasi, Esc = tutup
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
      if (e.key === "Escape") onClose();
      if (typing) return;
      if (method === "cash" && /^\d$/.test(e.key)) setCash((c) => (c + e.key).replace(/^0+/, "").slice(0, 9));
      if (method === "cash" && e.key === "Backspace") setCash((c) => c.slice(0, -1));
      if (e.key === "Enter") pay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const press = (k: string) => {
    if (k === "del") return setCash((c) => c.slice(0, -1));
    setCash((c) => (c + k).replace(/^0+/, "").slice(0, 9));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-ink/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[96dvh] w-full max-w-4xl animate-sheet-up flex-col overflow-hidden rounded-t-[1.75rem] bg-surface shadow-2xl sm:animate-rise sm:rounded-[1.75rem]">
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">Pembayaran{!hariIni(order.created_at) && ` · bill ${tanggalJam(order.created_at)}`}</p>
            <h2 className="text-xl font-extrabold tracking-tight">
              {order.order_no}
              <span className="ml-2 font-semibold text-ink-2">{order.customer_name ?? ""}</span>
            </h2>
          </div>
          <button onClick={onClose} aria-label="Tutup" className="grid h-10 w-10 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={20} /></button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[1fr_1.1fr]">
          {/* Kiri: rincian + member */}
          <section className="border-line p-6 md:border-r">
            <p className="text-sm font-bold">Rincian <span className="font-normal text-ink-3">· {tableName(order.tables) ?? order.area ?? "Kasir"}</span></p>
            <ul className="mt-3 space-y-2 text-sm">
              {order.order_items?.map((i, k) => (
                <li key={k} className="flex justify-between gap-3">
                  <span><b className="tabular">{i.qty}×</b> {i.name}{i.note && <span className="block pl-6 text-xs text-ink-3">{i.note}</span>}</span>
                  <span className="tabular shrink-0 text-ink-2">{rupiah(i.price * i.qty)}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 rounded-2xl bg-canvas p-4">
              <p className="flex items-center gap-1.5 text-sm font-bold"><Sparkles size={15} className="text-accent" />Member <span className="font-normal text-ink-3">(opsional)</span></p>
              <label className="mt-3 flex items-center gap-2.5 rounded-xl bg-surface px-3.5 py-2.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
                <Phone size={16} className="text-ink-3" />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="No. HP customer" className="tabular w-full bg-transparent outline-none placeholder:text-ink-3" />
              </label>
              {lookup && !lookup.found && (
                <div className="mt-2 animate-fade-in">
                  <label className="flex items-center gap-2.5 rounded-xl bg-surface px-3.5 py-2.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
                    <UserRound size={16} className="text-ink-3" />
                    <input value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="Nama member baru" className="w-full bg-transparent text-sm outline-none placeholder:text-ink-3" />
                  </label>
                  <p className="mt-1.5 text-xs text-ink-3">Member baru, otomatis terdaftar saat bayar.</p>
                </div>
              )}
              {member && (
                <div className="mt-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{member.name ?? "Member"}</span>
                    <span className="tabular rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent">{member.points} poin</span>
                  </div>
                  {canRedeem ? (
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        onClick={() => setRedeem(redeem > 0 ? 0 : maxRedeem)}
                        className={`relative h-6 w-11 shrink-0 rounded-full transition ${redeem > 0 ? "bg-ok" : "bg-line"}`}
                        aria-label="Tukar poin"
                      >
                        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${redeem > 0 ? "left-[22px]" : "left-0.5"}`} />
                      </button>
                      <span className="text-sm">Tukar</span>
                      <input
                        type="number" min={settings!.min_redeem_points} max={maxRedeem} value={redeem || ""} disabled={redeem === 0}
                        onChange={(e) => setRedeem(Math.max(0, Math.min(maxRedeem, Number(e.target.value) || 0)))}
                        className="tabular w-20 rounded-lg bg-surface px-2 py-1 text-sm ring-1 ring-line disabled:opacity-40"
                      />
                      <span className="text-sm">poin</span>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-ink-3">Minimal {settings?.min_redeem_points} poin untuk ditukar.</p>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 space-y-1.5 text-sm">
              <div className="flex justify-between text-ink-2"><span>Subtotal</span><span className="tabular">{rupiah(order.subtotal)}</span></div>
              {discount > 0 && <div className="flex justify-between text-ok"><span>Tukar {redeem} poin</span><span className="tabular">−{rupiah(discount)}</span></div>}
              {earn > 0 && <div className="flex justify-between text-accent"><span>Poin didapat</span><span className="tabular">+{earn}</span></div>}
            </div>
          </section>

          {/* Kanan: total + metode + numpad */}
          <section className="flex flex-col bg-canvas/60 p-6">
            <p className="text-sm font-semibold text-ink-3">Total bayar</p>
            <p key={total} className="tabular animate-pop text-5xl font-extrabold tracking-tight">{rupiah(total)}</p>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-line/60 p-1">
              {([["cash", "Tunai", Banknote], ["qris", "QRIS (EDC)", QrCode]] as const).map(([m, l, Icon]) => (
                <button key={m} onClick={() => setMethod(m)} className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition ${method === m ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>
                  <Icon size={18} />{l}
                </button>
              ))}
            </div>

            {method === "cash" ? (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-surface p-3.5 ring-1 ring-line">
                    <p className="text-xs font-semibold text-ink-3">Diterima</p>
                    <p className="tabular mt-0.5 text-xl font-extrabold">{paid ? rupiah(paid) : <span className="text-ink-3">Rp 0</span>}</p>
                  </div>
                  <div className={`rounded-2xl p-3.5 ring-1 transition ${paid >= total ? "bg-ok-soft ring-ok/20" : "bg-surface ring-line"}`}>
                    <p className="text-xs font-semibold text-ink-3">Kembalian</p>
                    <p className={`tabular mt-0.5 text-xl font-extrabold ${paid >= total ? "text-ok" : "text-ink-3"}`}>{rupiah(Math.max(0, change))}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {quick.map((v) => (
                    <button key={v} onClick={() => setCash(String(v))} className={`rounded-xl py-2.5 text-xs font-bold ring-1 transition active:scale-95 ${paid === v ? "bg-primary text-white ring-primary" : "bg-surface ring-line hover:ring-ink-3"}`}>
                      {v === total ? "Uang pas" : `${v / 1000}rb`}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "del"].map((k) => (
                    <button key={k} onClick={() => press(k)} className="grid h-12 place-items-center rounded-xl bg-surface text-lg font-bold ring-1 ring-line transition hover:bg-canvas active:scale-95">
                      {k === "del" ? <Delete size={20} /> : k}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-4 flex-1 rounded-2xl bg-surface p-5 ring-1 ring-line">
                <QrCode size={36} className="text-accent" />
                <p className="mt-3 font-bold">Proses di mesin EDC</p>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-ink-2">
                  <li>Masukkan nominal <b className="tabular">{rupiah(total)}</b> di EDC</li>
                  <li>Customer scan QRIS dari EDC</li>
                  <li>Tunggu struk EDC keluar &amp; transaksi berhasil</li>
                  <li>Baru klik konfirmasi di bawah</li>
                </ol>
              </div>
            )}

            {err && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
            <button
              onClick={pay}
              disabled={busy || !ready}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-[15px] font-extrabold text-white shadow-lg shadow-primary/25 transition active:scale-[0.98] disabled:bg-ink-3 disabled:shadow-none"
            >
              {busy ? <Loader2 size={20} className="animate-spin" /> : <CheckCircle2 size={20} />}
              {busy ? "Memproses…" : "Lunas & cetak struk"}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
