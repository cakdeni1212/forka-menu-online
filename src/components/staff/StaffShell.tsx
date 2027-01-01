"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut, type LucideIcon } from "lucide-react";
import type { Outlet } from "@/lib/types";

export type NavItem<K extends string> = { key: K; label: string; icon: LucideIcon; badge?: number; href?: string };

/**
 * Kerangka halaman staff (kasir/admin): rail navigasi di kiri (tablet/desktop),
 * tab bar di bawah (HP), dan top bar berisi outlet, jam, dan nama staff.
 */
export function StaffShell<K extends string>({
  title, nav, active, onNav, outlets, outletId, onOutlet, staffName, onSignOut, actions, children, homeLink = true,
}: {
  title: string;
  /** Logo "f." bisa diklik ke halaman utama? (kasir: tidak) */
  homeLink?: boolean;
  nav: NavItem<K>[];
  active: K;
  onNav: (k: K) => void;
  outlets: Outlet[];
  outletId: string;
  onOutlet: (id: string) => void;
  staffName?: string;
  onSignOut: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const outlet = outlets.find((o) => o.id === outletId);
  return (
    <div className="min-h-dvh md:pl-[88px] print:pl-0">
      {/* Rail kiri */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col print:!hidden items-center border-r border-line bg-surface py-5 md:flex">
        {homeLink ? (
          <Link href="/" className="text-lg font-extrabold tracking-tight">f<span className="text-accent">.</span></Link>
        ) : (
          <span className="select-none text-lg font-extrabold tracking-tight">f<span className="text-accent">.</span></span>
        )}
        <nav className="mt-8 flex flex-1 flex-col gap-1.5">
          {nav.map((n) => <RailButton key={n.key} item={n} active={active === n.key} onClick={() => onNav(n.key)} />)}
        </nav>
        <button onClick={onSignOut} title="Keluar" className="flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-semibold text-ink-3 transition hover:bg-canvas hover:text-danger">
          <LogOut size={20} />
          Keluar
        </button>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 flex print:hidden items-center gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur-md md:px-6">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold leading-tight tracking-tight">{title}</h1>
          {outlets.length > 1 ? (
            <select value={outletId} onChange={(e) => onOutlet(e.target.value)} className="-ml-1 max-w-full truncate rounded-md bg-transparent px-1 text-xs font-medium text-ink-3 outline-none hover:text-ink">
              {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          ) : (
            <p className="truncate text-xs font-medium text-ink-3">{outlet?.name}</p>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {actions}
          <Clock />
          {staffName && (
            <span className="flex items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3 ring-1 ring-line">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-bold text-white">{staffName.slice(0, 1).toUpperCase()}</span>
              <span className="hidden text-sm font-semibold sm:inline">{staffName}</span>
            </span>
          )}
          <button onClick={onSignOut} aria-label="Keluar" className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-surface hover:text-danger md:hidden"><LogOut size={18} /></button>
        </div>
      </header>

      <div className="pb-24 md:pb-0">{children}</div>

      {/* Tab bar bawah untuk HP */}
      <nav className="no-scrollbar fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto print:hidden border-t border-line bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        {nav.map((n) => {
          const on = active === n.key;
          const Icon = n.icon;
          const inner = (
            <>
              <span className="relative">
                <Icon size={21} strokeWidth={on ? 2.4 : 2} />
                {!!n.badge && <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{n.badge}</span>}
              </span>
              {n.label}
            </>
          );
          const cls = `flex min-w-[64px] flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${on ? "text-ink" : "text-ink-3"}`;
          return n.href ? <Link key={n.key} href={n.href} className={cls}>{inner}</Link> : <button key={n.key} onClick={() => onNav(n.key)} className={cls}>{inner}</button>;
        })}
      </nav>
    </div>
  );
}

function RailButton<K extends string>({ item, active, onClick }: { item: NavItem<K>; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  const cls = `relative flex w-[68px] flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[11px] font-semibold transition ${
    active ? "bg-primary text-white" : "text-ink-3 hover:bg-canvas hover:text-ink"
  }`;
  const inner = (
    <>
      <Icon size={20} strokeWidth={active ? 2.4 : 2} />
      <span className="text-center leading-tight">{item.label}</span>
      {!!item.badge && (
        <span key={item.badge} className="absolute right-2 top-1.5 grid h-[18px] min-w-[18px] animate-pop place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{item.badge}</span>
      )}
    </>
  );
  return item.href ? <Link href={item.href} className={cls}>{inner}</Link> : <button onClick={onClick} className={cls}>{inner}</button>;
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <span className="tabular hidden rounded-full px-3 py-1.5 text-sm font-semibold text-ink-2 lg:inline">
      {now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}
    </span>
  );
}
