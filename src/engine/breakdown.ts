// Zestawienie: wydatki z wybranych kategorii w wybranym okresie – transakcje i produkty z paragonów.
import { addMonths, daysInMonth, monthOf } from "./dates";
import { fromGr, toGr } from "./money";
import { fold } from "./stats";
import type { Receipt, Transaction } from "./types";

export type Preset = "month" | "prev" | "3m" | "year" | "custom";

export const PRESETS: { value: Preset; label: string }[] = [
  { value: "month", label: "Ten miesiąc" },
  { value: "prev", label: "Poprzedni" },
  { value: "3m", label: "3 miesiące" },
  { value: "year", label: "Ten rok" },
  { value: "custom", label: "Własny" },
];

const lastDay = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;

/** Okres dla gotowego wyboru, liczony od dzisiejszej daty. */
export function presetRange(p: Exclude<Preset, "custom">, today: string): { from: string; to: string } {
  const m = monthOf(today);
  switch (p) {
    case "month": return { from: `${m}-01`, to: lastDay(m) };
    case "prev": { const pm = addMonths(m, -1); return { from: `${pm}-01`, to: lastDay(pm) }; }
    case "3m": return { from: `${addMonths(m, -2)}-01`, to: lastDay(m) };
    case "year": return { from: `${m.slice(0, 4)}-01-01`, to: `${m.slice(0, 4)}-12-31` };
  }
}

/** Kategoria w filtrze: id albo „none” (bez kategorii). Pusty zbiór = wszystkie. */
export type CatKey = number | "none";
const catKey = (id: number | null): CatKey => (id === null ? "none" : id);

export interface BreakdownFilter { from: string; to: string; cats: Set<CatKey>; q?: string }

const inRange = (day: string, f: BreakdownFilter) => day >= f.from && day <= f.to;
const catOk = (id: number | null, f: BreakdownFilter) => f.cats.size === 0 || f.cats.has(catKey(id));

/** Wydatki (zatwierdzone) z okresu i kategorii; wyszukiwanie po sklepie, notatce i opisie z banku. */
export function filterExpenses(txs: Transaction[], f: BreakdownFilter): Transaction[] {
  const q = f.q ? fold(f.q) : "";
  return txs.filter((t) => t.kind === "expense" && t.status !== "pending" && inRange(t.day, f) && catOk(t.category_id, f)
    && (!q || fold(`${t.merchant ?? ""} ${t.note ?? ""} ${t.bank_text ?? ""}`).includes(q)));
}

export interface Group<T> { key: CatKey; total: number; count: number; share: number; rows: T[] }

/** Grupy po kategoriach z sumą częściową, od największej. */
export function groupByCat<T extends { category_id: number | null; amount: number }>(rows: T[]): Group<T>[] {
  const map = new Map<CatKey, { gr: number; rows: T[] }>();
  let all = 0;
  for (const r of rows) {
    const k = catKey(r.category_id);
    const g = map.get(k) ?? { gr: 0, rows: [] };
    g.gr += toGr(r.amount);
    g.rows.push(r);
    map.set(k, g);
    all += toGr(r.amount);
  }
  return [...map.entries()]
    .map(([key, g]) => ({ key, total: fromGr(g.gr), count: g.rows.length, share: all ? g.gr / all : 0, rows: g.rows }))
    .sort((a, b) => b.total - a.total);
}

export interface ItemRow { key: string; day: string; merchant: string | null; name: string; category_id: number | null; amount: number; receipt_id: number }

/** Produkty z zeskanowanych paragonów w okresie, z kategoriami z filtra. */
export function receiptItems(receipts: Receipt[], f: BreakdownFilter): ItemRow[] {
  const q = f.q ? fold(f.q) : "";
  const out: ItemRow[] = [];
  for (const r of receipts) {
    if (!inRange(r.day, f)) continue;
    r.items.forEach((it, i) => {
      if (!catOk(it.category_id, f)) return;
      if (q && !fold(`${it.name} ${r.merchant ?? ""}`).includes(q)) return;
      out.push({ key: `${r.id}-${i}`, day: r.day, merchant: r.merchant, name: it.name, category_id: it.category_id, amount: it.amount, receipt_id: r.id });
    });
  }
  return out;
}

export interface ProductSum { key: string; name: string; count: number; total: number; avg: number; lastDay: string; category_id: number | null; merchants: string[] }

/** Te same produkty razem (nazwa bez wielkości liter i polskich znaków): ile razy, ile razem, średnia cena. */
export function sumProducts(rows: ItemRow[]): ProductSum[] {
  const map = new Map<string, { name: string; count: number; gr: number; lastDay: string; cat: number | null; shops: Set<string> }>();
  for (const r of rows) {
    const k = fold(r.name).replace(/\b\d+([.,]\d+)?\s*(g|kg|ml|l|szt)\b/g, "").trim() || fold(r.name);
    const s = map.get(k) ?? { name: r.name, count: 0, gr: 0, lastDay: r.day, cat: r.category_id, shops: new Set<string>() };
    s.count++;
    s.gr += toGr(r.amount);
    // nazwa z najnowszego paragonu, ale „Masło Extra” zamiast „MASŁO EXTRA”, gdy jest taki zapis
    const shouting = (n: string) => {
      const letters = n.match(/\p{L}/gu) ?? [];
      return letters.length > 0 && letters.filter((l) => l === l.toUpperCase()).length / letters.length > 0.7;
    };
    if (r.day >= s.lastDay) s.lastDay = r.day;
    if ((r.day >= s.lastDay && !shouting(r.name)) || (shouting(s.name) && !shouting(r.name))) s.name = r.name;
    if (r.merchant) s.shops.add(r.merchant);
    map.set(k, s);
  }
  return [...map.entries()]
    .map(([key, s]) => ({ key, name: s.name, count: s.count, total: fromGr(s.gr), avg: fromGr(Math.round(s.gr / s.count)), lastDay: s.lastDay, category_id: s.cat, merchants: [...s.shops] }))
    .sort((a, b) => b.total - a.total);
}
