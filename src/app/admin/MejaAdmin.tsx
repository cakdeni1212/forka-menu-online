"use client";

import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Plus, Printer, ExternalLink, Trash2, X, MapPin, Store, Layers } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import type { TableRow } from "@/lib/types";
import { Button, Card, inputCls } from "@/components/ui/kit";
import { toast, confirmDialog } from "@/components/ui/feedback";

export default function MejaAdmin({ outletId, outletSlug, initialAreas }: { outletId: string; outletSlug: string; initialAreas: string[] }) {
  const [tables, setTables] = useState<TableRow[]>([]);
  const [areas, setAreas] = useState<string[]>(initialAreas);
  const [label, setLabel] = useState("");
  const [area, setArea] = useState(initialAreas[0] ?? "");
  const [filter, setFilter] = useState<string>("__all");
  const [origin, setOrigin] = useState("");
  const [umumToken, setUmumToken] = useState<string | null>(null);

  useEffect(() => {
    supabase().rpc("get_outlet_qr_token", { p_outlet_id: outletId }).then(({ data }) => setUmumToken(data));
    // ambil daftar area terbaru (bisa berubah dari perangkat lain)
    supabase().from("outlets").select("seating_areas").eq("id", outletId).single().then(({ data }) => data && setAreas(data.seating_areas ?? []));
  }, [outletId]);

  const load = useCallback(async () => {
    const { data } = await supabase().from("tables").select("*").eq("outlet_id", outletId)
      .order("area", { nullsFirst: false }).order("sort_order").order("label");
    setTables(data ?? []);
  }, [outletId]);
  useEffect(() => {
    setOrigin(window.location.origin);
    load();
  }, [load]);

  // Area yang dipakai meja + area duduk outlet
  const tableAreas = [...new Set(tables.map((t) => t.area).filter((a): a is string => !!a))];
  const allAreas = [...new Set([...areas, ...tableAreas])].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  const groups = [
    ...allAreas.map((a) => ({ area: a as string | null, items: tables.filter((t) => t.area === a) })),
    { area: null, items: tables.filter((t) => !t.area) },
  ].filter((g) => g.items.length > 0 && (filter === "__all" || (g.area ?? "") === filter));

  async function saveAreas(next: string[]) {
    const { data, error } = await supabase().rpc("set_seating_areas", { p_outlet_id: outletId, p_areas: next });
    if (error) return toast(errMsg(error), "error");
    setAreas(data ?? next);
    toast("Daftar lantai disimpan");
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    const { error } = await supabase().from("tables").insert({ outlet_id: outletId, label: label.trim(), area: area.trim() || null });
    if (error) return toast(error.code === "23505" ? "Nama meja itu sudah ada di area yang sama" : errMsg(error), "error");
    setLabel("");
    toast("Meja ditambahkan");
    load();
  }

  async function changeArea(t: TableRow, value: string) {
    const next = value || null;
    if (next === t.area) return;
    const { error } = await supabase().from("tables").update({ area: next }).eq("id", t.id);
    if (error) toast(error.code === "23505" ? "Nama meja itu sudah ada di area tujuan" : errMsg(error), "error");
    load();
  }

  async function remove(t: TableRow) {
    const ok = await confirmDialog({ title: `Hapus ${t.area ? t.area + " · " : ""}${t.label}?`, body: "QR meja ini tidak akan bisa dipakai lagi.", confirmText: "Hapus", danger: true });
    if (!ok) return;
    await supabase().from("tables").delete().eq("id", t.id);
    toast("Meja dihapus");
    load();
  }

  const chips: [string, string][] = [["__all", "Semua"], ...allAreas.filter((a) => tableAreas.includes(a)).map((a) => [a, a] as [string, string]), ...(tables.some((t) => !t.area) ? [["", "Tanpa area"] as [string, string]] : [])];

  return (
    <div className="space-y-5 p-4 md:p-6">
      <div className="grid gap-5 print:hidden lg:grid-cols-2">
        <AreaEditor areas={areas} onSave={saveAreas} />
        <Card title="Tambah meja" subtitle="Tiap meja dapat QR sendiri, jadi kasir tahu posisi customer.">
          <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
            <select value={area} onChange={(e) => setArea(e.target.value)} className={`${inputCls} sm:w-40`}>
              {allAreas.map((a) => <option key={a} value={a}>{a}</option>)}
              <option value="">Tanpa area</option>
            </select>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nama meja, contoh: Meja 4" className={inputCls} />
            <Button type="submit"><Plus size={16} />Tambah</Button>
          </form>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {chips.length > 1 && chips.map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${filter === k ? "bg-primary text-white" : "bg-surface text-ink-2 ring-1 ring-line hover:ring-ink-3"}`}>{l}</button>
        ))}
        <Button variant="secondary" onClick={() => window.print()} className="ml-auto">
          <Printer size={16} />Cetak QR {filter === "__all" ? "semua" : filter || "tanpa area"}
        </Button>
      </div>

      <div className="qr-sheet space-y-6">
        {umumToken && filter === "__all" && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-extrabold tracking-tight"><Store size={18} className="text-primary print:hidden" />QR Umum <span className="text-sm font-normal text-ink-3">· pintu masuk / dekat kasir</span></h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              <QrCard
                highlight
                top="Forka"
                title="Pesan dari HP"
                url={`${origin}/menu/${outletSlug}?meja=${umumToken}`}
                note={areas.length ? `Customer pilih: ${areas.join(" / ")}` : "Scan, pilih menu, sebut nama ke kasir"}
              />
            </div>
          </section>
        )}
        {groups.map((g) => (
          <section key={g.area ?? "__none"}>
            <h2 className="mb-3 flex items-center gap-2 font-extrabold tracking-tight"><MapPin size={18} className="text-primary print:hidden" />{g.area ?? "Tanpa area"} <span className="text-sm font-normal text-ink-3">· {g.items.length} meja</span></h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {g.items.map((t) => (
                <QrCard
                  key={t.id}
                  top={t.area ?? undefined}
                  title={t.label}
                  url={`${origin}/menu/${outletSlug}?meja=${t.token}`}
                  note="Scan untuk pesan"
                  footer={
                    <div className="mt-3 flex w-full items-center gap-1.5 border-t border-line pt-3 print:hidden">
                      <select value={t.area ?? ""} onChange={(e) => changeArea(t, e.target.value)} className="min-w-0 flex-1 rounded-lg bg-canvas px-2 py-1.5 text-xs font-semibold outline-none ring-1 ring-line">
                        {allAreas.map((a) => <option key={a} value={a}>{a}</option>)}
                        <option value="">Tanpa area</option>
                      </select>
                      <button onClick={() => remove(t)} aria-label={`Hapus ${t.label}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={14} /></button>
                    </div>
                  }
                />
              ))}
            </div>
          </section>
        ))}
        {tables.length === 0 && (
          <p className="rounded-[var(--radius-card)] bg-surface p-6 text-center text-sm text-ink-3 ring-1 ring-line print:hidden">Belum ada QR meja. Cukup pakai QR Umum, atau tambah meja di atas.</p>
        )}
      </div>
    </div>
  );
}

function QrCard({ top, title, url, note, highlight, footer }: { top?: string; title: string; url: string; note: string; highlight?: boolean; footer?: React.ReactNode }) {
  return (
    <div className={`flex flex-col items-center rounded-[var(--radius-card)] bg-surface p-4 text-center print:break-inside-avoid print:shadow-none print:ring-1 print:ring-ink-3 ${highlight ? "ring-2 ring-primary" : "ring-1 ring-line"}`}>
      {top && <p className="text-[11px] font-bold uppercase tracking-wider text-ink-3">{top}</p>}
      <p className="mb-3 text-lg font-extrabold tracking-tight">{title}</p>
      <div className="rounded-xl bg-white p-2">
        <QRCodeSVG value={url} size={148} marginSize={0} />
      </div>
      <p className="mt-3 text-xs text-ink-3">{note}</p>
      <a href={url} target="_blank" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary-strong hover:underline print:hidden"><ExternalLink size={12} />Buka</a>
      {footer}
    </div>
  );
}

function AreaEditor({ areas, onSave }: { areas: string[]; onSave: (a: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = draft.trim();
    if (!n) return;
    if (areas.some((a) => a.toLowerCase() === n.toLowerCase())) return toast("Area itu sudah ada", "info");
    onSave([...areas, n]);
    setDraft("");
  };
  return (
    <Card title={<span className="flex items-center gap-2"><Layers size={18} className="text-primary" />Lantai / area duduk</span>} subtitle="Pilihan “Duduk di mana?” yang muncul saat customer pesan dari QR Umum.">
      <div className="flex flex-wrap gap-2">
        {areas.map((a) => (
          <span key={a} className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-1.5 pl-3.5 pr-1.5 text-sm font-bold text-primary-strong">
            {a}
            <button onClick={() => onSave(areas.filter((x) => x !== a))} aria-label={`Hapus ${a}`} className="grid h-6 w-6 place-items-center rounded-full hover:bg-primary/15"><X size={13} /></button>
          </span>
        ))}
        {areas.length === 0 && <span className="text-sm text-ink-3">Belum ada. Customer tidak diminta pilih lantai.</span>}
      </div>
      <form onSubmit={add} className="mt-4 flex gap-2">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Contoh: Outdoor, Smoking Area" className={inputCls} />
        <Button type="submit" variant="secondary"><Plus size={16} />Tambah</Button>
      </form>
    </Card>
  );
}
