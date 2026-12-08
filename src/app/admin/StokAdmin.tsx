"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus, Pencil, X, Check, Loader2, Search, AlertTriangle, PackagePlus, Trash2, ClipboardCheck, History, Boxes, Calculator,
  ChevronRight, ArrowDownLeft, ArrowUpRight,
} from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import type { Category } from "@/lib/types";
import {
  INV_GROUPS, MOVE_LABEL, fetchItems, fmtQty, fmtUnitCost, invGroup, productHpp, unitChoices,
  type HppProduct, type InvGroup, type InvItem, type Movement, type Opname, type OpnameLine, type RecipeLine, type Unit,
} from "@/lib/stock";
import { ProductImage } from "@/components/ProductImage";
import { Badge, Button, Card, Empty, Field, inputCls, th, td } from "@/components/ui/kit";
import { toast, confirmDialog } from "@/components/ui/feedback";

type View = "bahan" | "hpp" | "opname" | "riwayat";

export default function StokAdmin({ outletId }: { outletId: string }) {
  const [view, setView] = useState<View>("bahan");
  const [items, setItems] = useState<InvItem[] | null>(null);
  const loadItems = useCallback(() => fetchItems(outletId).then(setItems), [outletId]);
  useEffect(() => { loadItems(); }, [loadItems]);

  const active = (items ?? []).filter((i) => i.is_active);
  const low = active.filter((i) => i.min_stock > 0 && i.stock <= i.min_stock);
  const value = active.reduce((s, i) => s + Math.max(0, i.stock) * i.avg_cost, 0);

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="col-span-2 rounded-[var(--radius-card)] bg-primary p-5 text-white xl:col-span-1">
          <p className="flex items-center gap-1.5 text-sm text-white/75"><Boxes size={15} />Nilai stok sekarang</p>
          <p className="tabular mt-1 text-2xl font-extrabold tracking-tight">{rupiah(Math.round(value))}</p>
          <p className="mt-1 text-xs text-white/75">Stok × harga rata-rata</p>
        </div>
        <Mini label="Bahan aktif" value={String(active.length)} />
        <Mini label="Stok menipis" value={String(low.length)} tone={low.length ? "warn" : undefined} sub={low.slice(0, 2).map((i) => i.name).join(", ") || undefined} />
        <Mini label="Belum ada harga" value={String(active.filter((i) => !i.avg_cost).length)} sub="Catat belanja dulu" />
      </div>

      <div className="inline-flex flex-wrap gap-0.5 rounded-xl bg-line/60 p-1">
        {([["bahan", "Bahan & stok", Boxes], ["hpp", "Resep & HPP", Calculator], ["opname", "Stok opname", ClipboardCheck], ["riwayat", "Riwayat stok", History]] as const).map(([k, l, Icon]) => (
          <button key={k} onClick={() => setView(k)} className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold transition ${view === k ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>
            <Icon size={15} />{l}
          </button>
        ))}
      </div>

      {!items ? (
        <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-line" />
      ) : view === "bahan" ? (
        <BahanView outletId={outletId} items={items} onChanged={loadItems} />
      ) : view === "hpp" ? (
        <HppView outletId={outletId} items={active} />
      ) : view === "opname" ? (
        <OpnameView outletId={outletId} items={active} onDone={loadItems} />
      ) : (
        <RiwayatView outletId={outletId} items={items} />
      )}
    </div>
  );
}

function Mini({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "warn" }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
      <p className="text-sm text-ink-3">{label}</p>
      <p className={`tabular mt-1 text-2xl font-extrabold tracking-tight ${tone === "warn" ? "text-warn" : ""}`}>{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

function GroupChips({ value, onChange, counts }: { value: InvGroup | "all"; onChange: (g: InvGroup | "all") => void; counts: Record<string, number> }) {
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
      {[{ key: "all" as const, label: "Semua" }, ...INV_GROUPS].map((g) => (
        <button key={g.key} onClick={() => onChange(g.key)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${value === g.key ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>
          {g.label} <span className={value === g.key ? "text-white/70" : "text-ink-3"}>{counts[g.key] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

/* ============================ Bahan & stok ============================ */

function BahanView({ outletId, items, onChanged }: { outletId: string; items: InvItem[]; onChanged: () => void }) {
  const [grp, setGrp] = useState<InvGroup | "all">("all");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Partial<InvItem> | null>(null);
  const [move, setMove] = useState<{ item: InvItem; kind: "in" | "waste" } | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  const list = items.filter((i) => (showHidden || i.is_active) && (grp === "all" || i.grp === grp) && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())));
  const counts: Record<string, number> = { all: items.filter((i) => i.is_active).length };
  INV_GROUPS.forEach((g) => (counts[g.key] = items.filter((i) => i.is_active && i.grp === g.key).length));

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <GroupChips value={grp} onChange={setGrp} counts={counts} />
        <div className="flex gap-2 lg:ml-auto">
          <label className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
            <Search size={15} className="text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari bahan…" className="w-36 bg-transparent text-sm outline-none" />
          </label>
          <Button onClick={() => setEdit({ name: "", grp: grp === "all" ? "bar" : grp, unit: "gr", min_stock: 0, is_active: true })}><Plus size={16} />Bahan</Button>
        </div>
      </div>

      <Card padded={false}>
        {list.length === 0 ? (
          <Empty icon={<Boxes size={22} />} title="Belum ada bahan" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b border-line">
                <tr><th className={th}>Bahan</th><th className={`${th} text-right`}>Stok</th><th className={`${th} text-right`}>Harga rata-rata</th><th className={`${th} text-right`}>Nilai stok</th><th className={th} /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((i) => {
                  const g = invGroup(i.grp);
                  const isLow = i.min_stock > 0 && i.stock <= i.min_stock;
                  return (
                    <tr key={i.id} className={`hover:bg-canvas ${i.is_active ? "" : "opacity-50"}`}>
                      <td className={td}>
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: g.color + "1a", color: g.color }}><g.icon size={16} /></span>
                          <div>
                            <p className="font-semibold">{i.name}</p>
                            <p className="text-xs text-ink-3">{g.label} · per {i.unit}{i.expense_category ? ` · dari pengeluaran “${i.expense_category}”` : ""}</p>
                          </div>
                        </div>
                      </td>
                      <td className={`${td} text-right`}>
                        <p className={`tabular font-extrabold ${i.stock < 0 ? "text-danger" : isLow ? "text-warn" : ""}`}>{fmtQty(i.stock, i.unit)}</p>
                        {isLow && <p className="flex items-center justify-end gap-1 text-[11px] font-bold text-warn"><AlertTriangle size={11} />menipis (min {fmtQty(i.min_stock, i.unit)})</p>}
                        {i.stock < 0 && <p className="text-[11px] text-danger">minus, lakukan opname</p>}
                      </td>
                      <td className={`${td} tabular text-right text-ink-2`}>{fmtUnitCost(i.avg_cost, i.unit)}</td>
                      <td className={`${td} tabular text-right font-bold`}>{rupiah(Math.round(Math.max(0, i.stock) * i.avg_cost))}</td>
                      <td className={`${td} text-right`}>
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" size="sm" onClick={() => setMove({ item: i, kind: "in" })}><PackagePlus size={14} />Masuk</Button>
                          <Button variant="ghost" size="sm" onClick={() => setMove({ item: i, kind: "waste" })} title="Catat terbuang / rusak"><Trash2 size={14} /></Button>
                          <Button variant="ghost" size="sm" onClick={() => setEdit(i)} title="Ubah bahan"><Pencil size={14} /></Button>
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
      <div className="flex items-center justify-between text-xs text-ink-3">
        <p>Stok bertambah otomatis saat belanja dicatat di <b>Pengeluaran</b>, dan berkurang saat transaksi lunas (sesuai resep).</p>
        {items.some((i) => !i.is_active) && <button onClick={() => setShowHidden(!showHidden)} className="font-bold hover:text-ink">{showHidden ? "Sembunyikan" : "Tampilkan"} bahan nonaktif</button>}
      </div>

      {edit && <ItemEditor outletId={outletId} initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged(); }} />}
      {move && <MoveDialog item={move.item} kind={move.kind} onClose={() => setMove(null)} onDone={() => { setMove(null); onChanged(); }} />}
    </>
  );
}

function ItemEditor({ outletId, initial, onClose, onSaved }: { outletId: string; initial: Partial<InvItem>; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [expCats, setExpCats] = useState<string[]>([]);
  useEffect(() => {
    supabase().from("expense_categories").select("name").eq("is_active", true).order("name").then(({ data }) => setExpCats((data ?? []).map((x) => x.name)));
  }, []);
  const choice = unitChoices((f.unit ?? "gr") as Unit);
  const [minUnit, setMinUnit] = useState(choice[choice.length - 1].factor);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name?.trim()) return toast("Nama bahan wajib diisi", "error");
    setBusy(true);
    const row = { outlet_id: outletId, name: f.name.trim(), grp: f.grp, unit: f.unit, min_stock: f.min_stock ?? 0, expense_category: f.expense_category || null, is_active: f.is_active ?? true };
    const sb = supabase();
    const { error } = f.id ? await sb.from("inventory_items").update(row).eq("id", f.id) : await sb.from("inventory_items").insert(row);
    setBusy(false);
    if (error) return toast(error.code === "23505" ? "Nama bahan itu sudah ada" : errMsg(error), "error");
    toast("Bahan disimpan");
    onSaved();
  }

  return (
    <Modal title={f.id ? "Ubah bahan" : "Tambah bahan"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3.5">
        <Field label="Nama bahan"><input autoFocus value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Contoh: Susu Greenfields" className={inputCls} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kelompok">
            <select value={f.grp} onChange={(e) => setF({ ...f, grp: e.target.value as InvGroup })} className={inputCls}>
              {INV_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
          </Field>
          <Field label="Satuan dasar" hint={f.id ? "Ubah satuan hanya kalau stok masih 0" : "Takaran resep pakai satuan ini"}>
            <select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Unit })} className={inputCls}>
              <option value="gr">gram (gr)</option><option value="ml">mililiter (ml)</option><option value="pcs">pcs / buah</option>
            </select>
          </Field>
        </div>
        <Field label="Batas stok menipis" hint="Muncul peringatan kalau stok di bawah angka ini. 0 = tanpa peringatan.">
          <div className="flex gap-2">
            <input inputMode="decimal" value={f.min_stock ? String(+(Number(f.min_stock) / minUnit).toFixed(3)) : ""} onChange={(e) => setF({ ...f, min_stock: (Number(e.target.value.replace(",", ".")) || 0) * minUnit })} placeholder="0" className={`${inputCls} tabular`} />
            {choice.length > 1 && (
              <select value={minUnit} onChange={(e) => setMinUnit(Number(e.target.value))} className={`${inputCls} w-24`}>
                {choice.map((c) => <option key={c.label} value={c.factor}>{c.label}</option>)}
              </select>
            )}
          </div>
        </Field>
        <Field label="Item pengeluaran yang menambah stok" hint="Saat belanja item ini dicatat di Pengeluaran, stok bahan ini ikut bertambah.">
          <select value={f.expense_category ?? ""} onChange={(e) => setF({ ...f, expense_category: e.target.value })} className={inputCls}>
            <option value="">— Tidak dihubungkan —</option>
            {expCats.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        {f.id && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_active ?? true} onChange={(e) => setF({ ...f, is_active: e.target.checked })} className="h-4 w-4 accent-[var(--color-primary)]" />Aktif (hilangkan centang untuk menyembunyikan)</label>
        )}
        <Button type="submit" disabled={busy} className="w-full">{busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}Simpan</Button>
      </form>
    </Modal>
  );
}

function MoveDialog({ item, kind, onClose, onDone }: { item: InvItem; kind: "in" | "waste"; onClose: () => void; onDone: () => void }) {
  const choice = unitChoices(item.unit);
  const [factor, setFactor] = useState(choice[choice.length - 1].factor);
  const [qty, setQty] = useState("");
  const [total, setTotal] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const base = (Number(qty.replace(",", ".")) || 0) * factor;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (base <= 0) return toast("Isi jumlahnya", "error");
    setBusy(true);
    const sb = supabase();
    const { error } = kind === "in"
      ? await sb.rpc("record_purchase", { p_item_id: item.id, p_qty: base, p_total: Number(total) || 0, p_note: note || "Stok masuk manual" })
      : await sb.rpc("record_stock_change", { p_item_id: item.id, p_qty: base, p_type: "waste", p_note: note || null });
    setBusy(false);
    if (error) return toast(errMsg(error), "error");
    toast(kind === "in" ? `Stok ${item.name} +${fmtQty(base, item.unit)}` : `${fmtQty(base, item.unit)} ${item.name} dicatat terbuang`);
    onDone();
  }

  return (
    <Modal title={kind === "in" ? `Stok masuk: ${item.name}` : `Terbuang / rusak: ${item.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3.5">
        <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-2">Stok sekarang <b className="tabular">{fmtQty(item.stock, item.unit)}</b></p>
        <Field label="Jumlah">
          <div className="flex gap-2">
            <input autoFocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" className={`${inputCls} tabular text-lg font-bold`} />
            {choice.length > 1 && (
              <select value={factor} onChange={(e) => setFactor(Number(e.target.value))} className={`${inputCls} w-28`}>
                {choice.map((c) => <option key={c.label} value={c.factor}>{c.label}</option>)}
              </select>
            )}
          </div>
        </Field>
        {kind === "in" && (
          <Field label="Total harga" hint="Untuk menghitung harga rata-rata. Belanja rutin sebaiknya dicatat lewat Pengeluaran supaya tidak dobel.">
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">Rp</span>
              <input inputMode="numeric" value={total ? Number(total).toLocaleString("id-ID") : ""} onChange={(e) => setTotal(e.target.value.replace(/\D/g, ""))} placeholder="0" className={`${inputCls} tabular pl-10`} />
            </div>
          </Field>
        )}
        <Field label="Catatan"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "in" ? "Stok awal / pindahan" : "Basi, tumpah, expired…"} className={inputCls} /></Field>
        {base > 0 && kind === "in" && Number(total) > 0 && <p className="text-xs text-ink-3">Harga per {item.unit}: {fmtUnitCost(Number(total) / base, item.unit)}</p>}
        <Button type="submit" disabled={busy} variant={kind === "waste" ? "danger" : "primary"} className={`w-full ${kind === "waste" ? "bg-danger text-white hover:bg-danger" : ""}`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}{kind === "in" ? "Tambah stok" : "Catat terbuang"}
        </Button>
      </form>
    </Modal>
  );
}

/* ============================ Resep & HPP ============================ */

function HppView({ outletId, items }: { outletId: string; items: InvItem[] }) {
  const [products, setProducts] = useState<HppProduct[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [recipe, setRecipe] = useState<RecipeLine[]>([]);
  const [cat, setCat] = useState("all");
  const [open, setOpen] = useState<HppProduct | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [p, c] = await Promise.all([
      sb.from("products").select("id, name, price, category_id, hpp_mode, hpp_manual, image_url, is_available").eq("outlet_id", outletId).order("sort_order"),
      sb.from("categories").select("*").eq("outlet_id", outletId).order("sort_order"),
    ]);
    const ps = (p.data as HppProduct[]) ?? [];
    setProducts(ps);
    setCats(c.data ?? []);
    const { data: r } = await sb.from("recipe_items").select("*").in("product_id", ps.map((x) => x.id));
    setRecipe(((r as RecipeLine[]) ?? []).map((x) => ({ ...x, qty: Number(x.qty) })));
  }, [outletId]);
  useEffect(() => { load(); }, [load]);

  const idx = (id: string | null) => { const i = cats.findIndex((c) => c.id === id); return i < 0 ? 999 : i; };
  const list = products.filter((p) => cat === "all" || p.category_id === cat).sort((a, b) => idx(a.category_id) - idx(b.category_id));
  const rows = list.map((p) => {
    const hpp = productHpp(p, recipe, items);
    return { p, hpp, margin: hpp != null && p.price ? ((p.price - hpp) / p.price) * 100 : null };
  });
  const set = rows.filter((r) => r.hpp != null);
  const avgMargin = set.length ? set.reduce((s, r) => s + (r.margin ?? 0), 0) / set.length : null;

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <Mini label="Menu sudah ada HPP" value={`${products.filter((p) => p.hpp_mode !== "none").length}/${products.length}`} />
        <Mini label="Rata-rata margin" value={avgMargin != null ? `${avgMargin.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "–"} />
        <Mini label="Margin < 50%" value={String(set.filter((r) => (r.margin ?? 100) < 50).length)} tone={set.some((r) => (r.margin ?? 100) < 50) ? "warn" : undefined} />
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {[{ id: "all", name: "Semua" }, ...cats].map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${cat === c.id ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>{c.name}</button>
        ))}
      </div>
      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line">
              <tr><th className={th}>Menu</th><th className={th}>Cara HPP</th><th className={`${th} text-right`}>Harga jual</th><th className={`${th} text-right`}>HPP</th><th className={`${th} text-right`}>Laba kotor</th><th className={`${th} text-right`}>Margin</th><th className={th} /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ p, hpp, margin }) => (
                <tr key={p.id} onClick={() => setOpen(p)} className="cursor-pointer hover:bg-canvas">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <ProductImage src={p.image_url} alt={p.name} sizes="40px" className="h-10 w-10 shrink-0 rounded-lg" />
                      <span className="font-semibold">{p.name}</span>
                    </div>
                  </td>
                  <td className={td}>
                    {p.hpp_mode === "recipe" ? <Badge tone="primary">Resep · {recipe.filter((r) => r.product_id === p.id).length} bahan</Badge>
                      : p.hpp_mode === "manual" ? <Badge tone="accent">Per pcs</Badge> : <Badge>Belum diatur</Badge>}
                  </td>
                  <td className={`${td} tabular text-right`}>{rupiah(p.price)}</td>
                  <td className={`${td} tabular text-right font-bold`}>{hpp != null ? rupiah(Math.round(hpp)) : "–"}</td>
                  <td className={`${td} tabular text-right`}>{hpp != null ? rupiah(Math.round(p.price - hpp)) : "–"}</td>
                  <td className={`${td} tabular text-right font-extrabold ${margin == null ? "text-ink-3" : margin < 50 ? "text-warn" : "text-ok"}`}>{margin != null ? `${margin.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "–"}</td>
                  <td className={`${td} text-right text-ink-3`}><ChevronRight size={16} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-ink-3">HPP resep memakai harga rata-rata bahan saat ini. Bahan yang belum pernah dibeli (harga Rp 0) membuat HPP terlihat lebih kecil.</p>
      {open && <RecipeEditor product={open} items={items} lines={recipe.filter((r) => r.product_id === open.id)} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); load(); }} />}
    </>
  );
}

function RecipeEditor({ product, items, lines, onClose, onSaved }: { product: HppProduct; items: InvItem[]; lines: RecipeLine[]; onClose: () => void; onSaved: () => void }) {
  const [mode, setMode] = useState<HppProduct["hpp_mode"]>(product.hpp_mode === "none" ? "recipe" : product.hpp_mode);
  const [manual, setManual] = useState(String(product.hpp_manual || ""));
  const [rows, setRows] = useState(lines.map((l) => ({ item_id: l.item_id, qty: String(l.qty) })));
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);

  const hpp = mode === "manual" ? Number(manual) || 0
    : mode === "recipe" ? rows.reduce((s, r) => s + (Number(r.qty.replace(",", ".")) || 0) * (items.find((i) => i.id === r.item_id)?.avg_cost ?? 0), 0) : 0;
  const margin = product.price ? ((product.price - hpp) / product.price) * 100 : 0;
  const options = useMemo(() => items.filter((i) => !rows.some((r) => r.item_id === i.id)), [items, rows]);

  async function save() {
    setBusy(true);
    const sb = supabase();
    const { error: e1 } = await sb.from("products").update({ hpp_mode: mode, hpp_manual: mode === "manual" ? Number(manual) || 0 : 0 }).eq("id", product.id);
    if (e1) { setBusy(false); return toast(errMsg(e1), "error"); }
    await sb.from("recipe_items").delete().eq("product_id", product.id);
    const clean = rows.map((r) => ({ product_id: product.id, item_id: r.item_id, qty: Number(r.qty.replace(",", ".")) || 0 })).filter((r) => r.qty > 0);
    if (mode === "recipe" && clean.length) {
      const { error } = await sb.from("recipe_items").insert(clean);
      if (error) { setBusy(false); return toast(errMsg(error), "error"); }
    }
    setBusy(false);
    toast(`HPP ${product.name} disimpan`);
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-lg animate-slide-in flex-col bg-surface shadow-2xl">
        <header className="flex items-center gap-3 border-b border-line px-6 py-4">
          <ProductImage src={product.image_url} alt={product.name} sizes="48px" className="h-12 w-12 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-extrabold tracking-tight">{product.name}</p>
            <p className="text-sm text-ink-3">Harga jual {rupiah(product.price)}</p>
          </div>
          <button onClick={onClose} aria-label="Tutup" className="grid h-9 w-9 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={18} /></button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-line/60 p-1">
            {([["recipe", "Dari resep"], ["manual", "HPP per pcs"], ["none", "Belum diatur"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setMode(k)} className={`rounded-lg py-2 text-sm font-bold transition ${mode === k ? "bg-surface text-ink shadow-sm" : "text-ink-3"}`}>{l}</button>
            ))}
          </div>

          {mode === "recipe" && (
            <div>
              <p className="mb-2 text-xs font-bold text-ink-2">Bahan per 1 porsi</p>
              <ul className="space-y-2">
                {rows.map((r, k) => {
                  const it = items.find((i) => i.id === r.item_id);
                  if (!it) return null;
                  const cost = (Number(r.qty.replace(",", ".")) || 0) * it.avg_cost;
                  return (
                    <li key={r.item_id} className="flex items-center gap-2 rounded-xl bg-canvas p-2.5 ring-1 ring-line">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{it.name}</p>
                        <p className="text-[11px] text-ink-3">{fmtUnitCost(it.avg_cost, it.unit)}</p>
                      </div>
                      <input inputMode="decimal" value={r.qty} onChange={(e) => setRows(rows.map((x, j) => (j === k ? { ...x, qty: e.target.value } : x)))} className="tabular w-20 rounded-lg bg-surface px-2 py-1.5 text-right text-sm font-bold ring-1 ring-line focus:ring-2 focus:ring-primary" />
                      <span className="w-8 text-xs text-ink-3">{it.unit}</span>
                      <span className="tabular w-20 text-right text-sm font-semibold">{rupiah(Math.round(cost))}</span>
                      <button onClick={() => setRows(rows.filter((_, j) => j !== k))} aria-label={`Hapus ${it.name}`} className="grid h-7 w-7 place-items-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"><X size={14} /></button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-2 flex gap-2">
                <select value={pick} onChange={(e) => setPick(e.target.value)} className={inputCls}>
                  <option value="">+ Pilih bahan…</option>
                  {INV_GROUPS.map((g) => (
                    <optgroup key={g.key} label={g.label}>
                      {options.filter((i) => i.grp === g.key).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                    </optgroup>
                  ))}
                </select>
                <Button type="button" variant="secondary" disabled={!pick} onClick={() => { setRows([...rows, { item_id: pick, qty: "" }]); setPick(""); }}><Plus size={16} />Tambah</Button>
              </div>
              {rows.some((r) => !items.find((i) => i.id === r.item_id)?.avg_cost) && (
                <p className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">Ada bahan yang belum punya harga (belum pernah dicatat belanja), HPP-nya dihitung Rp 0.</p>
              )}
              <p className="mt-2 text-xs text-ink-3">Stok bahan ini otomatis berkurang setiap menu ini terjual (saat transaksi lunas).</p>
            </div>
          )}

          {mode === "manual" && (
            <Field label="HPP per pcs" hint="Cocok untuk produk jadi (beli jadi lalu dijual), misal Cleo botol, kue titipan.">
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">Rp</span>
                <input autoFocus inputMode="numeric" value={manual ? Number(manual).toLocaleString("id-ID") : ""} onChange={(e) => setManual(e.target.value.replace(/\D/g, ""))} placeholder="0" className={`${inputCls} tabular pl-10 text-lg font-bold`} />
              </div>
            </Field>
          )}

          {mode !== "none" && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-canvas p-3"><p className="text-[11px] text-ink-3">HPP</p><p className="tabular font-extrabold">{rupiah(Math.round(hpp))}</p></div>
              <div className="rounded-xl bg-canvas p-3"><p className="text-[11px] text-ink-3">Laba kotor</p><p className="tabular font-extrabold">{rupiah(Math.round(product.price - hpp))}</p></div>
              <div className={`rounded-xl p-3 ${margin < 50 ? "bg-warn-soft" : "bg-ok-soft"}`}><p className="text-[11px] text-ink-3">Margin</p><p className={`tabular font-extrabold ${margin < 50 ? "text-warn" : "text-ok"}`}>{margin.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</p></div>
            </div>
          )}
        </div>

        <footer className="border-t border-line p-4">
          <Button onClick={save} disabled={busy} className="w-full py-3">{busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}Simpan HPP</Button>
        </footer>
      </aside>
    </div>
  );
}

/* ============================ Stok opname ============================ */

function OpnameView({ outletId, items, onDone }: { outletId: string; items: InvItem[]; onDone: () => void }) {
  const [history, setHistory] = useState<Opname[]>([]);
  const [counting, setCounting] = useState(false);
  const [detail, setDetail] = useState<Opname | null>(null);
  const loadHistory = useCallback(() => {
    supabase().from("stock_opnames").select("*").eq("outlet_id", outletId).order("created_at", { ascending: false }).limit(30)
      .then(({ data }) => setHistory(((data as Opname[]) ?? []).map((o) => ({ ...o, value_diff: Number(o.value_diff) }))));
  }, [outletId]);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  if (counting) return <OpnameForm outletId={outletId} items={items} onCancel={() => setCounting(false)} onDone={() => { setCounting(false); loadHistory(); onDone(); }} />;

  return (
    <>
      <Card
        title="Stok opname"
        subtitle="Hitung stok fisik, sistem membandingkan dengan stok tercatat dan mencatat selisihnya."
        action={<Button onClick={() => setCounting(true)}><ClipboardCheck size={16} />Mulai opname</Button>}
      >
        {history.length === 0 ? (
          <Empty icon={<ClipboardCheck size={22} />} title="Belum pernah opname" body="Mulai opname pertama untuk menyamakan stok sistem dengan stok fisik." />
        ) : (
          <ul className="divide-y divide-line">
            {history.map((o) => (
              <li key={o.id}>
                <button onClick={() => setDetail(o)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-canvas">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary-strong"><ClipboardCheck size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{new Date(o.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })}</p>
                    <p className="truncate text-xs text-ink-3">{o.item_count} bahan dihitung{o.note ? ` · ${o.note}` : ""}</p>
                  </div>
                  <span className={`tabular font-extrabold ${o.value_diff < 0 ? "text-danger" : o.value_diff > 0 ? "text-ok" : "text-ink-3"}`}>{o.value_diff > 0 ? "+" : o.value_diff < 0 ? "−" : ""}{rupiah(Math.abs(Math.round(o.value_diff)))}</span>
                  <ChevronRight size={16} className="text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {detail && <OpnameDetail opname={detail} items={items} onClose={() => setDetail(null)} />}
    </>
  );
}

function OpnameForm({ outletId, items, onCancel, onDone }: { outletId: string; items: InvItem[]; onCancel: () => void; onDone: () => void }) {
  const [grp, setGrp] = useState<InvGroup | "all">("all");
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const list = items.filter((i) => grp === "all" || i.grp === grp);
  const groupCounts: Record<string, number> = { all: items.length };
  INV_GROUPS.forEach((g) => (groupCounts[g.key] = items.filter((i) => i.grp === g.key).length));

  const filled = items.filter((i) => counts[i.id] !== undefined && counts[i.id] !== "");
  const num = (v: string) => Number(v.replace(",", "."));
  const totalDiff = filled.reduce((s, i) => s + (num(counts[i.id]) - i.stock) * i.avg_cost, 0);

  async function submit() {
    if (!filled.length) return toast("Isi minimal satu hasil hitung", "error");
    const ok = await confirmDialog({ title: `Simpan opname ${filled.length} bahan?`, body: `Stok sistem akan disamakan dengan hasil hitung. Total selisih ${totalDiff < 0 ? "−" : "+"}${rupiah(Math.abs(Math.round(totalDiff)))}.`, confirmText: "Simpan opname" });
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase().rpc("submit_opname", { p_outlet_id: outletId, p_lines: filled.map((i) => ({ item_id: i.id, counted: num(counts[i.id]) })), p_note: note || null });
    setBusy(false);
    if (error) return toast(errMsg(error), "error");
    toast("Stok opname tersimpan");
    onDone();
  }

  return (
    <Card
      padded={false}
      title="Opname baru"
      subtitle="Isi stok fisik dalam satuan dasar (gr / ml / pcs). Bahan yang dikosongkan tidak diubah."
      action={<Button variant="ghost" onClick={onCancel}><X size={16} />Batal</Button>}
    >
      <div className="border-b border-line px-5 py-3"><GroupChips value={grp} onChange={setGrp} counts={groupCounts} /></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line"><tr><th className={th}>Bahan</th><th className={`${th} text-right`}>Stok sistem</th><th className={`${th} text-right`}>Hitung fisik</th><th className={`${th} text-right`}>Selisih</th><th className={`${th} text-right`}>Nilai selisih</th></tr></thead>
          <tbody className="divide-y divide-line">
            {list.map((i) => {
              const v = counts[i.id];
              const has = v !== undefined && v !== "";
              const d = has ? num(v) - i.stock : 0;
              return (
                <tr key={i.id} className={has ? "bg-primary-soft/30" : ""}>
                  <td className={td}><p className="font-semibold">{i.name}</p><p className="text-xs text-ink-3">{invGroup(i.grp).label}</p></td>
                  <td className={`${td} tabular text-right text-ink-2`}>{fmtQty(i.stock, i.unit)}</td>
                  <td className={`${td} text-right`}>
                    <div className="inline-flex items-center gap-1.5">
                      <input inputMode="decimal" value={v ?? ""} onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="–" className="tabular w-24 rounded-lg bg-surface px-2 py-1.5 text-right font-bold ring-1 ring-line focus:ring-2 focus:ring-primary" />
                      <span className="w-7 text-left text-xs text-ink-3">{i.unit}</span>
                    </div>
                  </td>
                  <td className={`${td} tabular text-right font-bold ${!has ? "text-ink-3" : d < 0 ? "text-danger" : d > 0 ? "text-ok" : ""}`}>{has ? `${d > 0 ? "+" : ""}${fmtQty(d, i.unit)}` : "–"}</td>
                  <td className={`${td} tabular text-right ${!has ? "text-ink-3" : d < 0 ? "text-danger" : d > 0 ? "text-ok" : ""}`}>{has ? `${d < 0 ? "−" : d > 0 ? "+" : ""}${rupiah(Math.abs(Math.round(d * i.avg_cost)))}` : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 border-t border-line p-4 sm:flex-row sm:items-center">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan opname (opsional)" className={`${inputCls} sm:max-w-xs`} />
        <p className="text-sm text-ink-2 sm:ml-auto">{filled.length} bahan · selisih <b className={`tabular ${totalDiff < 0 ? "text-danger" : "text-ok"}`}>{totalDiff < 0 ? "−" : "+"}{rupiah(Math.abs(Math.round(totalDiff)))}</b></p>
        <Button onClick={submit} disabled={busy || !filled.length}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}Simpan opname</Button>
      </div>
    </Card>
  );
}

function OpnameDetail({ opname, items, onClose }: { opname: Opname; items: InvItem[]; onClose: () => void }) {
  const [lines, setLines] = useState<OpnameLine[] | null>(null);
  useEffect(() => {
    supabase().from("stock_opname_lines").select("*").eq("opname_id", opname.id).then(({ data }) => setLines(((data as OpnameLine[]) ?? []).map((l) => ({ ...l, system_qty: +l.system_qty, counted_qty: +l.counted_qty, diff: +l.diff, unit_cost: +l.unit_cost }))));
  }, [opname.id]);
  const it = (id: string) => items.find((i) => i.id === id);
  return (
    <Modal title={`Opname ${new Date(opname.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })}`} onClose={onClose} wide>
      {!lines ? <Loader2 className="mx-auto animate-spin" /> : (
        <table className="w-full text-sm">
          <thead className="border-b border-line"><tr><th className={th}>Bahan</th><th className={`${th} text-right`}>Sistem</th><th className={`${th} text-right`}>Fisik</th><th className={`${th} text-right`}>Selisih</th><th className={`${th} text-right`}>Nilai</th></tr></thead>
          <tbody className="divide-y divide-line">
            {lines.sort((a, b) => a.diff * a.unit_cost - b.diff * b.unit_cost).map((l) => {
              const i = it(l.item_id);
              const u = (i?.unit ?? "pcs") as Unit;
              return (
                <tr key={l.item_id}>
                  <td className={td}>{i?.name ?? "—"}</td>
                  <td className={`${td} tabular text-right text-ink-2`}>{fmtQty(l.system_qty, u)}</td>
                  <td className={`${td} tabular text-right`}>{fmtQty(l.counted_qty, u)}</td>
                  <td className={`${td} tabular text-right font-bold ${l.diff < 0 ? "text-danger" : l.diff > 0 ? "text-ok" : "text-ink-3"}`}>{l.diff > 0 ? "+" : ""}{fmtQty(l.diff, u)}</td>
                  <td className={`${td} tabular text-right ${l.diff < 0 ? "text-danger" : l.diff > 0 ? "text-ok" : "text-ink-3"}`}>{rupiah(Math.round(l.diff * l.unit_cost))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

/* ============================ Riwayat ============================ */

function RiwayatView({ outletId, items }: { outletId: string; items: InvItem[] }) {
  const [moves, setMoves] = useState<Movement[] | null>(null);
  const [item, setItem] = useState("");
  const [type, setType] = useState("");
  useEffect(() => {
    let qy = supabase().from("stock_movements").select("*").eq("outlet_id", outletId).order("created_at", { ascending: false }).limit(300);
    if (item) qy = qy.eq("item_id", item);
    if (type) qy = qy.eq("type", type);
    qy.then(({ data }) => setMoves(((data as Movement[]) ?? []).map((m) => ({ ...m, qty: +m.qty, unit_cost: +m.unit_cost, stock_after: m.stock_after == null ? null : +m.stock_after }))));
  }, [outletId, item, type]);
  const it = (id: string) => items.find((i) => i.id === id);

  return (
    <Card
      padded={false}
      title="Riwayat stok"
      subtitle="300 mutasi terakhir"
      action={
        <div className="flex gap-2">
          <select value={item} onChange={(e) => setItem(e.target.value)} className="rounded-xl bg-canvas px-3 py-2 text-sm ring-1 ring-line">
            <option value="">Semua bahan</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl bg-canvas px-3 py-2 text-sm ring-1 ring-line">
            <option value="">Semua jenis</option>
            {Object.entries(MOVE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      }
    >
      {!moves ? <div className="h-40 animate-pulse bg-line" /> : moves.length === 0 ? (
        <Empty icon={<History size={22} />} title="Belum ada mutasi stok" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line"><tr><th className={th}>Waktu</th><th className={th}>Bahan</th><th className={th}>Jenis</th><th className={`${th} text-right`}>Jumlah</th><th className={`${th} text-right`}>Stok setelah</th><th className={th}>Keterangan</th></tr></thead>
            <tbody className="divide-y divide-line">
              {moves.map((m) => {
                const i = it(m.item_id);
                const u = (i?.unit ?? "pcs") as Unit;
                const tone = m.type === "purchase" ? "ok" : m.type === "sale" ? "neutral" : m.type === "waste" ? "danger" : "primary";
                return (
                  <tr key={m.id} className="hover:bg-canvas">
                    <td className={`${td} tabular whitespace-nowrap text-ink-2`}>{new Date(m.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}</td>
                    <td className={`${td} font-semibold`}>{i?.name ?? "—"}</td>
                    <td className={td}><Badge tone={tone as "ok"}>{MOVE_LABEL[m.type]}</Badge></td>
                    <td className={`${td} tabular text-right font-bold ${m.qty < 0 ? "text-danger" : "text-ok"}`}>
                      <span className="inline-flex items-center gap-0.5">{m.qty < 0 ? <ArrowUpRight size={13} /> : <ArrowDownLeft size={13} />}{m.qty > 0 ? "+" : ""}{fmtQty(m.qty, u)}</span>
                    </td>
                    <td className={`${td} tabular text-right text-ink-2`}>{m.stock_after != null ? fmtQty(m.stock_after, u) : "–"}</td>
                    <td className={`${td} max-w-48 truncate text-xs text-ink-3`}>{m.note ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`relative max-h-[90dvh] w-full ${wide ? "max-w-2xl" : "max-w-md"} animate-rise overflow-y-auto rounded-[1.5rem] bg-surface p-6 shadow-2xl`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
          <button onClick={onClose} aria-label="Tutup" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
