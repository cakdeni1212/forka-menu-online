"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search, X, ImagePlus, Trash2, Loader2, Tags, Pencil, Check, UtensilsCrossed } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import type { Category, Product } from "@/lib/types";
import { ProductImage } from "@/components/ProductImage";
import { Button, Field, Switch, Empty, inputCls } from "@/components/ui/kit";
import { toast, confirmDialog } from "@/components/ui/feedback";

type Form = { id: string; name: string; description: string; price: string; category_id: string; image_url: string; is_available: boolean };
const emptyForm: Form = { id: "", name: "", description: "", price: "", category_id: "", image_url: "", is_available: true };

export default function MenuAdmin({ outletId }: { outletId: string }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [catOpen, setCatOpen] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const [c, p] = await Promise.all([
      sb.from("categories").select("*").eq("outlet_id", outletId).order("sort_order"),
      sb.from("products").select("*").eq("outlet_id", outletId).order("sort_order"),
    ]);
    setCategories(c.data ?? []);
    setProducts(p.data ?? []);
    setLoading(false);
  }, [outletId]);
  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const idx = (id: string | null) => { const i = categories.findIndex((c) => c.id === id); return i < 0 ? 999 : i; };
    return products
      .filter((p) => (cat === "all" ? true : cat === "none" ? !p.category_id : p.category_id === cat) && (!q || p.name.toLowerCase().includes(q)))
      .sort((a, b) => idx(a.category_id) - idx(b.category_id) || a.sort_order - b.sort_order);
  }, [products, categories, cat, query]);

  const soldOut = products.filter((p) => !p.is_available).length;
  const noCat = products.filter((p) => !p.category_id).length;

  async function toggle(p: Product) {
    setProducts((list) => list.map((x) => (x.id === p.id ? { ...x, is_available: !x.is_available } : x)));
    const { error } = await supabase().from("products").update({ is_available: !p.is_available }).eq("id", p.id);
    if (error) {
      toast(errMsg(error), "error");
      load();
    } else toast(`${p.name} ${p.is_available ? "ditandai habis" : "tersedia lagi"}`);
  }

  const edit = (p: Product) =>
    setForm({ id: p.id, name: p.name, description: p.description ?? "", price: String(p.price), category_id: p.category_id ?? "", image_url: p.image_url ?? "", is_available: p.is_available });

  return (
    <div className="p-4 md:p-6">
      {/* Ringkasan */}
      <div className="grid grid-cols-3 gap-3">
        <Mini label="Total menu" value={products.length} />
        <Mini label="Kategori" value={categories.length} />
        <Mini label="Lagi habis" value={soldOut} tone={soldOut ? "warn" : undefined} />
      </div>

      {/* Toolbar */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="flex flex-1 items-center gap-2.5 rounded-2xl bg-surface px-4 py-2.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
          <Search size={18} className="text-ink-3" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari menu…" className="w-full bg-transparent text-sm outline-none placeholder:text-ink-3" />
          {query && <button onClick={() => setQuery("")} className="text-ink-3"><X size={16} /></button>}
        </label>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setCatOpen(true)}><Tags size={16} />Kategori</Button>
          <Button onClick={() => setForm({ ...emptyForm, category_id: cat !== "all" && cat !== "none" ? cat : "" })}><Plus size={16} />Tambah menu</Button>
        </div>
      </div>
      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
        {[{ id: "all", name: "Semua", n: products.length }, ...categories.map((c) => ({ id: c.id, name: c.name, n: products.filter((p) => p.category_id === c.id).length })), ...(noCat ? [{ id: "none", name: "Tanpa kategori", n: noCat }] : [])].map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${cat === c.id ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>
            {c.name} <span className={cat === c.id ? "text-white/70" : "text-ink-3"}>{c.n}</span>
          </button>
        ))}
      </div>

      {/* Grid menu */}
      {loading ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-[var(--radius-card)] bg-line" />)}
        </div>
      ) : visible.length === 0 ? (
        <Empty icon={<UtensilsCrossed size={24} />} title={query ? "Menu gak ketemu" : "Belum ada menu"} body={query ? "Coba kata lain." : "Klik “Tambah menu” untuk mulai."} />
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {visible.map((p) => (
            <li key={p.id} className="group flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-line transition hover:shadow-lg hover:shadow-ink/5">
              <button onClick={() => edit(p)} className="relative block text-left">
                <ProductImage src={p.image_url} alt={p.name} sizes="(max-width: 640px) 50vw, 240px" className={`aspect-[4/3] w-full ${!p.is_available ? "opacity-50 grayscale" : ""}`} />
                <span className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-surface/90 text-ink-2 opacity-0 shadow-md backdrop-blur transition group-hover:opacity-100"><Pencil size={14} /></span>
                {!p.image_url && <span className="absolute bottom-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-bold text-accent">Belum ada foto</span>}
              </button>
              <div className="flex flex-1 flex-col p-3">
                <button onClick={() => edit(p)} className="text-left">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</p>
                  <p className="tabular mt-0.5 text-sm font-bold text-ink-2">{rupiah(p.price)}</p>
                </button>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <span className={`text-xs font-bold ${p.is_available ? "text-primary-strong" : "text-ink-3"}`}>{p.is_available ? "Tersedia" : "Habis"}</span>
                  <Switch checked={p.is_available} onChange={() => toggle(p)} label={`Ketersediaan ${p.name}`} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {form && (
        <ProductEditor
          outletId={outletId}
          initial={form}
          categories={categories}
          nextSort={products.length + 1}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); load(); }}
        />
      )}
      {catOpen && <CategoryManager outletId={outletId} categories={categories} products={products} onClose={() => setCatOpen(false)} onChanged={load} />}
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: number; tone?: "warn" }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line">
      <p className="text-xs font-semibold text-ink-3">{label}</p>
      <p className={`tabular mt-1 text-2xl font-extrabold tracking-tight ${tone === "warn" ? "text-warn" : ""}`}>{value}</p>
    </div>
  );
}

/** Panel samping untuk tambah/ubah menu, termasuk upload foto. */
function ProductEditor({ outletId, initial, categories, nextSort, onClose, onSaved }: {
  outletId: string; initial: Form; categories: Category[]; nextSort: number; onClose: () => void; onSaved: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function upload(file: File) {
    if (!file.type.startsWith("image/")) return toast("File harus gambar (JPG/PNG/WebP)", "error");
    setUploading(true);
    try {
      const blob = await compress(file);
      const path = `${outletId}/${crypto.randomUUID()}.jpg`;
      const sb = supabase();
      const { error } = await sb.storage.from("produk").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw error;
      const { data } = sb.storage.from("produk").getPublicUrl(path);
      set({ image_url: data.publicUrl });
      toast("Foto terupload, jangan lupa simpan");
    } catch (e) {
      toast(errMsg(e), "error");
    }
    setUploading(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const price = Number(form.price.replace(/\D/g, "")) || 0;
    if (!form.name.trim()) return toast("Nama menu wajib diisi", "error");
    if (price <= 0) return toast("Harga harus lebih dari 0", "error");
    setBusy(true);
    const row = {
      outlet_id: outletId,
      name: form.name.trim(),
      description: form.description.trim() || null,
      price,
      category_id: form.category_id || null,
      image_url: form.image_url.trim() || null,
      is_available: form.is_available,
    };
    const sb = supabase();
    const { error } = form.id
      ? await sb.from("products").update(row).eq("id", form.id)
      : await sb.from("products").insert({ ...row, sort_order: nextSort });
    setBusy(false);
    if (error) return toast(errMsg(error), "error");
    // Hapus foto lama di storage kalau sudah diganti (foto bawaan /menu/... tidak disentuh)
    if (initial.image_url && initial.image_url !== row.image_url) removeStoredPhoto(initial.image_url);
    toast(form.id ? "Menu diperbarui" : "Menu ditambahkan");
    onSaved();
  }

  async function remove() {
    const ok = await confirmDialog({ title: `Hapus ${initial.name}?`, body: "Menu akan hilang dari daftar. Riwayat pesanan lama tetap aman.", confirmText: "Hapus", danger: true });
    if (!ok) return;
    const { error } = await supabase().from("products").delete().eq("id", initial.id);
    if (error) return toast(errMsg(error), "error");
    if (initial.image_url) removeStoredPhoto(initial.image_url);
    toast("Menu dihapus");
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <form onSubmit={save} className="relative flex h-full w-full max-w-md animate-slide-in flex-col bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-extrabold tracking-tight">{form.id ? "Ubah menu" : "Tambah menu"}</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="grid h-9 w-9 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={18} /></button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Foto */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
            className={`relative overflow-hidden rounded-2xl ring-2 ring-dashed transition ${drag ? "ring-primary" : "ring-transparent"}`}
          >
            {form.image_url ? (
              <div className="relative">
                <ProductImage src={form.image_url} alt={form.name || "Foto menu"} sizes="448px" className="aspect-[4/3] w-full" />
                <div className="absolute inset-x-0 bottom-0 flex gap-2 bg-gradient-to-t from-ink/60 to-transparent p-3 pt-10">
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-xs font-bold shadow"><ImagePlus size={14} />Ganti foto</button>
                  <button type="button" onClick={() => set({ image_url: "" })} className="flex items-center gap-1.5 rounded-full bg-surface/90 px-3.5 py-2 text-xs font-bold text-danger shadow"><Trash2 size={14} />Hapus</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-canvas text-ink-3 transition hover:border-primary hover:text-primary">
                <ImagePlus size={32} strokeWidth={1.5} />
                <span className="text-sm font-bold">Upload foto menu</span>
                <span className="text-xs">Klik atau tarik file ke sini · JPG/PNG</span>
              </button>
            )}
            {uploading && (
              <div className="absolute inset-0 grid place-items-center bg-surface/80 backdrop-blur-sm">
                <span className="flex items-center gap-2 text-sm font-bold"><Loader2 size={18} className="animate-spin text-primary" />Mengupload…</span>
              </div>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </div>

          <Field label="Nama menu">
            <input required value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Contoh: Es Kopi Susu Aren" className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Harga">
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">Rp</span>
                <input
                  required inputMode="numeric"
                  value={form.price ? Number(form.price.replace(/\D/g, "")).toLocaleString("id-ID") : ""}
                  onChange={(e) => set({ price: e.target.value.replace(/\D/g, "").slice(0, 9) })}
                  placeholder="22.000"
                  className={`${inputCls} tabular pl-10`}
                />
              </div>
            </Field>
            <Field label="Kategori">
              <select value={form.category_id} onChange={(e) => set({ category_id: e.target.value })} className={inputCls}>
                <option value="">Tanpa kategori</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Deskripsi" hint="Opsional. Tampil di detail menu customer.">
            <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} rows={3} placeholder="Espresso, susu segar, gula aren asli…" className={`${inputCls} resize-none`} />
          </Field>
          <div className="flex items-center justify-between rounded-2xl bg-canvas p-4">
            <div>
              <p className="text-sm font-bold">Tersedia</p>
              <p className="text-xs text-ink-3">Matikan kalau stok lagi habis</p>
            </div>
            <Switch checked={form.is_available} onChange={(v) => set({ is_available: v })} label="Tersedia" />
          </div>
        </div>

        <footer className="flex gap-2 border-t border-line p-4">
          {form.id && <Button type="button" variant="danger" onClick={remove}><Trash2 size={16} />Hapus</Button>}
          <Button type="submit" disabled={busy || uploading} className="flex-1 py-3">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {busy ? "Menyimpan…" : "Simpan"}
          </Button>
        </footer>
      </form>
    </div>
  );
}

/** Kelola kategori: tambah, ganti nama, hapus. */
function CategoryManager({ outletId, categories, products, onClose, onChanged }: {
  outletId: string; categories: Category[]; products: Product[]; onClose: () => void; onChanged: () => void;
}) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase().from("categories").insert({ outlet_id: outletId, name: name.trim(), sort_order: categories.length + 1 });
    if (error) return toast(errMsg(error), "error");
    setName("");
    toast("Kategori ditambahkan");
    onChanged();
  }
  async function rename(c: Category) {
    const n = editName.trim();
    setEditing(null);
    if (!n || n === c.name) return;
    const { error } = await supabase().from("categories").update({ name: n }).eq("id", c.id);
    if (error) return toast(errMsg(error), "error");
    onChanged();
  }
  async function remove(c: Category) {
    const n = products.filter((p) => p.category_id === c.id).length;
    const ok = await confirmDialog({ title: `Hapus kategori ${c.name}?`, body: n ? `${n} menu di dalamnya tetap ada, tapi jadi tanpa kategori.` : undefined, confirmText: "Hapus", danger: true });
    if (!ok) return;
    const { error } = await supabase().from("categories").delete().eq("id", c.id);
    if (error) return toast(errMsg(error), "error");
    toast("Kategori dihapus");
    onChanged();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-md animate-rise rounded-[1.5rem] bg-surface shadow-2xl">
        <header className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-lg font-extrabold tracking-tight">Kategori</h2>
          <button onClick={onClose} aria-label="Tutup" className="grid h-9 w-9 place-items-center rounded-full bg-canvas text-ink-2 hover:bg-line"><X size={18} /></button>
        </header>
        <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto px-6">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2 py-2.5">
              {editing === c.id ? (
                <input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} onBlur={() => rename(c)} onKeyDown={(e) => e.key === "Enter" && rename(c)} className={inputCls} />
              ) : (
                <>
                  <span className="flex-1 font-semibold">{c.name}</span>
                  <span className="text-xs text-ink-3">{products.filter((p) => p.category_id === c.id).length} menu</span>
                  <button onClick={() => { setEditing(c.id); setEditName(c.name); }} aria-label={`Ganti nama ${c.name}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-canvas hover:text-ink"><Pencil size={14} /></button>
                  <button onClick={() => remove(c)} aria-label={`Hapus ${c.name}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={14} /></button>
                </>
              )}
            </li>
          ))}
          {categories.length === 0 && <li className="py-6 text-center text-sm text-ink-3">Belum ada kategori</li>}
        </ul>
        <form onSubmit={add} className="flex gap-2 border-t border-line p-4">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kategori baru, contoh: Non-Coffee" className={inputCls} />
          <Button type="submit"><Plus size={16} />Tambah</Button>
        </form>
      </div>
    </div>
  );
}

/** Perkecil foto di browser (maks 1000px, JPEG 82%) supaya cepat di HP customer. */
async function compress(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal memproses foto"))), "image/jpeg", 0.82));
}

function removeStoredPhoto(url: string) {
  const marker = "/storage/v1/object/public/produk/";
  const i = url.indexOf(marker);
  if (i < 0) return;
  supabase().storage.from("produk").remove([url.slice(i + marker.length)]);
}
