-- Cashflow 1.6.0 – sposób płatności (karta, gotówka, przelew, BLIK).
-- Uruchom raz w Supabase: SQL Editor → New query → wklej całość → Run
-- (po pliku 20261123000000_installments.sql).

alter table public.cf_transactions add column if not exists payment_method text;
alter table public.cf_transactions drop constraint if exists cf_transactions_payment_method_check;
alter table public.cf_transactions add constraint cf_transactions_payment_method_check
    check (payment_method is null or payment_method in ('card', 'cash', 'transfer', 'blik'));

-- domyślny sposób dla stałej płatności (np. kredyt – przelew), przenoszony na każdą jej płatność
alter table public.cf_recurring add column if not exists payment_method text;
alter table public.cf_recurring drop constraint if exists cf_recurring_payment_method_check;
alter table public.cf_recurring add constraint cf_recurring_payment_method_check
    check (payment_method is null or payment_method in ('card', 'cash', 'transfer', 'blik'));
