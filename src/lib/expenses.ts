import { Coffee, ChefHat, Building2, HandCoins, type LucideIcon } from "lucide-react";
import { supabase } from "@/lib/supabase";

export type ExpenseGroup = "bar" | "dapur" | "operasional" | "lainnya";

export type Expense = {
  id: string; outlet_id: string; expense_date: string; category: string; category_group: ExpenseGroup;
  exclude_from_profit: boolean; amount: number; note: string | null;
  paid_with: "cash" | "transfer" | "qris" | "other"; receipt_path: string | null; created_at: string;
};

export type ExpenseCategory = {
  id: string; grp: ExpenseGroup; name: string; description: string | null;
  exclude_from_profit: boolean; is_active: boolean; sort_order: number;
};

export const GROUPS: { key: ExpenseGroup; label: string; icon: LucideIcon; color: string }[] = [
  { key: "bar", label: "BAR", icon: Coffee, color: "#0a9b95" },
  { key: "dapur", label: "Dapur", icon: ChefHat, color: "#e8822e" },
  { key: "operasional", label: "Operasional", icon: Building2, color: "#6366f1" },
  { key: "lainnya", label: "Lainnya", icon: HandCoins, color: "#9a948c" },
];
export const groupMeta = (g: ExpenseGroup) => GROUPS.find((x) => x.key === g) ?? GROUPS[3];

export const PAID_WITH_LABEL: Record<Expense["paid_with"], string> = { cash: "Tunai", transfer: "Transfer", qris: "QRIS", other: "Lainnya" };

export async function fetchCategories(): Promise<ExpenseCategory[]> {
  const { data } = await supabase().from("expense_categories").select("*").order("grp").order("sort_order").order("name");
  return (data as ExpenseCategory[]) ?? [];
}

/** Ambil pengeluaran antara dua tanggal (inklusif, YYYY-MM-DD). outletId null = semua outlet yang boleh diakses. */
export async function fetchExpenses(outletId: string | null, from: string, to: string): Promise<Expense[]> {
  let q = supabase().from("expenses").select("*").gte("expense_date", from).lte("expense_date", to)
    .order("expense_date", { ascending: false }).order("created_at", { ascending: false });
  if (outletId) q = q.eq("outlet_id", outletId);
  const { data } = await q;
  return (data as Expense[]) ?? [];
}

export const sumAmount = (list: { amount: number }[]) => list.reduce((s, e) => s + e.amount, 0);
/** Total yang mengurangi laba (Cashbon dll tidak ikut). */
export const sumCost = (list: Expense[]) => sumAmount(list.filter((e) => !e.exclude_from_profit));

/** Total per kelompok lalu per item, urut terbesar. */
export function byGroup(list: Expense[]) {
  return GROUPS.map((g) => {
    const items = list.filter((e) => e.category_group === g.key);
    const m = new Map<string, number>();
    items.forEach((e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount));
    return {
      ...g,
      total: sumAmount(items),
      items: [...m.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    };
  }).filter((g) => g.total > 0);
}

/** Link sementara (5 menit) untuk membuka foto nota di bucket privat. */
export async function receiptUrl(path: string): Promise<string | null> {
  const { data } = await supabase().storage.from("nota").createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
export const removeReceipt = (path: string) => supabase().storage.from("nota").remove([path]);
