"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ShoppingBag, Trash2, Loader2, X, ChevronUp } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import type { CartLine, Category, Product } from "@/lib/types";
import { ProductImage } from "@/components/ProductImage";
import { Stepper } from "@/components/ui/Sheet";

/** Order langsung di kasir (walk-in): grid menu berfoto + keranjang di kanan. */
export function PosOrder({ outletId, onCreated }: { outletId: string; onCreated: (id: string) => void }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [cartOpen, setCartOpen] = useState(false); // HP: keranjang dibuka dari bawah

  useEffect(() => {
    const sb = supabase();
    sb.from("categories").select("*").eq("outlet_id", outletId).order("sort_order").then(({ data }) => setCategories(data ?? []));
    sb.from("products").select("*").eq("outlet_id", outletId).order("sort_order").then(({ data }) => setProducts(data ?? []));
  }, [outletId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const catIdx = (id: string | null) => { const i = categories.findIndex((c) => c.id === id); return i < 0 ? 999 : i; };
    return products
      .filter((p) => (cat === "all" || p.category_id === cat) && (!q || p.name.toLowerCase().includes(q)))
      .sort((a, b) => catIdx(a.category_id) - catIdx(b.category_id) || a.sort_order - b.sort_order);
  }, [products, categories, cat, query]);

  const total = cart.reduce((s, l) => s + l.product.price * l.qty, 0);
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const qtyOf = (id: string) => cart.find((l) => l.product.id === id)?.qty ?? 0;
  const add = (p: Product) =>
    setCart((c) => (c.some((l) => l.product.id === p.id) ? c.map((l) => (l.product.id === p.id ? { ...l, qty: Math.min(99, l.qty + 1) } : l)) : [...c, { product: p, qty: 1, note: "" }]));
  const setQty = (id: string, q: number) =>
    setCart((c) => (q <= 0 ? c.filter((l) => l.product.id !== id) : c.map((l) => (l.product.id === id ? { ...l, qty: Math.min(99, q) } : l))));
  const setNote = (id: string, note: string) => setCart((c) => c.map((l) => (l.product.id === id ? { ...l, note } : l)));

  async function submit() {
    setBusy(true);
    setErr("");
    const { data, error } = await supabase().rpc("place_pos_order", {
      p_outlet_id: outletId,
      p_items: cart.map((l) => ({ product_id: l.product.id, qty: l.qty, note: l.note })),
      p_customer_name: name,
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    setCart([]);
    setName("");
    setCartOpen(false);
    onCreated(data.id);
  }

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <h2 className="text-lg font-extrabold tracking-tight">Pesanan <span className="text-ink-3">{count > 0 && `· ${count}`}</span></h2>
        {cart.length > 0 && (
          <button onClick={() => setCart([])} className="flex items-center gap-1 text-xs font-semibold text-ink-3 hover:text-danger"><Trash2 size={14} />Kosongkan</button>
        )}
        <button onClick={() => setCartOpen(false)} className="text-ink-3 lg:hidden" aria-label="Tutup"><X size={20} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        {cart.length === 0 ? (
          <div className="grid h-full min-h-40 place-items-center text-center">
            <div>
              <ShoppingBag size={32} className="mx-auto text-line" />
              <p className="mt-2 text-sm text-ink-3">Tap menu di kiri untuk menambahkan.</p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {cart.map((l) => (
              <li key={l.product.id} className="animate-fade-in py-3">
                <div className="flex gap-3">
                  <ProductImage src={l.product.image_url} alt={l.product.name} sizes="48px" className="h-12 w-12 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{l.product.name}</p>
                      <p className="tabular shrink-0 text-sm font-bold">{rupiah(l.product.price * l.qty)}</p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <Stepper size="sm" value={l.qty} onChange={(n) => setQty(l.product.id, n)} />
                      <input value={l.note} onChange={(e) => setNote(l.product.id, e.target.value)} placeholder="+ catatan" maxLength={120} className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-xs text-ink-2 outline-none placeholder:text-ink-3 focus:bg-canvas" />
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-3 border-t border-line p-5">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama customer (opsional)" className="w-full rounded-xl bg-canvas px-4 py-3 text-sm outline-none ring-1 ring-line placeholder:text-ink-3 focus:ring-2 focus:ring-primary" />
        {err && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
        <button onClick={submit} disabled={busy || cart.length === 0} className="flex w-full items-center justify-between rounded-2xl bg-primary px-5 py-4 text-white transition active:scale-[0.98] disabled:opacity-40">
          <span className="flex items-center gap-2 font-bold">{busy && <Loader2 size={18} className="animate-spin" />}{busy ? "Menyimpan…" : "Lanjut bayar"}</span>
          <span className="tabular text-lg font-extrabold">{rupiah(total)}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[1fr_380px]">
      <section className="p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex flex-1 items-center gap-2.5 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
            <Search size={18} className="text-ink-3" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari menu…" className="w-full bg-transparent outline-none placeholder:text-ink-3" />
            {query && <button onClick={() => setQuery("")} className="text-ink-3"><X size={16} /></button>}
          </label>
        </div>
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          {[{ id: "all", name: "Semua" }, ...categories].map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${cat === c.id ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>
              {c.name}
            </button>
          ))}
        </div>

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {visible.map((p) => {
            const q = qtyOf(p.id);
            return (
              <li key={p.id}>
                <button
                  disabled={!p.is_available}
                  onClick={() => add(p)}
                  className={`group relative flex h-full w-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-surface text-left transition active:scale-[0.97] disabled:cursor-not-allowed ${q > 0 ? "ring-2 ring-primary" : "ring-1 ring-line hover:ring-ink-3"}`}
                >
                  <ProductImage src={p.image_url} alt={p.name} sizes="(max-width: 640px) 50vw, 200px" className={`aspect-[4/3] w-full ${!p.is_available ? "opacity-40 grayscale" : ""}`} />
                  {q > 0 && <span key={q} className="absolute right-2 top-2 grid h-7 min-w-7 animate-pop place-items-center rounded-full bg-primary px-1.5 text-sm font-bold text-white shadow-md">{q}</span>}
                  {!p.is_available && <span className="absolute left-2 top-2 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-white">Habis</span>}
                  <div className="p-3">
                    <p className={`line-clamp-2 text-sm font-semibold leading-snug ${!p.is_available ? "text-ink-3" : ""}`}>{p.name}</p>
                    <p className="tabular mt-1 text-sm font-bold text-ink-2">{rupiah(p.price)}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        {visible.length === 0 && <p className="py-16 text-center text-sm text-ink-3">Menu gak ketemu.</p>}
      </section>

      {/* Keranjang: panel kanan di tablet/desktop */}
      <aside className="sticky top-[61px] hidden h-[calc(100dvh-61px)] border-l border-line bg-surface lg:block">{cartPanel}</aside>

      {/* HP: bar ringkas + panel dari bawah */}
      {count > 0 && !cartOpen && (
        <button onClick={() => setCartOpen(true)} className="fixed inset-x-4 bottom-20 z-20 flex animate-rise items-center justify-between rounded-2xl bg-primary px-5 py-4 text-white shadow-xl md:bottom-4 md:left-[104px] lg:hidden">
          <span className="flex items-center gap-2 font-bold"><ChevronUp size={18} />{count} item</span>
          <span className="tabular font-extrabold">{rupiah(total)}</span>
        </button>
      )}
      {cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setCartOpen(false)} />
          <div className="relative h-[85dvh] w-full animate-sheet-up overflow-hidden rounded-t-[1.75rem] bg-surface">{cartPanel}</div>
        </div>
      )}
    </div>
  );
}
