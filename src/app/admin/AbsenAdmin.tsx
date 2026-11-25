"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, LogIn, LogOut, Camera, AlertTriangle, Clock3, CalendarDays, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { tanggalJam } from "@/lib/format";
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

      <Card padded={false} title="Log absen" subtitle="200 terakhir di periode ini">
        {log.length === 0 ? (
          <Empty icon={<LogIn size={22} />} title="Belum ada absen di periode ini" />
        ) : (
          <ul className="divide-y divide-line">
            {log.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${a.type === "in" ? "bg-ok-soft text-ok" : "bg-primary-soft text-primary-strong"}`}>
                  {a.type === "in" ? <LogIn size={16} /> : <LogOut size={16} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{a.employees?.name}</p>
                  <p className="text-xs text-ink-3">{a.type === "in" ? "Masuk" : "Pulang"} · {tanggalJam(a.created_at)}</p>
                </div>
                {a.photo_path && (
                  <Button variant="secondary" size="sm" onClick={() => showPhoto(a.photo_path!)}><Camera size={14} />Foto</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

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
