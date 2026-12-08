/** Lokasi perangkat untuk absen dalam radius outlet. */
export type Geo = { lat: number; lng: number; accuracy: number };
export type GeoFence = { geo_lat: number | null; geo_lng: number | null; geo_radius_m: number; geo_enabled: boolean };

/** Jarak dua titik dalam meter (haversine) — sama dengan geo_distance_m di database. */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

/**
 * Ambil lokasi seakurat mungkin dalam batas waktu: pantau GPS beberapa detik
 * dan pakai bacaan paling akurat (berhenti lebih cepat kalau akurasi sudah ≤ 25 m).
 */
export function getLocation(timeoutMs = 10000): Promise<Geo> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Perangkat ini tidak mendukung lokasi"));
    let best: Geo | null = null;
    const done = (fn: () => void) => { navigator.geolocation.clearWatch(id); clearTimeout(t); fn(); };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const g = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        if (!best || g.accuracy < best.accuracy) best = g;
        if (g.accuracy <= 25) done(() => resolve(g));
      },
      (e) => done(() => reject(new Error(e.code === e.PERMISSION_DENIED ? "Akses lokasi ditolak. Izinkan lokasi di pengaturan browser" : "Lokasi tidak terbaca. Pastikan GPS menyala"))),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
    const t = setTimeout(() => done(() => (best ? resolve(best) : reject(new Error("Lokasi tidak terbaca. Pastikan GPS menyala")))), timeoutMs);
  });
}

export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;
