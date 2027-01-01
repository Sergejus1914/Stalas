# STALAS duomenų bazė (Supabase)

Rezervacijų, staliukų, išankstinių užsakymų, partnerių ir administravimo duomenų bazė.

## Failai

- `migrations/0001_init.sql`: restoranai, meniu, klientai, staliukai, rezervacijos, užsakymai, mokėjimai, atsiliepimai, administratoriai.
- `migrations/0002_reservations.sql`: užimtumas, laikinas užrezervavimas (5 min.), patvirtinimas, atšaukimas, rankinis priėmimas/atmetimas, virtuvės būsenos, partnerių registracija, administratoriaus patvirtinimas, pranešimų eilė, veiksmų žurnalas, eilučių lygio saugumas (RLS).
- `tests/`: testai vietinei duomenų bazei (Supabase projekte jų **nevykdyti**).

## Kas patikrinta (vietinėje PostgreSQL 16 + PostGIS, su Supabase tipo teisėmis)

`tests/reservations_test.sql`: 65 patikrinimai, visi praėjo. Tarp jų:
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
4. Pakartokite su `migrations/0002_reservations.sql`.
5. **Project Settings → API**: nukopijuokite **Project URL** ir **anon public** raktą. Juos galima dėti į svetainę (apsaugo RLS). **service_role** rakto niekada nedėkite į svetainę ir nesiųskite.

Nemokamas Supabase projektas sustabdomas, jei savaitę nenaudojamas; jį galima vėl įjungti valdymo skydelyje.
