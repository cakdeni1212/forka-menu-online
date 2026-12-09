"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, LogIn, LogOut, Camera, AlertTriangle, Clock3, CalendarDays, X, AlarmClock, UserX } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import { buildDays, hhmm as jamShift, loadPayrollData, wibTime, type DayRecord, type PayEmployee } from "@/lib/payroll";
import type { Attendance } from "@/lib/types";
import { Badge, Button, Card, Empty, th, td } from "@/components/ui/kit";

type Recap = { employee_id: string; name: string; jabatan: string | null; days: number; shifts: number; total_minutes: number; open_shift: boolean };

const todayWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const firstOfMonthWIB = () => todayWIB().slice(0, 8) + "01";
const hhmm = (min: number) => `${Math.floor(min / 60)}j ${String(min % 60).padStart(2, "0")}m`;
const dateCls = "rounded-xl bg-surface px-3 py-2 text-sm font-semibold outline-none ring-1 ring-line focus:ring-2 focus:ring-primary";

export default function AbsenAdmin({ outletId }: { outletId: string }) {
  const [from, setFrom] = useState(firstOfMonthWIB());
  const [to, setTo] = useState(todayWIB());
  const [recap, setRecap] = useState<Recap[]>([]);
  const [log, setLog] = useState<Attendance[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [days, setDays] = useState<DayRecord[]>([]);
  const [emps, setEmps] = useState<PayEmployee[]>([]);
  const [hasShift, setHasShift] = useState(true);
  const [view, setView] = useState<"telat" | "rekap" | "log">("telat");

  const load = useCallback(async () => {
    const sb = supabase();
    const [r, l] = await Promise.all([
      sb.rpc("attendance_recap", { p_outlet_id: outletId, p_from: from, p_to: to }),
      sb.from("attendance").select("*, employees(name)").eq("outlet_id", outletId)
        .gte("created_at", `${from}T00:00:00+07:00`).lte("created_at", `${to}T23:59:59+07:00`)
        .order("created_at", { ascending: false }).limit(200),
    ]);
    setRecap((r.data as Recap[]) ?? []);
    setLog((l.data as Attendance[]) ?? []);
    const d = await loadPayrollData(outletId, from, to);
    setEmps(d.employees);
    setHasShift(d.shifts.some((x) => x.is_active));
    setDays(buildDays({ ...d, from, to, today: todayWIB() }));
  }, [outletId, from, to]);
  useEffect(() => { load(); }, [load]);

  async function showPhoto(path: string) {
    const { data } = await supabase().storage.from("absen").createSignedUrl(path, 300);
    if (data) setPhoto(data.signedUrl);
  }

  function exportCsv() {
    const rows = [["Nama", "Jabatan", "Hari masuk", "Shift lengkap", "Total jam", "Total menit"],
      ...recap.map((r) => [r.name, r.jabatan ?? "", r.days, r.shifts, hhmm(r.total_minutes), r.total_minutes])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `rekap-absen-${from}-sd-${to}.csv`;
    a.click();
  }

  const totalMin = recap.reduce((s, r) => s + r.total_minutes, 0);
  const open = recap.filter((r) => r.open_shift).length;

  const lateCount = days.filter((d) => d.late_fine > 0).length;

  // Pasangkan absen masuk dengan pulang berikutnya (maks 16 jam), terbaru di atas
  const shiftsLog = (() => {
    const asc = [...log].sort((x, y) => x.created_at.localeCompare(y.created_at));
    const used = new Set<string>();
    const rows: { in: Attendance | null; out: Attendance | null }[] = [];
    asc.forEach((a, i) => {
      if (used.has(a.id)) return;
      if (a.type === "in") {
        const next = asc.slice(i + 1).find((x) => x.employee_id === a.employee_id);
        const ok = next && next.type === "out" && Date.parse(next.created_at) - Date.parse(a.created_at) <= 16 * 3600_000;
        if (ok) used.add(next!.id);
        rows.push({ in: a, out: ok ? next! : null });
      } else rows.push({ in: null, out: a });
    });
    return rows.sort((x, y) => (y.in ?? y.out)!.created_at.localeCompare((x.in ?? x.out)!.created_at));
  })();

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarDays size={18} className="text-primary" />
        <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={dateCls} />
        <span className="text-sm text-ink-3">s/d</span>
        <input type="date" value={to} min={from} max={todayWIB()} onChange={(e) => setTo(e.target.value)} className={dateCls} />
        <Button variant="secondary" onClick={exportCsv} className="ml-auto"><Download size={16} />Download CSV</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-[var(--radius-card)] bg-primary p-5 text-white">
          <p className="flex items-center gap-1.5 text-sm text-white/75"><Clock3 size={15} />Total jam kerja</p>
          <p className="tabular mt-1 text-3xl font-extrabold tracking-tight">{hhmm(totalMin)}</p>
        </div>
        <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
          <p className="text-sm text-ink-3">Karyawan absen</p>
          <p className="tabular mt-1 text-3xl font-extrabold tracking-tight">{recap.filter((r) => r.days > 0).length}</p>
        </div>
        <div className="col-span-2 rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line lg:col-span-1">
          <p className="text-sm text-ink-3">Lupa absen pulang</p>
          <p className={`tabular mt-1 text-3xl font-extrabold tracking-tight ${open ? "text-warn" : ""}`}>{open}</p>
        </div>
      </div>

      {/* Tab: keterlambatan / rekap jam kerja / log */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex gap-0.5 rounded-xl bg-line/60 p-1">
          {([["telat", "Keterlambatan", lateCount], ["rekap", "Rekap jam kerja", recap.filter((r) => r.days > 0).length], ["log", "Log absen", shiftsLog.length]] as const).map(([k, l, n]) => (
            <button key={k} onClick={() => setView(k)} className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold transition ${view === k ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>
              {l}
              <span className={`tabular rounded-full px-1.5 text-[11px] ${view === k ? (k === "telat" && n ? "bg-warn-soft text-warn" : "bg-primary-soft text-primary-strong") : "bg-line text-ink-3"}`}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      {view === "telat" && (
        <TelatReport days={days} emps={emps} hasShift={hasShift} from={from} to={to} />
      )}
      {view === "rekap" && (
        <Card padded={false} title="Rekap jam kerja">
          {recap.length === 0 ? (
            <Empty icon={<Clock3 size={22} />} title="Belum ada data" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line"><tr><th className={th}>Nama</th><th className={`${th} text-right`}>Hari masuk</th><th className={`${th} hidden text-right sm:table-cell`}>Shift lengkap</th><th className={`${th} text-right`}>Total jam</th><th className={th} /></tr></thead>
                <tbody className="divide-y divide-line">
                  {recap.map((r) => (
                    <tr key={r.employee_id} className="hover:bg-canvas">
                      <td className={td}>
                        <p className="font-semibold">{r.name}</p>
                        <p className="text-xs text-ink-3">{r.jabatan ?? "—"}</p>
                      </td>
                      <td className={`${td} tabular text-right`}>{r.days}</td>
                      <td className={`${td} tabular hidden text-right sm:table-cell`}>{r.shifts}</td>
                      <td className={`${td} tabular text-right font-extrabold`}>{hhmm(r.total_minutes)}</td>
                      <td className={`${td} text-right`}>{r.open_shift && <Badge tone="warn"><AlertTriangle size={12} />Belum pulang</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      {view === "log" && (
        <Card padded={false} title="Log absen" subtitle="Satu baris per shift: masuk & pulang dipasangkan otomatis">
          {shiftsLog.length === 0 ? (
            <Empty icon={<LogIn size={22} />} title="Belum ada absen di periode ini" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b border-line">
                  <tr><th className={th}>Karyawan</th><th className={th}>Tanggal</th><th className={th}>Masuk</th><th className={th}>Pulang</th><th className={`${th} text-right`}>Durasi</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {shiftsLog.map((r) => {
                    const rec = r.in ? days.find((d) => d.in_at === r.in!.created_at) : undefined;
                    const dur = r.in && r.out ? Math.round((Date.parse(r.out.created_at) - Date.parse(r.in.created_at)) / 60000) : null;
                    return (
                      <tr key={(r.in ?? r.out)!.id} className="hover:bg-canvas">
                        <td className={td}>
                          <p className="font-semibold">{(r.in ?? r.out)!.employees?.name}</p>
                          {rec?.shift && <p className="text-xs text-ink-3">Shift {rec.shift.name}</p>}
                        </td>
                        <td className={`${td} tabular whitespace-nowrap text-ink-2`}>
                          {new Date((r.in ?? r.out)!.created_at).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Jakarta" })}
                        </td>
                        <td className={td}>
                          {r.in ? (
                            <Stamp kind="in" at={r.in.created_at} dist={r.in.distance_m} photo={r.in.photo_path} onPhoto={showPhoto} late={rec && rec.late_fine > 0 ? rec.late_min : 0} />
                          ) : <span className="text-xs text-ink-3">—</span>}
                        </td>
                        <td className={td}>
                          {r.out ? (
                            <Stamp kind="out" at={r.out.created_at} dist={r.out.distance_m} photo={r.out.photo_path} onPhoto={showPhoto} />
                          ) : <Badge tone="warn">Belum pulang</Badge>}
                        </td>
                        <td className={`${td} tabular text-right font-bold`}>{dur != null ? hhmm(dur) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {photo && (
        <div className="fixed inset-0 z-50 grid animate-fade-in place-items-center bg-ink/70 p-4 backdrop-blur-sm" onClick={() => setPhoto(null)}>
          <button aria-label="Tutup" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white"><X size={20} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Selfie absen" className="max-h-[80vh] animate-rise rounded-2xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}

/** Laporan keterlambatan: ringkasan per karyawan + rincian kejadian. Denda hanya informasi. */
function TelatReport({ days, emps, hasShift, from, to }: { days: DayRecord[]; emps: PayEmployee[]; hasShift: boolean; from: string; to: string }) {
  const [only, setOnly] = useState<string | null>(null);
  const late = days.filter((d) => d.late_fine > 0 && (!only || d.employee_id === only)).sort((a, b) => b.date.localeCompare(a.date));
  const absent = days.filter((d) => d.status === "tidak_masuk" && (!only || d.employee_id === only));
  const name = (id: string) => emps.find((e) => e.id === id)?.name ?? "—";
  const per = emps
    .map((e) => {
      const l = days.filter((d) => d.employee_id === e.id && d.late_fine > 0);
      return { id: e.id, name: e.name, count: l.length, minutes: l.reduce((s, d) => s + d.late_min, 0), fine: l.reduce((s, d) => s + d.late_fine, 0), absent: days.filter((d) => d.employee_id === e.id && d.status === "tidak_masuk").length };
    })
    .filter((x) => x.count || x.absent)
    .sort((a, b) => b.fine - a.fine);

  function exportCsv() {
    const rows = [["Tanggal", "Karyawan", "Shift", "Jadwal masuk", "Absen masuk", "Telat (menit)", "Denda"],
      ...late.map((d) => [d.date, name(d.employee_id), d.shift?.name ?? "", d.shift ? jamShift(d.shift.start_time) : "", d.in_at ? wibTime(d.in_at) : "", d.late_min, d.late_fine])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `keterlambatan-${from}-sd-${to}.csv`;
    a.click();
  }

  return (
    <Card
      padded={false}
      title={<span className="flex items-center gap-2"><AlarmClock size={17} className="text-warn" />Keterlambatan</span>}
      subtitle="Dihitung dari jam absen masuk vs jam mulai shift. Denda hanya catatan, tidak memotong gaji otomatis."
      action={late.length > 0 ? <Button variant="secondary" size="sm" onClick={exportCsv}><Download size={14} />CSV</Button> : undefined}
    >
      {!hasShift ? (
        <Empty icon={<AlarmClock size={22} />} title="Shift belum diatur" body="Atur shift & jadwal di menu Jadwal supaya keterlambatan bisa dihitung." />
      ) : per.length === 0 ? (
        <Empty icon={<AlarmClock size={22} />} title="Gak ada yang telat 🎉" body="Belum ada keterlambatan atau ketidakhadiran di periode ini." />
      ) : (
        <div className="grid lg:grid-cols-[320px_1fr]">
          <ul className="divide-y divide-line border-line lg:border-r">
            {per.map((p) => (
              <li key={p.id}>
                <button onClick={() => setOnly(only === p.id ? null : p.id)} className={`flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-canvas ${only === p.id ? "bg-warn-soft/50" : ""}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-warn-soft text-sm font-bold text-warn">{p.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="text-xs text-ink-3">{p.count}× telat · {p.minutes} mnt{p.absent ? ` · ${p.absent}× tidak masuk` : ""}</span>
                  </span>
                  <span className="tabular text-sm font-extrabold text-warn">{rupiah(p.fine)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line"><tr><th className={th}>Tanggal</th><th className={th}>Karyawan</th><th className={th}>Shift</th><th className={`${th} text-center`}>Jadwal</th><th className={`${th} text-center`}>Masuk</th><th className={`${th} text-right`}>Telat</th><th className={`${th} text-right`}>Denda</th></tr></thead>
              <tbody className="divide-y divide-line">
                {late.map((d) => (
                  <tr key={d.employee_id + d.date} className="hover:bg-canvas">
                    <td className={`${td} tabular whitespace-nowrap`}>{new Date(d.date + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</td>
                    <td className={`${td} font-semibold`}>{name(d.employee_id)}</td>
                    <td className={td}>{d.shift?.name}</td>
                    <td className={`${td} tabular text-center text-ink-2`}>{d.shift ? jamShift(d.shift.start_time) : "—"}</td>
                    <td className={`${td} tabular text-center font-bold text-warn`}>{d.in_at ? wibTime(d.in_at) : "—"}</td>
                    <td className={`${td} tabular text-right`}>{d.late_min} mnt</td>
                    <td className={`${td} tabular text-right font-bold`}>{rupiah(d.late_fine)}</td>
                  </tr>
                ))}
                {absent.map((d) => (
                  <tr key={"a" + d.employee_id + d.date} className="bg-danger-soft/30">
                    <td className={`${td} tabular whitespace-nowrap`}>{new Date(d.date + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</td>
                    <td className={`${td} font-semibold`}>{name(d.employee_id)}</td>
                    <td className={td}>{d.shift?.name}</td>
                    <td className={`${td} tabular text-center text-ink-2`}>{d.shift ? jamShift(d.shift.start_time) : "—"}</td>
                    <td colSpan={3} className={`${td} text-right`}><Badge tone="danger"><UserX size={12} />Tidak masuk</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}

function Stamp({ kind, at, dist, photo, onPhoto, late = 0 }: { kind: "in" | "out"; at: string; dist?: number | null; photo: string | null; onPhoto: (p: string) => void; late?: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${kind === "in" ? "bg-ok-soft text-ok" : "bg-primary-soft text-primary-strong"}`}>
        {kind === "in" ? <LogIn size={14} /> : <LogOut size={14} />}
      </span>
      <div>
        <p className="tabular font-bold">{wibTime(at)}</p>
        {late > 0 && <p className="text-[11px] font-bold text-warn">telat {late} mnt</p>}
        {dist != null && <p className="text-[11px] text-ink-3">± {dist} m dari outlet</p>}
      </div>
      {photo && (
        <button onClick={() => onPhoto(photo)} title="Lihat selfie" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 ring-1 ring-line hover:bg-canvas hover:text-ink"><Camera size={14} /></button>
      )}
    </div>
  );
}
