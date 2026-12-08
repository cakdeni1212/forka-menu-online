"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus, Pencil, UserCog, KeyRound, X, ChevronRight } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import type { Employee } from "@/lib/types";
import { Badge, Button, Card, Empty, Field, Switch, inputCls } from "@/components/ui/kit";
import { toast } from "@/components/ui/feedback";
import KaryawanDetail from "./KaryawanDetail";

const empty = { id: "", name: "", jabatan: "", pin: "", is_active: true };

export default function KaryawanAdmin({ outletId, outletName }: { outletId: string; outletName: string }) {
  const [list, setList] = useState<Employee[]>([]);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<Employee | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("employees").select("id, outlet_id, name, jabatan, is_active, created_at").eq("outlet_id", outletId).order("name");
    setList(data ?? []);
  }, [outletId]);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (form.pin && form.pin.length < 4) return toast("PIN minimal 4 angka", "error");
    setBusy(true);
    const { error } = await supabase().rpc("save_employee", {
      p_outlet_id: outletId,
      p_name: form.name,
      p_jabatan: form.jabatan,
      p_pin: form.pin || null,
      p_id: form.id || null,
      p_is_active: form.is_active,
    });
    setBusy(false);
    if (error) return toast(errMsg(error), "error");
    toast(form.id ? "Data karyawan diperbarui" : "Karyawan ditambahkan");
    setForm(empty);
    load();
  }

  const aktif = list.filter((k) => k.is_active).length;

  return (
    <div className="grid gap-5 p-4 md:p-6 lg:grid-cols-[1fr_360px]">
      <Card padded={false} title="Karyawan" subtitle={`${aktif} aktif dari ${list.length} · klik nama untuk lihat riwayat gaji`}>
        {list.length === 0 ? (
          <Empty icon={<UserCog size={22} />} title="Belum ada karyawan" body="Tambah karyawan + PIN supaya bisa absen di tablet outlet." />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((k) => (
              <li key={k.id} onClick={() => setDetail(k)} className={`flex cursor-pointer items-center gap-3 px-5 py-3.5 transition hover:bg-canvas ${form.id === k.id ? "bg-primary-soft/60" : ""}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${k.is_active ? "bg-primary-soft text-primary-strong" : "bg-line text-ink-3"}`}>{k.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate font-semibold ${k.is_active ? "" : "text-ink-3"}`}>{k.name}</p>
                  <p className="text-xs text-ink-3">{k.jabatan ?? "—"}</p>
                </div>
                {k.is_active ? <Badge tone="ok">Aktif</Badge> : <Badge>Nonaktif</Badge>}
                <ChevronRight size={16} className="text-ink-3" />
                <button
                  onClick={(e) => { e.stopPropagation(); setForm({ id: k.id, name: k.name, jabatan: k.jabatan ?? "", pin: "", is_active: k.is_active }); }}
                  aria-label={`Ubah ${k.name}`}
                  className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-line hover:text-ink"
                >
                  <Pencil size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        className="h-fit lg:sticky lg:top-[85px]"
        title={<span className="flex items-center gap-2">{form.id ? <Pencil size={17} className="text-primary" /> : <UserPlus size={17} className="text-primary" />}{form.id ? "Ubah karyawan" : "Tambah karyawan"}</span>}
        action={form.id ? <button onClick={() => setForm(empty)} aria-label="Batal ubah" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-canvas"><X size={16} /></button> : undefined}
      >
        <form onSubmit={save} className="space-y-3">
          <Field label="Nama">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nama lengkap" className={inputCls} />
          </Field>
          <Field label="Jabatan">
            <input value={form.jabatan} onChange={(e) => setForm({ ...form, jabatan: e.target.value })} placeholder="Barista, Kitchen, Kasir…" list="jabatan-list" className={inputCls} />
            <datalist id="jabatan-list">{["Barista", "Kasir", "Kitchen", "Waiter", "Supervisor"].map((j) => <option key={j} value={j} />)}</datalist>
          </Field>
          <Field label={form.id ? "PIN baru" : "PIN absen"} hint={form.id ? "Kosongkan kalau tidak diganti." : "4–6 angka, unik per outlet."}>
            <div className="relative">
              <KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                inputMode="numeric" required={!form.id} placeholder="••••"
                className={`${inputCls} tabular pl-10 tracking-[0.3em]`}
              />
            </div>
          </Field>
          {form.id && (
            <div className="flex items-center justify-between rounded-xl bg-canvas p-3.5">
              <span className="text-sm font-bold">Aktif</span>
              <Switch checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Aktif" />
            </div>
          )}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Menyimpan…" : "Simpan"}</Button>
          <p className="text-xs leading-relaxed text-ink-3">PIN disimpan terenkripsi dan tidak bisa dilihat lagi. Kalau lupa, cukup ganti PIN baru.</p>
        </form>
      </Card>
      {detail && <KaryawanDetail emp={detail} outletId={outletId} outletName={outletName} onClose={() => setDetail(null)} />}
    </div>
  );
}
