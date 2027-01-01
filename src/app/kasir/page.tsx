"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, CalendarCheck, Fingerprint, ReceiptText, SquarePlus, Wallet } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useStaff } from "@/lib/useStaff";
import { hariIni, startOfTodayWIB } from "@/lib/format";
import type { Order } from "@/lib/types";
import StaffGate from "@/components/StaffGate";
import Receipt from "@/components/Receipt";
import { StaffShell, type NavItem } from "@/components/staff/StaffShell";
import { toast } from "@/components/ui/feedback";
import { Antrian } from "./Antrian";
import { PosOrder } from "./PosOrder";
import { PayDialog } from "./PayDialog";
import { Riwayat } from "./Riwayat";
import { PengeluaranKasir } from "./PengeluaranKasir";

type Tab = "masuk" | "baru" | "riwayat" | "keluar" | "absen";
const ORDER_SELECT = "*, order_items(*), tables(label, area)";

export default function KasirPage() {
  const s = useStaff();
  return (
    <StaffGate s={s} title="Masuk kasir">
      <Kasir s={s} />
    </StaffGate>
  );
}

function Kasir({ s }: { s: ReturnType<typeof useStaff> }) {
  const outletId = s.outletId!;
  const outlet = s.outlets.find((o) => o.id === outletId);
  const [tab, setTab] = useState<Tab>("masuk");
  const [orders, setOrders] = useState<Order[]>([]);
  const [paying, setPaying] = useState<Order | null>(null);
  const [printing, setPrinting] = useState<Order | null>(null);
  const [editing, setEditing] = useState<Order | null>(null); // open bill yang lagi ditambah itemnya

  // Pesanan hari ini + semua yang belum dibayar, supaya open bill tidak hilang lewat tengah malam
  const loadOrders = useCallback(async () => {
    const { data } = await supabase()
      .from("orders").select(ORDER_SELECT)
      .eq("outlet_id", outletId).or(`status.eq.pending,created_at.gte."${startOfTodayWIB()}"`)
      .order("created_at", { ascending: false });
    setOrders((data as Order[]) ?? []);
  }, [outletId]);

  // Muat pesanan + dengarkan pesanan baru secara realtime
  useEffect(() => {
    loadOrders();
    const ch = supabase()
      .channel(`orders-${outletId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `outlet_id=eq.${outletId}` }, (payload) => {
        if (payload.eventType === "INSERT") beep();
        loadOrders();
      })
      .subscribe();
    const t = setInterval(loadOrders, 30000); // cadangan kalau realtime putus
    return () => {
      supabase().removeChannel(ch);
      clearInterval(t);
    };
  }, [outletId, loadOrders]);

  useEffect(() => {
    if (!printing) return;
    const t = setTimeout(() => {
      window.print();
      setPrinting(null);
    }, 100);
    return () => clearTimeout(t);
  }, [printing]);

  const pendingCount = orders.filter((o) => o.status === "pending").length;
  const nav: NavItem<Tab>[] = [
    { key: "masuk", label: "Antrian", icon: BellRing, badge: pendingCount },
    { key: "baru", label: "Order baru", icon: SquarePlus },
    { key: "riwayat", label: "Hari ini", icon: CalendarCheck },
    { key: "keluar", label: "Pengeluaran", icon: Wallet },
    { key: "absen", label: "Absen", icon: Fingerprint, href: "/absen" },
  ];
  const titles: Record<Tab, string> = { masuk: "Antrian pesanan", baru: "Order baru", riwayat: "Transaksi hari ini", keluar: "Pengeluaran", absen: "Absen" };

  return (
    <StaffShell
      title={titles[tab]}
      nav={nav}
      active={tab}
      homeLink={false}
      onNav={(t) => { setEditing(null); setTab(t); }}
      outlets={s.outlets}
      outletId={outletId}
      onOutlet={(id) => { setEditing(null); s.setOutletId(id); }}
      staffName={s.staff?.name}
      onSignOut={s.signOut}
      actions={(tab === "masuk" || tab === "riwayat") && !editing && (
        <button onClick={() => setTab("baru")} className="hidden items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white transition active:scale-95 sm:flex">
          <ReceiptText size={16} /> Order baru
        </button>
      )}
    >
      {tab === "masuk" && !editing && <Antrian orders={orders} onPay={setPaying} onChanged={loadOrders} onAdd={setEditing} />}
      {tab === "masuk" && editing && (
        <PosOrder
          key={editing.id}
          outletId={outletId}
          editOrder={editing}
          onCreated={() => {}}
          onEditDone={async (added) => {
            if (added) toast(`Item ditambah ke ${editing.order_no}`);
            await loadOrders(); // muat total baru dulu, supaya tombol Bayar tidak memakai total lama
            setEditing(null);
          }}
        />
      )}
      {tab === "baru" && (
        <PosOrder
          outletId={outletId}
          onHeld={(no) => {
            toast(`Bill ${no} disimpan — cek di Antrian`);
            loadOrders();
          }}
          onCreated={async (id) => {
            const { data } = await supabase().from("orders").select(ORDER_SELECT).eq("id", id).single();
            await loadOrders();
            if (data) setPaying(data as Order);
          }}
        />
      )}
      {tab === "riwayat" && <Riwayat orders={orders.filter((o) => hariIni(o.created_at))} onPrint={setPrinting} />}
      {tab === "keluar" && <PengeluaranKasir outletId={outletId} />}

      {paying && (
        <PayDialog
          order={paying}
          onClose={() => setPaying(null)}
          onPaid={(o) => {
            setPaying(null);
            setTab("masuk");
            loadOrders();
            setPrinting({ ...paying, ...o });
          }}
        />
      )}

      {printing && <Receipt order={printing} outlet={outlet} />}
    </StaffShell>
  );
}

function beep() {
  try {
    const ctx = new AudioContext();
    const g = ctx.createGain();
    g.connect(ctx.destination);
    // dua nada pendek "ding-dong"
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(g);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.16);
    });
  } catch {
    /* browser blokir audio sebelum ada interaksi */
  }
}
