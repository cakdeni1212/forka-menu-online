"use client";

import { useEffect, useState } from "react";
import { MapPin, LocateFixed, Loader2, ExternalLink } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase";
import { getLocation, mapsLink, type GeoFence } from "@/lib/geo";
import { Badge, Button, Card, Field, Switch, inputCls } from "@/components/ui/kit";
import { toast } from "@/components/ui/feedback";

/** Pengaturan titik lokasi outlet + radius absen. */
export default function LokasiAbsen({ outletId }: { outletId: string }) {
  const [f, setF] = useState<GeoFence | null>(null);
  const [locating, setLocating] = useState(false);
  const [acc, setAcc] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase().from("outlets").select("geo_lat, geo_lng, geo_radius_m, geo_enabled").eq("id", outletId).single()
      .then(({ data }) => setF(data as GeoFence));
  }, [outletId]);

  async function useHere() {
    setLocating(true);
    try {
      const g = await getLocation(15000);
      setF((x) => x && { ...x, geo_lat: Number(g.lat.toFixed(6)), geo_lng: Number(g.lng.toFixed(6)) });
      setAcc(Math.round(g.accuracy));
      toast(`Lokasi terbaca (akurasi ± ${Math.round(g.accuracy)} m). Jangan lupa simpan`, "info");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lokasi tidak terbaca", "error");
    }
    setLocating(false);
  }

  async function save(enabled = f?.geo_enabled ?? false) {
    if (!f) return;
    setBusy(true);
    const { error } = await supabase().rpc("set_outlet_geofence", {
      p_outlet_id: outletId, p_lat: f.geo_lat, p_lng: f.geo_lng, p_radius_m: f.geo_radius_m, p_enabled: enabled,
    });
    setBusy(false);
    if (error) return toast(errMsg(error), "error");
    setF({ ...f, geo_enabled: enabled });
    toast(enabled ? `Absen dibatasi radius ${f.geo_radius_m} m` : "Pengaturan lokasi disimpan");
  }

  if (!f) return <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-line" />;
  const hasPoint = f.geo_lat != null && f.geo_lng != null;

  return (
    <Card
      title={<span className="flex items-center gap-2"><MapPin size={17} className="text-primary" />Lokasi absen</span>}
      subtitle="Absen hanya bisa dilakukan di dalam radius outlet (pakai GPS perangkat)."
      action={f.geo_enabled ? <Badge tone="ok">Aktif</Badge> : <Badge>Nonaktif</Badge>}
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <div>
          <span className="mb-1.5 block text-xs font-bold text-ink-2">Titik lokasi Forka</span>
          <div className="flex gap-2">
            <input
              value={hasPoint ? `${f.geo_lat}, ${f.geo_lng}` : ""}
              onChange={(e) => {
                const m = e.target.value.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
                setF({ ...f, geo_lat: m ? Number(m[1]) : null, geo_lng: m ? Number(m[2]) : null });
              }}
              placeholder="-6.200000, 106.816666"
              className={`${inputCls} tabular`}
            />
            <Button type="button" variant="secondary" onClick={useHere} disabled={locating} title="Pakai lokasi perangkat ini">
              {locating ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />}
              <span className="hidden sm:inline">Lokasi saat ini</span>
            </Button>
          </div>
          <p className="mt-1 text-xs text-ink-3">
            {acc != null && `Akurasi ± ${acc} m · `}
            Klik “Lokasi saat ini” saat berada di outlet, atau tempel koordinat dari Google Maps.
            {hasPoint && <> <a href={mapsLink(f.geo_lat!, f.geo_lng!)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-bold text-primary-strong hover:underline">Cek di Maps<ExternalLink size={11} /></a></>}
          </p>
        </div>
        <Field label={`Radius: ${f.geo_radius_m} m`} hint="Disarankan 50–150 m. Di dalam gedung GPS bisa meleset ± 20–50 m.">
          <input type="range" min={30} max={500} step={10} value={f.geo_radius_m} onChange={(e) => setF({ ...f, geo_radius_m: Number(e.target.value) })} className="w-full accent-[var(--color-primary)]" />
        </Field>
        <div className="flex items-center gap-3 lg:pb-6">
          <label className="flex items-center gap-2 text-sm font-bold">
            <Switch checked={f.geo_enabled} onChange={(v) => save(v)} label="Batasi radius" />
            Batasi radius
          </label>
          <Button onClick={() => save()} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : null}Simpan</Button>
        </div>
      </div>
    </Card>
  );
}
