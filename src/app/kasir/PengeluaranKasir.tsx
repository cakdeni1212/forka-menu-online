"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Paperclip, Wallet, Loader2 } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah, jam } from "@/lib/format";
import { PAID_WITH_LABEL, fetchCategories, fetchExpenses, groupMeta, removeReceipt, sumAmount, type Expense, type ExpenseCategory } from "@/lib/expenses";
import { ExpenseForm, ReceiptViewer, newForm, type Form } from "@/app/admin/PengeluaranAdmin";
import { toast, confirmDialog } from "@/components/ui/feedback";

const todayWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** Catat pengeluaran langsung dari kasir (beli es batu, gas, dll) tanpa masuk admin. */
export function PengeluaranKasir({ outletId }: { outletId: string }) {
  const [list, setList] = useState<Expense[]>([]);
  const [cats, setCats] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const d = todayWIB();
    setList(await fetchExpenses(outletId, d, d));
    setLoading(false);
  }, [outletId]);

  useEffect(() => {
    load();
    fetchCategories().then(setCats);
  }, [load]);

  async function remove(e: Expense) {
    if (!(await confirmDialog({ title: "Hapus pengeluaran?", body: `${e.category} ${rupiah(e.amount)}`, confirmText: "Hapus", danger: true }))) return;
    // RLS yang menolak hapus tidak mengembalikan error, hanya 0 baris: cek dulu sebelum nota ikut dihapus
    const { data, error } = await supabase().from("expenses").delete().eq("id", e.id).select("id");
    if (error) return toast(errMsg(error), "error");
    if (!data?.length) {
      toast("Tidak bisa dihapus. Kasir hanya bisa menghapus catatannya sendiri di hari yang sama.", "error");
      return load();
    }
    if (e.receipt_path) removeReceipt(e.receipt_path);
    toast("Pengeluaran dihapus");
    load();
  }

  const edit = (e: Expense) =>
    setForm({ id: e.id, expense_date: e.expense_date, group: e.category_group, category: e.category, amount: String(e.amount), note: e.note ?? "", paid_with: e.paid_with, receipt_path: e.receipt_path });

  const total = sumAmount(list);
  const cash = sumAmount(list.filter((e) => e.paid_with === "cash"));

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-sm font-semibold text-ink-3">Pengeluaran hari ini</p>
          <p className="tabular mt-1 text-3xl font-extrabold tracking-tight">{rupiah(total)}</p>
          <p className="mt-1 text-xs text-ink-3">
            {list.length} catatan · dari laci kas <b className="tabular text-ink-2">{rupiah(cash)}</b>
          </p>
        </div>
        <button onClick={() => setForm(newForm())} className="flex items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-4 font-bold text-white transition active:scale-[0.98]">
          <Plus size={20} /> Catat pengeluaran
        </button>
      </div>

      {loading ? (
        <div className="grid place-items-center py-20"><Loader2 className="animate-spin text-ink-3" /></div>
      ) : list.length === 0 ? (
        <div className="grid place-items-center py-20 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-surface text-ink-3 ring-1 ring-line"><Wallet size={28} /></span>
          <p className="mt-4 font-bold">Belum ada pengeluaran hari ini</p>
          <p className="mt-1 text-sm text-ink-3">Beli es batu, gas, galon, dll. catat di sini, jangan lupa foto notanya.</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-line">
          {list.map((e) => {
            const g = groupMeta(e.category_group);
            const Icon = g.icon;
            return (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: g.color + "1a", color: g.color }}><Icon size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{e.category}</p>
                  <p className="truncate text-xs text-ink-3">
                    {g.label} · {PAID_WITH_LABEL[e.paid_with]} · {jam(e.created_at)}{e.note ? ` · ${e.note}` : ""}
                  </p>
                </div>
                <p className="tabular shrink-0 font-bold">{rupiah(e.amount)}</p>
                <div className="flex shrink-0 gap-1">
                  {e.receipt_path && (
                    <button onClick={() => setViewing(e.receipt_path)} title="Lihat nota" className="grid h-9 w-9 place-items-center rounded-full text-primary hover:bg-primary-soft"><Paperclip size={16} /></button>
                  )}
                  <button onClick={() => edit(e)} title="Ubah" className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-canvas hover:text-ink"><Pencil size={16} /></button>
                  <button onClick={() => remove(e)} title="Hapus" className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={16} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && (
        <ExpenseForm
          key={form.id || "new"}
          outletId={outletId}
          cats={cats}
          initial={form}
          onClose={() => setForm(null)}
          onSaved={(_ym, _g, again) => {
            load();
            if (!again) setForm(null);
          }}
        />
      )}
      {viewing && <ReceiptViewer path={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
