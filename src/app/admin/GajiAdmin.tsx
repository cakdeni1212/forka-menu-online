"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Banknote, FileText, Check, Undo2, Printer, Share2, X, Clock3, AlarmClock, Loader2, Wallet, Info } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import {
  buildDays, fmtDur, loadPayrollData, overtimePay, summarize,
  type DayRecord, type PayEmployee, type PayrollSettings, type Payslip,
} from "@/lib/payroll";
import { Badge, Button, Card, Empty, Switch, inputCls } from "@/components/ui/kit";
import { toast, confirmDialog } from "@/components/ui/feedback";

const todayWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}
const shiftMonth = (ym: string, dir: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 7);
};
const monthLabel = (ym: string) => new Date(ym + "-01T00:00:00Z").toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

/** Satu baris gaji: dari slip yang tersimpan, atau dihitung dari absen kalau belum ada. */
export type Row = Omit<Payslip, "id" | "paid_at" | "expense_id"> & { id?: string; paid_at: string | null; expense_id: string | null; absent_days: number };

export default function GajiAdmin({ outletId, outletName }: { outletId: string; outletName: string }) {
  const [month, setMonth] = useState(todayWIB().slice(0, 7));
  const [employees, setEmployees] = useState<PayEmployee[]>([]);
  const [days, setDays] = useState<DayRecord[]>([]);
  const [slips, setSlips] = useState<Payslip[]>([]);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [slipFor, setSlipFor] = useState<Row | null>(null);
  const { from, to } = monthRange(month);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await loadPayrollData(outletId, from, to);
    const { data: ps } = await supabase().from("payslips").select("*").eq("outlet_id", outletId).eq("period", from);
    setEmployees(d.employees);
    setSettings(d.settings);
    setDays(buildDays({ ...d, from, to, today: todayWIB() }));
    setSlips((ps as Payslip[]) ?? []);
    setLoading(false);
  }, [outletId, from, to]);
  useEffect(() => { load(); }, [load]);

  const rows: Row[] = useMemo(() => {
    if (!settings) return [];
    const list = employees.filter((e) => e.is_active || slips.some((s) => s.employee_id === e.id));
    return list.map((e) => {
      const saved = slips.find((s) => s.employee_id === e.id);
      const sum = summarize(days, e.id);
      if (saved?.status === "paid") return { ...saved, absent_days: sum.absent_days };
      const otPay = overtimePay(sum.ot_minutes, settings.overtime_rate);
      const deduct = saved?.deduct_late ?? false;
      const extra = saved?.extra_amount ?? 0;
      return {
        id: saved?.id, outlet_id: outletId, employee_id: e.id, period: from, employee_name: e.name, jabatan: e.jabatan,
        base_salary: e.base_salary, work_days: sum.work_days, scheduled_days: sum.scheduled_days, absent_days: sum.absent_days,
        overtime_minutes: sum.ot_minutes, overtime_pay: otPay, late_count: sum.late_count, late_minutes: sum.late_minutes, late_fine: sum.late_fine,
        deduct_late: deduct, extra_amount: extra, extra_note: saved?.extra_note ?? null,
        total: e.base_salary + otPay + extra - (deduct ? sum.late_fine : 0),
        status: "draft", paid_at: null, expense_id: saved?.expense_id ?? null,
      };
    });
  }, [employees, slips, days, settings, outletId, from]);

  const totals = {
    all: rows.reduce((s, r) => s + r.total, 0),
    paid: rows.filter((r) => r.status === "paid").reduce((s, r) => s + r.total, 0),
    ot: rows.reduce((s, r) => s + r.overtime_pay, 0),
    fine: rows.reduce((s, r) => s + r.late_fine, 0),
  };

  const snapshot = (r: Row) => ({
    outlet_id: outletId, employee_id: r.employee_id, period: from, employee_name: r.employee_name, jabatan: r.jabatan,
    base_salary: r.base_salary, work_days: r.work_days, scheduled_days: r.scheduled_days, overtime_minutes: r.overtime_minutes,
    overtime_pay: r.overtime_pay, late_count: r.late_count, late_minutes: r.late_minutes, late_fine: r.late_fine,
    deduct_late: r.deduct_late, extra_amount: r.extra_amount, extra_note: r.extra_note, total: r.total, updated_at: new Date().toISOString(),
  });

  /** Simpan perubahan draft (potong denda / tambahan) */
  async function saveDraft(r: Row, patch: Partial<Row>) {
    const next = { ...r, ...patch };
    next.total = next.base_salary + next.overtime_pay + next.extra_amount - (next.deduct_late ? next.late_fine : 0);
    const { error } = await supabase().from("payslips").upsert({ ...snapshot(next), status: "draft" }, { onConflict: "employee_id,period" });
    if (error) return toast(errMsg(error), "error");
    load();
  }

  async function setBase(r: Row, value: number) {
    const emp = employees.find((e) => e.id === r.employee_id);
    if (!emp || value === emp.base_salary) return;
    const { error } = await supabase().rpc("set_employee_pay", { p_employee_id: emp.id, p_base_salary: value, p_default_shift_id: emp.default_shift_id });
    if (error) return toast(errMsg(error), "error");
    toast(`Gaji pokok ${emp.name} disimpan`);
    load();
  }

  async function pay(r: Row) {
    const ok = await confirmDialog({
      title: `Bayar gaji ${r.employee_name}?`,
      body: `${rupiah(r.total)} untuk ${monthLabel(month)}. Otomatis tercatat di Pengeluaran → Gaji Karyawan.`,
      confirmText: "Tandai dibayar",
    });
    if (!ok) return;
    setBusyId(r.employee_id);
    const sb = supabase();
    const { data: exp, error: e1 } = await sb.from("expenses").insert({
      outlet_id: outletId, expense_date: todayWIB() < to ? todayWIB() : to, category: "Gaji Karyawan", category_group: "operasional",
      amount: r.total, note: `Gaji ${r.employee_name} ${monthLabel(month)}`, paid_with: "transfer",
    }).select("id").single();
    if (e1) { setBusyId(null); return toast(errMsg(e1), "error"); }
    const { error } = await sb.from("payslips").upsert({ ...snapshot(r), status: "paid", paid_at: new Date().toISOString(), expense_id: exp.id }, { onConflict: "employee_id,period" });
    setBusyId(null);
    if (error) {
      await sb.from("expenses").delete().eq("id", exp.id);
      return toast(errMsg(error), "error");
    }
    toast(`Gaji ${r.employee_name} ditandai dibayar`);
    load();
  }

  async function unpay(r: Row) {
    const ok = await confirmDialog({ title: `Batalkan pembayaran ${r.employee_name}?`, body: "Catatan pengeluaran gajinya ikut dihapus dan slip kembali jadi draft.", confirmText: "Batalkan", danger: true });
    if (!ok || !r.id) return;
    const sb = supabase();
    if (r.expense_id) await sb.from("expenses").delete().eq("id", r.expense_id);
    const { error } = await sb.from("payslips").update({ status: "draft", paid_at: null, expense_id: null }).eq("id", r.id);
    if (error) return toast(errMsg(error), "error");
    toast("Pembayaran dibatalkan");
    load();
  }

  const isCurrent = month >= todayWIB().slice(0, 7);

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl bg-surface ring-1 ring-line">
          <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Bulan sebelumnya" className="grid h-10 w-10 place-items-center rounded-l-xl border-r border-line text-ink-2 hover:bg-canvas"><ChevronLeft size={18} /></button>
          <span className="min-w-40 px-4 text-center text-sm font-bold capitalize">Gaji {monthLabel(month)}</span>
          <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Bulan berikutnya" className="grid h-10 w-10 place-items-center rounded-r-xl border-l border-line text-ink-2 hover:bg-canvas disabled:opacity-30"><ChevronRight size={18} /></button>
        </div>
        {!isCurrent && <Button variant="ghost" onClick={() => setMonth(todayWIB().slice(0, 7))}>Bulan ini</Button>}
        {loading && <Loader2 size={16} className="animate-spin text-ink-3" />}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="col-span-2 rounded-[var(--radius-card)] bg-primary p-5 text-white xl:col-span-1">
          <p className="flex items-center gap-1.5 text-sm text-white/75"><Wallet size={15} />Total gaji</p>
          <p className="tabular mt-1 text-2xl font-extrabold tracking-tight">{rupiah(totals.all)}</p>
          <p className="mt-1 text-xs text-white/75">Dibayar {rupiah(totals.paid)} · sisa {rupiah(totals.all - totals.paid)}</p>
        </div>
        <Mini icon={Banknote} label="Karyawan" value={`${rows.length} orang`} sub={`${rows.filter((r) => r.status === "paid").length} sudah dibayar`} />
        <Mini icon={Clock3} label="Total lembur" value={rupiah(totals.ot)} sub={settings ? `${rupiah(settings.overtime_rate)}/jam` : undefined} />
        <Mini icon={AlarmClock} label="Denda telat (info)" value={rupiah(totals.fine)} sub="Tidak otomatis dipotong" tone="warn" />
      </div>

      <Card padded={false} title="Rincian gaji" subtitle="Total = gaji pokok + lembur ± tambahan/potongan lain. Denda telat hanya dipotong kalau dinyalakan.">
        {rows.length === 0 ? (
          <Empty icon={<Banknote size={22} />} title="Belum ada karyawan" body="Tambah karyawan dulu, lalu atur shift di menu Jadwal." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="border-b border-line text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
                <tr>
                  <th className="px-4 py-3">Karyawan</th>
                  <th className="px-2 py-3 text-right">Gaji pokok</th>
                  <th className="px-2 py-3 text-center">Hadir</th>
                  <th className="px-2 py-3 text-right">Lembur</th>
                  <th className="px-2 py-3 text-right">Telat</th>
                  <th className="px-2 py-3">Tambahan / potongan</th>
                  <th className="px-2 py-3 text-right">Diterima</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => {
                  const paid = r.status === "paid";
                  return (
                    <tr key={r.employee_id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{r.employee_name}</p>
                        <p className="text-xs text-ink-3">{r.jabatan ?? "—"}</p>
                        <div className="mt-1">{paid ? <Badge tone="ok"><Check size={11} />Dibayar</Badge> : <Badge>Draft</Badge>}</div>
                      </td>
                      <td className="px-2 py-3 text-right">
                        {paid ? <span className="tabular font-semibold">{rupiah(r.base_salary)}</span> : <BaseInput value={r.base_salary} onSave={(v) => setBase(r, v)} />}
                      </td>
                      <td className="px-2 py-3 text-center">
                        <p className="tabular font-semibold">{r.work_days}{r.scheduled_days > 0 && <span className="text-ink-3">/{r.scheduled_days}</span>}<span className="text-xs font-normal text-ink-3"> hari</span></p>
                        {r.absent_days > 0 && <p className="text-xs text-danger">{r.absent_days}× tidak masuk</p>}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <p className="tabular font-semibold">{rupiah(r.overtime_pay)}</p>
                        <p className="text-xs text-ink-3">{fmtDur(r.overtime_minutes)}</p>
                      </td>
                      <td className="px-2 py-3 text-right">
                        <p className={`tabular font-semibold ${r.late_fine ? "text-warn" : "text-ink-3"}`}>{rupiah(r.late_fine)}</p>
                        <p className="text-xs text-ink-3">{r.late_count}× · {r.late_minutes} mnt</p>
                        {r.late_fine > 0 && (
                          <label className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-2">
                            {paid ? (r.deduct_late ? "dipotong" : "tidak dipotong") : (
                              <><Switch checked={r.deduct_late} onChange={(v) => saveDraft(r, { deduct_late: v })} label="Potong denda" />potong</>
                            )}
                          </label>
                        )}
                      </td>
                      <td className="px-2 py-3">
                        {paid ? (
                          <p className="text-sm">{r.extra_amount ? <span className="tabular font-semibold">{r.extra_amount > 0 ? "+" : "−"}{rupiah(Math.abs(r.extra_amount))}</span> : "—"} <span className="text-xs text-ink-3">{r.extra_note}</span></p>
                        ) : (
                          <ExtraInput amount={r.extra_amount} note={r.extra_note ?? ""} onSave={(a, n) => saveDraft(r, { extra_amount: a, extra_note: n || null })} />
                        )}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <p className="tabular text-base font-extrabold">{rupiah(r.total)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => setSlipFor(r)}><FileText size={14} />Slip</Button>
                          {paid ? (
                            <Button variant="ghost" size="sm" onClick={() => unpay(r)} title="Batalkan pembayaran"><Undo2 size={14} /></Button>
                          ) : (
                            <Button size="sm" disabled={busyId === r.employee_id || r.total <= 0} onClick={() => pay(r)}>
                              {busyId === r.employee_id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Bayar
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="flex items-start gap-2 text-xs text-ink-3">
        <Info size={14} className="mt-0.5 shrink-0" />
        Angka draft dihitung ulang otomatis dari absen & jadwal. Setelah “Bayar”, slip dikunci dan tercatat sebagai pengeluaran Gaji Karyawan.
        Tanpa jadwal, shift ditentukan otomatis dari jam absen masuk. Lembur dibayar per jam penuh dari total sebulan.
      </p>

      {slipFor && <SlipModal row={slipFor} month={month} outletName={outletName} days={days.filter((d) => d.employee_id === slipFor.employee_id)} onClose={() => setSlipFor(null)} />}
    </div>
  );
}

function Mini({ icon: Icon, label, value, sub, tone }: { icon: typeof Wallet; label: string; value: string; sub?: string; tone?: "warn" }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
      <p className="flex items-center gap-1.5 text-sm text-ink-3"><Icon size={15} className={tone === "warn" ? "text-warn" : "text-primary"} />{label}</p>
      <p className={`tabular mt-1 text-2xl font-extrabold tracking-tight ${tone === "warn" ? "text-warn" : ""}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

function BaseInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value || ""));
  useEffect(() => setV(String(value || "")), [value]);
  return (
    <input
      inputMode="numeric"
      value={v ? Number(v).toLocaleString("id-ID") : ""}
      placeholder="Isi gaji"
      onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 9))}
      onBlur={() => onSave(Number(v) || 0)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={`${inputCls} tabular w-32 py-1.5 text-right font-semibold ${!value ? "ring-warn/40" : ""}`}
    />
  );
}

function ExtraInput({ amount, note, onSave }: { amount: number; note: string; onSave: (a: number, n: string) => void }) {
  const [sign, setSign] = useState<1 | -1>(amount < 0 ? -1 : 1);
  const [a, setA] = useState(amount ? String(Math.abs(amount)) : "");
  const [n, setN] = useState(note);
  const commit = () => {
    const val = (Number(a) || 0) * sign;
    if (val !== amount || n !== note) onSave(val, n);
  };
  return (
    <div className="flex w-56 flex-col gap-1">
      <div className="flex gap-1">
        <button type="button" onClick={() => { const s = sign === 1 ? -1 : 1; setSign(s); if (Number(a)) onSave((Number(a) || 0) * s, n); }} className={`w-8 shrink-0 rounded-lg text-sm font-extrabold ring-1 ${sign === 1 ? "bg-ok-soft text-ok ring-ok/20" : "bg-danger-soft text-danger ring-danger/20"}`}>{sign === 1 ? "+" : "−"}</button>
        <input inputMode="numeric" value={a ? Number(a).toLocaleString("id-ID") : ""} placeholder="0" onChange={(e) => setA(e.target.value.replace(/\D/g, "").slice(0, 9))} onBlur={commit} className={`${inputCls} tabular py-1.5`} />
      </div>
      <input value={n} placeholder="Keterangan (bonus, potongan, …)" onChange={(e) => setN(e.target.value.slice(0, 80))} onBlur={commit} className={`${inputCls} py-1.5 text-xs`} />
    </div>
  );
}

/** Slip gaji yang bisa dicetak / disimpan PDF / dibagikan. */
export function SlipModal({ row, month, outletName, days, onClose }: { row: Row; month: string; outletName: string; days: DayRecord[]; onClose: () => void }) {
  const late = days.filter((d) => d.late_fine > 0);
  const lines: [string, number][] = [
    ["Gaji pokok", row.base_salary],
    [`Lembur (${fmtDur(row.overtime_minutes)})`, row.overtime_pay],
    ...(row.extra_amount ? [[row.extra_note || (row.extra_amount > 0 ? "Tambahan" : "Potongan"), row.extra_amount] as [string, number]] : []),
    ...(row.deduct_late && row.late_fine ? [[`Denda telat (${row.late_count}×)`, -row.late_fine] as [string, number]] : []),
  ];
  const text = [
    `*Slip Gaji ${outletName}*`, `${row.employee_name}${row.jabatan ? ` · ${row.jabatan}` : ""}`, `Periode: ${monthLabel(month)}`, "",
    ...lines.map(([l, v]) => `${l}: ${v < 0 ? "-" : ""}${rupiah(Math.abs(v))}`),
    `*Diterima: ${rupiah(row.total)}*`, "",
    `Hadir ${row.work_days}${row.scheduled_days > 0 ? `/${row.scheduled_days}` : ""} hari · Telat ${row.late_count}× (${row.late_minutes} mnt)`,
  ].join("\n");

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch { /* dibatalkan */ }
    }
    await navigator.clipboard.writeText(text);
    toast("Teks slip disalin, tinggal tempel di WhatsApp");
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 print:static print:block print:p-0">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px] print:hidden" onClick={onClose} />
      <div className="relative w-full max-w-md animate-rise print:animate-none">
        <div className="slip-print rounded-[1.5rem] bg-surface p-7 shadow-2xl print:rounded-none print:shadow-none">
          <div className="flex items-start justify-between border-b border-dashed border-line pb-4">
            <div>
              <p className="text-lg font-extrabold tracking-tight">forka<span className="text-accent">.</span></p>
              <p className="text-xs text-ink-3">{outletName}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-3">Slip gaji</p>
              <p className="text-sm font-bold capitalize">{monthLabel(month)}</p>
            </div>
          </div>
          <div className="py-4">
            <p className="text-xl font-extrabold tracking-tight">{row.employee_name}</p>
            <p className="text-sm text-ink-2">{row.jabatan ?? "Karyawan"}</p>
          </div>
          <ul className="space-y-2 text-sm">
            {lines.map(([l, v]) => (
              <li key={l} className="flex justify-between gap-3">
                <span className="text-ink-2">{l}</span>
                <span className={`tabular font-semibold ${v < 0 ? "text-danger" : ""}`}>{v < 0 ? "−" : ""}{rupiah(Math.abs(v))}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-primary px-4 py-3.5 text-white print:bg-transparent print:px-0 print:text-ink">
            <span className="font-bold">Diterima</span>
            <span className="tabular text-xl font-extrabold">{rupiah(row.total)}</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-canvas p-2.5"><p className="tabular text-base font-extrabold">{row.work_days}{row.scheduled_days > 0 ? `/${row.scheduled_days}` : ""}</p><p className="text-ink-3">Hadir</p></div>
            <div className="rounded-xl bg-canvas p-2.5"><p className="tabular text-base font-extrabold">{fmtDur(row.overtime_minutes)}</p><p className="text-ink-3">Lembur</p></div>
            <div className="rounded-xl bg-canvas p-2.5"><p className="tabular text-base font-extrabold">{row.late_count}×</p><p className="text-ink-3">Telat</p></div>
          </div>
          {late.length > 0 && (
            <div className="mt-4 rounded-xl bg-warn-soft/60 p-3 text-xs">
              <p className="font-bold text-warn">Catatan telat {row.deduct_late ? "(dipotong)" : "(tidak dipotong)"}</p>
              <ul className="mt-1 space-y-0.5 text-ink-2">
                {late.map((d) => (
                  <li key={d.date} className="tabular flex justify-between">
                    <span>{new Date(d.date + "T00:00:00Z").toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "UTC" })} · {d.shift?.name}</span>
                    <span>{d.late_min} mnt · {rupiah(d.late_fine)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-4 text-center text-[11px] text-ink-3">
            {row.status === "paid" && row.paid_at ? `Dibayar ${new Date(row.paid_at).toLocaleDateString("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" })}` : "Draft · belum dibayar"}
          </p>
        </div>
        <div className="mt-3 flex gap-2 print:hidden">
          <Button variant="secondary" onClick={onClose} className="bg-surface"><X size={16} /></Button>
          <Button variant="secondary" onClick={share} className="flex-1 bg-surface"><Share2 size={16} />Bagikan / WA</Button>
          <Button onClick={() => window.print()} className="flex-1"><Printer size={16} />Cetak / PDF</Button>
        </div>
      </div>
    </div>
  );
}
