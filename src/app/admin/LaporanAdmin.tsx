"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft, ChevronRight, Loader2, Wallet, TrendingUp, TrendingDown, ShoppingBag, Banknote, QrCode, Download, Search,
  Trophy, ReceiptText, BarChart3, AlertTriangle, X, Coffee, CupSoda, Cookie, UtensilsCrossed, Package,
} from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah, PAYMENT_LABEL } from "@/lib/format";
import { fetchExpenses, sumCost } from "@/lib/expenses";
import { Badge, Button, Card, Empty, Segmented, th, td } from "@/components/ui/kit";
import { toast } from "@/components/ui/feedback";

type Day = { date: string; trx: number; omzet: number; tunai: number; qris: number; lain: number; diskon: number; qty: number; hpp: number; no_hpp: number };
type Cat = { name: string; qty: number; omzet: number; hpp: number; no_hpp: number };
type Prod = { name: string; product_id: string | null; category: string; qty: number; omzet: number; hpp: number | null; trx: number };
type Report = { days: Day[]; categories: Cat[]; products: Prod[]; totals: { trx: number; omzet: number; tunai: number; qris: number; qty: number; hpp: number; no_hpp_qty: number; days: number } };
type View = "ringkasan" | "produk" | "transaksi";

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
const dayName = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { weekday: "long", timeZone: "UTC" });
const dayShort = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
const fmtPct = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
const catIcon = (name: string) => (/coffee|kopi/i.test(name) ? Coffee : /minum/i.test(name) ? CupSoda : /snack/i.test(name) ? Cookie : /makan/i.test(name) ? UtensilsCrossed : Package);
const catUnit = (name: string) => (/coffee|kopi|minum/i.test(name) ? "cup" : "porsi");

function csv(rows: (string | number)[][], name: string) {
  const s = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([s], { type: "text/csv" }));
  a.download = name;
  a.click();
}

export default function LaporanAdmin({ outletId }: { outletId: string }) {
  const [view, setView] = useState<View>("ringkasan");
  const [month, setMonth] = useState(todayWIB().slice(0, 7));
  const [rep, setRep] = useState<Report | null>(null);
  const [cost, setCost] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [txDate, setTxDate] = useState<string | null>(null);
  const { from, to } = monthRange(month);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, ex] = await Promise.all([
      supabase().rpc("sales_report", { p_outlet_id: outletId, p_from: from, p_to: to }),
      fetchExpenses(outletId, from, to),
    ]);
    setLoading(false);
    if (r.error) return toast(errMsg(r.error), "error");
    setRep(r.data as Report);
    setCost(sumCost(ex));
  }, [outletId, from, to]);
  useEffect(() => { load(); }, [load]);

  const isCurrent = month >= todayWIB().slice(0, 7);

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl bg-surface ring-1 ring-line">
          <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Bulan sebelumnya" className="grid h-10 w-10 place-items-center rounded-l-xl border-r border-line text-ink-2 hover:bg-canvas"><ChevronLeft size={18} /></button>
          <span className="min-w-40 px-4 text-center text-sm font-bold capitalize">{monthLabel(month)}</span>
          <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Bulan berikutnya" className="grid h-10 w-10 place-items-center rounded-r-xl border-l border-line text-ink-2 hover:bg-canvas disabled:opacity-30"><ChevronRight size={18} /></button>
        </div>
        {!isCurrent && <Button variant="ghost" onClick={() => setMonth(todayWIB().slice(0, 7))}>Bulan ini</Button>}
        {loading && <Loader2 size={16} className="animate-spin text-ink-3" />}
        <div className="ml-auto">
          <Segmented value={view} onChange={(v) => { setView(v); if (v !== "transaksi") setTxDate(null); }} options={[["ringkasan", "Ringkasan"], ["produk", "Produk terlaris"], ["transaksi", "Transaksi"]]} />
        </div>
      </div>

      {!rep ? (
        <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-[var(--radius-card)] bg-line" />)}</div>
      ) : view === "ringkasan" ? (
        <Ringkasan rep={rep} cost={cost} month={month} onOpenDay={(d) => { setTxDate(d); setView("transaksi"); }} />
      ) : view === "produk" ? (
        <Produk rep={rep} month={month} />
      ) : (
        <Transaksi outletId={outletId} from={txDate ?? from} to={txDate ?? to} label={txDate ? `${dayName(txDate)}, ${dayShort(txDate)}` : monthLabel(month)} onClearDay={txDate ? () => setTxDate(null) : undefined} />
      )}
    </div>
  );
}

/* ============================ Ringkasan ============================ */

function Ringkasan({ rep, cost, month, onOpenDay }: { rep: Report; cost: number | null; month: string; onOpenDay: (d: string) => void }) {
  const t = rep.totals;
  const hasHpp = t.no_hpp_qty < t.qty;
  const laba = t.omzet - t.hpp;
  const avg = t.days ? Math.round(t.omzet / t.days) : 0;

  return (
    <>
      {t.qty > 0 && t.no_hpp_qty > 0 && (
        <p className="flex items-start gap-2 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
          <span>{t.no_hpp_qty === t.qty ? "Semua" : `${t.no_hpp_qty.toLocaleString("id-ID")} dari ${t.qty.toLocaleString("id-ID")}`} item terjual belum punya HPP, jadi laba kotornya belum akurat. Isi HPP di <b>Stok &amp; HPP → Resep &amp; HPP</b>.</span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi icon={Wallet} tone="primary" label="Total omzet" value={rupiah(t.omzet)} sub={`${t.trx.toLocaleString("id-ID")} transaksi · rata-rata ${rupiah(avg)}/hari`} />
        <Kpi icon={TrendingUp} tone="ok" label="Laba kotor" value={hasHpp ? rupiah(laba) : "–"} sub={hasHpp ? `Omzet − HPP ${rupiah(t.hpp)} · margin ${fmtPct(pct(laba, t.omzet))}` : "HPP belum diisi"} />
        <Kpi icon={TrendingDown} tone="danger" label="Total pengeluaran" value={cost != null ? rupiah(cost) : "…"} sub={cost != null ? `Laba bersih ${rupiah(t.omzet - cost)}` : undefined} />
        <Kpi icon={ShoppingBag} tone="accent" label="Total terjual" value={`${t.qty.toLocaleString("id-ID")} pcs`} sub={`${(t.trx ? t.qty / t.trx : 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })} item per transaksi`} />
      </div>

      {/* Tunai vs QRIS */}
      <Card title="Omzet harian" subtitle="Tunai vs QRIS per hari" action={<PaySplit tunai={t.tunai} qris={t.qris} total={t.omzet} />}>
        <DailyChart days={rep.days} month={month} />
      </Card>

      {/* Per kategori */}
      <Card padded={false} title="Detail per kategori" subtitle="Terjual · omzet · laba kotor · margin">
        {rep.categories.length === 0 ? <Empty title="Belum ada penjualan" /> : (
          <div className="grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
            {rep.categories.map((c) => {
              const Icon = catIcon(c.name);
              const has = c.no_hpp < c.qty;
              return (
                <div key={c.name} className="flex flex-col items-center px-4 py-5 text-center">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary-strong"><Icon size={20} /></span>
                  <p className="mt-2 font-bold">{c.name}</p>
                  <p className="tabular mt-1 text-2xl font-extrabold tracking-tight">{c.qty.toLocaleString("id-ID")} <span className="text-sm font-normal text-ink-3">{catUnit(c.name)}</span></p>
                  <p className="tabular mt-0.5 text-sm text-ink-2">{short(c.omzet)}{has && <> · <span className="font-semibold text-ok">{short(c.omzet - c.hpp)}</span></>}</p>
                  <p className="text-xs text-ink-3">{fmtPct(pct(c.omzet, rep.totals.omzet))} dari omzet</p>
                  {has ? <span className="mt-2"><Badge tone="ok">{fmtPct(pct(c.omzet - c.hpp, c.omzet))} margin</Badge></span> : <span className="mt-2"><Badge>HPP belum diisi</Badge></span>}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Rekap per tanggal */}
      <Card
        padded={false}
        title="Rekap per tanggal"
        subtitle="Klik tanggal untuk melihat transaksinya"
        action={<Button variant="secondary" size="sm" onClick={() => csv([["Tanggal", "Hari", "Transaksi", "Terjual", "Omzet", "Tunai", "QRIS", "HPP", "Laba kotor", "Margin %"],
          ...rep.days.map((d) => [d.date, dayName(d.date), d.trx, d.qty, d.omzet, d.tunai, d.qris, d.hpp, d.omzet - d.hpp, pct(d.omzet - d.hpp, d.omzet).toFixed(1)])], `rekap-harian-${month}.csv`)}><Download size={14} />CSV</Button>}
      >
        {rep.days.length === 0 ? <Empty icon={<BarChart3 size={22} />} title="Belum ada penjualan bulan ini" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-line">
                <tr><th className={th}>Tanggal</th><th className={`${th} text-right`}>Transaksi</th><th className={`${th} text-right`}>Terjual</th><th className={`${th} text-right`}>Omzet</th><th className={`${th} text-right`}>Tunai / QRIS</th><th className={`${th} text-right`}>HPP</th><th className={`${th} text-right`}>Laba kotor</th><th className={`${th} text-right`}>Margin</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rep.days.map((d) => {
                  const has = d.no_hpp < d.qty;
                  return (
                    <tr key={d.date} onClick={() => onOpenDay(d.date)} className="cursor-pointer hover:bg-canvas">
                      <td className={td}><p className="font-semibold capitalize">{dayName(d.date)}</p><p className="tabular text-xs text-ink-3">{dayShort(d.date)}</p></td>
                      <td className={`${td} tabular text-right`}>{d.trx}</td>
                      <td className={`${td} tabular text-right`}>{d.qty} pcs</td>
                      <td className={`${td} tabular text-right font-bold`}>{rupiah(d.omzet)}</td>
                      <td className={`${td} tabular text-right text-xs text-ink-2`}>{short(d.tunai)} / {short(d.qris)}</td>
                      <td className={`${td} tabular text-right text-accent`}>{has ? rupiah(d.hpp) : "–"}</td>
                      <td className={`${td} tabular text-right font-bold text-ok`}>{has ? rupiah(d.omzet - d.hpp) : "–"}</td>
                      <td className={`${td} text-right`}>{has ? <Badge tone="ok">{fmtPct(pct(d.omzet - d.hpp, d.omzet))}</Badge> : <span className="text-ink-3">–</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Kpi({ icon: Icon, tone, label, value, sub }: { icon: typeof Wallet; tone: "primary" | "ok" | "danger" | "accent"; label: string; value: string; sub?: string }) {
  const cls = { primary: "bg-primary-soft text-primary-strong", ok: "bg-ok-soft text-ok", danger: "bg-danger-soft text-danger", accent: "bg-accent-soft text-accent" }[tone];
  const val = { primary: "", ok: "text-ok", danger: "text-danger", accent: "text-accent" }[tone];
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
      <p className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider text-ink-3"><span className={`grid h-9 w-9 place-items-center rounded-xl ${cls}`}><Icon size={17} /></span>{label}</p>
      <p className={`tabular mt-3 text-2xl font-extrabold tracking-tight ${val}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

function PaySplit({ tunai, qris, total }: { tunai: number; qris: number; total: number }) {
  return (
    <div className="flex items-center gap-4 text-xs">
      <span className="flex items-center gap-1.5"><Banknote size={14} className="text-accent" /><b className="tabular">{rupiah(tunai)}</b><span className="text-ink-3">{fmtPct(pct(tunai, total))}</span></span>
      <span className="flex items-center gap-1.5"><QrCode size={14} className="text-[#7c5cff]" /><b className="tabular">{rupiah(qris)}</b><span className="text-ink-3">{fmtPct(pct(qris, total))}</span></span>
    </div>
  );
}

/** Batang bertumpuk Tunai (oranye) + QRIS (ungu) per tanggal. */
function DailyChart({ days, month }: { days: Day[]; month: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const { from, to } = monthRange(month);
  const all = useMemo(() => {
    const out: (Day & { empty?: boolean })[] = [];
    for (let t = Date.parse(from + "T00:00:00Z"); t <= Date.parse(to + "T00:00:00Z"); t += 86400_000) {
      const d = new Date(t).toISOString().slice(0, 10);
      out.push(days.find((x) => x.date === d) ?? { date: d, trx: 0, omzet: 0, tunai: 0, qris: 0, lain: 0, diskon: 0, qty: 0, hpp: 0, no_hpp: 0, empty: true });
    }
    return out;
  }, [days, from, to]);
  const max = Math.max(1, ...all.map((d) => d.omzet));
  const step = Math.pow(10, Math.floor(Math.log10(max / 4))) * [1, 2, 2.5, 5, 10].find((m) => Math.pow(10, Math.floor(Math.log10(max / 4))) * m >= max / 4)!;
  const top = Math.ceil(max / step) * step;
  const W = 900, H = 240, L = 50, B = 26, T = 8;
  const bw = (W - L) / all.length;
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const h = hover != null ? all[hover] : null;

  return (
    <div className="relative overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[640px]" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="#ebe8e3" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#9a948c">{short(v)}</text>
          </g>
        ))}
        {all.map((d, i) => {
          const x = L + i * bw + bw * 0.18, w = bw * 0.64;
          const hq = (H - T - B) * (d.qris / top), ht = (H - T - B) * ((d.tunai + d.lain) / top);
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)}>
              <rect x={L + i * bw} y={T} width={bw} height={H - T - B} fill={hover === i ? "#f4f2ef" : "transparent"} />
              <rect x={x} y={y(0) - hq} width={w} height={hq} rx={2} fill="#9b87f5" />
              <rect x={x} y={y(0) - hq - ht} width={w} height={ht} rx={2} fill="#f5a05b" />
              {(i % 2 === 0 || all.length <= 16) && <text x={L + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#9a948c">{Number(d.date.slice(8))}</text>}
            </g>
          );
        })}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-xl bg-surface px-3 py-2 text-xs shadow-xl ring-1 ring-line" style={{ left: `${((L + hover! * bw) / W) * 100}%`, transform: hover! > all.length * 0.7 ? "translateX(-100%)" : "translateX(12px)" }}>
          <p className="font-bold capitalize">{dayName(h.date)}, {Number(h.date.slice(8))}</p>
          {h.empty ? <p className="text-ink-3">Tidak ada penjualan</p> : (
            <>
              <p className="tabular mt-1 flex justify-between gap-4"><span className="text-ink-3">Omzet</span><b>{rupiah(h.omzet)}</b></p>
              <p className="tabular flex justify-between gap-4"><span className="text-[#e8822e]">Tunai</span>{rupiah(h.tunai + h.lain)}</p>
              <p className="tabular flex justify-between gap-4"><span className="text-[#7c5cff]">QRIS</span>{rupiah(h.qris)}</p>
              <p className="tabular flex justify-between gap-4"><span className="text-ink-3">Transaksi</span>{h.trx}</p>
            </>
          )}
        </div>
      )}
      <div className="mt-2 flex justify-center gap-5 text-xs text-ink-2">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#f5a05b]" />Tunai</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#9b87f5]" />QRIS</span>
      </div>
    </div>
  );
}

/* ============================ Produk terlaris ============================ */

function Produk({ rep, month }: { rep: Report; month: string }) {
  const [sort, setSort] = useState<"qty" | "omzet" | "laba">("qty");
  const [cat, setCat] = useState("all");
  const cats = rep.categories.map((c) => c.name);
  const list = rep.products
    .filter((p) => cat === "all" || p.category === cat)
    .map((p) => ({ ...p, laba: p.hpp != null ? p.omzet - p.hpp : null }))
    .sort((a, b) => (sort === "qty" ? b.qty - a.qty : sort === "omzet" ? b.omzet - a.omzet : (b.laba ?? -1e12) - (a.laba ?? -1e12)));
  const maxVal = Math.max(1, ...list.map((p) => (sort === "qty" ? p.qty : sort === "omzet" ? p.omzet : p.laba ?? 0)));
  const top3 = list.slice(0, 3);

  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        {top3.map((p, i) => (
          <div key={p.name} className={`relative overflow-hidden rounded-[var(--radius-card)] p-5 ${i === 0 ? "bg-primary text-white" : "bg-surface ring-1 ring-line"}`}>
            <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${i === 0 ? "text-white/75" : "text-ink-3"}`}><Trophy size={14} />#{i + 1} {sort === "qty" ? "paling laku" : sort === "omzet" ? "omzet terbesar" : "laba terbesar"}</p>
            <p className="mt-2 truncate text-xl font-extrabold tracking-tight">{p.name}</p>
            <p className={`tabular mt-1 text-sm ${i === 0 ? "text-white/85" : "text-ink-2"}`}>{p.qty.toLocaleString("id-ID")} terjual · {rupiah(p.omzet)}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {["all", ...cats].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${cat === c ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>{c === "all" ? "Semua" : c}</button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Segmented value={sort} onChange={setSort} options={[["qty", "Terjual"], ["omzet", "Omzet"], ["laba", "Laba"]]} />
          <Button variant="secondary" size="sm" onClick={() => csv([["Peringkat", "Produk", "Kategori", "Terjual", "Transaksi", "Omzet", "HPP", "Laba kotor"], ...list.map((p, i) => [i + 1, p.name, p.category, p.qty, p.trx, p.omzet, p.hpp ?? "", p.laba ?? ""])], `produk-terlaris-${month}.csv`)}><Download size={14} />CSV</Button>
        </div>
      </div>

      <Card padded={false}>
        {list.length === 0 ? <Empty icon={<Trophy size={22} />} title="Belum ada penjualan" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-line"><tr><th className={`${th} w-12`}>#</th><th className={th}>Produk</th><th className={`${th} text-right`}>Terjual</th><th className={`${th} text-right`}>Omzet</th><th className={`${th} text-right`}>Laba kotor</th><th className={`${th} w-48`} /></tr></thead>
              <tbody className="divide-y divide-line">
                {list.map((p, i) => {
                  const v = sort === "qty" ? p.qty : sort === "omzet" ? p.omzet : p.laba ?? 0;
                  return (
                    <tr key={p.name} className="hover:bg-canvas">
                      <td className={`${td} tabular font-extrabold ${i < 3 ? "text-primary-strong" : "text-ink-3"}`}>{i + 1}</td>
                      <td className={td}><p className="font-semibold">{p.name}</p><p className="text-xs text-ink-3">{p.category} · {p.trx} transaksi</p></td>
                      <td className={`${td} tabular text-right font-bold`}>{p.qty.toLocaleString("id-ID")}</td>
                      <td className={`${td} tabular text-right`}>{rupiah(p.omzet)}</td>
                      <td className={`${td} tabular text-right ${p.laba != null ? "font-semibold text-ok" : "text-ink-3"}`}>{p.laba != null ? rupiah(p.laba) : "–"}</td>
                      <td className={td}><div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-primary" style={{ width: `${(Math.max(0, v) / maxVal) * 100}%` }} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

/* ============================ Transaksi ============================ */

type TxItem = { name: string; qty: number; price: number; note: string | null };
type Tx = { id: string; order_no: string; created_at: string; business_date: string; source: string; total: number; discount: number; payment_method: string | null; customer_name: string | null; area: string | null; note: string | null; import_batch: string | null; order_items: TxItem[]; tables: { label: string; area: string | null } | null };
const PAGE = 50;

function Transaksi({ outletId, from, to, label, onClearDay }: { outletId: string; from: string; to: string; label: string; onClearDay?: () => void }) {
  const [rows, setRows] = useState<Tx[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { setPage(0); }, [from, to, q]);
  useEffect(() => {
    let stop = false;
    setLoading(true);
    const t = setTimeout(async () => {
      let qy = supabase().from("orders").select("id, order_no, created_at, business_date, source, total, discount, payment_method, customer_name, area, note, import_batch, order_items(name, qty, price, note), tables(label, area)", { count: "exact" })
        .eq("outlet_id", outletId).eq("status", "paid").gte("business_date", from).lte("business_date", to)
        .order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      const s = q.trim();
      if (s) qy = qy.or(`order_no.ilike.%${s.replace(/[,()%]/g, "")}%,customer_name.ilike.%${s.replace(/[,()%]/g, "")}%`);
      const { data, count: c, error } = await qy;
      if (stop) return;
      setLoading(false);
      if (error) return toast(errMsg(error), "error");
      setRows((data as unknown as Tx[]) ?? []);
      setCount(c ?? 0);
    }, 250);
    return () => { stop = true; clearTimeout(t); };
  }, [outletId, from, to, q, page]);

  const pages = Math.max(1, Math.ceil(count / PAGE));
  return (
    <Card
      padded={false}
      title={<span className="flex items-center gap-2"><ReceiptText size={17} className="text-primary" />Transaksi · <span className="capitalize">{label}</span></span>}
      subtitle={`${count.toLocaleString("id-ID")} transaksi lunas`}
      action={
        <div className="flex items-center gap-2">
          {onClearDay && <Button variant="ghost" size="sm" onClick={onClearDay}><X size={14} />Sebulan penuh</Button>}
          <label className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
            <Search size={15} className="text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="No. struk / nama" className="w-36 bg-transparent text-sm outline-none" />
          </label>
        </div>
      }
    >
      {loading && rows.length === 0 ? <div className="h-40 animate-pulse bg-line" /> : rows.length === 0 ? <Empty icon={<ReceiptText size={22} />} title="Tidak ada transaksi" /> : (
        <ul className="divide-y divide-line">
          {rows.map((o) => {
            const qty = o.order_items.reduce((s, i) => s + i.qty, 0);
            const isOpen = open === o.id;
            return (
              <li key={o.id}>
                <button onClick={() => setOpen(isOpen ? null : o.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-canvas">
                  <div className="w-28 shrink-0">
                    <p className="tabular text-sm font-bold">{new Date(o.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}</p>
                    <p className="tabular text-[11px] text-ink-3">{dayShort(o.business_date)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <span className="tabular">{o.order_no}</span>
                      {o.import_batch ? <Badge>Majoo</Badge> : o.source === "qr" ? <Badge tone="accent">Dari HP</Badge> : <Badge tone="primary">Kasir</Badge>}
                    </p>
                    <p className="truncate text-xs text-ink-3">{o.order_items.map((i) => `${i.qty > 1 ? `${i.qty}× ` : ""}${i.name}`).join(", ")}</p>
                  </div>
                  <span className="hidden text-xs text-ink-3 sm:block">{qty} item</span>
                  <span className="hidden w-24 text-right text-xs text-ink-2 md:block">{o.payment_method ? PAYMENT_LABEL[o.payment_method] : "–"}</span>
                  <span className="tabular w-28 text-right font-extrabold">{rupiah(o.total)}</span>
                  <ChevronRight size={16} className={`text-ink-3 transition ${isOpen ? "rotate-90" : ""}`} />
                </button>
                {isOpen && (
                  <div className="animate-fade-in bg-canvas/60 px-5 pb-4 pt-1">
                    <div className="ml-0 rounded-xl bg-surface p-4 ring-1 ring-line sm:ml-28">
                      <ul className="space-y-1.5 text-sm">
                        {o.order_items.map((i, k) => (
                          <li key={k} className="flex justify-between gap-3">
                            <span><b className="tabular">{i.qty}×</b> {i.name}{i.note && <span className="block pl-6 text-xs text-ink-3">{i.note}</span>}</span>
                            <span className="tabular text-ink-2">{rupiah(i.price * i.qty)}</span>
                          </li>
                        ))}
                      </ul>
                      {o.discount > 0 && <p className="mt-2 flex justify-between text-sm text-ok"><span>Potongan poin</span><span className="tabular">−{rupiah(o.discount)}</span></p>}
                      <p className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>Total</span><span className="tabular">{rupiah(o.total)}</span></p>
                      <p className="mt-2 text-xs text-ink-3">
                        {[o.customer_name && `Atas nama ${o.customer_name}`, o.tables ? `${o.tables.area ? o.tables.area + " · " : ""}${o.tables.label}` : o.area, o.note].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
          <span className="text-ink-3">Halaman {page + 1} dari {pages}</span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={14} />Sebelumnya</Button>
            <Button variant="secondary" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Berikutnya<ChevronRight size={14} /></Button>
          </div>
        </div>
      )}
    </Card>
  );
}
