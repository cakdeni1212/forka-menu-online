"use client";

import { useEffect, useState } from "react";
import { X, Wallet, FileText, Check, Clock3, AlarmClock, CalendarDays, Loader2, Banknote } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import type { Employee } from "@/lib/types";
import { buildDays, fmtDur, loadPayrollData, overtimePay, summarize, wibTime, type DayRecord, type Payslip } from "@/lib/payroll";
import { Badge, Button, Empty } from "@/components/ui/kit";
import { SlipModal, type Row } from "./GajiAdmin";

const todayWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const monthLabel = (ym: string) => new Date(ym + "-01T00:00:00Z").toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}

type Live = { base: number; work_days: number; late_count: number; late_minutes: number; late_fine: number; ot_minutes: number; ot_pay: number; days: DayRecord[] };

/** Panel detail karyawan: ringkasan bulan berjalan + riwayat gaji. */
export default function KaryawanDetail({ emp, outletId, outletName, onClose }: { emp: Employee; outletId: string; outletName: string; onClose: () => void }) {
  const [slips, setSlips] = useState<Payslip[] | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [slip, setSlip] = useState<{ row: Row; month: string; days: DayRecord[] } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const thisMonth = todayWIB().slice(0, 7);

  useEffect(() => {
    supabase().from("payslips").select("*").eq("employee_id", emp.id).order("period", { ascending: false })
      .then(({ data }) => setSlips((data as Payslip[]) ?? []));
    const { from, to } = monthRange(thisMonth);
    loadPayrollData(outletId, from, to).then((d) => {
      const e = d.employees.find((x) => x.id === emp.id);
      const days = buildDays({ ...d, employees: e ? [e] : [], from, to, today: todayWIB() });
      const s = summarize(days, emp.id);
      setLive({
        base: e?.base_salary ?? 0, work_days: s.work_days, late_count: s.late_count, late_minutes: s.late_minutes,
        late_fine: s.late_fine, ot_minutes: s.ot_minutes, ot_pay: overtimePay(s.ot_minutes, d.settings.overtime_rate), days,
      });
    });
  }, [emp.id, outletId, thisMonth]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !slip && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, slip]);

  /** Buka slip: rincian telat per hari diambil ulang untuk bulan slip itu. */
  async function openSlip(p: Payslip) {
    setOpening(p.id);
    const ym = p.period.slice(0, 7);
    const { from, to } = monthRange(ym);
    const d = await loadPayrollData(outletId, from, to);
    const e = d.employees.find((x) => x.id === emp.id);
    const days = buildDays({ ...d, employees: e ? [e] : [], from, to, today: todayWIB() });
    setOpening(null);
    setSlip({ row: { ...p, absent_days: 0 }, month: ym, days });
  }

  const paid = (slips ?? []).filter((s) => s.status === "paid");
  const yearPaid = paid.filter((s) => s.period.startsWith(thisMonth.slice(0, 4))).reduce((t, s) => t + s.total, 0);
  const recentLate = (live?.days ?? []).filter((d) => d.late_fine > 0).slice(-5).reverse();

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-lg animate-slide-in flex-col bg-canvas shadow-2xl">
        {/* Kepala */}
        <header className="bg-primary px-6 pb-6 pt-5 text-white">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-white/20 text-2xl font-extrabold">{emp.name.slice(0, 1).toUpperCase()}</span>
              <div>
                <p className="text-2xl font-extrabold tracking-tight">{emp.name}</p>
                <p className="text-sm text-white/75">{emp.jabatan ?? "Karyawan"} · {emp.is_active ? "Aktif" : "Nonaktif"}</p>
              </div>
            </div>
            <button onClick={onClose} aria-label="Tutup" className="grid h-9 w-9 place-items-center rounded-full bg-white/15 hover:bg-white/25"><X size={18} /></button>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center">
            <HeadStat label="Gaji pokok" value={live ? rupiah(live.base) : "…"} />
            <HeadStat label={`Diterima ${thisMonth.slice(0, 4)}`} value={slips ? rupiah(yearPaid) : "…"} />
            <HeadStat label="Slip dibayar" value={slips ? `${paid.length}×` : "…"} />
          </div>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Bulan berjalan */}
          <section className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold tracking-tight"><span className="capitalize">{monthLabel(thisMonth)}</span> <span className="text-sm font-normal text-ink-3">· berjalan</span></h3>
              {!live && <Loader2 size={16} className="animate-spin text-ink-3" />}
            </div>
            {live && (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Tile icon={CalendarDays} label="Hadir" value={`${live.work_days} hari`} />
                  <Tile icon={Clock3} label="Lembur" value={fmtDur(live.ot_minutes)} sub={rupiah(live.ot_pay)} />
                  <Tile icon={AlarmClock} label="Telat" value={`${live.late_count}×`} sub={live.late_fine ? rupiah(live.late_fine) : undefined} warn={live.late_count > 0} />
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-primary-soft/60 px-4 py-3">
                  <span className="text-sm text-ink-2">Perkiraan gaji bulan ini</span>
                  <span className="tabular font-extrabold">{rupiah(live.base + live.ot_pay)}</span>
                </div>
                {recentLate.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-ink-2">
                    {recentLate.map((d) => (
                      <li key={d.date} className="tabular flex justify-between rounded-lg bg-warn-soft/50 px-3 py-1.5">
                        <span>{new Date(d.date + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · {d.shift?.name} {d.in_at && `masuk ${wibTime(d.in_at)}`}</span>
                        <span className="font-bold text-warn">{d.late_min} mnt · {rupiah(d.late_fine)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>

          {/* Riwayat gaji */}
          <section>
            <h3 className="mb-2 flex items-center gap-2 px-1 font-extrabold tracking-tight"><Wallet size={17} className="text-primary" />Riwayat gaji</h3>
            {!slips ? (
              <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-line" />
            ) : slips.length === 0 ? (
              <div className="rounded-[var(--radius-card)] bg-surface ring-1 ring-line">
                <Empty icon={<Banknote size={22} />} title="Belum ada riwayat gaji" body="Riwayat muncul setelah gaji dibayar di menu Gaji." />
              </div>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-line">
                {slips.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3.5">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${p.status === "paid" ? "bg-ok-soft text-ok" : "bg-canvas text-ink-3"}`}>
                      {p.status === "paid" ? <Check size={18} /> : <FileText size={18} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold capitalize">{monthLabel(p.period.slice(0, 7))}</p>
                      <p className="text-xs text-ink-3">
                        {p.status === "paid" && p.paid_at ? `Dibayar ${new Date(p.paid_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}` : "Draft"}
                        {" · "}hadir {p.work_days} · lembur {fmtDur(p.overtime_minutes)}{p.late_count ? ` · telat ${p.late_count}×` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tabular font-extrabold">{rupiah(p.total)}</p>
                      {p.status !== "paid" && <Badge>Draft</Badge>}
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => openSlip(p)} disabled={opening === p.id}>
                      {opening === p.id ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}Slip
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>

      {slip && <SlipModal row={slip.row} month={slip.month} outletName={outletName} days={slip.days} onClose={() => setSlip(null)} />}
    </div>
  );
}

function HeadStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/12 px-2 py-2.5">
      <p className="tabular truncate text-sm font-extrabold">{value}</p>
      <p className="truncate text-[11px] text-white/70">{label}</p>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, warn }: { icon: typeof Clock3; label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-canvas p-3 ring-1 ring-line">
      <p className="flex items-center gap-1 text-[11px] font-semibold text-ink-3"><Icon size={12} className={warn ? "text-warn" : "text-primary"} />{label}</p>
      <p className={`tabular mt-1 font-extrabold ${warn ? "text-warn" : ""}`}>{value}</p>
      {sub && <p className="tabular text-[11px] text-ink-3">{sub}</p>}
    </div>
  );
}
