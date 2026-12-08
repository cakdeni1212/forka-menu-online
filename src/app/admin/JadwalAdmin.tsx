"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Clock3, CalendarRange, X, Check, Settings2 } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import { datesBetween, hhmm, loadPayrollData, shiftFor, type PayEmployee, type PayrollSettings, type ScheduleRow, type Shift } from "@/lib/payroll";
import { Button, Card, Empty, Field, inputCls } from "@/components/ui/kit";
import { toast, confirmDialog } from "@/components/ui/feedback";
import LokasiAbsen from "./LokasiAbsen";

const todayWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** Senin dari minggu yang memuat tanggal d */
function mondayOf(d: string) {
  const t = new Date(d + "T00:00:00Z");
  const dow = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dow);
  return t.toISOString().slice(0, 10);
}
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400_000).toISOString().slice(0, 10);
const dayHead = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "short", day: "numeric", timeZone: "UTC" });
const SHIFT_COLORS = ["#0a9b95", "#e8822e", "#6366f1", "#ec4899", "#eab308", "#64748b"];

export default function JadwalAdmin({ outletId }: { outletId: string }) {
  const [week, setWeek] = useState(mondayOf(todayWIB()));
  const [employees, setEmployees] = useState<PayEmployee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [schedule, setSchedule] = useState<ScheduleRow[]>([]);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);
  const [editShift, setEditShift] = useState<Partial<Shift> | null>(null);
  const days = useMemo(() => datesBetween(week, addDays(week, 6)), [week]);

  const load = useCallback(async () => {
    const d = await loadPayrollData(outletId, week, addDays(week, 6));
    setEmployees(d.employees.filter((e) => e.is_active));
    setShifts(d.shifts);
    setSchedule(d.schedule);
    setSettings(d.settings);
  }, [outletId, week]);
  useEffect(() => { load(); }, [load]);

  const active = shifts.filter((s) => s.is_active);
  const color = (id: string) => SHIFT_COLORS[Math.max(0, shifts.findIndex((s) => s.id === id)) % SHIFT_COLORS.length];

  async function setDefault(emp: PayEmployee, shiftId: string) {
    const { error } = await supabase().rpc("set_employee_pay", { p_employee_id: emp.id, p_base_salary: emp.base_salary, p_default_shift_id: shiftId || null });
    if (error) return toast(errMsg(error), "error");
    toast(`Shift default ${emp.name} disimpan`);
    load();
  }

  /** value: "" = ikut default, "off" = libur, selain itu id shift */
  async function setDay(emp: PayEmployee, date: string, value: string) {
    const sb = supabase();
    const { error } = value === ""
      ? await sb.from("shift_schedule").delete().eq("employee_id", emp.id).eq("work_date", date)
      : await sb.from("shift_schedule").upsert({ employee_id: emp.id, work_date: date, outlet_id: outletId, shift_id: value === "off" ? null : value });
    if (error) return toast(errMsg(error), "error");
    load();
  }

  async function saveShift(e: React.FormEvent) {
    e.preventDefault();
    if (!editShift?.name?.trim() || !editShift.start_time || !editShift.end_time) return toast("Isi nama, jam mulai, dan jam selesai", "error");
    const row = { outlet_id: outletId, name: editShift.name.trim(), start_time: editShift.start_time, end_time: editShift.end_time, sort_order: editShift.sort_order ?? shifts.length + 1 };
    const sb = supabase();
    const { error } = editShift.id ? await sb.from("shifts").update(row).eq("id", editShift.id) : await sb.from("shifts").insert(row);
    if (error) return toast(errMsg(error), "error");
    toast("Shift disimpan");
    setEditShift(null);
    load();
  }
  async function removeShift(s: Shift) {
    const ok = await confirmDialog({ title: `Nonaktifkan shift ${s.name}?`, body: "Karyawan yang default-nya shift ini perlu diatur ulang. Riwayat lama tetap aman.", confirmText: "Nonaktifkan", danger: true });
    if (!ok) return;
    await supabase().from("shifts").update({ is_active: false }).eq("id", s.id);
    load();
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    const { error } = await supabase().from("payroll_settings").upsert({ ...settings, outlet_id: outletId, updated_at: new Date().toISOString() });
    toast(error ? errMsg(error) : "Aturan disimpan", error ? "error" : "success");
  }

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        {/* Daftar shift */}
        <Card
          title={<span className="flex items-center gap-2"><Clock3 size={17} className="text-primary" />Shift</span>}
          subtitle="Shift ditebak dari jam absen masuk (boleh datang s/d 1 jam lebih awal). Jam masuk untuk telat, jam selesai untuk lembur."
          action={<Button size="sm" onClick={() => setEditShift({ name: "", start_time: "08:00", end_time: "16:00" })}><Plus size={14} />Shift</Button>}
        >
          {active.length === 0 && !editShift ? (
            <Empty icon={<Clock3 size={22} />} title="Belum ada shift" body="Tambah shift dulu, misal Pagi 08:00–16:00 dan Sore 14:00–22:00." />
          ) : (
            <ul className="space-y-2">
              {active.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-canvas px-4 py-3 ring-1 ring-line">
                  <span className="h-8 w-1.5 rounded-full" style={{ background: color(s.id) }} />
                  <div className="flex-1">
                    <p className="font-bold">{s.name}</p>
                    <p className="tabular text-sm text-ink-2">{hhmm(s.start_time)} – {hhmm(s.end_time)}</p>
                  </div>
                  <span className="text-xs text-ink-3">{employees.filter((e) => e.default_shift_id === s.id).length} orang</span>
                  <button onClick={() => setEditShift(s)} aria-label={`Ubah ${s.name}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-line hover:text-ink"><Pencil size={14} /></button>
                  <button onClick={() => removeShift(s)} aria-label={`Hapus ${s.name}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}
          {editShift && (
            <form onSubmit={saveShift} className="mt-3 grid animate-fade-in grid-cols-[1fr_auto_auto_auto] items-end gap-2 rounded-2xl bg-primary-soft/50 p-3 ring-1 ring-primary/20">
              <Field label="Nama shift"><input autoFocus value={editShift.name ?? ""} onChange={(e) => setEditShift({ ...editShift, name: e.target.value })} placeholder="Pagi" className={inputCls} /></Field>
              <Field label="Masuk"><input type="time" value={hhmm(editShift.start_time ?? "")} onChange={(e) => setEditShift({ ...editShift, start_time: e.target.value })} className={inputCls} /></Field>
              <Field label="Selesai"><input type="time" value={hhmm(editShift.end_time ?? "")} onChange={(e) => setEditShift({ ...editShift, end_time: e.target.value })} className={inputCls} /></Field>
              <div className="flex gap-1">
                <Button type="submit"><Check size={16} /></Button>
                <Button type="button" variant="ghost" onClick={() => setEditShift(null)}><X size={16} /></Button>
              </div>
            </form>
          )}
        </Card>

        {/* Aturan */}
        {settings && (
          <Card title={<span className="flex items-center gap-2"><Settings2 size={17} className="text-primary" />Aturan telat & lembur</span>}>
            <form onSubmit={saveSettings} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Denda per kelipatan">
                  <RpInput value={settings.late_fine_per_step} onChange={(v) => setSettings({ ...settings, late_fine_per_step: v })} />
                </Field>
                <Field label="Kelipatan (menit)">
                  <input type="number" min={1} max={120} value={settings.late_step_minutes} onChange={(e) => setSettings({ ...settings, late_step_minutes: Math.max(1, Number(e.target.value) || 1) })} className={`${inputCls} tabular`} />
                </Field>
              </div>
              <Field label="Tarif lembur per jam">
                <RpInput value={settings.overtime_rate} onChange={(v) => setSettings({ ...settings, overtime_rate: v })} />
              </Field>
              <p className="rounded-xl bg-canvas p-3 text-xs leading-relaxed text-ink-2">
                Telat {settings.late_step_minutes} menit = {rupiah(settings.late_fine_per_step)}, telat {settings.late_step_minutes * 2} menit = {rupiah(settings.late_fine_per_step * 2)}, dst.
                Denda hanya dicatat, tidak memotong gaji. Lembur {rupiah(settings.overtime_rate)} per jam penuh setelah jam selesai shift.
              </p>
              <Button type="submit" className="w-full">Simpan aturan</Button>
            </form>
          </Card>
        )}
      </div>

      <LokasiAbsen outletId={outletId} />

      {/* Jadwal mingguan */}
      <Card
        padded={false}
        title={<span className="flex items-center gap-2"><CalendarRange size={17} className="text-primary" />Jadwal mingguan</span>}
        subtitle="Opsional. Kalau dibiarkan “Otomatis”, shift ditentukan dari jam absen masuk. Isi hanya kalau mau ada jadwal tetap."
        action={
          <div className="flex items-center rounded-xl ring-1 ring-line">
            <button onClick={() => setWeek(addDays(week, -7))} aria-label="Minggu sebelumnya" className="grid h-9 w-9 place-items-center rounded-l-xl hover:bg-canvas"><ChevronLeft size={16} /></button>
            <span className="px-2 text-xs font-bold">{dayHead(week)} – {dayHead(addDays(week, 6))}</span>
            <button onClick={() => setWeek(addDays(week, 7))} aria-label="Minggu berikutnya" className="grid h-9 w-9 place-items-center rounded-r-xl hover:bg-canvas"><ChevronRight size={16} /></button>
          </div>
        }
      >
        {employees.length === 0 ? (
          <Empty title="Belum ada karyawan aktif" body="Tambah karyawan di menu Karyawan." />
        ) : active.length === 0 ? (
          <Empty title="Tambah shift dulu" body="Jadwal butuh minimal satu shift." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-line text-left text-xs font-semibold text-ink-3">
                <tr>
                  <th className="px-4 py-3">Karyawan</th>
                  <th className="px-2 py-3">Default</th>
                  {days.map((d) => <th key={d} className={`px-1 py-3 text-center capitalize ${d === todayWIB() ? "text-primary-strong" : ""}`}>{dayHead(d)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {employees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold">{emp.name}</p>
                      <p className="text-xs text-ink-3">{emp.jabatan ?? "—"}</p>
                    </td>
                    <td className="px-2">
                      <select value={emp.default_shift_id ?? ""} onChange={(e) => setDefault(emp, e.target.value)} className="w-28 rounded-lg bg-canvas px-2 py-1.5 text-xs font-bold ring-1 ring-line">
                        <option value="">Otomatis</option>
                        {active.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </td>
                    {days.map((d) => {
                      const ov = schedule.find((s) => s.employee_id === emp.id && s.work_date === d);
                      const sh = shiftFor(emp, d, shifts, schedule);
                      const value = !ov ? "" : ov.shift_id ?? "off";
                      return (
                        <td key={d} className="px-1 py-2 text-center">
                          <label className="relative block cursor-pointer">
                            <span
                              className={`block rounded-lg px-1 py-1.5 text-xs font-bold ${ov ? "ring-2 ring-ink/70" : ""}`}
                              style={sh ? { background: color(sh.id) + "1f", color: color(sh.id) } : { background: "var(--color-canvas)", color: "var(--color-ink-3)" }}
                            >
                              {sh ? sh.name : ov ? "Libur" : "Auto"}
                            </span>
                            <select value={value} onChange={(e) => setDay(emp, d, e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Jadwal ${emp.name} ${d}`}>
                              <option value="">Ikut default</option>
                              {active.map((s) => <option key={s.id} value={s.id}>{s.name} ({hhmm(s.start_time)}–{hhmm(s.end_time)})</option>)}
                              <option value="off">Libur</option>
                            </select>
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-line px-5 py-3 text-xs text-ink-3">“Auto” = shift dibaca dari jam absen. Klik kotak tanggal untuk menetapkan shift / libur tertentu (kotak bergaris tebal). Dengan jadwal tetap, yang tidak absen tercatat “tidak masuk”.</p>
          </div>
        )}
      </Card>
    </div>
  );
}

function RpInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">Rp</span>
      <input inputMode="numeric" value={value ? value.toLocaleString("id-ID") : "0"} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)} className={`${inputCls} tabular pl-10`} />
    </div>
  );
}
