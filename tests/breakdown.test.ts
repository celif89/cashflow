import { describe, expect, it } from "vitest";
import { filterExpenses, groupByCat, presetRange, receiptItems, sumProducts } from "../src/engine/breakdown";
import type { Receipt, Transaction } from "../src/engine/types";

let id = 1;
const tx = (p: Partial<Transaction>): Transaction => ({ id: id++, day: "2026-12-05", amount: 10, kind: "expense", category_id: 1, merchant: null, note: null, receipt_id: null, ...p });

describe("okres", () => {
  it("gotowe wybory od dzisiejszej daty, także przez granicę roku", () => {
    expect(presetRange("month", "2026-12-11")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(presetRange("prev", "2026-01-11")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(presetRange("3m", "2026-02-11")).toEqual({ from: "2025-12-01", to: "2026-02-28" });
    expect(presetRange("year", "2026-12-11")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
});

describe("zestawienie transakcji", () => {
  const txs = [
    tx({ category_id: 1, amount: 100, merchant: "Biedronka" }),
    tx({ category_id: 1, amount: 50.5, merchant: "Lidl", day: "2026-12-10" }),
    tx({ category_id: 7, amount: 200, merchant: "Empik", note: "prezent dla mamy" }),
    tx({ category_id: 3, amount: 90 }),
    tx({ category_id: null, amount: 5 }),
    tx({ category_id: 1, amount: 999, day: "2026-11-30" }), // poza okresem
    tx({ category_id: 1, amount: 999, kind: "income" }), // przychód
    tx({ category_id: 1, amount: 999, status: "pending" }), // czeka
  ];
  const f = (cats: (number | "none")[], q?: string) => ({ from: "2026-12-01", to: "2026-12-31", cats: new Set(cats), q });

  it("wybrane kategorie (prezenty + spożywcze), tylko zatwierdzone wydatki z okresu", () => {
    const r = filterExpenses(txs, f([1, 7]));
    expect(r.map((t) => t.amount)).toEqual([100, 50.5, 200]);
  });
  it("pusty wybór = wszystkie kategorie, „none” = bez kategorii", () => {
    expect(filterExpenses(txs, f([]))).toHaveLength(5);
    expect(filterExpenses(txs, f(["none"])).map((t) => t.amount)).toEqual([5]);
  });
  it("wyszukiwanie po sklepie i notatce", () => {
    expect(filterExpenses(txs, f([], "mamy")).map((t) => t.merchant)).toEqual(["Empik"]);
    expect(filterExpenses(txs, f([], "LIDL")).map((t) => t.amount)).toEqual([50.5]);
  });
  it("grupy po kategoriach z sumami i udziałem, od największej", () => {
    const g = groupByCat(filterExpenses(txs, f([1, 7])));
    expect(g.map((x) => [x.key, x.total, x.count])).toEqual([[7, 200, 1], [1, 150.5, 2]]);
    expect(g[0].share).toBeCloseTo(200 / 350.5);
  });
});

describe("produkty z paragonów", () => {
  const receipts: Receipt[] = [
    { id: 1, day: "2026-12-02", merchant: "Biedronka", total: 30, image_path: null, items: [
      { name: "Masło Extra 200g", amount: 7.99, category_id: 1 },
      { name: "Płyn do naczyń", amount: 8.49, category_id: 4 },
      { name: "Chleb", amount: 5.49, category_id: 1 },
    ] },
    { id: 2, day: "2026-12-09", merchant: "Lidl", total: 20, image_path: null, items: [
      { name: "MASŁO EXTRA 200 g", amount: 8.49, category_id: 1 },
      { name: "Kartka świąteczna", amount: 6.5, category_id: 7 },
    ] },
    { id: 3, day: "2026-11-20", merchant: "Lidl", total: 9, image_path: null, items: [{ name: "Masło Extra 200g", amount: 9, category_id: 1 }] },
  ];
  const f = { from: "2026-12-01", to: "2026-12-31", cats: new Set<number | "none">([1, 7]) };

  it("pozycje z wybranych kategorii i okresu", () => {
    expect(receiptItems(receipts, f).map((r) => r.name)).toEqual(["Masło Extra 200g", "Chleb", "MASŁO EXTRA 200 g", "Kartka świąteczna"]);
  });
  it("te same produkty razem – mimo innej pisowni i gramatury zapisanej ze spacją", () => {
    const s = sumProducts(receiptItems(receipts, f));
    expect(s[0]).toMatchObject({ name: "Masło Extra 200g", count: 2, total: 16.48, avg: 8.24, lastDay: "2026-12-09", merchants: ["Biedronka", "Lidl"] });
    expect(s.map((x) => x.count)).toEqual([2, 1, 1]);
  });
});
