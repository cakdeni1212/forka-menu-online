"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Delete, Loader2, LogIn, LogOut, X, Check, CameraOff, MapPin, MapPinOff, RotateCw } from "lucide-react";
import { distanceM, getLocation, type Geo, type GeoFence } from "@/lib/geo";
import { supabase, errMsg } from "@/lib/supabase";
import { useStaff } from "@/lib/useStaff";
import StaffGate from "@/components/StaffGate";

export default function AbsenPage() {
  const s = useStaff();
  return (
    <StaffGate s={s} title="Login tablet absen">
      <Absen outletId={s.outletId!} outletName={s.outlets.find((o) => o.id === s.outletId)?.name ?? ""} />
    </StaffGate>
  );
}

type Step = { kind: "pin" } | { kind: "selfie"; name: string; nextType: "in" | "out" } | { kind: "done"; name: string; type: "in" | "out"; at: string };

const DONE_MS = 5000;

type GeoState = { status: "off" | "loading" | "ok" | "far" | "error"; g?: Geo; dist?: number; msg?: string };

function Absen({ outletId, outletName }: { outletId: string; outletName: string }) {
  const [step, setStep] = useState<Step>({ kind: "pin" });
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [now, setNow] = useState<Date | null>(null);
  const [fence, setFence] = useState<GeoFence | null>(null);
  const [geo, setGeo] = useState<GeoState>({ status: "off" });

  // Aturan radius outlet
  useEffect(() => {
    supabase().from("outlets").select("geo_lat, geo_lng, geo_radius_m, geo_enabled").eq("id", outletId).single()
      .then(({ data }) => setFence(data as GeoFence | null));
  }, [outletId]);

  const locate = useCallback(async () => {
    if (!fence?.geo_enabled || fence.geo_lat == null || fence.geo_lng == null) return setGeo({ status: "off" });
    setGeo({ status: "loading" });
    try {
      const g = await getLocation();
      const dist = distanceM(fence.geo_lat, fence.geo_lng, g.lat, g.lng);
      const ok = dist <= fence.geo_radius_m + Math.min(g.accuracy, 50);
      setGeo({ status: ok ? "ok" : "far", g, dist });
    } catch (e) {
      setGeo({ status: "error", msg: e instanceof Error ? e.message : "Lokasi tidak terbaca" });
    }
  }, [fence]);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Kembali ke layar PIN otomatis setelah selesai
  useEffect(() => {
    if (step.kind !== "done") return;
    const t = setTimeout(() => setStep({ kind: "pin" }), DONE_MS);
    return () => clearTimeout(t);
  }, [step]);

  const checkPin = useCallback(async (p: string) => {
    if (p.length < 4) return;
    setBusy(true);
    setError("");
    const { data, error } = await supabase().rpc("attendance_check_pin", { p_outlet_id: outletId, p_pin: p });
    setBusy(false);
    if (error) {
      setError(errMsg(error));
      setShake((n) => n + 1);
      setPin("");
      return;
    }
    setStep({ kind: "selfie", name: data.name, nextType: data.next_type });
    locate();
  }, [outletId, locate]);

  const press = useCallback((d: string) => {
    if (busy) return;
    setPin((p) => (p + d).slice(0, 6));
    setError("");
  }, [busy]);

  // Keyboard fisik di layar PIN
  useEffect(() => {
    if (step.kind !== "pin") return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") checkPin(pin);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step.kind, press, checkPin, pin]);

  async function submitSelfie(blob: Blob) {
    setBusy(true);
    setError("");
    const date = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const path = `${outletId}/${date}/${crypto.randomUUID()}.jpg`;
    const sb = supabase();
    const up = await sb.storage.from("absen").upload(path, blob, { contentType: "image/jpeg" });
    if (up.error) {
      setBusy(false);
      setError("Gagal upload foto: " + errMsg(up.error));
      return;
    }
    const { data, error } = await sb.rpc("clock_attendance", {
      p_outlet_id: outletId, p_pin: pin, p_photo_path: path,
      p_lat: geo.g?.lat ?? null, p_lng: geo.g?.lng ?? null, p_accuracy: geo.g?.accuracy ?? null,
    });
    setBusy(false);
    setPin("");
    if (error) {
      setError(errMsg(error));
      setStep({ kind: "pin" });
      return;
    }
    setStep({ kind: "done", name: data.name, type: data.type, at: data.at });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))] md:px-8">
      <header className="flex items-center justify-between">
        <span className="text-[15px] font-extrabold tracking-tight">forka<span className="text-accent">.</span> <span className="font-semibold text-ink-3">absen</span></span>
        <Link href="/kasir" className="flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-sm font-semibold text-ink-2 ring-1 ring-line hover:text-ink">
          <ArrowLeft size={15} /> Ke kasir
        </Link>
      </header>

      <div className="grid flex-1 items-center gap-8 py-8 md:grid-cols-2 md:gap-12">
        {/* Jam */}
        <section className="text-center md:text-left">
          <p className="text-sm font-semibold text-primary-strong">{outletName}</p>
          <p className="tabular mt-2 text-6xl font-extrabold tracking-tight md:text-8xl">
            {now ? now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) : "--.--"}
            <span className="ml-1 text-2xl text-ink-3 md:text-4xl">{now ? now.toLocaleTimeString("id-ID", { second: "2-digit", timeZone: "Asia/Jakarta" }).padStart(2, "0") : ""}</span>
          </p>
          <p className="mt-1 text-lg text-ink-2">{now?.toLocaleDateString("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" })}</p>
          <div className="mt-6 hidden gap-3 md:flex">
            <Hint icon={LogIn} tone="ok" text="PIN → selfie → tercatat" />
            <Hint icon={LogOut} tone="primary" text="Masuk / pulang terdeteksi otomatis" />
          </div>
        </section>

        {/* Panel aksi */}
        <section className="mx-auto w-full max-w-sm">
          {step.kind === "pin" && (
            <div className="animate-rise rounded-[1.75rem] bg-surface p-6 shadow-xl shadow-ink/5 ring-1 ring-line">
              <p className="text-center text-lg font-extrabold tracking-tight">Masukkan PIN absen</p>
              <div key={shake} className={`my-5 flex justify-center gap-3 ${shake ? "animate-[shake_400ms]" : ""}`}>
                {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                  <span key={i} className={`h-4 w-4 rounded-full transition ${i < pin.length ? "scale-110 bg-primary" : "bg-line"}`} />
                ))}
              </div>
              {error && <p className="-mt-1 mb-4 rounded-xl bg-danger-soft px-3 py-2 text-center text-sm font-semibold text-danger">{error}</p>}
              <div className="grid grid-cols-3 gap-2.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <Key key={d} onClick={() => press(d)}>{d}</Key>
                ))}
                <Key onClick={() => setPin(pin.slice(0, -1))} muted label="Hapus"><Delete size={22} /></Key>
                <Key onClick={() => press("0")}>0</Key>
                <button
                  onClick={() => checkPin(pin)}
                  disabled={pin.length < 4 || busy}
                  className="grid h-16 place-items-center rounded-2xl bg-primary text-lg font-extrabold text-white shadow-md shadow-primary/25 transition active:scale-95 disabled:bg-line disabled:text-ink-3 disabled:shadow-none"
                >
                  {busy ? <Loader2 size={22} className="animate-spin" /> : "OK"}
                </button>
              </div>
            </div>
          )}

          {step.kind === "selfie" && (
            <Selfie
              name={step.name}
              nextType={step.nextType}
              busy={busy}
              error={error}
              geo={geo}
              radius={fence?.geo_radius_m ?? 0}
              onRetryGeo={locate}
              onCapture={submitSelfie}
              onCancel={() => {
                setPin("");
                setError("");
                setStep({ kind: "pin" });
              }}
            />
          )}

          {step.kind === "done" && (
            <div className="animate-rise overflow-hidden rounded-[1.75rem] bg-surface text-center shadow-xl shadow-ink/5 ring-1 ring-line">
              <div className="p-8">
                <span className={`mx-auto grid h-20 w-20 animate-pop place-items-center rounded-full text-white shadow-lg ${step.type === "in" ? "bg-ok shadow-ok/30" : "bg-primary shadow-primary/30"}`}>
                  <Check size={40} strokeWidth={3} />
                </span>
                <p className="mt-5 text-2xl font-extrabold tracking-tight">
                  {step.type === "in" ? "Selamat bekerja" : "Hati-hati di jalan"}, {step.name}!
                </p>
                <p className="mt-1.5 text-ink-2">
                  Absen <b>{step.type === "in" ? "masuk" : "pulang"}</b> tercatat jam{" "}
                  <b className="tabular">{new Date(step.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}</b>
                </p>
              </div>
              <button onClick={() => setStep({ kind: "pin" })} className="block w-full border-t border-line py-3.5 text-sm font-bold text-ink-2 hover:bg-canvas">Selesai</button>
              <div className="h-1 bg-line">
                <div className={`h-full origin-left animate-[countdown_5s_linear_forwards] ${step.type === "in" ? "bg-ok" : "bg-primary"}`} />
              </div>
            </div>
          )}
        </section>
      </div>

      <style>{`
        @keyframes shake { 0%,100% { transform: translateX(0) } 20%,60% { transform: translateX(-8px) } 40%,80% { transform: translateX(8px) } }
        @keyframes countdown { from { transform: scaleX(1) } to { transform: scaleX(0) } }
      `}</style>
    </main>
  );
}

function Key({ children, onClick, muted, label }: { children: React.ReactNode; onClick: () => void; muted?: boolean; label?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`grid h-16 place-items-center rounded-2xl text-2xl font-bold transition active:scale-95 ${muted ? "text-ink-3 hover:bg-canvas" : "bg-canvas ring-1 ring-line hover:bg-line/50"}`}
    >
      {children}
    </button>
  );
}

function Hint({ icon: Icon, tone, text }: { icon: typeof LogIn; tone: "ok" | "primary"; text: string }) {
  return (
    <span className="flex items-center gap-2 rounded-2xl bg-surface px-3.5 py-2.5 text-sm text-ink-2 ring-1 ring-line">
      <span className={`grid h-7 w-7 place-items-center rounded-full ${tone === "ok" ? "bg-ok-soft text-ok" : "bg-primary-soft text-primary-strong"}`}><Icon size={14} /></span>
      {text}
    </span>
  );
}

function Selfie({ name, nextType, busy, error, geo, radius, onRetryGeo, onCapture, onCancel }: {
  name: string; nextType: "in" | "out"; busy: boolean; error: string; geo: GeoState; radius: number; onRetryGeo: () => void;
  onCapture: (b: Blob) => void; onCancel: () => void;
}) {
  const geoBlocked = geo.status !== "off" && geo.status !== "ok";
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camError, setCamError] = useState("");
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setCamError("Kamera tidak bisa dibuka. Izinkan akses kamera di browser."));
    if (!navigator.mediaDevices) setCamError("Browser ini tidak mendukung kamera (harus pakai HTTPS).");
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    setFlash(true);
    setTimeout(() => setFlash(false), 250);
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(v, 0, 0);
    // cap nama + waktu di foto
    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.fillRect(0, c.height - 28, c.width, 28);
    ctx.fillStyle = "#fff";
    ctx.font = "16px sans-serif";
    ctx.fillText(`${name} · ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}`, 8, c.height - 9);
    c.toBlob((b) => b && onCapture(b), "image/jpeg", 0.75);
  }

  const masuk = nextType === "in";
  return (
    <div className="animate-rise overflow-hidden rounded-[1.75rem] bg-surface shadow-xl shadow-ink/5 ring-1 ring-line">
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <div>
          <p className="text-sm text-ink-3">Halo,</p>
          <p className="text-xl font-extrabold tracking-tight">{name}</p>
        </div>
        <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-extrabold ${masuk ? "bg-ok-soft text-ok" : "bg-primary-soft text-primary-strong"}`}>
          {masuk ? <LogIn size={15} /> : <LogOut size={15} />}
          Absen {masuk ? "MASUK" : "PULANG"}
        </span>
      </div>
      <div className="relative mx-5 overflow-hidden rounded-2xl bg-ink">
        {camError ? (
          <div className="grid aspect-[4/3] place-items-center p-6 text-center text-sm text-white/80">
            <div><CameraOff size={32} className="mx-auto mb-2 text-white/50" />{camError}</div>
          </div>
        ) : (
          <>
            <video ref={videoRef} autoPlay playsInline muted className="aspect-[4/3] w-full -scale-x-100 object-cover" />
            {/* bingkai wajah */}
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="h-[70%] w-[48%] rounded-[50%] border-2 border-dashed border-white/60" />
            </div>
            <p className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold text-white/80">Posisikan wajah di dalam bingkai</p>
            {flash && <div className="absolute inset-0 animate-fade-in bg-white" />}
          </>
        )}
      </div>
      {geo.status !== "off" && (
        <div className={`mx-5 mt-3 flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm ${
          geo.status === "ok" ? "bg-ok-soft text-ok" : geo.status === "loading" ? "bg-canvas text-ink-2" : "bg-danger-soft text-danger"
        }`}>
          {geo.status === "loading" ? <Loader2 size={16} className="shrink-0 animate-spin" /> : geo.status === "ok" ? <MapPin size={16} className="shrink-0" /> : <MapPinOff size={16} className="shrink-0" />}
          <span className="flex-1 font-semibold">
            {geo.status === "loading" && "Mengecek lokasi…"}
            {geo.status === "ok" && `Di area Forka (± ${Math.round(geo.dist!)} m)`}
            {geo.status === "far" && `Di luar area: ± ${Math.round(geo.dist!)} m dari outlet (maks ${radius} m)`}
            {geo.status === "error" && geo.msg}
          </span>
          {(geo.status === "far" || geo.status === "error") && (
            <button onClick={onRetryGeo} className="flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1 text-xs font-bold text-ink ring-1 ring-line"><RotateCw size={12} />Cek lagi</button>
          )}
        </div>
      )}
      {error && <p className="mx-5 mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="flex gap-2 p-5">
        <button onClick={onCancel} className="flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3.5 font-bold text-ink-2 ring-1 ring-line hover:bg-canvas"><X size={18} />Batal</button>
        <button
          onClick={capture}
          disabled={busy || !!camError || geoBlocked}
          className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 font-extrabold text-white shadow-md transition active:scale-[0.98] disabled:opacity-50 ${masuk ? "bg-ok shadow-ok/25" : "bg-primary shadow-primary/25"}`}
        >
          {busy ? <Loader2 size={20} className="animate-spin" /> : <Camera size={20} />}
          {busy ? "Menyimpan…" : "Ambil selfie"}
        </button>
      </div>
    </div>
  );
}
