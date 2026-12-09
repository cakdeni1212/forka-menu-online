"use client";

import { useState } from "react";
import { LayoutDashboard, BarChart3, Wallet, Boxes, Banknote, CalendarClock, UtensilsCrossed, QrCode, Users, UserCog, Fingerprint } from "lucide-react";
import { useStaff } from "@/lib/useStaff";
import StaffGate from "@/components/StaffGate";
import { StaffShell, type NavItem } from "@/components/staff/StaffShell";
import DashboardAdmin from "./DashboardAdmin";
import MenuAdmin from "./MenuAdmin";
import PengeluaranAdmin from "./PengeluaranAdmin";
import GajiAdmin from "./GajiAdmin";
import StokAdmin from "./StokAdmin";
import LaporanAdmin from "./LaporanAdmin";
import JadwalAdmin from "./JadwalAdmin";
import MejaAdmin from "./MejaAdmin";
import MemberAdmin from "./MemberAdmin";
import KaryawanAdmin from "./KaryawanAdmin";
import AbsenAdmin from "./AbsenAdmin";

type AdminTab = "dashboard" | "laporan" | "pengeluaran" | "stok" | "gaji" | "jadwal" | "menu" | "meja" | "member" | "karyawan" | "absen";

const NAV: NavItem<AdminTab>[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "laporan", label: "Laporan", icon: BarChart3 },
  { key: "pengeluaran", label: "Pengeluaran", icon: Wallet },
  { key: "stok", label: "Stok & HPP", icon: Boxes },
  { key: "gaji", label: "Gaji", icon: Banknote },
  { key: "menu", label: "Menu", icon: UtensilsCrossed },
  { key: "meja", label: "Meja & QR", icon: QrCode },
  { key: "member", label: "Member", icon: Users },
  { key: "karyawan", label: "Karyawan", icon: UserCog },
  { key: "jadwal", label: "Jadwal", icon: CalendarClock },
  { key: "absen", label: "Absen", icon: Fingerprint },
];
const TITLE: Record<AdminTab, string> = {
  dashboard: "Dashboard", laporan: "Laporan penjualan", pengeluaran: "Pengeluaran", stok: "Stok, resep & HPP", gaji: "Penggajian", jadwal: "Shift, jadwal & lokasi absen", menu: "Kelola menu", meja: "Meja & QR", member: "Member & poin", karyawan: "Karyawan", absen: "Rekap absen",
};

export default function AdminPage() {
  const s = useStaff();
  return (
    <StaffGate s={s} title="Masuk admin">
      {s.staff?.role === "cashier" ? (
        <main className="grid min-h-dvh place-items-center p-6 text-center">
          <div>
            <p className="text-lg font-bold">Halaman ini khusus admin/owner</p>
            <a href="/kasir" className="mt-4 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white">Ke kasir</a>
          </div>
        </main>
      ) : (
        <Admin s={s} />
      )}
    </StaffGate>
  );
}

function Admin({ s }: { s: ReturnType<typeof useStaff> }) {
  const outletId = s.outletId!;
  const outlet = s.outlets.find((o) => o.id === outletId);
  const isOwner = s.staff?.role === "owner";
  const [tab, setTab] = useState<AdminTab>("dashboard");

  return (
    <StaffShell
      title={TITLE[tab]}
      nav={NAV}
      active={tab}
      onNav={setTab}
      outlets={s.outlets}
      outletId={outletId}
      onOutlet={s.setOutletId}
      staffName={s.staff?.name}
      onSignOut={s.signOut}
    >
      <div key={tab} className="animate-fade-in">
        {tab === "dashboard" && <DashboardAdmin outletId={outletId} outlets={s.outlets} isOwner={isOwner} onOpenExpenses={() => setTab("pengeluaran")} />}
        {tab === "pengeluaran" && <PengeluaranAdmin outletId={outletId} />}
        {tab === "laporan" && <LaporanAdmin outletId={outletId} />}
        {tab === "stok" && <StokAdmin outletId={outletId} />}
        {tab === "gaji" && <GajiAdmin outletId={outletId} outletName={outlet?.name ?? ""} />}
        {tab === "jadwal" && <JadwalAdmin outletId={outletId} />}
        {tab === "menu" && <MenuAdmin outletId={outletId} />}
        {tab === "meja" && <MejaAdmin outletId={outletId} outletSlug={outlet?.slug ?? ""} initialAreas={outlet?.seating_areas ?? []} />}
        {tab === "member" && <MemberAdmin isOwner={isOwner} />}
        {tab === "karyawan" && <KaryawanAdmin outletId={outletId} outletName={outlet?.name ?? ""} />}
        {tab === "absen" && <AbsenAdmin outletId={outletId} />}
      </div>
    </StaffShell>
  );
}
