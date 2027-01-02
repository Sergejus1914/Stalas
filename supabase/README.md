# STALAS duomenų bazė (Supabase)

Rezervacijų, staliukų, išankstinių užsakymų, partnerių ir administravimo duomenų bazė.

## Failai

- `migrations/0001_init.sql`: restoranai, meniu, klientai, staliukai, rezervacijos, užsakymai, mokėjimai, atsiliepimai, administratoriai.
- `migrations/0002_reservations.sql`: užimtumas, laikinas užrezervavimas (5 min.), patvirtinimas, atšaukimas, rankinis priėmimas/atmetimas, virtuvės būsenos, partnerių registracija, administratoriaus patvirtinimas, pranešimų eilė, veiksmų žurnalas, eilučių lygio saugumas (RLS).
- `migrations/0003_grants.sql`: aiškios prieigos teisės svetainei (RLS vis tiek riboja, kas ką mato).
- `migrations/0004_partner_tools.sql`: „Tai mano restoranas“ registracija, administratoriaus partnerių sąrašas ir suvestinė, darbo laiko išsaugojimas vienu veiksmu.
- `migrations/0005_menu_and_privacy.sql`: patiekalų nuotraukos (Supabase Storage aplankas `menu-photos`), meniu importas, kliento duomenų ištrynimas ir senų kontaktų anonimizavimas (BDAR).
- `migrations/0006_lithuania.sql`: restoranai gali registruotis visoje Lietuvoje.
- `migrations/0007_booking_requests.sql`: rezervacijų užklausos restoranams, kurie dar nėra partneriai (svečias pateikia, administratorius perduoda restoranui ir pažymi atsakymą), taip pat įtrauktos į „Ištrinti mano duomenis“ ir senų kontaktų šalinimą.
- `make_me_owner.sql`: padaro jus administratoriumi ir bandomojo restorano savininku (paleisti po registracijos svetainėje).
- `tests/`: testai vietinei duomenų bazei (Supabase projekte jų **nevykdyti**).

## Kas patikrinta (vietinėje PostgreSQL 16 + PostGIS, su Supabase tipo teisėmis)

`tests/reservations_test.sql`: 97 patikrinimai, visi praėjo dviem režimais: su senomis Supabase numatytosiomis teisėmis ir su naujomis (griežtomis). Tarp jų:
- sėkminga rezervacija, su išankstiniu užsakymu ir be jo;
- du klientai tam pačiam laikui gauna skirtingus staliukus, trečias atmetamas;
- duomenų bazė atmeta persidengiančią rezervaciją net apeinant programą;
- nebaigtas užsakymas po 5 min. atlaisvina laiką;
- restoranas priima ir atmeta rezervacijas (rankinis patvirtinimas);
- kliento ir restorano atšaukimas, atšaukimo terminas;
- darbo laiko keitimas ir uždarymo dienos;
- nepasiekiami patiekalai, neteisingas patiekimo laikas, išankstinio užsakymo terminas;
- klientas nemato kitų klientų duomenų; restoranas mato tik savo rezervacijas;
- klientas negali keisti restorano nustatymų, naudotis administratoriaus funkcijomis ar įrašyti rezervacijos tiesiogiai.

`tests/concurrency_test.sh`: du klientai tuo pačiu metu bando užsakyti vienintelį staliuką. Kiekvieną kartą jį gauna lygiai vienas.

## Kas dar neprijungta

- Tikras Supabase projektas (žr. žemiau).
- El. laiškų siuntimas: laiškai kaupiami lentelėje `notifications`, bet jų siuntimui reikia el. pašto tiekėjo (pvz., Resend) ir Supabase Edge Function.
- Mokėjimai: lentelė `payments` paruošta, bet apmokėjimo tiekėjas (pvz., Stripe) neprijungtas. Užsakymas niekada nepažymimas apmokėtu be tiekėjo patvirtinimo.
- Naršyklės „push“ pranešimai: paruošta tik lentelė.

## Kaip sukurti Supabase projektą (iš iPad)

1. Atidarykite supabase.com → **Start your project** → prisijunkite su GitHub.
2. **New project**: pavadinimas `stalas`, regionas arčiausiai Vilniaus (pvz., Stockholm arba Frankfurt). Duomenų bazės slaptažodį išsaugokite slaptažodžių tvarkyklėje ir **niekam nesiųskite**.
3. **SQL Editor** → **New query**. Atidarykite `migrations/0001_init.sql` GitHub'e → mygtukas **Raw** → pažymėkite viską → Copy → įklijuokite → **Run**.
4. Pakartokite su `migrations/0002_reservations.sql`, `0003_grants.sql`, `0004_partner_tools.sql`, `0005_menu_and_privacy.sql`, `0006_lithuania.sql` ir `0007_booking_requests.sql` (eilės tvarka) (prieigos teisės: nauji Supabase projektai lentelių automatiškai neatveria).
4a. Norėdami išbandyti rezervacijas, paleiskite `seed_test_restaurant.sql` (bandomasis restoranas, matomas tik įjungus „Demo“).
5. **Project Settings → API**: nukopijuokite **Project URL** ir **anon public** raktą. Juos galima dėti į svetainę (apsaugo RLS). **service_role** rakto niekada nedėkite į svetainę ir nesiųskite.

Nemokamas Supabase projektas sustabdomas, jei savaitę nenaudojamas; jį galima vėl įjungti valdymo skydelyje.
