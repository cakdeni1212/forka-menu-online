"use client";

import LoginForm from "@/components/LoginForm";
import type { useStaff } from "@/lib/useStaff";

/** Tampilkan login / pesan akses ditolak sebelum masuk halaman staff. */
export default function StaffGate({ s, title, children }: { s: ReturnType<typeof useStaff>; title: string; children: React.ReactNode }) {
  if (s.loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-primary" />
      </div>
    );
  }
  if (!s.session) return <LoginForm title={title} />;
  if (!s.staff || !s.staff.is_active) {
    return (
      <Notice title="Akun belum terdaftar sebagai staff" body="Minta owner menambahkan akun ini di daftar staff.">
        <button onClick={s.signOut} className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white">Keluar</button>
      </Notice>
    );
  }
  if (!s.outletId) return <Notice title="Belum ada outlet" body="Tambahkan outlet dulu di Supabase." />;
  return <>{children}</>;
}

function Notice({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm text-center">
        <p className="text-lg font-bold">{title}</p>
        <p className="mt-1 text-sm text-ink-2">{body}</p>
        {children}
      </div>
    </main>
  );
}
