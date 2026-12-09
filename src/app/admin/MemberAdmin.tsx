"use client";

import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Search, X, Users, Printer, TrendingUp, TrendingDown, Sparkles, Settings2 } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { rupiah, tanggalJam } from "@/lib/format";
import type { LoyaltySettings, Member } from "@/lib/types";
import { Button, Card, Field, Empty, inputCls, th, td } from "@/components/ui/kit";
import { toast } from "@/components/ui/feedback";

type Tx = { id: string; type: string; points: number; note: string | null; created_at: string; outlets: { name: string } | null };
const TX_LABEL: Record<string, string> = { earn: "Dapat poin", redeem: "Tukar poin", adjust: "Koreksi", reversal: "Pembatalan" };

export default function MemberAdmin({ isOwner }: { isOwner: boolean }) {
  const [q, setQ] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [count, setCount] = useState(0);
  const [selected, setSelected] = useState<Member | null>(null);
  const [settings, setSettings] = useState<LoyaltySettings | null>(null);
  const [origin, setOrigin] = useState("");

  const load = useCallback(async () => {
    let query = supabase().from("members").select("*", { count: "exact" }).order("last_visit_at", { ascending: false, nullsFirst: false }).limit(100);
    const term = q.trim();
    if (term) {
      const digits = term.replace(/\D/g, "").replace(/^62/, "0");
      query = digits.length >= 3 ? query.like("phone", `%${digits}%`) : query.ilike("name", `%${term}%`);
    }
    const { data, count } = await query;
    setMembers(data ?? []);
    setCount(count ?? 0);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    setOrigin(window.location.origin);
    supabase().from("loyalty_settings").select("*").single().then(({ data }) => setSettings(data));
  }, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    const { error } = await supabase().from("loyalty_settings").update({
      rupiah_per_point: settings.rupiah_per_point,
      point_value_rupiah: settings.point_value_rupiah,
      min_redeem_points: settings.min_redeem_points,
      updated_at: new Date().toISOString(),
    }).eq("id", true);
    toast(error ? errMsg(error) : "Aturan poin disimpan", error ? "error" : "success");
  }

  const totalPoints = members.reduce((s, m) => s + m.points, 0);

  return (
    <div className="grid gap-5 p-4 md:p-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[var(--radius-card)] bg-primary p-5 text-white">
            <p className="flex items-center gap-1.5 text-sm text-white/75"><Users size={15} />Total member</p>
            <p className="tabular mt-1 text-3xl font-extrabold tracking-tight">{count.toLocaleString("id-ID")}</p>
          </div>
          <div className="rounded-[var(--radius-card)] bg-surface p-5 ring-1 ring-line">
            <p className="flex items-center gap-1.5 text-sm text-ink-3"><Sparkles size={15} className="text-accent" />Poin beredar{q ? " (hasil cari)" : ""}</p>
            <p className="tabular mt-1 text-3xl font-extrabold tracking-tight">{totalPoints.toLocaleString("id-ID")}</p>
          </div>
        </div>

        <Card
          padded={false}
          title="Daftar member"
          subtitle="Klik member untuk lihat riwayat & koreksi poin"
          action={
            <label className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 ring-1 ring-line focus-within:ring-2 focus-within:ring-primary">
              <Search size={15} className="text-ink-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama / no. HP" className="w-36 bg-transparent text-sm outline-none placeholder:text-ink-3 sm:w-48" />
              {q && <button onClick={() => setQ("")} className="text-ink-3"><X size={14} /></button>}
            </label>
          }
        >
          {members.length === 0 ? (
            <Empty icon={<Users size={22} />} title={q ? "Member gak ketemu" : "Belum ada member"} body={q ? undefined : "Member otomatis terdaftar saat kasir isi nomor HP waktu bayar."} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line"><tr><th className={th}>Member</th><th className={`${th} text-right`}>Poin</th><th className={`${th} hidden text-right sm:table-cell`}>Kunjungan</th><th className={`${th} hidden text-right md:table-cell`}>Total belanja</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {members.map((m) => (
                    <tr key={m.id} onClick={() => setSelected(m)} className={`cursor-pointer transition hover:bg-canvas ${selected?.id === m.id ? "bg-primary-soft/60" : ""}`}>
                      <td className={td}>
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary-strong">{(m.name ?? "?").slice(0, 1).toUpperCase()}</span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{m.name ?? "Tanpa nama"}</p>
                            <p className="tabular text-xs text-ink-3">{m.phone}</p>
                          </div>
                        </div>
                      </td>
                      <td className={`${td} tabular text-right font-extrabold text-accent`}>{m.points}</td>
                      <td className={`${td} tabular hidden text-right text-ink-2 sm:table-cell`}>{m.visit_count}×</td>
                      <td className={`${td} tabular hidden text-right text-ink-2 md:table-cell`}>{rupiah(m.total_spent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <aside className="space-y-5">
        {selected && <MemberDetail key={selected.id} member={selected} onClose={() => setSelected(null)} onChanged={(m) => { setSelected(m); load(); }} />}

        {settings && (
          <Card title={<span className="flex items-center gap-2"><Settings2 size={17} className="text-primary" />Aturan poin</span>} subtitle={isOwner ? undefined : "Hanya owner yang bisa mengubah"}>
            <form onSubmit={saveSettings} className="space-y-3">
              <Field label="Belanja untuk 1 poin">
                <NumberRp disabled={!isOwner} value={settings.rupiah_per_point} onChange={(v) => setSettings({ ...settings, rupiah_per_point: v })} />
              </Field>
              <Field label="Nilai 1 poin saat ditukar">
                <NumberRp disabled={!isOwner} value={settings.point_value_rupiah} onChange={(v) => setSettings({ ...settings, point_value_rupiah: v })} />
              </Field>
              <Field label="Minimal poin untuk ditukar">
                <input type="number" min={1} disabled={!isOwner} value={settings.min_redeem_points} onChange={(e) => setSettings({ ...settings, min_redeem_points: Number(e.target.value) })} className={`${inputCls} tabular`} />
              </Field>
              <p className="rounded-xl bg-canvas p-3 text-xs leading-relaxed text-ink-2">
                Contoh: belanja {rupiah(settings.rupiah_per_point * 5)} dapat 5 poin. {settings.min_redeem_points} poin bisa jadi potongan {rupiah(settings.min_redeem_points * settings.point_value_rupiah)}.
              </p>
              {isOwner && <Button type="submit" className="w-full">Simpan aturan</Button>}
            </form>
          </Card>
        )}

        <Card title="QR cek poin" subtitle="Tempel di kasir, customer scan untuk lihat poinnya">
          <div className="qr-sheet flex flex-col items-center">
            <div className="rounded-xl bg-white p-2 ring-1 ring-line">{origin && <QRCodeSVG value={`${origin}/poin`} size={150} marginSize={0} />}</div>
            <p className="mt-3 text-center text-xs text-ink-3">Scan untuk cek poin member Forka</p>
          </div>
          <Button variant="secondary" onClick={() => window.print()} className="mt-4 w-full print:hidden"><Printer size={16} />Cetak</Button>
        </Card>
      </aside>
    </div>
  );
}

function NumberRp({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <div className="relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">Rp</span>
      <input
        inputMode="numeric" disabled={disabled}
        value={value ? value.toLocaleString("id-ID") : ""}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)}
        className={`${inputCls} tabular pl-10`}
      />
    </div>
  );
}

function MemberDetail({ member, onClose, onChanged }: { member: Member; onClose: () => void; onChanged: (m: Member) => void }) {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [pts, setPts] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase().from("point_transactions").select("id, type, points, note, created_at, outlets(name)").eq("member_id", member.id).order("created_at", { ascending: false }).limit(30);
    setTxs((data as unknown as Tx[]) ?? []);
  }, [member.id]);
  useEffect(() => { load(); }, [load]);

  async function adjust(e: React.FormEvent) {
    e.preventDefault();
    const { data, error } = await supabase().rpc("adjust_member_points", { p_member_id: member.id, p_points: Number(pts), p_note: note });
    if (error) return toast(errMsg(error), "error");
    setPts("");
    setNote("");
    toast("Poin dikoreksi");
    onChanged(data as Member);
    load();
  }

  return (
    <section className="animate-rise overflow-hidden rounded-[var(--radius-card)] bg-surface ring-1 ring-line">
      <div className="relative bg-primary p-5 text-white">
        <button onClick={onClose} aria-label="Tutup" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25"><X size={16} /></button>
        <p className="text-lg font-extrabold tracking-tight">{member.name ?? "Member"}</p>
        <p className="tabular text-sm text-white/70">{member.phone}</p>
        <p className="tabular mt-4 text-4xl font-extrabold tracking-tight">{member.points}<span className="ml-1.5 text-base font-semibold text-white/70">poin</span></p>
        <p className="mt-1 text-xs text-white/70">{member.visit_count}× kunjungan · {rupiah(member.total_spent)} · daftar {tanggalJam(member.created_at)}</p>
      </div>
      <form onSubmit={adjust} className="flex gap-2 border-b border-line p-4">
        <input required type="number" value={pts} onChange={(e) => setPts(e.target.value)} placeholder="±poin" className={`${inputCls} tabular w-20`} />
        <input required value={note} onChange={(e) => setNote(e.target.value)} placeholder="Alasan koreksi" className={inputCls} />
        <Button type="submit">OK</Button>
      </form>
      <ul className="max-h-72 space-y-3 overflow-y-auto p-4 text-sm">
        {txs.map((t) => (
          <li key={t.id} className="flex items-center gap-3">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${t.points > 0 ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
              {t.points > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{TX_LABEL[t.type] ?? t.type}</span>
              <span className="block truncate text-xs text-ink-3">{tanggalJam(t.created_at)}{t.outlets ? ` · ${t.outlets.name}` : ""}{t.note ? ` · ${t.note}` : ""}</span>
            </span>
            <span className={`tabular font-bold ${t.points > 0 ? "text-ok" : "text-danger"}`}>{t.points > 0 ? "+" : ""}{t.points}</span>
          </li>
        ))}
        {txs.length === 0 && <li className="py-4 text-center text-ink-3">Belum ada riwayat</li>}
      </ul>
    </section>
  );
}
