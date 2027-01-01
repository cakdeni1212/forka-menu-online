"use client";

import { useEffect, useRef, useState } from "react";
import { Search, MapPin, Smartphone, Store, StickyNote, Coffee, X, Plus } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah, hariIni, jamAtauTanggal, sejak } from "@/lib/format";
import { tableName, type Order } from "@/lib/types";

/** Area pesanan: dari meja, atau lantai yang dipilih customer di QR umum. */
const areaOf = (o: Order) => o.tables?.area ?? o.area ?? null;

/** Daftar pesanan yang belum dibayar, paling lama menunggu di depan. */
export function Antrian({ orders, onPay, onChanged, onAdd }: { orders: Order[]; onPay: (o: Order) => void; onChanged: () => void; onAdd: (o: Order) => void }) {
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("__all");
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    // Ketik di mana saja langsung masuk ke kolom cari
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const pendingAll = orders.filter((o) => o.status === "pending");
  const areas = [...new Set(pendingAll.map(areaOf).filter((a): a is string => !!a))].sort();

  // Cari pakai nama atau nomor antrian ("12" cocok dengan A-012)
  const q = search.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "").replace(/^0+/, "");
  const pending = pendingAll
    .filter((o) => (area === "__all" ? true : area === "__none" ? !areaOf(o) : areaOf(o) === area))
    .filter((o) => {
      if (!q) return true;
      if (qDigits && o.order_no.replace(/\D/g, "").replace(/^0+/, "") === qDigits) return true;
      return (o.customer_name ?? "").toLowerCase().includes(q) || o.order_no.toLowerCase().includes(q);
    })
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const chips: [string, string, number][] = [
    ["__all", "Semua", pendingAll.length],
    ...areas.map((a) => [a, a, pendingAll.filter((o) => areaOf(o) === a).length] as [string, string, number]),
    ["__none", "Kasir / tanpa area", pendingAll.filter((o) => !areaOf(o)).length],
  ];

  return (
    <div className="p-4 md:p-6">
      <label className="flex items-center gap-3 rounded-2xl bg-surface px-5 py-4 ring-1 ring-line transition focus-within:ring-2 focus-within:ring-primary">
        <Search size={22} className="text-ink-3" />
        <input
          ref={inputRef}
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && pending.length === 1) onPay(pending[0]);
            if (e.key === "Escape") setSearch("");
          }}
          placeholder="Cari nama atau nomor antrian…"
          className="w-full bg-transparent text-lg font-medium outline-none placeholder:font-normal placeholder:text-ink-3"
        />
        {search ? (
          <button onClick={() => setSearch("")} aria-label="Hapus" className="text-ink-3 hover:text-ink"><X size={18} /></button>
        ) : (
          <kbd className="hidden rounded-md bg-canvas px-2 py-1 text-xs font-semibold text-ink-3 ring-1 ring-line sm:block">Enter = bayar</kbd>
        )}
      </label>

      {areas.length > 0 && (
        <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto">
          {chips.map(([k, l, n]) => (
            <button key={k} onClick={() => setArea(k)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${area === k ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>
              {l} <span className={area === k ? "text-white/60" : "text-ink-3"}>{n}</span>
            </button>
          ))}
        </div>
      )}

      {pending.length === 0 ? (
        <div className="grid place-items-center py-24 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-surface text-ink-3 ring-1 ring-line"><Coffee size={28} /></span>
          <p className="mt-4 font-bold">{q ? `Gak ada yang cocok “${search}”` : "Antrian kosong"}</p>
          <p className="mt-1 text-sm text-ink-3">{q ? "Coba nomor antrian atau nama lain." : "Pesanan dari HP customer bakal muncul di sini, lengkap dengan bunyi notifikasi."}</p>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {pending.map((o, i) => <OrderTicket key={o.id} o={o} now={now} first={i === 0 && !q} onPay={() => onPay(o)} onAdd={() => onAdd(o)} onChanged={onChanged} />)}
        </ul>
      )}
    </div>
  );
}

function OrderTicket({ o, now, first, onPay, onAdd, onChanged }: { o: Order; now: number; first: boolean; onPay: () => void; onAdd: () => void; onChanged: () => void }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const waitMin = (now - new Date(o.created_at).getTime()) / 60000;
  const lama = waitMin >= 10;

  useEffect(() => {
    if (!confirmCancel) return;
    const t = setTimeout(() => setConfirmCancel(false), 3500);
    return () => clearTimeout(t);
  }, [confirmCancel]);

  async function cancel() {
    if (!confirmCancel) return setConfirmCancel(true);
    setBusy(true);
    const { error } = await supabase().rpc("cancel_order", { p_order_id: o.id });
    setBusy(false);
    if (error) setErr(errMsg(error));
    onChanged();
  }

  const count = o.order_items?.reduce((s, i) => s + i.qty, 0) ?? 0;
  return (
    <li className={`flex animate-rise flex-col rounded-[var(--radius-card)] bg-surface ring-1 transition hover:shadow-lg hover:shadow-ink/5 ${first ? "ring-2 ring-primary" : "ring-line"}`}>
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0">
          <p className="tabular text-3xl font-extrabold tracking-tight">{o.order_no}</p>
          <p className="mt-0.5 truncate text-lg font-semibold text-ink-2">{o.customer_name ?? "Tanpa nama"}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`tabular rounded-full px-2.5 py-1 text-xs font-bold ${lama ? "bg-warn-soft text-warn" : "bg-canvas text-ink-2"}`}>{sejak(o.created_at, now)}</span>
          <span className={`text-xs ${hariIni(o.created_at) ? "text-ink-3" : "font-bold text-warn"}`}>{jamAtauTanggal(o.created_at)}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 px-4 text-xs font-semibold">
        <span className="flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-ink-2">
          {o.tables || o.area ? <MapPin size={12} /> : <Store size={12} />}
          {tableName(o.tables) ?? o.area ?? (o.source === "pos" ? "Di kasir" : "Ambil di kasir")}
        </span>
        <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 ${o.source === "qr" ? "bg-accent-soft text-accent" : "bg-canvas text-ink-2"}`}>
          {o.source === "qr" ? <Smartphone size={12} /> : <Store size={12} />}
          {o.source === "qr" ? "Dari HP" : "Open bill"}
        </span>
      </div>

      <ul className="mt-3 flex-1 space-y-1.5 border-t border-dashed border-line px-4 pt-3 text-sm">
        {o.order_items?.map((i, k) => (
          <li key={k} className="flex gap-2">
            <span className="tabular w-6 shrink-0 font-bold">{i.qty}×</span>
            <span>
              {i.name}
              {i.note && <span className="block text-xs text-ink-3">{i.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      {o.note && (
        <p className="mx-4 mt-3 flex gap-2 rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn"><StickyNote size={14} className="shrink-0" />{o.note}</p>
      )}
      {err && <p className="mx-4 mt-3 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">{err}</p>}

      <div className="mt-4 flex items-center gap-2 border-t border-line p-3">
        <button
          onClick={cancel}
          disabled={busy}
          className={`rounded-xl px-3 py-3 text-sm font-semibold transition ${confirmCancel ? "bg-danger text-white" : "text-ink-3 hover:bg-danger-soft hover:text-danger"}`}
        >
          {confirmCancel ? "Yakin batal?" : "Batal"}
        </button>
        <button onClick={onAdd} title="Tambah / ubah item" className="flex items-center gap-1 rounded-xl px-3 py-3 text-sm font-semibold text-ink-2 ring-1 ring-line transition hover:bg-canvas">
          <Plus size={15} />Item
        </button>
        <button onClick={onPay} className="flex flex-1 items-center justify-between rounded-xl bg-primary px-4 py-3 text-white transition active:scale-[0.98]">
          <span className="text-sm font-bold">Bayar · {count} item</span>
          <span className="tabular font-extrabold">{rupiah(o.total)}</span>
        </button>
      </div>
    </li>
  );
}
