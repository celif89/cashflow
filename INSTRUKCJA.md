# Cashflow – instrukcja uruchomienia

Aplikacja stoi na tych samych darmowych usługach co FV Meter i Kilometrówka. Supabase trzyma dane
i logowanie, Netlify wyświetla stronę (np. `cashflow-apc.netlify.app`) i uruchamia małą funkcję,
która odczytuje zdjęcia paragonów. Do samego odczytu potrzebny jest jeszcze klucz Anthropic (Claude).

Najprościej użyć **tego samego projektu Supabase co FV Meter**: tabele Cashflow mają przedrostek
`cf_`, więc niczego nie nadpiszą, a zalogujesz się tym samym e-mailem i hasłem.

---

## Krok 1: Tabele w Supabase

1. Wejdź na **https://supabase.com** i otwórz projekt **fv-meter**.
2. W menu po lewej kliknij **SQL Editor** → **New query**.
3. Otwórz w nowej karcie plik:
   https://github.com/celif89/cashflow/blob/claude/gracious-lovelace-4mtl7k/supabase/migrations/20261119000000_init.sql
   i kliknij ikonę **Copy raw file** (dwa kwadraciki nad treścią pliku, po prawej).
4. Wróć do Supabase, wklej treść i kliknij **Run**. Na dole powinno pojawić się
   **„Success. No rows returned”**.

Ten sam plik zakłada też prywatny „kubełek” `cf-receipts` na zdjęcia paragonów
(Supabase → **Storage**). Każde konto widzi tylko swoje zdjęcia.

5. Kliknij **New query** jeszcze raz i tak samo uruchom drugi plik (import z banku, wersja 1.1.0):
   https://github.com/celif89/cashflow/blob/claude/gracious-lovelace-4mtl7k/supabase/migrations/20261120000000_bank_import.sql

6. I trzeci plik (stałe płatności, wersja 1.2.0):
   https://github.com/celif89/cashflow/blob/claude/gracious-lovelace-4mtl7k/supabase/migrations/20261122000000_recurring.sql

7. I czwarty plik (raty, wersja 1.5.0):
   https://github.com/celif89/cashflow/blob/claude/gracious-lovelace-4mtl7k/supabase/migrations/20261123000000_installments.sql

8. I piąty plik (sposób płatności, wersja 1.6.0):
   https://github.com/celif89/cashflow/blob/claude/gracious-lovelace-4mtl7k/supabase/migrations/20261201000000_payment_method.sql

> **Aktualizujesz?** Uruchom tylko pliki, których jeszcze nie uruchamiałeś, po kolei (każdy kolejny
> korzysta z poprzednich). Dotychczasowe dane zostają. Gdy któregoś brakuje, aplikacja pokaże, który
> plik uruchomić.

## Krok 2: Klucz do skanowania paragonów

1. Wejdź na **https://console.anthropic.com** i załóż konto (albo zaloguj się).
2. **Settings → Billing**: doładuj konto, wystarczy najmniejsza kwota (5 USD).
3. **Settings → API Keys → Create Key**, nazwa np. `cashflow`. Skopiuj klucz (zaczyna się od `sk-ant-`)
   – pokazuje się tylko raz.

Koszt: według cennika to orientacyjnie 5–20 groszy za paragon (krótki paragon z Żabki taniej,
długi z zakupów na cały tydzień drożej), czyli przy 50 paragonach miesięcznie kilka złotych. Bieżące zużycie widać w konsoli Anthropic (**Usage**); możesz tam też ustawić miesięczny limit.

Bez klucza aplikacja działa normalnie, tylko przycisk skanowania pokaże błąd.

## Krok 3: Strona na Netlify

1. Wejdź na **https://app.netlify.com** → **Add new project** → **Import an existing project** → **GitHub**.
2. Wybierz repozytorium **celif89/cashflow** (jeśli go nie widzisz: „Configure the Netlify app
   on GitHub” i daj dostęp do tego repozytorium).
3. Ustawienia budowania wczytają się same z pliku `netlify.toml`.
   Jako gałąź (*Branch to deploy*) wybierz `claude/gracious-lovelace-4mtl7k`.
4. **Add environment variables** – dodaj trzy zmienne. Dwie pierwsze są takie same jak w FV Meter
   (podejrzysz je w Netlify: strona FV Meter → **Site configuration → Environment variables**):

   | Key | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | adres projektu Supabase, np. `https://abcdefgh.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | klucz **publishable** / **anon** |
   | `ANTHROPIC_API_KEY` | klucz z kroku 2 (`sk-ant-…`) |

   Klucz Anthropic jest tajny: zaznacz przy nim **Contains secret values**. Trafia tylko do funkcji
   na serwerze Netlify, przeglądarka go nie dostaje.

5. Kliknij **Deploy**. Po ok. minucie strona będzie gotowa. Jeśli zmienne dodajesz po pierwszym
   wdrożeniu: **Deploys → Trigger deploy → Deploy site**.
6. (opcjonalnie) **Site configuration → Change site name**, np. `cashflow-apc`.

## Krok 4: Pierwsze uruchomienie

1. Otwórz stronę i zaloguj się tym samym e-mailem i hasłem co w FV Meter.
2. Aplikacja sama założy zestaw kategorii (Spożywcze, Mieszkanie i rachunki, Transport i paliwo…).
   Zmienisz je w **Ustawieniach**: nazwy, ikony, kolory, kolejność i limity miesięczne.
3. Dodaj wynagrodzenie jako **przychód** – wtedy Pulpit pokaże saldo miesiąca.
4. **Telefon**: otwórz adres w przeglądarce i wybierz „Dodaj do ekranu głównego”. Aplikacja
   uruchamia się wtedy jak zwykła apka, a przycisk **Skanuj → Zrób zdjęcie** od razu otwiera aparat.

## Skanowanie paragonu

1. **Skanuj → Zrób zdjęcie** (albo **Z galerii**). Najlepiej paragon płasko, na ciemnym tle, cały w kadrze.
2. Po kilku–kilkunastu sekundach pojawi się sklep, data, suma i lista pozycji z podpowiedzianą kategorią.
   Popraw to, co się nie zgadza.
3. **Na kategorie** zapisze paragon jako kilka wydatków (np. jedzenie osobno, chemia osobno),
   **Jeden wydatek** – jako jedną pozycję w kategorii, w której było najwięcej.
4. Zdjęcie zostaje w Supabase (przydaje się przy reklamacji). Ostatnie paragony są na dole ekranu
   Skanuj; usunięcie paragonu usuwa też jego wydatki.

Jeśli odczyt kończy się błędem „trwał za długo”, spróbuj ponownie. Darmowy Netlify przerywa funkcje
po kilkudziesięciu sekundach, a długie, pogniecione paragony czyta się dłużej.

## Import z banku

1. Pobierz wyciąg:
   - **Alior Bank**: w bankowości internetowej wyciąg miesięczny w PDF (ten sam, który dostajesz co miesiąc),
   - **inny bank**: historia rachunku jako plik **CSV**.
2. **Transakcje → Import z banku → Wybierz plik wyciągu**. Plik jest czytany w przeglądarce,
   do bazy trafiają tylko operacje.
3. Przy PDF zobaczysz, czy suma wpływów i wydatków zgadza się z wyciągiem. Przy CSV kolumny
   rozpoznają się same; jeśli coś się nie zgadza, rozwiń **Kolumny pliku** i wskaż datę, kwotę i opis
   (układ zostanie zapamiętany dla tego banku).
4. **Dodaj … do sprawdzenia**. Aplikacja podpowie kategorie: najpierw z Twoich wcześniejszych wpisów,
   a pozycje, których nie zna, opisze Claude (wysyłany jest tylko opis i kwota, bez numerów kont i kart).
5. Na liście **Do sprawdzenia** każdą pozycję:
   - **Dodaj** – trafia do budżetu (możesz wcześniej zmienić kategorię i nazwę),
   - **Połącz** – gdy aplikacja wykryje, że ten zakup już jest (zeskanowany paragon albo ręczny wpis
     o tej samej kwocie, najwyżej 3 dni różnicy); zostaje tamten wpis, nic się nie dubluje,
   - **Pomiń** – np. przelew na własne konto, na oszczędności albo doładowanie Revoluta.
   **Zatwierdź pewne** dodaje hurtem tylko te pozycje, których kategoria pochodzi z Twojej historii.

Ten sam wyciąg możesz wczytać drugi raz (albo wyciąg za okres, który częściowo się pokrywa):
pozycje już rozpatrzone zostaną pominięte. Każda zatwierdzona pozycja uczy aplikację – przy
następnym wyciągu Biedronka czy czynsz będą miały kategorię od razu.

Paragon zeskanowany już po imporcie: przy zapisie aplikacja zauważy płatność z wyciągu o tej
samej kwocie i zaproponuje zastąpienie jej rozbiciem z paragonu.

## Stałe płatności

**Ustawienia → Stałe płatności → Nowa.** Podajesz nazwę (np. Netflix), kwotę, kategorię, jak często
(co miesiąc, co 2 miesiące, co kwartał, co pół roku, co rok) i datę najbliższej płatności – jej dzień
miesiąca obowiązuje dalej (31. w krótszym miesiącu = ostatni dzień).

- W dniu terminu płatność pojawia się w **Do sprawdzenia** – zatwierdzasz ją jednym kliknięciem.
- **Kwota zmienna** (prąd, woda, gaz): przy zatwierdzeniu wpisujesz kwotę z rachunku.
- Szybciej: przy dodawaniu wydatku wybierz **Powtarzaj → Co miesiąc** – ten wpis staje się pierwszą płatnością.
- Po imporcie wyciągu aplikacja sama wykrywa płatności powtarzające się co miesiąc
  (**Wykryte w historii**) i proponuje dodanie ich jednym kliknięciem.
- Jeśli płatność przyszła też z wyciągu (np. Netflix kartą), aplikacja zaproponuje **Połącz** –
  liczy się raz.
- **Raty** (kredyt, zakup na raty): zaznacz **Spłata w ratach**, wpisz liczbę rat i ile już spłacono
  (np. 10 i 8), a jako datę – termin najbliższej raty. Każda zatwierdzona rata podbija licznik
  („spłacono 9 z 10”), a po ostatniej płatność sama się kończy. Jeśli licznik się rozjedzie, popraw
  w edycji „Spłacono rat” – harmonogram przeliczy się od następnej raty.
- Na wykresie **Wydatki narastająco** przerywana niebieska linia przedłuża bieżący miesiąc do jego końca:
  od dzisiejszej sumy wydatków, z kolejnymi stałymi płatnościami w dniach ich terminów (bez codziennych zakupów).
- Na Pulpicie widać stałe płatności z najbliższych 30 dni i ile zostało do końca miesiąca, a na wykresie
  **Wydatki narastająco** kropkowana linia pokazuje, jak w przyszłym miesiącu będą narastać same stałe
  płatności (bez codziennych zakupów).

## Ostrzeżenie przed podwójnym wpisem

Gdy dodajesz wydatek, który w tym miesiącu już jest, nad przyciskiem pojawi się ostrzeżenie
z istniejącym wpisem, a przycisk zmieni się na **Dodaj mimo to**. Aplikacja ostrzega, gdy:

- ten sam sklep i ta sama kwota są już w tym miesiącu (np. drugi raz Netflix 43 zł),
- to stała płatność, która w tym miesiącu już jest – także czekająca w **Do sprawdzenia**
  (wtedy lepiej zatwierdzić tamtą pozycję),
- to sklep, w którym zwykle płacisz raz w miesiącu (np. Tauron) – nawet z inną kwotą.

Zakupy w tym samym sklepie kilka razy w miesiącu (Biedronka, stacja paliw) ostrzeżenia nie wywołują.
Przy skanowaniu aplikacja ostrzega też, gdy ten sam paragon jest już zapisany.

## Sposób płatności

Przy każdym wydatku możesz zaznaczyć: **karta, gotówka, przelew albo BLIK** (kliknięcie zaznaczonego
odznacza). Przy ręcznym wpisie aplikacja podpowiada ostatnio wybrany sposób. Sam uzupełnia się:

- z wyciągu – „Transakcja kartą” to karta, „Przelew”, „Zlecenie stałe”, „Spłata kredytu” to przelew, „BLIK” to BLIK,
- z paragonu – Claude odczytuje formę płatności z dołu paragonu (możesz ją poprawić przed zapisem),
- ze stałej płatności – ustaw jej sposób (np. kredyt – przelew) w Ustawieniach → Stałe płatności.

Na **Pulpicie** karta „Sposób płatności” pokazuje, ile w miesiącu zapłaciłeś gotówką (kwota, liczba
płatności, udział w wydatkach), w **Raportach** jest wykres miesiąc po miesiącu, a w **Transakcjach**
filtr po sposobie płatności.

Wypłatę z bankomatu z wyciągu aplikacja proponuje pominąć – to zamiana pieniędzy na gotówkę, nie wydatek.
Wydatki gotówkowe wpisuj wtedy osobno, ze sposobem płatności „gotówka”.

## Zestawienie wydatków

**Raporty → Zestawienie** (albo kliknięcie kategorii na wykresie na Pulpicie):

1. Wybierz okres: ten miesiąc, poprzedni, 3 miesiące, ten rok albo **Własny** (daty od–do).
2. Zaznacz kategorie, np. **Prezenty** i **Spożywcze** (nic nie zaznaczone = wszystkie).
3. Na górze zobaczysz sumy, pod spodem tabelę wydatków pogrupowaną po kategoriach. Kliknięcie wiersza otwiera edycję.
4. **Produkty z paragonów** pokazuje, co dokładnie kupiłeś (z zeskanowanych paragonów);
   **Sumuj te same produkty** zbiera je razem: ile razy, średnia cena, łącznie.
5. **CSV** zapisuje to, co widać, do pliku. Adres strony zapamiętuje ustawienia – możesz go dodać do zakładek.

## Konto dla drugiej osoby

Każde konto ma osobne dane (tak jak w Kilometrówce).

1. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**.
2. Wpisz e-mail i hasło, zaznacz **Auto Confirm User**, kliknij **Create user**.
3. Ta osoba otwiera ten sam adres aplikacji i loguje się swoim e-mailem i hasłem.

## Kopia danych

**Ustawienia → Pobierz CSV** – wszystkie transakcje w pliku, który otwiera się w Excelu
(średniki, polskie przecinki).
