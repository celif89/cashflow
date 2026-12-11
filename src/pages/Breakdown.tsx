import { ArrowDownWideNarrow, CalendarRange, Download, Receipt as ReceiptIcon, Search, TableProperties, X } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { MethodIcon } from "../components/finance";
import { Card, cx, EmptyState, PageHeader, Segmented } from "../components/ui";
import {
  type CatKey, filterExpenses, type Group, groupByCat, type ItemRow, type Preset, PRESETS, presetRange, receiptItems, sumProducts,
} from "../engine/breakdown";
import { today } from "../engine/dates";
import { sum } from "../engine/money";
import { methodLabel } from "../engine/payment";
import type { Category, Transaction } from "../engine/types";
import { download } from "../lib/csv";
import { useData } from "../lib/DataContext";
import { dayLabel, money, percent, plural } from "../lib/format";
import { CategoryIcon } from "../lib/icons";

type View = "tx" | "items";
type Sort = "date" | "amount";

const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Ustawienia zestawienia w adresie (?p=3m&k=1,7&w=items…) – link otwiera to samo. */
function useBreakdownParams() {
  const [params, setParams] = useSearchParams();
  const now = today();
  const p = (params.get("p") as Preset | null) ?? (isDay(params.get("od")) ? "custom" : "month");
  const preset: Preset = PRESETS.some((x) => x.value === p) ? p : "month";
  const range = preset === "custom"
    ? { from: isDay(params.get("od")) ? params.get("od")! : presetRange("month", now).from, to: isDay(params.get("do")) ? params.get("do")! : presetRange("month", now).to }
    : presetRange(preset, now);
  const cats = new Set<CatKey>((params.get("k") ?? "").split(",").filter(Boolean).map((k) => (k === "none" ? "none" : Number(k))).filter((k) => k === "none" || Number.isFinite(k)));
  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };
  return {
    preset, range, cats, q: params.get("q") ?? "",
    view: (params.get("w") === "items" ? "items" : "tx") as View,
    grouped: params.get("g") !== "0",
    summed: params.get("s") === "1",
    sort: (params.get("o") === "amount" ? "amount" : "date") as Sort,
    update,
  };
}

export function BreakdownPage() {
  const { data, categoryById, activeCategories, openEditor } = useData();
  const s = useBreakdownParams();
  const cats = activeCategories("expense");
  // kategorie zaznaczone w adresie, także archiwalne (np. z linku sprzed archiwizacji)
  const pickable: Category[] = [...cats, ...[...s.cats].filter((k): k is number => k !== "none" && !cats.some((c) => c.id === k))
    .map((k) => categoryById.get(k)).filter((c): c is Category => !!c)];
  const filter = useMemo(() => ({ from: s.range.from, to: s.range.to, cats: s.cats, q: s.q }), [s.range.from, s.range.to, s.cats, s.q]);

  const txs = useMemo(() => {
    const list = filterExpenses(data!.transactions, filter);
    return s.sort === "amount" ? [...list].sort((a, b) => b.amount - a.amount) : [...list].sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id);
  }, [data, filter, s.sort]);
  const groups = useMemo(() => groupByCat(txs), [txs]);
  const total = sum(txs.map((t) => t.amount));

  const items = useMemo(() => {
    const list = receiptItems(data!.receipts, filter);
    return s.sort === "amount" ? [...list].sort((a, b) => b.amount - a.amount) : [...list].sort((a, b) => b.day.localeCompare(a.day));
  }, [data, filter, s.sort]);
  const products = useMemo(() => sumProducts(items), [items]);

  const catName = (k: CatKey) => (k === "none" ? "Bez kategorii" : categoryById.get(k)?.name ?? "Usunięta kategoria");
  const toggleCat = (k: CatKey) => {
    const next = new Set(s.cats);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    s.update({ k: [...next].join(",") || null });
  };

  function exportCsv() {
    const esc = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const num = (v: number) => v.toFixed(2).replace(".", ",");
    let rows: string[][];
    if (s.view === "tx") {
      rows = [["Data", "Kategoria", "Sklep / komu", "Notatka", "Sposób płatności", "Kwota"],
        ...txs.map((t) => [t.day, catName(t.category_id ?? "none"), t.merchant ?? "", t.note ?? "", t.payment_method ? methodLabel(t.payment_method) : "", num(t.amount)])];
    } else if (s.summed) {
      rows = [["Produkt", "Kategoria", "Ile razy", "Średnio", "Razem", "Sklepy"],
        ...products.map((p) => [p.name, catName(p.category_id ?? "none"), String(p.count), num(p.avg), num(p.total), p.merchants.join(", ")])];
    } else {
      rows = [["Data", "Sklep", "Produkt", "Kategoria", "Kwota"],
        ...items.map((i) => [i.day, i.merchant ?? "", i.name, catName(i.category_id ?? "none"), num(i.amount)])];
    }
    download(`zestawienie-${s.range.from}-${s.range.to}.csv`, "﻿" + rows.map((r) => r.map(esc).join(";")).join("\r\n"));
  }

  const hasRows = s.view === "tx" ? txs.length > 0 : items.length > 0;

  return (
    <>
      <PageHeader eyebrow="Raporty" title="Zestawienie"
        subtitle="Wybierz okres i kategorie – zobaczysz, co dokładnie złożyło się na te wydatki."
        actions={<button className="btn btn-secondary" disabled={!hasRows} onClick={exportCsv}><Download className="size-4" /> CSV</button>} />

      <Card>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={s.preset} onChange={(p) => s.update(p === "custom" ? { p: "custom", od: s.range.from, do: s.range.to } : { p, od: null, do: null })}
              options={PRESETS.map((p) => ({ value: p.value, label: p.label }))} />
            {s.preset === "custom" ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <input className="input w-auto py-2" type="date" value={s.range.from} max={s.range.to} aria-label="Od"
                  onChange={(e) => isDay(e.target.value) && s.update({ od: e.target.value })} />
                <span className="text-slate-400">–</span>
                <input className="input w-auto py-2" type="date" value={s.range.to} min={s.range.from} aria-label="Do"
                  onChange={(e) => isDay(e.target.value) && s.update({ do: e.target.value })} />
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                <CalendarRange className="size-4" /> {dayLabel(s.range.from)} – {dayLabel(s.range.to)}
              </span>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="label mb-0">Kategorie {s.cats.size ? `(${s.cats.size})` : "– wszystkie"}</span>
              {s.cats.size > 0 && <button className="text-xs font-medium text-slate-500 underline" onClick={() => s.update({ k: null })}>Wszystkie</button>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[...pickable.map((c) => ({ key: c.id as CatKey, c })), { key: "none" as CatKey, c: null }].map(({ key, c }) => {
                const on = s.cats.has(key);
                return (
                  <button key={String(key)} type="button" aria-pressed={on} onClick={() => toggleCat(key)}
                    className={cx("inline-flex items-center gap-1.5 rounded-xl border py-1 pr-2.5 pl-1 text-sm transition",
                      on ? "border-brand-500 bg-brand-50 font-medium ring-2 ring-brand-500/20 dark:bg-brand-500/10" : "border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-slate-300")}>
                    <CategoryIcon icon={c?.icon} color={c?.color} size="sm" /> {c?.name ?? "Bez kategorii"}
                    {on && <X className="size-3 text-slate-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-10" placeholder={s.view === "tx" ? "Szukaj: sklep, notatka…" : "Szukaj produktu, np. masło"} value={s.q}
              onChange={(e) => s.update({ q: e.target.value || null })} />
          </div>
        </div>
      </Card>

      {txs.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <div className="card p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Razem{s.cats.size ? " w wybranych kategoriach" : ""}</div>
            <div className="font-display mt-1 text-2xl font-bold tnum">{money(total)}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{plural(txs.length, "wydatek", "wydatki", "wydatków")}</div>
          </div>
          {groups.slice(0, 7).map((g) => {
            const c = g.key === "none" ? undefined : categoryById.get(g.key);
            return (
              <div key={String(g.key)} className="card p-4">
                <div className="flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400"><CategoryIcon icon={c?.icon} color={c?.color} size="sm" /> {catName(g.key)}</div>
                <div className="font-display mt-1 text-xl font-bold tnum">{money(g.total)}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{g.count}× · {percent(g.share)}</div>
              </div>
            );
          })}
        </div>
      )}

      <Card className="mt-4" pad={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-white/5">
          <Segmented value={s.view} onChange={(w) => s.update({ w: w === "tx" ? null : w })}
            options={[{ value: "tx", label: <span className="inline-flex items-center gap-1.5"><TableProperties className="size-4" /> Transakcje</span> },
              { value: "items", label: <span className="inline-flex items-center gap-1.5"><ReceiptIcon className="size-4" /> Produkty z paragonów</span> }]} />
          <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">
            {s.view === "items" && (
              <Toggle on={s.summed} onChange={(v) => s.update({ s: v ? "1" : null })}>Sumuj te same produkty</Toggle>
            )}
            {!(s.view === "items" && s.summed) && (
              <Toggle on={s.grouped} onChange={(v) => s.update({ g: v ? null : "0" })}>Grupuj po kategoriach</Toggle>
            )}
            {!(s.view === "items" && s.summed) && (
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <ArrowDownWideNarrow className="size-4" />
                <select className="bg-transparent text-sm outline-none" value={s.sort} onChange={(e) => s.update({ o: e.target.value === "amount" ? "amount" : null })} aria-label="Sortowanie">
                  <option value="date">od najnowszych</option>
                  <option value="amount">od największych</option>
                </select>
              </label>
            )}
          </div>
        </div>

        {!hasRows ? (
          <EmptyState icon={s.view === "tx" ? <TableProperties className="size-6" /> : <ReceiptIcon className="size-6" />} title="Nic tu nie ma">
            {s.view === "tx"
              ? "W tym okresie nie ma wydatków w wybranych kategoriach."
              : "W tym okresie nie ma zeskanowanych paragonów z produktami z wybranych kategorii. Produkty widać tylko dla paragonów zapisanych przez skanowanie."}
          </EmptyState>
        ) : s.view === "tx" ? (
          <TxTable groups={s.grouped ? groups : [{ key: "none", total, count: txs.length, share: 1, rows: txs }]} showGroups={s.grouped}
            catName={catName} categoryById={categoryById} onOpen={(t) => openEditor({ id: t.id })} />
        ) : s.summed ? (
          <Table head={["Produkt", "Ile razy", "Średnio", "Razem"]} align={["left", "right", "right", "right"]}>
            {products.map((p) => {
              const c = p.category_id !== null ? categoryById.get(p.category_id) : undefined;
              return (
                <tr key={p.key} className="border-t border-slate-100 dark:border-white/5">
                  <td className="px-3 py-2 sm:px-5">
                    <div className="flex items-center gap-2"><CategoryIcon icon={c?.icon} color={c?.color} size="sm" /><span className="font-medium">{p.name}</span></div>
                    <div className="mt-0.5 pl-9 text-xs text-slate-500 dark:text-slate-400">{p.merchants.join(", ")}{p.lastDay ? ` · ostatnio ${dayLabel(p.lastDay)}` : ""}</div>
                  </td>
                  <td className="px-3 py-2 text-right tnum">{p.count}×</td>
                  <td className="px-3 py-2 text-right tnum text-slate-500 dark:text-slate-400">{money(p.avg)}</td>
                  <td className="px-3 py-2 text-right font-semibold tnum sm:pr-5">{money(p.total)}</td>
                </tr>
              );
            })}
            <TotalRow label={`Razem: ${plural(products.length, "produkt", "produkty", "produktów")}`} amount={sum(products.map((p) => p.total))} cols={4} />
          </Table>
        ) : (
          <ItemsTable groups={s.grouped ? groupByCat(items) : [{ key: "none", total: sum(items.map((i) => i.amount)), count: items.length, share: 1, rows: items }]}
            showGroups={s.grouped} catName={catName} categoryById={categoryById} />
        )}
      </Card>
      {s.view === "items" && hasRows && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Produkty pochodzą z zeskanowanych paragonów. Kwoty są z pozycji paragonu (po rabatach), więc suma może się nieznacznie różnić od transakcji.
        </p>
      )}
    </>
  );
}

/** „05.12.2026”, a na telefonie „05.12” (rok widać w wybranym okresie) */
function ShortDate({ day }: { day: string }) {
  const d = dayLabel(day);
  return <>{d.slice(0, 5)}<span className="hidden sm:inline">{d.slice(5)}</span></>;
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-600 dark:text-slate-300">
      <input type="checkbox" className="size-4 accent-brand-600" checked={on} onChange={(e) => onChange(e.target.checked)} /> {children}
    </label>
  );
}

function Table({ head, align, children }: { head: string[]; align: ("left" | "right")[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {head.map((h, i) => (
              <th key={h} className={cx("px-2 py-2.5 whitespace-nowrap sm:px-3", align[i] === "right" ? "text-right" : "text-left", i === 0 && "sm:pl-5", i === head.length - 1 && "sm:pr-5",
                h === "Sposób" && "hidden sm:table-cell")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function GroupRow({ label, icon, count, total, share, cols }: { label: string; icon: ReactNode; count: number; total: number; share: number; cols: number }) {
  return (
    <tr className="border-t border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-white/[0.03]">
      <td colSpan={cols - 1} className="px-3 py-2 sm:pl-5">
        <div className="flex items-center gap-2 font-semibold">{icon} {label}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{count}× · {percent(share)}</span></div>
      </td>
      <td className="px-3 py-2 text-right font-semibold tnum sm:pr-5">{money(total)}</td>
    </tr>
  );
}

function TotalRow({ label, amount, cols }: { label: string; amount: number; cols: number }) {
  return (
    <tr className="border-t-2 border-slate-200 dark:border-white/10">
      <td colSpan={cols - 1} className="px-3 py-2.5 font-semibold sm:pl-5">{label}</td>
      <td className="px-3 py-2.5 text-right font-display text-base font-bold tnum sm:pr-5">{money(amount)}</td>
    </tr>
  );
}

function TxTable({ groups, showGroups, catName, categoryById, onOpen }: {
  groups: Group<Transaction>[]; showGroups: boolean; catName: (k: CatKey) => string; categoryById: Map<number, Category>; onOpen: (t: Transaction) => void;
}) {
  const all = groups.flatMap((g) => g.rows);
  return (
    <Table head={["Data", "Sklep / opis", "Sposób", "Kwota"]} align={["left", "left", "left", "right"]}>
      {groups.map((g) => {
        const gc = g.key === "none" ? undefined : categoryById.get(g.key);
        return [
          showGroups && <GroupRow key={`g-${g.key}`} label={catName(g.key)} icon={<CategoryIcon icon={gc?.icon} color={gc?.color} size="sm" />} count={g.count} total={g.total} share={g.share} cols={4} />,
          ...g.rows.map((t) => {
            const c = t.category_id !== null ? categoryById.get(t.category_id) : undefined;
            return (
              <tr key={t.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-900/[0.02] dark:border-white/5 dark:hover:bg-white/[0.03]" onClick={() => onOpen(t)}>
                <td className="px-2 py-2 align-top whitespace-nowrap text-slate-500 tnum sm:px-3 sm:pl-5 dark:text-slate-400"><ShortDate day={t.day} /></td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1.5 font-medium">
                    {!showGroups && <CategoryIcon icon={c?.icon} color={c?.color} size="sm" />}
                    <span>{t.merchant || c?.name || "Wydatek"}</span>
                    {t.receipt_id && <ReceiptIcon className="size-3.5 shrink-0 text-slate-400" aria-label="z paragonu" />}
                  </div>
                  {(t.note || (!t.merchant && t.bank_text)) && <div className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{t.note || t.bank_text}</div>}
                </td>
                <td className="hidden px-3 py-2 align-top whitespace-nowrap text-slate-500 sm:table-cell dark:text-slate-400">
                  {t.payment_method && <span className="inline-flex items-center gap-1"><MethodIcon method={t.payment_method} className="size-3.5" /> {methodLabel(t.payment_method)}</span>}
                </td>
                <td className="px-3 py-2 text-right align-top font-semibold whitespace-nowrap tnum sm:pr-5">{money(t.amount)}</td>
              </tr>
            );
          }),
        ];
      })}
      <TotalRow label={`Razem: ${plural(all.length, "wydatek", "wydatki", "wydatków")}`} amount={sum(all.map((t) => t.amount))} cols={4} />
    </Table>
  );
}

function ItemsTable({ groups, showGroups, catName, categoryById }: {
  groups: Group<ItemRow>[]; showGroups: boolean; catName: (k: CatKey) => string; categoryById: Map<number, Category>;
}) {
  const all = groups.flatMap((g) => g.rows);
  return (
    <Table head={["Data", "Produkt", "Kwota"]} align={["left", "left", "right"]}>
      {groups.map((g) => {
        const gc = g.key === "none" ? undefined : categoryById.get(g.key);
        return [
          showGroups && <GroupRow key={`g-${g.key}`} label={catName(g.key)} icon={<CategoryIcon icon={gc?.icon} color={gc?.color} size="sm" />} count={g.count} total={g.total} share={g.share} cols={3} />,
          ...g.rows.map((i) => (
            <tr key={i.key} className="border-t border-slate-100 dark:border-white/5">
              <td className="px-2 py-2 align-top whitespace-nowrap text-slate-500 tnum sm:px-3 sm:pl-5 dark:text-slate-400"><ShortDate day={i.day} /></td>
              <td className="px-3 py-2">
                <div className="font-medium">{i.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{i.merchant || "paragon"}</div>
              </td>
              <td className="px-3 py-2 text-right align-top font-semibold whitespace-nowrap tnum sm:pr-5">{money(i.amount)}</td>
            </tr>
          )),
        ];
      })}
      <TotalRow label={`Razem: ${plural(all.length, "pozycja", "pozycje", "pozycji")}`} amount={sum(all.map((i) => i.amount))} cols={3} />
    </Table>
  );
}
