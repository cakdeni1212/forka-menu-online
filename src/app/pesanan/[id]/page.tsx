"use client";

import { use, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock3, XCircle, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { rupiah, jam } from "@/lib/format";
import type { OrderItem, OrderStatus } from "@/lib/types";

type PublicOrder = {
  id: string; order_no: string; status: OrderStatus; total: number; created_at: string;
  customer_name: string | null; outlet_name: string; table_label: string | null; table_area: string | null; items: OrderItem[];
};

const STATUS: Record<OrderStatus, { label: string; desc: string; cls: string; Icon: typeof Clock3 }> = {
  pending: { label: "Menunggu pembayaran", desc: "Ke kasir, sebut nama atau nomor antrian ini, lalu bayar tunai atau QRIS.", cls: "bg-warn-soft text-warn", Icon: Clock3 },
  paid: { label: "Lunas · sedang disiapkan", desc: "Terima kasih! Pesanan kamu lagi dibuat, tunggu dipanggil ya.", cls: "bg-ok-soft text-ok", Icon: CheckCircle2 },
  cancelled: { label: "Dibatalkan", desc: "Pesanan ini dibatalkan. Hubungi kasir kalau ada pertanyaan.", cls: "bg-line text-ink-2", Icon: XCircle },
};

export default function PesananPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      const { data } = await supabase().rpc("get_order_public", { p_order_id: id });
      if (stop) return;
      if (!data) setNotFound(true);
      else setOrder(data);
    };
    load();
    // cek status tiap 5 detik sampai lunas/batal
    const t = setInterval(() => {
      if (order?.status && order.status !== "pending") return;
      load();
    }, 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [id, order?.status]);

  if (notFound) return <p className="mx-auto max-w-md p-6 text-ink-2">Pesanan tidak ditemukan.</p>;
  if (!order) {
    return (
      <main className="mx-auto max-w-md animate-pulse p-5 pt-16">
        <div className="mx-auto h-40 w-full rounded-[1.75rem] bg-line" />
        <div className="mt-4 h-48 rounded-[var(--radius-card)] bg-line" />
      </main>
    );
  }
  const s = STATUS[order.status];
  const meja = order.table_label ? `${order.table_area ? order.table_area + " · " : ""}${order.table_label}` : order.table_area;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <button onClick={() => history.back()} className="flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft size={16} /> Menu
      </button>

      <section className="mt-6 animate-rise overflow-hidden rounded-[1.75rem] bg-primary text-white">
        <div className="px-6 pb-6 pt-7 text-center">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/50">Nomor antrian</p>
          <p className="tabular mt-2 text-7xl font-extrabold tracking-tight">{order.order_no}</p>
          {order.customer_name && <p className="mt-2 text-xl font-semibold text-white/90">{order.customer_name}</p>}
        </div>
        <div className="flex items-center justify-center gap-4 border-t border-dashed border-white/15 px-6 py-3.5 text-xs text-white/60">
          <span>{order.outlet_name}</span>
          {meja && <span className="flex items-center gap-1"><MapPin size={12} />{meja}</span>}
          <span>{jam(order.created_at)}</span>
        </div>
      </section>

      <section className="mt-4 animate-rise rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line" style={{ animationDelay: "80ms" }}>
        <div className="flex items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${s.cls}`}>
            <s.Icon size={20} className={order.status === "pending" ? "animate-pulse" : ""} />
          </span>
          <div>
            <p className="font-bold">{s.label}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-2">{s.desc}</p>
          </div>
        </div>
      </section>

      <section className="mt-4 animate-rise rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line" style={{ animationDelay: "160ms" }}>
        <p className="text-sm font-bold">Rincian pesanan</p>
        <ul className="mt-3 space-y-3 text-sm">
          {order.items.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span className="flex gap-2.5">
                <span className="tabular grid h-6 min-w-6 place-items-center rounded-md bg-canvas px-1 text-xs font-bold">{i.qty}×</span>
                <span>
                  {i.name}
                  {i.note && <span className="block text-xs text-ink-3">{i.note}</span>}
                </span>
              </span>
              <span className="tabular shrink-0 text-ink-2">{rupiah(i.price * i.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-between border-t border-line pt-4 font-bold">
          <span>Total</span>
          <span className="tabular">{rupiah(order.total)}</span>
        </div>
      </section>
    </main>
  );
}
