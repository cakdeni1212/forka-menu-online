"use client";

import { useState } from "react";
import { Printer, Wallet, Receipt, Banknote, QrCode } from "lucide-react";
import { rupiah, jam, PAYMENT_LABEL } from "@/lib/format";
import { tableName, type Order, type OrderStatus } from "@/lib/types";

const STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  pending: { label: "Belum bayar", cls: "bg-warn-soft text-warn" },
  paid: { label: "Lunas", cls: "bg-ok-soft text-ok" },
  cancelled: { label: "Batal", cls: "bg-line text-ink-3" },
};

/** Rekap transaksi hari ini + cetak ulang struk. */
export function Riwayat({ orders, onPrint }: { orders: Order[]; onPrint: (o: Order) => void }) {
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const paid = orders.filter((o) => o.status === "paid");
  const sum = (m: string) => paid.filter((o) => (o.payment_method ?? "cash") === m).reduce((s, o) => s + o.total, 0);
  const omzet = paid.reduce((s, o) => s + o.total, 0);
  const list = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  return (
    <div className="p-4 md:p-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2 rounded-[var(--radius-card)] bg-primary p-5 text-white lg:col-span-1">
          <p className="flex items-center gap-1.5 text-sm text-white/60"><Wallet size={15} />Omzet hari ini</p>
          <p className="tabular mt-2 text-3xl font-extrabold tracking-tight">{rupiah(omzet)}</p>
        </div>
        <Stat icon={Receipt} label="Transaksi lunas" value={String(paid.length)} />
        <Stat icon={Banknote} label="Tunai" value={rupiah(sum("cash"))} />
        <Stat icon={QrCode} label="QRIS" value={rupiah(sum("qris"))} />
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight">Semua pesanan</h2>
        <div className="flex gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
          {([["all", "Semua"], ["paid", "Lunas"], ["pending", "Belum"], ["cancelled", "Batal"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${filter === k ? "bg-primary text-white" : "text-ink-3 hover:text-ink"}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-line">
        {list.length === 0 ? (
          <p className="p-10 text-center text-sm text-ink-3">Belum ada transaksi.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
              <tr>
                <th className="px-4 py-3">No</th>
                <th className="px-2">Jam</th>
                <th className="hidden px-2 sm:table-cell">Meja</th>
                <th className="px-2">Customer</th>
                <th className="px-2">Status</th>
                <th className="hidden px-2 md:table-cell">Bayar</th>
                <th className="px-2 text-right">Total</th>
                <th className="w-12" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((o) => (
                <tr key={o.id} className="transition hover:bg-canvas">
                  <td className="tabular px-4 py-3 font-bold">{o.order_no}</td>
                  <td className="tabular px-2 text-ink-2">{jam(o.created_at)}</td>
                  <td className="hidden px-2 text-ink-2 sm:table-cell">{tableName(o.tables) ?? o.area ?? "–"}</td>
                  <td className="max-w-32 truncate px-2">{o.customer_name ?? "–"}</td>
                  <td className="px-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span></td>
                  <td className="hidden px-2 text-ink-2 md:table-cell">{o.payment_method ? PAYMENT_LABEL[o.payment_method] : "–"}</td>
                  <td className={`tabular px-2 text-right font-bold ${o.status === "cancelled" ? "text-ink-3 line-through" : ""}`}>{rupiah(o.total)}</td>
                  <td className="px-2 text-right">
                    {o.status === "paid" && (
                      <button onClick={() => onPrint(o)} title="Cetak ulang struk" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-line hover:text-ink"><Printer size={16} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Wallet; label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
      <p className="flex items-center gap-1.5 text-sm text-ink-3"><Icon size={15} />{label}</p>
      <p className="tabular mt-2 text-2xl font-extrabold tracking-tight">{value}</p>
    </div>
  );
}
