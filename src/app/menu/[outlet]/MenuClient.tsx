"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search, ShoppingCart, MapPin, QrCode, X, ArrowRight, Loader2, BookOpen, Check, UtensilsCrossed, ReceiptText, UserRound } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah } from "@/lib/format";
import { OUTLET_COLS, tableName, type CartLine, type Category, type Outlet, type Product } from "@/lib/types";
import { ProductImage } from "@/components/ProductImage";
import { Sheet, Stepper } from "@/components/ui/Sheet";

// id & label null = QR umum outlet (bukan meja)
type TableInfo = { id: string | null; label: string | null; area: string | null; outlet_id: string; outlet_slug: string };

type Tab = "pesan" | "keranjang" | "tiket" | "akun";
const TABS: { key: Tab; label: string; icon: typeof UtensilsCrossed }[] = [
  { key: "pesan", label: "Pesan", icon: UtensilsCrossed },
  { key: "keranjang", label: "Keranjang", icon: ShoppingCart },
  { key: "tiket", label: "Tiket", icon: ReceiptText },
  { key: "akun", label: "Akun", icon: UserRound },
];

export default function MenuClient({ outletSlug }: { outletSlug: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const mejaToken = params.get("meja");

  const [outlet, setOutlet] = useState<Outlet | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [table, setTable] = useState<TableInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [tab, setTabState] = useState<Tab>((params.get("tab") as Tab) || "pesan");
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [detail, setDetail] = useState<Product | null>(null);

  const setTab = (t: Tab) => {
    setTabState(t);
    window.scrollTo({ top: 0 });
  };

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

  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const idx = (id: string | null) => { const i = categories.findIndex((c) => c.id === id); return i < 0 ? 999 : i; };
    return products
      .filter((p) => (cat === "all" || p.category_id === cat) && (!q || p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q)))
      .sort((a, b) => idx(a.category_id) - idx(b.category_id) || a.sort_order - b.sort_order);
  }, [products, categories, cat, query]);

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

  if (loading) return <MenuSkeleton />;
  if (!outlet) return <p className="p-6 text-danger">{error}</p>;

  const bukuHref = `/menu/${outletSlug}/buku${mejaToken ? `?meja=${encodeURIComponent(mejaToken)}` : ""}`;

  return (
    <main className="mx-auto min-h-dvh max-w-md pb-28">
      {/* Header outlet */}
      <header className="flex items-center gap-3.5 px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-surface shadow-sm ring-1 ring-line">
          <span className="text-lg font-extrabold tracking-tight">f<span className="text-accent">.</span></span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-extrabold leading-tight tracking-tight">{outlet.name}</p>
          {table ? (
            <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-primary-strong">
              <MapPin size={13} />{table.label ? tableName({ label: table.label, area: table.area }) : "Pesan dari HP, bayar di kasir"}
            </p>
          ) : (
            <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-ink-2"><QrCode size={13} />Scan QR untuk pesan</p>
          )}
          {outlet.address && <p className="truncate text-xs text-ink-3">{outlet.address}</p>}
        </div>
      </header>

      {tab === "pesan" && (
        <section className="animate-fade-in">
          <div className="px-5 pt-4">
            <PageTitle title="Pesan sekarang" sub="Pilih menu yang kamu mau" />
            {!canOrder && (
              <div className="mt-4 flex items-start gap-3 rounded-2xl bg-accent-soft p-3.5 text-sm text-ink-2">
                <QrCode size={20} className="mt-0.5 shrink-0 text-accent" />
                <p>{error || "Mau pesan dari HP? Scan QR di meja atau di kasir. Di sini kamu tetap bisa lihat menu."}</p>
              </div>
            )}
          </div>

          {/* Kategori + cari */}
          <div className="sticky top-0 z-20 bg-canvas/90 pb-2 pt-4 backdrop-blur-md">
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-5">
              {[{ id: "all", name: "Semua" }, ...categories].map((c) => {
                const on = cat === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2.5 text-[15px] font-semibold transition active:scale-95 ${
                      on ? "bg-primary text-white shadow-md shadow-primary/20" : "bg-surface text-ink ring-1 ring-line"
                    }`}
                  >
                    {on && <Check size={16} strokeWidth={2.5} />}
                    {c.name}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex gap-2 px-5">
              <label className="flex flex-1 items-center gap-2 rounded-xl bg-surface px-3.5 py-2.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
                <Search size={16} className="text-ink-3" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari menu…" className="w-full bg-transparent text-sm outline-none placeholder:text-ink-3" />
                {query && <button aria-label="Hapus pencarian" onClick={() => setQuery("")} className="text-ink-3"><X size={14} /></button>}
              </label>
              <Link href={bukuHref} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-surface px-3.5 text-xs font-bold text-primary-strong ring-1 ring-line hover:ring-primary">
                <BookOpen size={15} />Buku menu
              </Link>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-4xl">🔍</p>
              <p className="mt-3 font-semibold">Gak ketemu “{query}”</p>
              <p className="mt-1 text-sm text-ink-3">Coba kata lain, misal “kopi” atau “ayam”.</p>
            </div>
          ) : (
            <ul className="space-y-3 px-5 pt-2">
              {visible.map((p, i) => (
                <ProductRow
                  key={p.id}
                  p={p}
                  category={catName(p.category_id)}
                  qty={qtyOf(p.id)}
                  canOrder={canOrder}
                  priority={i < 4}
                  delay={Math.min(i, 8) * 35}
                  onOpen={() => setDetail(p)}
                  onQty={(n) => setLine(p, n)}
                />
              ))}
            </ul>
          )}

          {/* Ringkas keranjang di atas tab bar */}
          {canOrder && count > 0 && (
            <div className="fixed inset-x-0 bottom-[76px] z-30 mx-auto max-w-md px-4">
              <button
                onClick={() => setTab("keranjang")}
                className="flex w-full animate-rise items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-white shadow-[0_12px_32px_-8px_rgba(10,155,149,0.55)] transition active:scale-[0.98]"
              >
                <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-white/15">
                  <ShoppingCart size={18} />
                  <span key={count} className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 animate-pop place-items-center rounded-full bg-accent px-1 text-[11px] font-bold">{count}</span>
                </span>
                <span className="tabular flex-1 text-left font-bold">{rupiah(total)}</span>
                <span className="flex items-center gap-1 text-sm font-semibold">Lihat keranjang <ArrowRight size={16} /></span>
              </button>
            </div>
          )}
        </section>
      )}

      {tab === "keranjang" && (
        <section className="animate-fade-in px-5 pt-4">
          <PageTitle title="Keranjang" />
          <CartPanel
            cart={cart}
            total={total}
            tableToken={mejaToken}
            canOrder={canOrder}
            areas={table && !table.id ? outlet.seating_areas ?? [] : []}
            onQty={(p, n) => setLine(p, n)}
            onNote={(p, note) => setLine(p, qtyOf(p.id), note)}
            onBrowse={() => setTab("pesan")}
            onPlaced={(id) => {
              saveTicket(id);
              router.push(`/pesanan/${id}`);
            }}
          />
          <Footer phone={outlet.phone} />
        </section>
      )}

      {tab === "tiket" && (
        <section className="animate-fade-in px-5 pt-4">
          <PageTitle title="Tiket pesanan" />
          <Tickets onBrowse={() => setTab("pesan")} />
          <Footer phone={outlet.phone} />
        </section>
      )}

      {tab === "akun" && (
        <section className="animate-fade-in px-5 pt-4">
          <PageTitle title="Akun member" />
          <MemberPanel />
          <Footer phone={outlet.phone} />
        </section>
      )}

      {/* Tab bar bawah */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-md px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5">
          {TABS.map((t) => {
            const on = tab === t.key;
            const Icon = t.icon;
            return (
              <button key={t.key} onClick={() => setTab(t.key)} className={`flex flex-1 flex-col items-center gap-0.5 py-1 text-xs font-bold transition ${on ? "text-primary-strong" : "text-ink-3"}`}>
                <span className={`relative grid h-8 w-14 place-items-center rounded-full transition ${on ? "bg-primary-soft" : ""}`}>
                  <Icon size={21} strokeWidth={on ? 2.4 : 2} />
                  {t.key === "keranjang" && count > 0 && (
                    <span key={count} className="absolute right-2 top-0 grid h-4 min-w-4 animate-pop place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{count}</span>
                  )}
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>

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
    </main>
  );
}

function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
      {sub && <p className="mt-0.5 text-[15px] text-ink-3">{sub}</p>}
      <span className="mt-3 block h-1 w-10 rounded-full bg-primary" />
    </div>
  );
}

function Footer({ phone }: { phone: string | null }) {
  const wa = phone ? `https://wa.me/${phone.replace(/\D/g, "").replace(/^0/, "62")}` : null;
  return (
    <footer className="mt-10 border-t border-line pt-5 text-center text-xs text-ink-3">
      {wa && <a href={wa} target="_blank" rel="noreferrer" className="font-bold text-ink-2 hover:text-ink">Hubungi kami</a>}
      <p className="mt-1">© {new Date().getFullYear()} Forka Coffe &amp; Space</p>
    </footer>
  );
}

function ProductRow({ p, category, qty, canOrder, priority, delay, onOpen, onQty }: {
  p: Product; category: string | null; qty: number; canOrder: boolean; priority: boolean; delay: number; onOpen: () => void; onQty: (n: number) => void;
}) {
  const soldOut = !p.is_available;
  return (
    <li className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
      <div className={`flex gap-3.5 rounded-[var(--radius-card)] bg-surface p-3 transition ${qty > 0 ? "ring-2 ring-primary" : "ring-1 ring-line"}`}>
        <button onClick={onOpen} className="relative shrink-0" aria-label={`Lihat ${p.name}`}>
          <ProductImage src={p.image_url} alt={p.name} sizes="96px" priority={priority} className={`h-24 w-24 rounded-2xl ${soldOut ? "grayscale" : ""}`} />
          {soldOut && <span className="absolute inset-x-1.5 bottom-1.5 rounded-full bg-ink/80 py-0.5 text-center text-[10px] font-bold text-white">Habis</span>}
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <button onClick={onOpen} className="text-left">
            <div className="flex items-start justify-between gap-2">
              <p className={`line-clamp-2 text-[15px] font-extrabold leading-snug tracking-tight ${soldOut ? "text-ink-3" : ""}`}>{p.name}</p>
              <p className="tabular shrink-0 pt-0.5 text-sm font-bold text-ink-2">{rupiah(p.price)}</p>
            </div>
            {category && <span className="mt-1.5 inline-block rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold text-ink-3 ring-1 ring-line">{category}</span>}
            {p.description && <p className="mt-1.5 line-clamp-2 text-sm leading-snug text-ink-3">{p.description}</p>}
          </button>
          <div className="mt-auto flex items-center justify-between pt-2">
            {soldOut ? (
              <span className="text-xs font-bold text-ink-3">Lagi habis</span>
            ) : !canOrder ? (
              <button onClick={onOpen} className="flex items-center gap-1 text-sm font-bold text-primary-strong">Lihat detail <ArrowRight size={15} /></button>
            ) : qty > 0 ? (
              <Stepper size="sm" value={qty} onChange={onQty} />
            ) : (
              <button onClick={() => onQty(1)} className="flex items-center gap-1 text-sm font-bold text-primary-strong active:scale-95">Tambah ke keranjang <ArrowRight size={15} /></button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Simpan id pesanan di HP customer supaya muncul di tab Tiket. */
function saveTicket(id: string) {
  try {
    const list: { id: string; at: string }[] = JSON.parse(localStorage.getItem("forka_tiket") ?? "[]");
    localStorage.setItem("forka_tiket", JSON.stringify([{ id, at: new Date().toISOString() }, ...list.filter((t) => t.id !== id)].slice(0, 20)));
  } catch { /* storage penuh / diblokir */ }
}

type PublicOrder = { id: string; order_no: string; status: "pending" | "paid" | "cancelled"; total: number; created_at: string; table_area: string | null; items: { name: string; qty: number }[] };

function Tickets({ onBrowse }: { onBrowse: () => void }) {
  const [orders, setOrders] = useState<PublicOrder[] | null>(null);
  useEffect(() => {
    let list: { id: string }[] = [];
    try { list = JSON.parse(localStorage.getItem("forka_tiket") ?? "[]"); } catch { /* abaikan */ }
    if (!list.length) return setOrders([]);
    Promise.all(list.map((t) => supabase().rpc("get_order_public", { p_order_id: t.id }).then(({ data }) => data as PublicOrder | null)))
      .then((res) => setOrders(res.filter((x): x is PublicOrder => !!x)));
  }, []);

  if (!orders) return <div className="mt-5 h-28 animate-pulse rounded-[var(--radius-card)] bg-line" />;
  if (!orders.length) {
    return (
      <div className="mt-5 rounded-[var(--radius-card)] bg-surface px-6 py-10 text-center ring-1 ring-line">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary-soft text-primary-strong"><ReceiptText size={28} /></span>
        <p className="mt-4 text-lg font-extrabold">Belum ada tiket</p>
        <p className="mt-1 text-sm text-ink-3">Tiket muncul di sini setelah kamu mengirim pesanan.</p>
        <button onClick={onBrowse} className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary-soft px-5 py-2.5 text-sm font-bold text-primary-strong">Lihat menu <ArrowRight size={15} /></button>
      </div>
    );
  }
  const st = { pending: ["Menunggu bayar", "bg-warn-soft text-warn"], paid: ["Lunas", "bg-ok-soft text-ok"], cancelled: ["Dibatalkan", "bg-line text-ink-3"] } as const;
  return (
    <ul className="mt-5 space-y-3">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`/pesanan/${o.id}`} className="flex items-center gap-4 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line transition hover:ring-primary active:scale-[0.99]">
            <div className="grid h-14 w-16 shrink-0 place-items-center rounded-xl bg-primary text-white">
              <span className="tabular text-lg font-extrabold">{o.order_no.replace("A-", "")}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-extrabold">{o.order_no}</p>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${st[o.status][1]}`}>{st[o.status][0]}</span>
              </div>
              <p className="truncate text-xs text-ink-3">{o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
              <p className="text-xs text-ink-3">{new Date(o.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}{o.table_area ? ` · ${o.table_area}` : ""}</p>
            </div>
            <p className="tabular shrink-0 font-extrabold">{rupiah(o.total)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type PointInfo = {
  name: string | null; phone_masked: string; points: number; point_value_rupiah: number; rupiah_per_point: number; min_redeem_points: number;
  history: { type: "earn" | "redeem" | "adjust" | "reversal"; points: number; created_at: string; outlet_name: string | null }[];
};

function MemberPanel() {
  const [phone, setPhone] = useState("");
  const [info, setInfo] = useState<PointInfo | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setPhone(localStorage.getItem("forka_hp") ?? ""), []);

  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    if (phone.replace(/\D/g, "").length < 9) return setErr("Masukkan nomor HP yang valid");
    setBusy(true);
    setErr("");
    setNotFound(false);
    const { data, error } = await supabase().rpc("check_member_points", { p_phone: phone });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    if (!data) return setNotFound(true);
    localStorage.setItem("forka_hp", phone.trim());
    setInfo(data as PointInfo);
  }

  if (info) {
    const progress = Math.min(100, (info.points / info.min_redeem_points) * 100);
    return (
      <div className="mt-5 space-y-4">
        <div className="relative overflow-hidden rounded-[1.75rem] bg-primary p-6 text-white">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
          <div className="relative flex items-center justify-between text-sm">
            <span className="font-extrabold tracking-tight">forka<span className="text-white/60">.</span> member</span>
            <span className="tabular text-white/70">{info.phone_masked}</span>
          </div>
          <p className="relative mt-6 text-sm text-white/70">Halo{info.name ? `, ${info.name}` : ""}</p>
          <p className="tabular relative text-5xl font-extrabold tracking-tight">{info.points}<span className="ml-2 text-base font-semibold text-white/70">poin</span></p>
          <p className="relative mt-1 text-sm">Senilai <b>{rupiah(info.points * info.point_value_rupiah)}</b></p>
          <div className="relative mt-5 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${progress}%` }} /></div>
          <p className="relative mt-2 text-xs text-white/75">{info.points >= info.min_redeem_points ? "Poin kamu udah bisa ditukar di kasir!" : `${info.min_redeem_points - info.points} poin lagi bisa ditukar`}</p>
        </div>
        {info.history.length > 0 && (
          <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
            <p className="text-sm font-bold">Riwayat terakhir</p>
            <ul className="mt-3 space-y-2.5 text-sm">
              {info.history.map((h, i) => (
                <li key={i} className="flex justify-between">
                  <span>
                    {{ earn: "Dapat poin", redeem: "Tukar poin", adjust: "Koreksi", reversal: "Pembatalan" }[h.type]}
                    <span className="block text-xs text-ink-3">{new Date(h.created_at).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" })}</span>
                  </span>
                  <span className={`tabular font-bold ${h.points > 0 ? "text-ok" : "text-danger"}`}>{h.points > 0 ? "+" : ""}{h.points}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <button onClick={() => setInfo(null)} className="w-full text-center text-sm font-semibold text-ink-3">Ganti nomor</button>
      </div>
    );
  }

  return (
    <div className="mt-5 space-y-4">
      <form onSubmit={check} className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
        <label className="block text-sm font-bold">Nomor HP <span className="text-danger">*</span></label>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0812xxxxxxxx" className="tabular mt-2 w-full rounded-xl bg-canvas px-4 py-3.5 text-[15px] outline-none ring-1 ring-line placeholder:text-ink-3 focus:ring-2 focus:ring-primary" />
        {err && <p className="mt-2 text-sm text-danger">{err}</p>}
        {notFound && <p className="mt-2 rounded-xl bg-accent-soft px-3 py-2 text-sm text-ink-2">Nomor ini belum terdaftar. Sebut nomor HP kamu ke kasir waktu bayar, poin langsung mulai terkumpul.</p>}
        <button disabled={busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 font-bold text-white shadow-md shadow-primary/20 transition active:scale-[0.98] disabled:opacity-70">
          {busy && <Loader2 size={18} className="animate-spin" />}Cek poin
        </button>
      </form>
      <div className="rounded-[var(--radius-card)] bg-surface p-5 text-sm leading-relaxed text-ink-2 ring-1 ring-line">
        <p className="font-bold text-ink">Kenapa jadi member?</p>
        <ul className="mt-2 space-y-1.5">
          <li>• <b>Kumpulin poin</b> tiap belanja, berlaku di semua outlet Forka.</li>
          <li>• <b>Tukar poin</b> jadi potongan harga langsung di kasir.</li>
          <li>• <b>Gratis daftar</b>, cukup sebut nomor HP ke kasir waktu bayar.</li>
        </ul>
      </div>
    </div>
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

function CartPanel({ cart, total, tableToken, canOrder, areas, onQty, onNote, onBrowse, onPlaced }: {
  cart: CartLine[]; total: number; tableToken: string | null; canOrder: boolean; areas: string[];
  onQty: (p: Product, n: number) => void; onNote: (p: Product, note: string) => void; onBrowse: () => void; onPlaced: (orderId: string) => void;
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

  async function submit() {
    if (!tableToken || cart.length === 0) return;
    if (!name.trim()) return setErr("Isi nama dulu ya, biar kasir gampang manggil");
    if (areas.length > 0 && !area) return setErr("Pilih kamu duduk di lantai berapa ya");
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

  if (cart.length === 0) {
    return (
      <div className="mt-5 rounded-[var(--radius-card)] bg-surface px-6 py-10 text-center ring-1 ring-line">
        <ShoppingCart size={34} className="mx-auto text-ink-3" />
        <p className="mt-3 font-extrabold">Keranjang masih kosong</p>
        <p className="mt-1 text-sm text-ink-3">{canOrder ? "Pilih menu dulu, nanti pesananmu kumpul di sini." : "Scan QR di meja atau di kasir supaya bisa pesan dari HP."}</p>
        <button onClick={onBrowse} className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-primary-soft px-5 py-2.5 text-sm font-bold text-primary-strong">Lihat menu <ArrowRight size={15} /></button>
      </div>
    );
  }

  const field = "w-full rounded-xl bg-canvas px-4 py-3 text-[15px] outline-none ring-1 ring-line placeholder:text-ink-3 focus:ring-2 focus:ring-primary";
  return (
    <div className="mt-5 space-y-4">
      <ul className="divide-y divide-line rounded-[var(--radius-card)] bg-surface px-4 ring-1 ring-line">
        {cart.map((l) => (
          <li key={l.product.id} className="flex gap-3 py-3.5">
            <ProductImage src={l.product.image_url} alt={l.product.name} sizes="64px" className="h-16 w-16 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-bold leading-snug">{l.product.name}</p>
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
        <li className="flex items-center justify-between py-3.5">
          <span className="text-sm font-bold text-ink-2">Total</span>
          <span className="tabular text-lg font-extrabold">{rupiah(total)}</span>
        </li>
      </ul>

      {canOrder ? (
        <div className="space-y-2.5 rounded-[var(--radius-card)] bg-surface p-4 ring-1 ring-line">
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
                    className={`rounded-xl py-3 text-[15px] font-bold transition active:scale-[0.97] ${area === a ? "bg-primary text-white shadow-md shadow-primary/25" : "bg-canvas text-ink-2 ring-1 ring-line hover:ring-primary"}`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          )}
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="No. HP (opsional, buat kumpulin poin)" inputMode="tel" maxLength={20} className={field} />
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan untuk kasir (opsional)" maxLength={300} rows={2} className={`${field} resize-none`} />
          {err && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}
          <button
            onClick={submit}
            disabled={sending}
            className="mt-1 flex w-full items-center justify-between rounded-2xl bg-primary px-5 py-4 text-white shadow-md shadow-primary/25 transition active:scale-[0.98] disabled:opacity-70"
          >
            <span className="font-bold">{sending ? "Mengirim…" : "Kirim pesanan"}</span>
            {sending ? <Loader2 size={18} className="animate-spin" /> : <span className="tabular font-bold">{rupiah(total)}</span>}
          </button>
          <p className="text-center text-xs leading-relaxed text-ink-3">Kamu dapat nomor antrian. Sebut nama/nomor ke kasir, lalu bayar tunai atau QRIS.</p>
        </div>
      ) : (
        <p className="flex items-start gap-3 rounded-2xl bg-accent-soft p-3.5 text-sm text-ink-2"><QrCode size={20} className="shrink-0 text-accent" />Scan QR di meja atau di kasir untuk kirim pesanan dari HP.</p>
      )}
    </div>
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
