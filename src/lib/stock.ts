import { Coffee, ChefHat, Package, Cookie, type LucideIcon } from "lucide-react";
import { supabase } from "@/lib/supabase";

export type InvGroup = "bar" | "dapur" | "kemasan" | "produk";
export type Unit = "gr" | "ml" | "pcs";

export type InvItem = {
  id: string; outlet_id: string; name: string; grp: InvGroup; unit: Unit; stock: number; avg_cost: number;
  min_stock: number; expense_category: string | null; is_active: boolean; sort_order: number;
};
export type RecipeLine = { product_id: string; item_id: string; qty: number };
export type Movement = {
  id: string; item_id: string; type: "purchase" | "sale" | "opname" | "waste" | "adjust"; qty: number; unit_cost: number;
  stock_after: number | null; note: string | null; created_at: string; order_id: string | null; expense_id: string | null; opname_id: string | null;
};
export type Opname = { id: string; note: string | null; item_count: number; value_diff: number; created_at: string };
export type OpnameLine = { opname_id: string; item_id: string; system_qty: number; counted_qty: number; diff: number; unit_cost: number };

export const INV_GROUPS: { key: InvGroup; label: string; icon: LucideIcon; color: string }[] = [
  { key: "bar", label: "BAR", icon: Coffee, color: "#0a9b95" },
  { key: "dapur", label: "Dapur", icon: ChefHat, color: "#e8822e" },
  { key: "kemasan", label: "Kemasan", icon: Package, color: "#6366f1" },
  { key: "produk", label: "Produk jadi", icon: Cookie, color: "#ec4899" },
];
export const invGroup = (g: InvGroup) => INV_GROUPS.find((x) => x.key === g) ?? INV_GROUPS[0];

export const MOVE_LABEL: Record<Movement["type"], string> = { purchase: "Belanja", sale: "Terjual", opname: "Opname", waste: "Terbuang", adjust: "Koreksi" };

/** Satuan input: satuan dasar + satuan besar (kg = 1000 gr, liter = 1000 ml). */
export const unitChoices = (u: Unit): { label: string; factor: number }[] =>
  u === "gr" ? [{ label: "gr", factor: 1 }, { label: "kg", factor: 1000 }]
  : u === "ml" ? [{ label: "ml", factor: 1 }, { label: "liter", factor: 1000 }]
  : [{ label: "pcs", factor: 1 }];

/** 2500 gr → "2,5 kg", 750 ml → "750 ml" */
export function fmtQty(q: number, u: Unit) {
  const n = (v: number, d = 2) => v.toLocaleString("id-ID", { maximumFractionDigits: d });
  if (u === "gr" && Math.abs(q) >= 1000) return `${n(q / 1000)} kg`;
  if (u === "ml" && Math.abs(q) >= 1000) return `${n(q / 1000)} liter`;
  return `${n(q, 1)} ${u}`;
}
/** Harga per satuan yang enak dibaca: Rp 125/gr atau Rp 125.000/kg */
export function fmtUnitCost(c: number, u: Unit) {
  if (!c) return "–";
  if (u === "pcs") return `Rp ${Math.round(c).toLocaleString("id-ID")}/pcs`;
  return `Rp ${c.toLocaleString("id-ID", { maximumFractionDigits: c < 10 ? 2 : 0 })}/${u}`;
}

export type HppProduct = { id: string; name: string; price: number; category_id: string | null; hpp_mode: "none" | "recipe" | "manual"; hpp_manual: number; image_url: string | null; is_available: boolean };

/** HPP satu porsi (sama dengan public.product_hpp di database). null = belum diatur. */
export function productHpp(p: HppProduct, recipe: RecipeLine[], items: InvItem[]): number | null {
  if (p.hpp_mode === "manual") return p.hpp_manual;
  if (p.hpp_mode === "recipe") {
    return recipe.filter((r) => r.product_id === p.id).reduce((s, r) => s + r.qty * (items.find((i) => i.id === r.item_id)?.avg_cost ?? 0), 0);
  }
  return null;
}

export async function fetchItems(outletId: string): Promise<InvItem[]> {
  const { data } = await supabase().from("inventory_items").select("*").eq("outlet_id", outletId).order("grp").order("sort_order").order("name");
  return ((data as InvItem[]) ?? []).map((i) => ({ ...i, stock: Number(i.stock), avg_cost: Number(i.avg_cost), min_stock: Number(i.min_stock) }));
}
