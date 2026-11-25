/**
 * Hitung keterlambatan, lembur, dan gaji dari data absen + jadwal shift.
 * Semua tanggal/jam memakai WIB (UTC+7).
 */
import { supabase } from "@/lib/supabase";

export type Shift = { id: string; outlet_id: string; name: string; start_time: string; end_time: string; is_active: boolean; sort_order: number };
export type ScheduleRow = { employee_id: string; work_date: string; shift_id: string | null };
export type PayEmployee = { id: string; name: string; jabatan: string | null; is_active: boolean; base_salary: number; default_shift_id: string | null };
export type PayrollSettings = { outlet_id: string; overtime_rate: number; late_step_minutes: number; late_fine_per_step: number };
export type AttendanceRow = { employee_id: string; type: "in" | "out"; created_at: string };

export type Payslip = {
  id: string; outlet_id: string; employee_id: string; period: string; employee_name: string; jabatan: string | null;
  base_salary: number; work_days: number; scheduled_days: number; overtime_minutes: number; overtime_pay: number;
  late_count: number; late_minutes: number; late_fine: number; deduct_late: boolean;
  extra_amount: number; extra_note: string | null; total: number; status: "draft" | "paid"; paid_at: string | null; expense_id: string | null;
};

/** Satu hari kerja seorang karyawan. */
export type DayRecord = {
  employee_id: string;
  date: string;                 // YYYY-MM-DD (WIB)
  shift: Shift | null;          // null = libur / tidak dijadwalkan
  inferred: boolean;            // true = shift ditebak dari jam absen masuk (tanpa jadwal)
  in_at: string | null;
  out_at: string | null;
  late_min: number;
  late_fine: number;
  ot_min: number;
  status: "hadir" | "telat" | "tidak_masuk" | "luar_jadwal" | "belum_pulang";
};

export const DEFAULT_SETTINGS = { overtime_rate: 10000, late_step_minutes: 5, late_fine_per_step: 5000 };

const WIB = 7 * 3600_000;
export const wibDate = (iso: string) => new Date(new Date(iso).getTime() + WIB).toISOString().slice(0, 10);
export const wibTime = (iso: string) => new Date(new Date(iso).getTime() + WIB).toISOString().slice(11, 16);
/** "2026-11-25" + "08:00:00" (WIB) → epoch ms */
const at = (date: string, time: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, h, mi) - WIB;
};
export const hhmm = (t: string) => t.slice(0, 5);

export function lateFine(lateMin: number, s: Pick<PayrollSettings, "late_step_minutes" | "late_fine_per_step">) {
  return Math.floor(lateMin / s.late_step_minutes) * s.late_fine_per_step;
}
/** Lembur dibayar per jam penuh. */
export const overtimePay = (otMin: number, rate: number) => Math.floor(otMin / 60) * rate;

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(from + "T00:00:00Z"); t <= Date.parse(to + "T00:00:00Z"); t += 86400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** Shift yang berlaku untuk karyawan di tanggal tertentu (pengecualian jadwal > shift default). */
export function shiftFor(emp: PayEmployee, date: string, shifts: Shift[], schedule: ScheduleRow[]): Shift | null {
  const ov = schedule.find((s) => s.employee_id === emp.id && s.work_date === date);
  const id = ov ? ov.shift_id : emp.default_shift_id;
  return id ? shifts.find((s) => s.id === id) ?? null : null;
}

/** Ada jadwal eksplisit (default / pengecualian) untuk tanggal ini? */
const hasPlan = (emp: PayEmployee, date: string, schedule: ScheduleRow[]) =>
  !!emp.default_shift_id || schedule.some((s) => s.employee_id === emp.id && s.work_date === date);

/** Boleh datang lebih awal maksimal sekian menit sebelum shift dimulai. */
export const EARLY_WINDOW_MIN = 60;

/**
 * Jadwal acak: tebak shift dari jam absen masuk.
 * Pilih shift yang paling akhir dimulai sebelum (jam masuk + 60 menit);
 * kalau datang lebih awal dari semua shift, pakai shift paling pagi.
 */
export function inferShift(inAt: string, date: string, shifts: Shift[]): Shift | null {
  const list = shifts.filter((s) => s.is_active);
  if (!list.length) return null;
  const t = Date.parse(inAt) + EARLY_WINDOW_MIN * 60000;
  const started = list.filter((s) => at(date, s.start_time) <= t).sort((a, b) => b.start_time.localeCompare(a.start_time));
  return started[0] ?? [...list].sort((a, b) => a.start_time.localeCompare(b.start_time))[0];
}

/**
 * Susun catatan harian: pasangkan absen masuk dengan pulang berikutnya (maks 16 jam),
 * bandingkan dengan jadwal shift untuk telat & lembur, dan tandai yang tidak masuk.
 * `today` dipakai supaya hari yang belum terjadi tidak dihitung "tidak masuk".
 */
export function buildDays(opts: {
  employees: PayEmployee[]; shifts: Shift[]; schedule: ScheduleRow[]; attendance: AttendanceRow[];
  from: string; to: string; settings: Pick<PayrollSettings, "late_step_minutes" | "late_fine_per_step">; today: string;
}): DayRecord[] {
  const { employees, shifts, schedule, attendance, from, to, settings, today } = opts;
  const out: DayRecord[] = [];
  for (const emp of employees) {
    const rows = attendance.filter((a) => a.employee_id === emp.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
    // pasangan masuk-pulang
    const pairs: { in_at: string; out_at: string | null }[] = [];
    rows.forEach((r, i) => {
      if (r.type !== "in") return;
      const next = rows[i + 1];
      const ok = next && next.type === "out" && Date.parse(next.created_at) - Date.parse(r.created_at) <= 16 * 3600_000;
      pairs.push({ in_at: r.created_at, out_at: ok ? next.created_at : null });
    });
    for (const date of datesBetween(from, to)) {
      const planned = hasPlan(emp, date, schedule);
      const pair = pairs.find((p) => wibDate(p.in_at) === date);
      if (!pair) {
        // "tidak masuk" hanya bisa diketahui kalau ada jadwal
        const shift = planned ? shiftFor(emp, date, shifts, schedule) : null;
        if (shift && emp.is_active && date < today) {
          out.push({ employee_id: emp.id, date, shift, inferred: false, in_at: null, out_at: null, late_min: 0, late_fine: 0, ot_min: 0, status: "tidak_masuk" });
        }
        continue;
      }
      const inferred = !planned;
      const shift = planned ? shiftFor(emp, date, shifts, schedule) : inferShift(pair.in_at, date, shifts);
      let late = 0, ot = 0;
      if (shift) {
        late = Math.max(0, Math.floor((Date.parse(pair.in_at) - at(date, shift.start_time)) / 60000));
        if (pair.out_at) {
          let end = at(date, shift.end_time);
          if (shift.end_time <= shift.start_time) end += 86400_000; // shift lewat tengah malam
          ot = Math.max(0, Math.floor((Date.parse(pair.out_at) - end) / 60000));
        }
      } else if (pair.out_at) {
        // masuk di hari libur / tanpa jadwal: seluruh jam kerja dihitung lembur
        ot = Math.floor((Date.parse(pair.out_at) - Date.parse(pair.in_at)) / 60000);
      }
      const fine = lateFine(late, settings);
      out.push({
        employee_id: emp.id, date, shift, inferred, in_at: pair.in_at, out_at: pair.out_at, late_min: late, late_fine: fine, ot_min: ot,
        status: !shift ? "luar_jadwal" : !pair.out_at ? "belum_pulang" : fine > 0 ? "telat" : "hadir",
      });
    }
  }
  return out;
}

/** Ringkasan per karyawan dari catatan harian. */
export function summarize(days: DayRecord[], empId: string) {
  const d = days.filter((x) => x.employee_id === empId);
  const late = d.filter((x) => x.late_fine > 0);
  return {
    work_days: d.filter((x) => x.in_at).length,
    scheduled_days: d.filter((x) => x.shift && !x.inferred).length, // hanya yang memang dijadwalkan
    absent_days: d.filter((x) => x.status === "tidak_masuk").length,
    late_count: late.length,
    late_minutes: late.reduce((s, x) => s + x.late_min, 0),
    late_fine: late.reduce((s, x) => s + x.late_fine, 0),
    ot_minutes: d.reduce((s, x) => s + x.ot_min, 0),
  };
}

/** Ambil semua data yang dibutuhkan untuk satu outlet & rentang tanggal. */
export async function loadPayrollData(outletId: string, from: string, to: string) {
  const sb = supabase();
  const [emp, sh, sc, st, att] = await Promise.all([
    sb.from("employees").select("id, name, jabatan, is_active, base_salary, default_shift_id").eq("outlet_id", outletId).order("name"),
    sb.from("shifts").select("*").eq("outlet_id", outletId).order("sort_order").order("start_time"),
    sb.from("shift_schedule").select("employee_id, work_date, shift_id").eq("outlet_id", outletId).gte("work_date", from).lte("work_date", to),
    sb.from("payroll_settings").select("*").eq("outlet_id", outletId).maybeSingle(),
    sb.from("attendance").select("employee_id, type, created_at").eq("outlet_id", outletId)
      .gte("created_at", `${from}T00:00:00+07:00`).lte("created_at", `${to}T23:59:59+07:00`).order("created_at"),
  ]);
  return {
    employees: (emp.data as PayEmployee[]) ?? [],
    shifts: (sh.data as Shift[]) ?? [],
    schedule: (sc.data as ScheduleRow[]) ?? [],
    settings: (st.data as PayrollSettings | null) ?? { outlet_id: outletId, ...DEFAULT_SETTINGS },
    attendance: (att.data as AttendanceRow[]) ?? [],
  };
}

export const fmtDur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}j ${String(min % 60).padStart(2, "0")}m` : `${min}m`);
