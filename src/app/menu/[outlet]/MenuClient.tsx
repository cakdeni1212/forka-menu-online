"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search, ShoppingBag, MapPin, QrCode, X, ArrowRight, Loader2, BookOpen } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import { OUTLET_COLS, tableName, type CartLine, type Category, type Outlet, type Product } from "@/lib/types";
import { ProductImage } from "@/components/ProductImage";
import { Sheet, Stepper } from "@/components/ui/Sheet";

// id & label null = QR umum outlet (bukan meja)
type TableInfo = { id: string | null; label: string | null; area: string | null; outlet_id: string; outlet_slug: string };
type Section = { id: string; name: string; items: Product[] };

function sapaan() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Jakarta" }));
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 18) return "Selamat sore";
  return "Selamat malam";
}

export default function MenuClient({ outletSlug }: { outletSlug: string }) {
  const router = useRouter();
  const mejaToken = useSearchParams().get("meja");

  const [outlet, setOutlet] = useState<Outlet | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [table, setTable] = useState<TableInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState<string>("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [detail, setDetail] = useState<Product | null>(null);
  const [showCart, setShowCart] = useState(false);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data: o, error: oe } = await sb.from("outlets").select(OUTLET_COLS).eq("slug", outletSlug).maybeSingle();
      if (oe || !o) {
        setError(oe ? errMsg(oe) : "Outlet tidak ditemukan");
        setLoading(false);
        return;
      }
      setOutlet(o);
      const [c, p] = await Promise.all([
        sb.from("categories").select("*").eq("outlet_id", o.id).order("sort_order"),
        sb.from("products").select("*").eq("outlet_id", o.id).order("sort_order"),
      ]);
      setCategories(c.data ?? []);
      setProducts(p.data ?? []);

      if (mejaToken) {
        const { data: t } = await sb.rpc("get_table_by_token", { p_token: mejaToken });
        if (t && t.outlet_id === o.id) setTable(t);
        else setError("QR tidak valid. Kamu tetap bisa lihat menu, tapi pesan langsung ke kasir ya.");
      }
      setLoading(false);
    })();
  }, [outletSlug, mejaToken]);

  // Kelompokkan produk per kategori; saat mencari, tampilkan semua yang cocok
  const sections = useMemo<Section[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (p: Product) => !q || p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q);
    const out: Section[] = categories.map((c) => ({ id: c.id, name: c.name, items: products.filter((p) => p.category_id === c.id && match(p)) }));
    const lain = products.filter((p) => !p.category_id && match(p));
    if (lain.length) out.push({ id: "lain", name: "Lainnya", items: lain });
    return out.filter((s) => s.items.length > 0);
  }, [categories, products, query]);

  const qtyOf = (id: string) => cart.find((l) => l.product.id === id)?.qty ?? 0;
  const total = cart.reduce((s, l) => s + l.product.price * l.qty, 0);
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const canOrder = !!table;

  const setLine = useCallback((p: Product, qty: number, note?: string) => {
    setCart((c) => {
      qty = Math.max(0, Math.min(99, qty));
      const i = c.findIndex((l) => l.product.id === p.id);
      if (qty === 0) return c.filter((l) => l.product.id !== p.id);
      if (i < 0) return [...c, { product: p, qty, note: note ?? "" }];
      return c.map((l, j) => (j === i ? { ...l, qty, note: note ?? l.note } : l));
    });
  }, []);

  // Tab kategori mengikuti posisi scroll
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const scrollingTo = useRef(false);
  useEffect(() => {
    if (!sections.length) return;
    setActiveCat((a) => (sections.some((s) => s.id === a) ? a : sections[0].id));
    const obs = new IntersectionObserver(
      (entries) => {
        if (scrollingTo.current) return;
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActiveCat(top.target.id.replace("sec-", ""));
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    sections.forEach((s) => sectionRefs.current[s.id] && obs.observe(sectionRefs.current[s.id]!));
    return () => obs.disconnect();
  }, [sections]);
  useEffect(() => {
    tabRefs.current[activeCat]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [activeCat]);

  function jumpTo(id: string) {
    setActiveCat(id);
    scrollingTo.current = true;
    const el = sectionRefs.current[id];
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 112, behavior: "smooth" });
    setTimeout(() => (scrollingTo.current = false), 700);
  }

  if (loading) return <MenuSkeleton />;
  if (!outlet) return <p className="p-6 text-danger">{error}</p>;

  return (
    <main className="mx-auto min-h-dvh max-w-md pb-36">
      {/* Header */}
      <header className="px-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-extrabold tracking-tight">forka<span className="text-accent">.</span></span>
          {table ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink-2 ring-1 ring-line">
              <MapPin size={13} className="text-accent" />
              {table.label ? tableName({ label: table.label, area: table.area }) : "Pesan dari HP"}
            </span>
          ) : null}
        </div>
        <p className="mt-6 text-sm text-ink-3">{sapaan()} 👋</p>
        <h1 className="mt-0.5 text-[28px] font-extrabold leading-tight tracking-tight">Mau ngopi apa<br />hari ini?</h1>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm text-ink-2">{outlet.name}</p>
          <Link
            href={`/menu/${outletSlug}/buku${mejaToken ? `?meja=${encodeURIComponent(mejaToken)}` : ""}`}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-xs font-bold text-primary-strong ring-1 ring-line transition hover:ring-primary active:scale-95"
          >
            <BookOpen size={14} />Lihat buku menu
          </Link>
        </div>

        <label className="mt-5 flex items-center gap-2.5 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line transition focus-within:ring-2 focus-within:ring-primary">
          <Search size={18} className="text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari latte, matcha, nasi..."
            className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          />
          {query && <button aria-label="Hapus pencarian" onClick={() => setQuery("")} className="text-ink-3"><X size={16} /></button>}
        </label>

        {!canOrder && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-accent-soft p-3.5 text-sm text-ink-2">
            <QrCode size={20} className="mt-0.5 shrink-0 text-accent" />
            <p>{error || "Mau pesan dari HP? Scan QR di meja atau di kasir. Di sini kamu tetap bisa lihat menu."}</p>
          </div>
        )}
      </header>

      {/* Tab kategori */}
      <nav className="sticky top-0 z-20 border-b border-line/70 bg-canvas/90 backdrop-blur-md">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-5 py-3">
          {sections.map((s) => (
            <button
              key={s.id}
              ref={(el) => { tabRefs.current[s.id] = el; }}
              onClick={() => jumpTo(s.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                activeCat === s.id ? "bg-primary text-white" : "text-ink-2 hover:bg-surface"
              }`}
            >
              {s.name}
              <span className={`ml-1.5 text-xs ${activeCat === s.id ? "text-white/60" : "text-ink-3"}`}>{s.items.length}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Daftar menu */}
      {sections.length === 0 && (
        <div className="px-5 py-16 text-center">
          <p className="text-4xl">🔍</p>
          <p className="mt-3 font-semibold">Gak ketemu “{query}”</p>
          <p className="mt-1 text-sm text-ink-3">Coba kata lain, misal “kopi” atau “ayam”.</p>
        </div>
      )}
      {sections.map((s, si) => (
        <section key={s.id} id={`sec-${s.id}`} ref={(el) => { sectionRefs.current[s.id] = el; }} className="px-5 pt-6">
          <h2 className="mb-3 text-lg font-bold tracking-tight">{s.name}</h2>
          <ul className="grid grid-cols-2 gap-3">
            {s.items.map((p, i) => (
              <ProductCard
                key={p.id}
                p={p}
                qty={qtyOf(p.id)}
                canOrder={canOrder}
                priority={si === 0 && i < 4}
                delay={si === 0 ? i * 40 : 0}
                onOpen={() => setDetail(p)}
                onQty={(n) => setLine(p, n)}
              />
            ))}
          </ul>
        </section>
      ))}

      {/* Bar keranjang */}
      {canOrder && count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            onClick={() => setShowCart(true)}
            className="flex w-full animate-rise items-center gap-3 rounded-2xl bg-primary px-4 py-3.5 text-white shadow-[0_12px_32px_-8px_rgba(22,20,18,0.5)] transition active:scale-[0.98]"
          >
            <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-white/10">
              <ShoppingBag size={20} />
              <span key={count} className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 animate-pop place-items-center rounded-full bg-accent px-1 text-[11px] font-bold">{count}</span>
            </span>
            <span className="flex-1 text-left">
              <span className="block text-xs text-white/60">Total</span>
              <span className="tabular block font-bold">{rupiah(total)}</span>
            </span>
            <span className="flex items-center gap-1 text-sm font-semibold">Lihat pesanan <ArrowRight size={16} /></span>
          </button>
        </div>
      )}

      <ProductSheet
        p={detail}
        line={detail ? cart.find((l) => l.product.id === detail.id) : undefined}
        canOrder={canOrder}
        onClose={() => setDetail(null)}
        onSave={(qty, note) => {
          if (detail) setLine(detail, qty, note);
          setDetail(null);
        }}
      />

      <CartSheet
        open={showCart}
        onClose={() => setShowCart(false)}
        cart={cart}
        total={total}
        tableToken={mejaToken}
        areas={table && !table.id ? outlet.seating_areas ?? [] : []}
        onQty={(p, n) => setLine(p, n)}
        onNote={(p, note) => setLine(p, qtyOf(p.id), note)}
        onPlaced={(id) => router.push(`/pesanan/${id}`)}
      />
    </main>
  );
}

function ProductCard({ p, qty, canOrder, priority, delay, onOpen, onQty }: {
  p: Product; qty: number; canOrder: boolean; priority: boolean; delay: number; onOpen: () => void; onQty: (n: number) => void;
}) {
  const soldOut = !p.is_available;
  return (
    <li className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
      <div className={`group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-surface transition hover:shadow-lg hover:shadow-ink/5 ${qty > 0 ? "ring-2 ring-primary" : "ring-1 ring-line"}`}>
        <div className="relative">
          <button onClick={onOpen} className="block w-full" aria-label={`Lihat ${p.name}`}>
            <ProductImage
              src={p.image_url}
              alt={p.name}
              sizes="(max-width: 448px) 50vw, 220px"
              priority={priority}
              className={`aspect-square w-full transition duration-500 group-hover:scale-[1.03] ${soldOut ? "grayscale" : ""}`}
            />
          </button>
          {soldOut && <span className="absolute left-2.5 top-2.5 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">Habis</span>}
          {canOrder && !soldOut && (
            <div className="absolute bottom-2 right-2">
              {qty > 0 ? (
                <div className="rounded-full bg-surface/95 shadow-md backdrop-blur"><Stepper size="sm" value={qty} onChange={onQty} /></div>
              ) : (
                <button
                  onClick={() => onQty(1)}
                  aria-label={`Tambah ${p.name}`}
                  className="grid h-9 w-9 place-items-center rounded-full bg-surface text-xl font-semibold text-ink shadow-md transition hover:scale-105 active:scale-90"
                >
                  +
                </button>
              )}
            </div>
          )}
        </div>
        <button onClick={onOpen} className="flex-1 px-3 pb-3 pt-2.5 text-left">
          <p className={`line-clamp-2 text-sm font-semibold leading-snug ${soldOut ? "text-ink-3" : ""}`}>{p.name}</p>
          <p className="tabular mt-1 text-sm font-bold text-ink-2">{rupiah(p.price)}</p>
        </button>
      </div>
    </li>
  );
}

function ProductSheet({ p, line, canOrder, onClose, onSave }: {
  p: Product | null; line?: CartLine; canOrder: boolean; onClose: () => void; onSave: (qty: number, note: string) => void;
}) {
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (p) {
      setQty(line?.qty ?? 1);
      setNote(line?.note ?? "");
    }
    // hanya saat produk yang dibuka berganti
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id]);

  if (!p) return null;
  const soldOut = !p.is_available;
  return (
    <Sheet
      open
      onClose={onClose}
      footer={
        canOrder && !soldOut ? (
          <div className="flex items-center gap-3">
            <Stepper value={qty} onChange={(n) => setQty(Math.max(line ? 0 : 1, Math.min(99, n)))} />
            <button onClick={() => onSave(qty, note)} className="flex-1 rounded-2xl bg-primary py-3.5 text-[15px] font-bold text-white transition active:scale-[0.98]">
              {line && qty === 0 ? "Hapus dari pesanan" : `${line ? "Simpan" : "Tambah"} · ${rupiah(p.price * qty)}`}
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="px-5 pt-3">
        <ProductImage src={p.image_url} alt={p.name} sizes="448px" className="aspect-[4/3] w-full rounded-2xl" />
        <div className="mt-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-extrabold leading-tight tracking-tight">{p.name}</h2>
          <p className="tabular shrink-0 text-lg font-bold">{rupiah(p.price)}</p>
        </div>
        {p.description && <p className="mt-2 text-sm leading-relaxed text-ink-2">{p.description}</p>}
        {soldOut && <p className="mt-3 inline-block rounded-full bg-danger-soft px-3 py-1 text-xs font-semibold text-danger">Lagi habis</p>}
        {canOrder && !soldOut && (
          <label className="mt-5 block pb-4">
            <span className="text-sm font-semibold">Catatan <span className="font-normal text-ink-3">(opsional)</span></span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Less sugar, less ice, pedas..."
              maxLength={120}
              className="mt-2 w-full rounded-xl bg-canvas px-4 py-3 text-sm outline-none ring-1 ring-line focus:ring-2 focus:ring-primary"
            />
          </label>
        )}
        {!canOrder && <p className="py-5 text-sm text-ink-3">Scan QR di meja atau di kasir untuk pesan dari HP.</p>}
      </div>
    </Sheet>
  );
}

function CartSheet({ open, onClose, cart, total, tableToken, areas, onQty, onNote, onPlaced }: {
  open: boolean; onClose: () => void; cart: CartLine[]; total: number; tableToken: string | null; areas: string[];
  onQty: (p: Product, n: number) => void; onNote: (p: Product, note: string) => void; onPlaced: (orderId: string) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [area, setArea] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");

  // Simpan nama & HP customer di HP-nya supaya order berikutnya tidak perlu ngetik ulang
  useEffect(() => {
    setName(localStorage.getItem("forka_nama") ?? "");
    setPhone(localStorage.getItem("forka_hp") ?? "");
  }, []);
  useEffect(() => {
    if (open && cart.length === 0) onClose();
  }, [open, cart.length, onClose]);

  async function submit() {
    if (!tableToken || cart.length === 0) return;
    if (!name.trim()) {
      setErr("Isi nama dulu ya, biar kasir gampang manggil");
      return;
    }
    if (areas.length > 0 && !area) {
      setErr("Pilih kamu duduk di lantai berapa ya");
      return;
    }
    setErr("");
    setSending(true);
    localStorage.setItem("forka_nama", name.trim());
    localStorage.setItem("forka_hp", phone.trim());
    const { data, error } = await supabase().rpc("place_qr_order", {
      p_table_token: tableToken,
      p_items: cart.map((l) => ({ product_id: l.product.id, qty: l.qty, note: l.note })),
      p_customer_name: name,
      p_customer_phone: phone,
      p_note: note,
      p_area: areas.length > 0 ? area : null,
    });
    if (error) {
      setSending(false);
      setErr(errMsg(error));
      return;
    }
    onPlaced(data.id);
  }

  const field = "w-full rounded-xl bg-surface px-4 py-3 text-[15px] outline-none ring-1 ring-line placeholder:text-ink-3 focus:ring-2 focus:ring-primary";
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Pesanan kamu"
      footer={
        <>
          {err && <p className="mb-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
          <button
            onClick={submit}
            disabled={sending}
            className="flex w-full items-center justify-between rounded-2xl bg-primary px-5 py-4 text-white transition active:scale-[0.98] disabled:opacity-70"
          >
            <span className="font-bold">{sending ? "Mengirim..." : "Kirim pesanan"}</span>
            {sending ? <Loader2 size={18} className="animate-spin" /> : <span className="tabular font-bold">{rupiah(total)}</span>}
          </button>
          <p className="mt-2.5 text-center text-xs leading-relaxed text-ink-3">Kamu akan dapat nomor antrian. Sebut nama/nomor ke kasir, lalu bayar tunai atau QRIS.</p>
        </>
      }
    >
      <ul className="divide-y divide-line px-5">
        {cart.map((l) => (
          <li key={l.product.id} className="flex gap-3 py-3.5">
            <ProductImage src={l.product.image_url} alt={l.product.name} sizes="64px" className="h-16 w-16 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug">{l.product.name}</p>
                <p className="tabular shrink-0 text-sm font-bold">{rupiah(l.product.price * l.qty)}</p>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Stepper size="sm" value={l.qty} onChange={(n) => onQty(l.product, n)} />
                <input
                  value={l.note}
                  onChange={(e) => onNote(l.product, e.target.value)}
                  placeholder="+ catatan"
                  maxLength={120}
                  className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-xs text-ink-2 outline-none placeholder:text-ink-3 focus:bg-canvas"
                />
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="space-y-2.5 bg-canvas px-5 py-5">
        <p className="text-sm font-bold">Data pemesan</p>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama kamu *" maxLength={60} className={field} />
        {areas.length > 0 && (
          <div className="pt-1">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><MapPin size={14} className="text-primary" />Duduk di mana? <span className="text-danger">*</span></p>
            <div className="grid grid-cols-2 gap-2">
              {areas.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => { setArea(a); setErr(""); }}
                  className={`rounded-xl py-3 text-[15px] font-bold transition active:scale-[0.97] ${area === a ? "bg-primary text-white shadow-md shadow-primary/25" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-primary"}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        )}
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="No. HP (opsional, buat kumpulin poin)" inputMode="tel" maxLength={20} className={field} />
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan untuk kasir (opsional)" maxLength={300} rows={2} className={`${field} resize-none`} />
      </div>
    </Sheet>
  );
}

function MenuSkeleton() {
  return (
    <main className="mx-auto max-w-md animate-pulse px-5 pt-6">
      <div className="h-4 w-16 rounded bg-line" />
      <div className="mt-8 h-3 w-24 rounded bg-line" />
      <div className="mt-2 h-8 w-56 rounded bg-line" />
      <div className="mt-6 h-12 rounded-2xl bg-line" />
      <div className="mt-6 flex gap-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-9 w-20 rounded-full bg-line" />)}</div>
      <div className="mt-6 grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[3/4] rounded-[var(--radius-card)] bg-line" />)}
      </div>
    </main>
  );
}
