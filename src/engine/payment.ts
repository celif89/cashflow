// Sposób płatności: rozpoznanie z opisu w wyciągu i podsumowania (ile gotówką, ile kartą…).
import { monthOf } from "./dates";
import { fromGr, toGr } from "./money";
import { fold } from "./stats";
import type { PaymentMethod, Transaction } from "./types";

/** Kolejność = kolejność na wykresach (kolory w tej kolejności są sprawdzone pod kątem rozróżnialności). */
export const METHODS: { value: PaymentMethod; label: string; short: string }[] = [
  { value: "card", label: "Karta", short: "karta" },
  { value: "transfer", label: "Przelew", short: "przelew" },
  { value: "cash", label: "Gotówka", short: "gotówka" },
  { value: "blik", label: "BLIK", short: "BLIK" },
];

export const methodLabel = (m: PaymentMethod | null | undefined) => METHODS.find((x) => x.value === m)?.label ?? "Nie podano";

export const isMethod = (v: unknown): v is PaymentMethod => METHODS.some((m) => m.value === v);

/**
 * Sposób płatności z opisu w wyciągu: „TRANSAKCJA KARTĄ”, „Płatność kartą” → karta; „BLIK” → BLIK;
 * „PRZELEW”, „ZLECENIE STAŁE”, „POLECENIE ZAPŁATY”, „SPŁATA KREDYTU” → przelew.
 * Wypłata z bankomatu to nie płatność (zamiana na gotówkę) – null.
 */
export function methodFromBankText(text: string): PaymentMethod | null {
  // najpierw rodzaj operacji (pierwszy człon opisu, np. „TRANSAKCJA KARTĄ DEBETOWĄ”), potem cały opis –
  // żeby „PRZELEW … spłata karty” nie wyszło jako karta
  for (const part of [text.split(" · ")[0], text]) {
    const f = ` ${fold(part)} `;
    if (/ (bankomat|atm|wyplata gotowki|wplatomat) /.test(f)) return null;
    if (f.includes(" blik ")) return "blik";
    if (/ (przelew|zlecenie stale|polecenie zaplaty|splata kredytu|splata raty|place z) /.test(f)) return "transfer";
    if (/ (karta|karty|visa|mastercard|apple pay|google pay) /.test(f)) return "card";
  }
  return null;
}

export interface MethodTotal { method: PaymentMethod | null; amount: number; count: number; share: number }

/** Wydatki według sposobu płatności (w kolejności METHODS, „nie podano” na końcu; pomija zera). */
export function byMethod(txs: Transaction[]): MethodTotal[] {
  const acc = new Map<PaymentMethod | null, { gr: number; count: number }>();
  let all = 0;
  for (const t of txs) {
    if (t.kind !== "expense" || t.status === "pending") continue;
    const m = isMethod(t.payment_method) ? t.payment_method : null;
    const a = acc.get(m) ?? { gr: 0, count: 0 };
    a.gr += toGr(t.amount);
    a.count++;
    acc.set(m, a);
    all += toGr(t.amount);
  }
  return [...METHODS.map((m) => m.value), null]
    .filter((m) => acc.has(m))
    .map((m) => ({ method: m, amount: fromGr(acc.get(m)!.gr), count: acc.get(m)!.count, share: all ? acc.get(m)!.gr / all : 0 }));
}

export type MethodMonth = { month: string } & Record<PaymentMethod | "none", number>;

/** Miesiąc po miesiącu: kwota albo liczba wydatków według sposobu płatności. */
export function monthlyByMethod(txs: Transaction[], months: string[], measure: "amount" | "count" = "amount"): MethodMonth[] {
  const idx = new Map(months.map((m, i) => [m, i]));
  const rows = months.map((month) => ({ month, card: 0, transfer: 0, cash: 0, blik: 0, none: 0 }));
  for (const t of txs) {
    if (t.kind !== "expense" || t.status === "pending") continue;
    const i = idx.get(monthOf(t.day));
    if (i === undefined) continue;
    const key = isMethod(t.payment_method) ? t.payment_method : "none";
    rows[i][key] += measure === "amount" ? toGr(t.amount) : 1;
  }
  return measure === "amount"
    ? rows.map((r) => ({ ...r, card: fromGr(r.card), transfer: fromGr(r.transfer), cash: fromGr(r.cash), blik: fromGr(r.blik), none: fromGr(r.none) }))
    : rows;
}
