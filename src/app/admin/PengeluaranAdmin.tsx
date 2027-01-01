"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Download, Receipt, X, Loader2, Check, Wallet, Search, Settings2, Eye, EyeOff, Camera, Paperclip, FileText, ImageUp } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import {
  GROUPS, PAID_WITH_LABEL, byGroup, fetchCategories, fetchExpenses, groupMeta, sumAmount, sumCost,
  receiptUrl, removeReceipt, type Expense, type ExpenseCategory, type ExpenseGroup,
} from "@/lib/expenses";
import { compressImage } from "@/lib/image";
import { fetchItems, fmtQty, fmtUnitCost, unitChoices, type InvItem } from "@/lib/stock";
import { Badge, Button, Card, Empty, Field, inputCls } from "@/components/ui/kit";
import { toast, confirmDialog } from "@/components/ui/feedback";

const todayWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** "2026-11" → { from: "2026-11-01", to: "2026-11-30" } */
function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
}
function shiftMonth(ym: string, dir: number) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 7);
}
const monthLabel = (ym: string) => new Date(ym + "-01T00:00:00Z").toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const fmtPct = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

export type Form = { id: string; expense_date: string; group: ExpenseGroup; category: string; amount: string; note: string; paid_with: Expense["paid_with"]; receipt_path: string | null };
export const newForm = (group: ExpenseGroup = "bar"): Form => ({ id: "", expense_date: todayWIB(), group, category: "", amount: "", note: "", paid_with: "cash", receipt_path: null });

export default function PengeluaranAdmin({ outletId }: { outletId: string }) {
  const [month, setMonth] = useState(todayWIB().slice(0, 7));
  const [list, setList] = useState<Expense[]>([]);
  const [cats, setCats] = useState<ExpenseCategory[]>([]);
  const [prevCost, setPrevCost] = useState(0);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form>(() => newForm());
  const [filter, setFilter] = useState<{ group: ExpenseGroup; item?: string } | null>(null);
  const [manage, setManage] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const loadCats = useCallback(() => fetchCategories().then(setCats), []);
  useEffect(() => { loadCats(); }, [loadCats]);

  const load = useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(month);
    const prev = monthRange(shiftMonth(month, -1));
    const [cur, before] = await Promise.all([
      fetchExpenses(outletId, from, to),
      fetchExpenses(outletId, prev.from, prev.to),
    ]);
    setList(cur);
    setPrevCost(sumCost(before));
    setLoading(false);
  }, [outletId, month]);
  useEffect(() => { load(); }, [load]);

  const cost = sumCost(list);
  const excluded = sumAmount(list.filter((e) => e.exclude_from_profit));
  const groups = useMemo(() => byGroup(list), [list]);
  const shown = filter ? list.filter((e) => e.category_group === filter.group && (!filter.item || e.category === filter.item)) : list;
  const days = useMemo(() => {
    const m = new Map<string, Expense[]>();
    shown.forEach((e) => m.set(e.expense_date, [...(m.get(e.expense_date) ?? []), e]));
    return [...m.entries()];
  }, [shown]);
  const change = prevCost ? ((cost - prevCost) / prevCost) * 100 : null;
  const isCurrentMonth = month >= todayWIB().slice(0, 7);

  async function remove(e: Expense) {
    const ok = await confirmDialog({ title: "Hapus pengeluaran ini?", body: `${e.category} · ${rupiah(e.amount)}`, confirmText: "Hapus", danger: true });
    if (!ok) return;
    const { error } = await supabase().from("expenses").delete().eq("id", e.id);
    if (error) return toast(errMsg(error), "error");
    if (e.receipt_path) removeReceipt(e.receipt_path);
    toast("Pengeluaran dihapus");
    if (form.id === e.id) setForm(newForm(form.group));
    load();
  }

  function exportCsv() {
    const rows = [["Tanggal", "Kelompok", "Item", "Nominal", "Dibayar", "Catatan", "Mengurangi laba", "Ada nota"],
      ...list.map((e) => [e.expense_date, groupMeta(e.category_group).label, e.category, e.amount, PAID_WITH_LABEL[e.paid_with], e.note ?? "", e.exclude_from_profit ? "Tidak" : "Ya", e.receipt_path ? "Ya" : "Tidak"])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `pengeluaran-${month}.csv`;
    a.click();
  }

  return (
    <div className="p-4 md:p-6">
      <div className="min-w-0 space-y-5">
        {/* Navigasi bulan */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-surface ring-1 ring-line">
            <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Bulan sebelumnya" className="grid h-10 w-10 place-items-center rounded-l-xl border-r border-line text-ink-2 hover:bg-canvas"><ChevronLeft size={18} /></button>
            <span className="min-w-40 px-4 text-center text-sm font-bold capitalize">{monthLabel(month)}</span>
            <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrentMonth} aria-label="Bulan berikutnya" className="grid h-10 w-10 place-items-center rounded-r-xl border-l border-line text-ink-2 hover:bg-canvas disabled:opacity-30"><ChevronRight size={18} /></button>
          </div>
          {!isCurrentMonth && <Button variant="ghost" onClick={() => setMonth(todayWIB().slice(0, 7))}>Bulan ini</Button>}
          {loading && <Loader2 size={16} className="animate-spin text-ink-3" />}
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => setManage(true)}><Settings2 size={16} />Kategori</Button>
            <Button variant="secondary" onClick={exportCsv} disabled={!list.length}><Download size={16} />CSV</Button>
            <Button onClick={() => { setForm(newForm(form.group)); setFormOpen(true); }}><Plus size={16} />Catat pengeluaran</Button>
          </div>
        </div>

        {/* Total + per kelompok */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[var(--radius-card)] bg-primary p-5 text-white">
            <p className="flex items-center gap-1.5 text-sm text-white/75"><Wallet size={15} />Total pengeluaran</p>
            <p className="tabular mt-1 text-2xl font-extrabold tracking-tight">{rupiah(cost)}</p>
            <p className="mt-1 text-xs text-white/75">
              {change != null ? `${change >= 0 ? "▲" : "▼"} ${fmtPct(Math.abs(change))}% dari bulan lalu` : "Bulan lalu belum ada catatan"}
            </p>
            {excluded > 0 && <p className="mt-0.5 text-xs text-white/75">+ {rupiah(excluded)} cashbon (tidak dihitung)</p>}
          </div>
          {GROUPS.filter((g) => g.key !== "lainnya" || groups.some((x) => x.key === "lainnya")).map((meta) => {
            const g = groups.find((x) => x.key === meta.key);
            const total = g?.total ?? 0;
            const Icon = meta.icon;
            const on = filter?.group === meta.key;
            return (
              <div key={meta.key} className={`flex flex-col rounded-[var(--radius-card)] bg-surface p-4 transition ${on ? "ring-2 ring-primary" : "ring-1 ring-line"}`}>
                <button onClick={() => setFilter(on && !filter?.item ? null : { group: meta.key })} disabled={!total} className="flex w-full items-center gap-3 text-left disabled:cursor-default">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: meta.color + "1a", color: meta.color }}><Icon size={19} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{meta.label}</span>
                    <span className="tabular block text-lg font-extrabold tracking-tight">{rupiah(total)}</span>
                  </span>
                  <span className="tabular text-xs font-bold text-ink-3">{cost ? fmtPct((total / cost) * 100) : 0}%</span>
                </button>
                {g && g.items.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
                    {g.items.slice(0, 5).map((it) => (
                      <li key={it.name}>
                        <button
                          onClick={() => setFilter(filter?.item === it.name ? null : { group: meta.key, item: it.name })}
                          className={`w-full rounded-lg px-1.5 py-1 text-left transition hover:bg-canvas ${filter?.item === it.name ? "bg-canvas" : ""}`}
                        >
                          <div className="flex justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-ink-2">{it.name}</span>
                            <span className="tabular font-bold">{rupiah(it.total)}</span>
                          </div>
                          <div className="mt-1 h-1 overflow-hidden rounded-full bg-line">
                            <div className="h-full rounded-full" style={{ width: `${(it.total / g.total) * 100}%`, background: meta.color }} />
                          </div>
                        </button>
                      </li>
                    ))}
                    {g.items.length > 5 && <li className="px-1.5 text-xs text-ink-3">+{g.items.length - 5} item lain</li>}
                  </ul>
                ) : (
                  <p className="mt-3 border-t border-line pt-3 text-xs text-ink-3">Belum ada pengeluaran {meta.label}</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Daftar per tanggal */}
        <Card
          padded={false}
          title="Catatan pengeluaran"
          subtitle={`${shown.length} transaksi${filter ? ` · ${groupMeta(filter.group).label}${filter.item ? ` › ${filter.item}` : ""}` : ""}`}
          action={filter ? <Button variant="ghost" size="sm" onClick={() => setFilter(null)}><X size={14} />Hapus filter</Button> : undefined}
        >
          {!loading && shown.length === 0 ? (
            <Empty icon={<Receipt size={22} />} title="Belum ada pengeluaran" body="Klik “Catat pengeluaran” di kanan atas untuk mulai mencatat." />
          ) : (
            <div className="divide-y divide-line">
              {days.map(([d, items]) => (
                <section key={d}>
                  <div className="flex items-center justify-between bg-canvas/70 px-5 py-2 text-xs font-bold text-ink-3">
                    <span className="capitalize">{dayLabel(d)}</span>
                    <span className="tabular">{rupiah(sumAmount(items))}</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {items.map((e) => {
                      const g = groupMeta(e.category_group);
                      const Icon = g.icon;
                      return (
                        <li key={e.id} className={`group flex items-center gap-3 px-5 py-3 transition hover:bg-canvas ${form.id === e.id ? "bg-primary-soft/60" : ""}`}>
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: g.color + "1a", color: g.color }}><Icon size={18} /></span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{e.category}{e.note && <span className="font-normal text-ink-3"> · {e.note}</span>}</p>
                            <p className="text-xs text-ink-3">{g.label} · {PAID_WITH_LABEL[e.paid_with]}{e.exclude_from_profit && " · tidak mengurangi laba"}</p>
                          </div>
                          <span className={`tabular text-sm font-extrabold ${e.exclude_from_profit ? "text-ink-3" : ""}`}>−{rupiah(e.amount)}</span>
                          {e.receipt_path && (
                            <button onClick={() => setViewing(e.receipt_path)} title="Lihat nota" className="flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary-strong hover:bg-primary/15">
                              <Paperclip size={12} />Nota
                            </button>
                          )}
                          <div className="flex gap-0.5 transition sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              onClick={() => { setForm({ id: e.id, expense_date: e.expense_date, group: e.category_group, category: e.category, amount: String(e.amount), note: e.note ?? "", paid_with: e.paid_with, receipt_path: e.receipt_path }); setFormOpen(true); }}
                              aria-label="Ubah" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-line hover:text-ink"
                            ><Pencil size={14} /></button>
                            <button onClick={() => remove(e)} aria-label="Hapus" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={14} /></button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </Card>
      </div>

      {formOpen && (
        <ExpenseForm
          key={form.id || "new"}
          outletId={outletId}
          cats={cats}
          initial={form}
          onClose={() => { setFormOpen(false); setForm(newForm(form.group)); }}
          onSaved={(ym, group, again) => {
            setForm(newForm(group));
            if (!again) setFormOpen(false);
            if (ym !== month) setMonth(ym); else load();
          }}
        />
      )}

      {viewing && <ReceiptViewer path={viewing} onClose={() => setViewing(null)} />}
      {manage && <CategoryManager cats={cats} onClose={() => setManage(false)} onChanged={loadCats} />}
    </div>
  );
}

/** Panel catat/ubah pengeluaran, muncul dari kanan (terpisah dari daftar). */
export function ExpenseForm({ outletId, cats, initial, onClose, onSaved }: {
  outletId: string; cats: ExpenseCategory[]; initial: Form; onClose: () => void; onSaved: (month: string, group: ExpenseGroup, again: boolean) => void;
}) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [again, setAgain] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  // Nota yang baru diupload di panel ini tapi belum disimpan: dihapus lagi kalau panel ditutup
  const fresh = useRef<string | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let stop = false;
    setPreview(null);
    if (f.receipt_path && !f.receipt_path.endsWith(".pdf")) receiptUrl(f.receipt_path).then((u) => !stop && setPreview(u));
    return () => { stop = true; };
  }, [f.receipt_path]);

  function close() {
    if (fresh.current) removeReceipt(fresh.current);
    onClose();
  }

  async function upload(file: File) {
    const isPdf = file.type === "application/pdf";
    if (!isPdf && !file.type.startsWith("image/")) return toast("Nota harus foto atau PDF", "error");
    if (isPdf && file.size > 5 * 1024 * 1024) return toast("PDF maksimal 5 MB", "error");
    setUploading(true);
    try {
      const body = isPdf ? file : await compressImage(file, 1600, 0.85);
      const path = `${outletId}/${f.expense_date.slice(0, 7)}/${crypto.randomUUID()}.${isPdf ? "pdf" : "jpg"}`;
      const { error } = await supabase().storage.from("nota").upload(path, body, { contentType: isPdf ? "application/pdf" : "image/jpeg" });
      if (error) throw error;
      if (fresh.current) removeReceipt(fresh.current);
      fresh.current = path;
      set({ receipt_path: path });
    } catch (e) {
      toast(errMsg(e), "error");
    }
    setUploading(false);
  }

  function dropReceipt() {
    if (fresh.current && fresh.current === f.receipt_path) {
      removeReceipt(fresh.current);
      fresh.current = null;
    }
    set({ receipt_path: null });
  }
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const items = cats.filter((c) => c.grp === f.group && (c.is_active || c.name === f.category));
  const filtered = q.trim() ? items.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())) : items;
  const selected = cats.find((c) => c.name === f.category);

  // Bahan stok yang terhubung ke item pengeluaran ini (belanja -> stok bertambah)
  const [inv, setInv] = useState<InvItem[]>([]);
  useEffect(() => { fetchItems(outletId).then((x) => setInv(x.filter((i) => i.is_active))); }, [outletId]);
  const linked = inv.filter((i) => i.expense_category === f.category);
  const [stockItem, setStockItem] = useState("");
  const [stockOn, setStockOn] = useState(true);
  const [stockQty, setStockQty] = useState("");
  const [stockFactor, setStockFactor] = useState(1000);
  const target = linked.find((i) => i.id === stockItem) ?? linked[0];
  useEffect(() => {
    setStockQty("");
    const t = inv.find((i) => i.expense_category === f.category);
    if (t) { setStockItem(t.id); const c = unitChoices(t.unit); setStockFactor(c[c.length - 1].factor); }
  }, [f.category, inv]);
  const stockBase = (Number(stockQty.replace(",", ".")) || 0) * stockFactor;
  const addStock = !f.id && !!target && stockOn && stockBase > 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(f.amount) || 0;
    if (!selected) return toast("Pilih item pengeluaran", "error");
    if (amount <= 0) return toast("Isi nominal pengeluaran", "error");
    setBusy(true);
    const row = {
      outlet_id: outletId, expense_date: f.expense_date, category: selected.name, category_group: selected.grp,
      exclude_from_profit: selected.exclude_from_profit, amount, note: f.note.trim() || null, paid_with: f.paid_with,
      receipt_path: f.receipt_path,
      updated_at: new Date().toISOString(),
    };
    const sb = supabase();
    const res = f.id
      ? await sb.from("expenses").update(row).eq("id", f.id).select("id").single()
      : await sb.from("expenses").insert(row).select("id").single();
    if (res.error) { setBusy(false); return toast(errMsg(res.error), "error"); }
    if (addStock && target) {
      const { error: se } = await sb.rpc("record_purchase", { p_item_id: target.id, p_qty: stockBase, p_total: amount, p_expense_id: res.data.id, p_note: f.note.trim() || selected.name });
      if (se) toast(`Pengeluaran tersimpan, tapi stok gagal ditambah: ${errMsg(se)}`, "error");
      else toast(`Stok ${target.name} +${fmtQty(stockBase, target.unit)}`, "info");
    }
    setBusy(false);
    fresh.current = null; // sudah tersimpan, jangan dihapus saat panel ditutup
    if (initial.receipt_path && initial.receipt_path !== f.receipt_path) removeReceipt(initial.receipt_path);
    toast(f.id ? "Pengeluaran diperbarui" : `Tercatat: ${selected.name} ${rupiah(amount)}`);
    onSaved(f.expense_date.slice(0, 7), selected.grp, again);
    if (again) setF({ ...f, id: "", category: "", amount: "", note: "", receipt_path: null });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={close} />
      <form onSubmit={save} className="relative flex h-full w-full max-w-md animate-slide-in flex-col bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            {f.id ? <Pencil size={18} className="text-primary" /> : <Plus size={18} className="text-primary" />}
            {f.id ? "Ubah pengeluaran" : "Catat pengeluaran"}
          </h2>
          <button type="button" onClick={close} aria-label="Tutup" className="grid h-9 w-9 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={18} /></button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
        {/* 1. Kelompok */}
        <div className="grid grid-cols-4 gap-1 rounded-2xl bg-line/60 p-1">
          {GROUPS.map((g) => {
            const Icon = g.icon;
            const on = f.group === g.key;
            return (
              <button
                type="button"
                key={g.key}
                onClick={() => { set({ group: g.key, category: "" }); setQ(""); }}
                className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${on ? "bg-surface shadow-sm" : "text-ink-3 hover:text-ink"}`}
                style={on ? { color: g.color } : undefined}
              >
                <Icon size={18} />
                {g.label}
              </button>
            );
          })}
        </div>

        {/* 2. Item */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-ink-2">Item {groupMeta(f.group).label}</span>
            {items.length > 8 && (
              <label className="flex items-center gap-1.5 rounded-lg bg-canvas px-2 py-1 ring-1 ring-line">
                <Search size={12} className="text-ink-3" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari…" className="w-20 bg-transparent text-xs outline-none" />
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filtered.map((c) => {
              const on = f.category === c.name;
              return (
                <button
                  type="button"
                  key={c.id}
                  title={c.description ?? undefined}
                  onClick={() => set({ category: c.name })}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-95 ${on ? "bg-primary text-white" : "bg-canvas text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}
                >
                  {c.name}
                </button>
              );
            })}
            {filtered.length === 0 && <p className="text-xs text-ink-3">Tidak ada item. Tambah lewat tombol Kategori.</p>}
          </div>
          {selected?.exclude_from_profit && <p className="mt-2 rounded-lg bg-warn-soft px-2.5 py-1.5 text-xs text-warn">Item ini dicatat tapi tidak mengurangi laba.</p>}
        </div>

        {/* Masuk ke stok (kalau item ini terhubung ke bahan) */}
        {!f.id && target && (
          <div className={`rounded-2xl p-3.5 ring-1 transition ${stockOn ? "bg-primary-soft/50 ring-primary/25" : "bg-canvas ring-line"}`}>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
              <input type="checkbox" checked={stockOn} onChange={(e) => setStockOn(e.target.checked)} className="h-4 w-4 accent-[var(--color-primary)]" />
              Tambah ke stok bahan
            </label>
            {stockOn && (
              <div className="mt-2.5 space-y-2">
                {linked.length > 1 && (
                  <select value={target.id} onChange={(e) => setStockItem(e.target.value)} className={inputCls}>
                    {linked.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                )}
                <div className="flex gap-2">
                  <input inputMode="decimal" value={stockQty} onChange={(e) => setStockQty(e.target.value.replace(/[^\d.,]/g, ""))} placeholder={`Jumlah ${target.name}`} className={`${inputCls} tabular font-bold`} />
                  {unitChoices(target.unit).length > 1 && (
                    <select value={stockFactor} onChange={(e) => setStockFactor(Number(e.target.value))} className={`${inputCls} w-24`}>
                      {unitChoices(target.unit).map((c) => <option key={c.label} value={c.factor}>{c.label}</option>)}
                    </select>
                  )}
                </div>
                <p className="text-xs text-ink-3">
                  Stok sekarang {fmtQty(target.stock, target.unit)}
                  {stockBase > 0 && Number(f.amount) > 0 && <> · harga {fmtUnitCost(Number(f.amount) / stockBase, target.unit)}</>}
                </p>
              </div>
            )}
          </div>
        )}

        {/* 3. Nominal */}
        <Field label="Nominal">
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-ink-3">Rp</span>
            <input
              inputMode="numeric"
              value={f.amount ? Number(f.amount).toLocaleString("id-ID") : ""}
              onChange={(e) => set({ amount: e.target.value.replace(/\D/g, "").slice(0, 10) })}
              placeholder="0"
              className={`${inputCls} tabular py-3.5 pl-12 text-xl font-extrabold`}
            />
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal">
            <input type="date" value={f.expense_date} max={todayWIB()} onChange={(e) => e.target.value && set({ expense_date: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Dibayar pakai">
            <select value={f.paid_with} onChange={(e) => set({ paid_with: e.target.value as Form["paid_with"] })} className={inputCls}>
              {Object.entries(PAID_WITH_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Catatan" hint="Opsional, contoh: 12 liter, beli di Toko Makmur">
          <input value={f.note} onChange={(e) => set({ note: e.target.value.slice(0, 300) })} placeholder="Keterangan singkat" className={inputCls} />
        </Field>

        {/* Nota / bukti */}
        <div>
          <span className="mb-1.5 block text-xs font-bold text-ink-2">Foto nota <span className="font-normal text-ink-3">(bukti, opsional)</span></span>
          {f.receipt_path ? (
            <div className="relative overflow-hidden rounded-2xl bg-canvas ring-1 ring-line">
              {f.receipt_path.endsWith(".pdf") ? (
                <div className="flex items-center gap-3 p-4"><FileText size={28} className="text-danger" /><span className="text-sm font-semibold">Nota PDF terlampir</span></div>
              ) : preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Nota" className="max-h-56 w-full object-contain" />
              ) : (
                <div className="grid h-32 place-items-center"><Loader2 size={20} className="animate-spin text-ink-3" /></div>
              )}
              <div className="flex gap-2 border-t border-line bg-surface p-2">
                <button type="button" onClick={() => fileRef.current?.click()} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold text-ink-2 hover:bg-canvas"><ImageUp size={14} />Ganti</button>
                <button type="button" onClick={dropReceipt} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold text-danger hover:bg-danger-soft"><Trash2 size={14} />Hapus</button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => camRef.current?.click()} disabled={uploading} className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-line bg-canvas py-4 text-xs font-bold text-ink-2 transition hover:border-primary hover:text-primary">
                <Camera size={22} />Ambil foto
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-line bg-canvas py-4 text-xs font-bold text-ink-2 transition hover:border-primary hover:text-primary">
                <ImageUp size={22} />Pilih file
              </button>
            </div>
          )}
          {uploading && <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3"><Loader2 size={12} className="animate-spin" />Mengupload nota…</p>}
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = ""; }} />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => { const x = e.target.files?.[0]; if (x) upload(x); e.target.value = ""; }} />
        </div>

        </div>
        <footer className="space-y-3 border-t border-line p-4">
          {!f.id && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
              <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} className="h-4 w-4 accent-[var(--color-primary)]" />
              Setelah simpan, catat lagi
            </label>
          )}
          <Button type="submit" disabled={busy || uploading} className="w-full py-3.5">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {busy ? "Menyimpan…" : f.id ? "Simpan perubahan" : "Simpan pengeluaran"}
          </Button>
        </footer>
      </form>
    </div>
  );
}

/** Tambah / ubah / nonaktifkan item pengeluaran per kelompok. */
function CategoryManager({ cats, onClose, onChanged }: { cats: ExpenseCategory[]; onClose: () => void; onChanged: () => void }) {
  const [tab, setTab] = useState<ExpenseGroup>("bar");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const items = cats.filter((c) => c.grp === tab);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase().from("expense_categories").insert({
      grp: tab, name: name.trim(), description: desc.trim() || null, exclude_from_profit: tab === "lainnya", sort_order: 100 + items.length,
    });
    if (error) return toast(error.code === "23505" ? "Nama item itu sudah ada" : errMsg(error), "error");
    setName("");
    setDesc("");
    toast("Item ditambahkan");
    onChanged();
  }
  async function update(c: ExpenseCategory, patch: Partial<ExpenseCategory>) {
    const { error } = await supabase().from("expense_categories").update(patch).eq("id", c.id);
    if (error) return toast(error.code === "23505" ? "Nama item itu sudah ada" : errMsg(error), "error");
    onChanged();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[90dvh] w-full max-w-lg animate-rise flex-col rounded-[1.5rem] bg-surface shadow-2xl">
        <header className="flex items-center justify-between px-6 pb-3 pt-5">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">Kategori pengeluaran</h2>
            <p className="text-xs text-ink-3">Berlaku untuk semua outlet. Item lama cukup disembunyikan, riwayatnya tetap aman.</p>
          </div>
          <button onClick={onClose} aria-label="Tutup" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={18} /></button>
        </header>
        <div className="mx-6 grid grid-cols-4 gap-1 rounded-xl bg-line/60 p-1">
          {GROUPS.map((g) => (
            <button key={g.key} onClick={() => setTab(g.key)} className={`rounded-lg py-1.5 text-xs font-bold transition ${tab === g.key ? "bg-surface text-ink shadow-sm" : "text-ink-3"}`}>
              {g.label} <span className="text-ink-3">{cats.filter((c) => c.grp === g.key && c.is_active).length}</span>
            </button>
          ))}
        </div>
        <ul className="mt-2 min-h-0 flex-1 divide-y divide-line overflow-y-auto px-6">
          {items.map((c) => (
            <li key={c.id} className={`flex items-center gap-2 py-2.5 ${c.is_active ? "" : "opacity-50"}`}>
              {editing?.id === c.id ? (
                <form
                  className="flex flex-1 gap-2"
                  onSubmit={(e) => { e.preventDefault(); update(c, { name: editing.name.trim(), description: editing.description?.trim() || null }); setEditing(null); }}
                >
                  <input autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value.slice(0, 40) })} className={inputCls} />
                  <input value={editing.description ?? ""} onChange={(e) => setEditing({ ...editing, description: e.target.value.slice(0, 120) })} placeholder="Keterangan" className={inputCls} />
                  <Button type="submit" size="sm"><Check size={14} /></Button>
                </form>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.name}</p>
                    {c.description && <p className="truncate text-xs text-ink-3">{c.description}</p>}
                  </div>
                  {c.exclude_from_profit && <Badge tone="warn">tidak kurangi laba</Badge>}
                  <button onClick={() => setEditing(c)} aria-label={`Ubah ${c.name}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-canvas hover:text-ink"><Pencil size={14} /></button>
                  <button
                    onClick={() => update(c, { is_active: !c.is_active })}
                    aria-label={c.is_active ? `Sembunyikan ${c.name}` : `Tampilkan ${c.name}`}
                    title={c.is_active ? "Sembunyikan" : "Tampilkan lagi"}
                    className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-canvas hover:text-ink"
                  >
                    {c.is_active ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="space-y-2 border-t border-line p-4">
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={`Item ${groupMeta(tab).label} baru`} className={inputCls} />
            <Button type="submit"><Plus size={16} />Tambah</Button>
          </div>
          <input value={desc} onChange={(e) => setDesc(e.target.value.slice(0, 120))} placeholder="Keterangan (opsional)" className={inputCls} />
          {tab === "lainnya" && (
            <p className="text-xs text-ink-3">Item baru di kelompok Lainnya otomatis tidak mengurangi laba (contoh: cashbon).</p>
          )}
        </form>
      </div>
    </div>
  );
}

/** Tampilkan nota di layar penuh (foto) atau tombol buka (PDF). */
export function ReceiptViewer({ path, onClose }: { path: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const isPdf = path.endsWith(".pdf");
  useEffect(() => {
    let stop = false;
    receiptUrl(path).then((u) => !stop && setUrl(u));
    return () => { stop = true; };
  }, [path]);
  return (
    <div className="fixed inset-0 z-[55] grid animate-fade-in place-items-center bg-ink/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <button aria-label="Tutup" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white"><X size={20} /></button>
      {!url ? (
        <Loader2 size={28} className="animate-spin text-white" />
      ) : isPdf ? (
        <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="flex items-center gap-2 rounded-2xl bg-surface px-6 py-4 font-bold text-ink shadow-2xl">
          <FileText size={22} className="text-danger" />Buka nota PDF
        </a>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Nota pengeluaran" className="max-h-[88vh] max-w-full animate-rise rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()} />
      )}
    </div>
  );
}
