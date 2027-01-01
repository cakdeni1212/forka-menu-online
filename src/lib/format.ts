export const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");

export const jam = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

export const tanggalJam = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

// Pembayaran di kasir: tunai atau QRIS lewat mesin EDC (dikonfirmasi manual oleh kasir).
// debit/transfer tetap ada di database untuk data lama, tapi tidak ditawarkan di kasir.
export const PAYMENT_LABEL: Record<string, string> = { cash: "Tunai", qris: "QRIS (EDC)", debit: "Debit", transfer: "Transfer" };

/** Awal hari ini (WIB) dalam ISO, untuk filter laporan harian. */
export function startOfTodayWIB(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600_000);
  const d = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) - 7 * 3600_000;
  return new Date(d).toISOString();
}

/** Apakah waktu ini masih hari ini (WIB)? */
export const hariIni = (iso: string) => new Date(iso).getTime() >= new Date(startOfTodayWIB()).getTime();

/** Jam saja kalau hari ini, tanggal + jam kalau dari hari sebelumnya (mis. bill yang belum dibayar). */
export const jamAtauTanggal = (iso: string) => (hariIni(iso) ? jam(iso) : tanggalJam(iso));

/** "baru saja", "5 mnt", "1 jam 20 mnt" sejak waktu tertentu. */
export function sejak(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} jam ${m % 60} mnt` : `${h} jam`;
}
