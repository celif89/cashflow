import { describe, expect, it } from "vitest";
import { ownTransferReason } from "../src/engine/bank";
import { byMethod, methodFromBankText, monthlyByMethod } from "../src/engine/payment";
import { receiptTransactions, sanitizeScan } from "../src/engine/receipt";
import type { Category, Transaction } from "../src/engine/types";

let id = 1;
const tx = (p: Partial<Transaction>): Transaction => ({ id: id++, day: "2026-11-10", amount: 10, kind: "expense", category_id: 1, merchant: null, note: null, receipt_id: null, ...p });

describe("sposób płatności z opisu w wyciągu (zmyślone opisy)", () => {
  it.each([
    ["TRANSAKCJA KARTĄ DEBETOWĄ · BIEDRONKA 3021 Wroclaw POL · MCC 5411", "card"],
    ["Płatność kartą · LIDL KATOWICE", "card"],
    ["BLIK - PŁATNOŚĆ W INTERNECIE · sklep.pl", "blik"],
    ["PRZELEW P2P · JAN TESTOWY BLIK Przelew na telefon", "transfer"],
    ["PRZELEW KRAJOWY · SM ZACISZE czynsz", "transfer"],
    ["PRZELEW KRAJOWY · BANK spłata karty kredytowej", "transfer"],
    ["ZLECENIE STAŁE · Wspólnota", "transfer"],
    ["POLECENIE ZAPŁATY · TAURON", "transfer"],
    ["SPŁATA KREDYTU · Kredyt ratalny", "transfer"],
    ["WYPŁATA Z BANKOMATU · EURONET Rybnik", null],
    ["Opłata za prowadzenie rachunku", null],
  ])("%s → %s", (text, want) => {
    expect(methodFromBankText(text)).toBe(want);
  });

  it("wypłata z bankomatu jest proponowana do pominięcia", () => {
    expect(ownTransferReason("WYPŁATA Z BANKOMATU · EURONET Rybnik")).toMatch(/bankomatu/);
    expect(ownTransferReason("TRANSAKCJA KARTĄ · ATM PKO · MCC 6011")).toMatch(/gotówkę/);
  });
});

describe("statystyki sposobu płatności", () => {
  const txs = [
    tx({ amount: 100, payment_method: "card" }),
    tx({ amount: 50.5, payment_method: "cash" }),
    tx({ amount: 49.5, payment_method: "cash", day: "2026-10-03" }),
    tx({ amount: 200, payment_method: "transfer" }),
    tx({ amount: 30 }),
    tx({ amount: 999, kind: "income", payment_method: "transfer" }),
    tx({ amount: 77, payment_method: "card", status: "pending" }),
  ];

  it("wydatki według sposobu (bez przychodów i czekających), w stałej kolejności, „nie podano” na końcu", () => {
    const r = byMethod(txs);
    expect(r.map((x) => [x.method, x.amount, x.count])).toEqual([["card", 100], ["transfer", 200], ["cash", 100], [null, 30]].map(([m, a]) => [m, a, m === "cash" ? 2 : 1]));
    expect(r.find((x) => x.method === "cash")!.share).toBeCloseTo(100 / 430);
  });

  it("miesiąc po miesiącu – kwota albo liczba", () => {
    const a = monthlyByMethod(txs, ["2026-10", "2026-11"]);
    expect(a[0]).toMatchObject({ month: "2026-10", cash: 49.5, card: 0 });
    expect(a[1]).toMatchObject({ card: 100, cash: 50.5, transfer: 200, none: 30, blik: 0 });
    expect(monthlyByMethod(txs, ["2026-11"], "count")[0]).toMatchObject({ card: 1, cash: 1, transfer: 1, none: 1 });
  });
});

describe("sposób płatności z paragonu", () => {
  const cats: Category[] = [{ id: 1, name: "Spożywcze", kind: "expense", icon: "x", color: "#000", monthly_limit: null, position: 0, archived: false }];
  it("odczytany sposób przechodzi na transakcje; nieznana wartość → null", () => {
    const r = sanitizeScan({ merchant: "Lidl", date: "2026-11-10", total: 10, items: [{ name: "A", amount: 10, category_id: 1 }], payment_method: "cash" }, cats, "2026-11-20");
    expect(r.payment_method).toBe("cash");
    expect(receiptTransactions({ ...r, day: "2026-11-10" }, true, cats, null)[0].payment_method).toBe("cash");
    expect(sanitizeScan({ merchant: null, date: null, total: 1, items: [], payment_method: "bitcoin" as never }, cats, "2026-11-20").payment_method).toBeNull();
  });
});
