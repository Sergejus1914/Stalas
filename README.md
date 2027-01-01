# STALAS

Restoranų žemėlapis ir staliukų rezervacijos Vilniuje. Svetainė: https://sergejus1914.github.io/Stalas/

## Kas čia yra

- `index.html`: žemėlapis, paieška, filtrai, rezervacija su išankstiniu užsakymu, „Mano vizitai“. Viduje įdėti Vilniaus restoranų duomenys iš OpenStreetMap (© OpenStreetMap bendruomenė, ODbL).
- `valdymas.js`: restorano valdymas (apžvalga, rezervacijų kalendorius, virtuvė, staliukai, darbo laikas, meniu su importu ir nuotraukomis, nustatymai) ir administratoriaus įrankiai.
- `privatumas.html`, `taisykles.html`: privatumo politikos ir naudojimo taisyklių juodraščiai. Prieš paleidimą įrašykite geltonai pažymėtus įmonės duomenis ir pasitarkite su teisininku.
- `supabase/`: duomenų bazė (SQL failai, testai, instrukcijos). Žr. `supabase/README.md`.
- `lib/`, `fonts/`: Leaflet, Supabase biblioteka ir šriftai laikomi kartu su svetaine, kad lankytojų IP adresai nebūtų siunčiami trečiosioms šalims (licencijos aplankuose).
- `vilnius-osm.json`: restoranų duomenų kopija.

## Paleidimas

1. Supabase SQL Editor paleiskite `supabase/migrations/0001` … `0005` eilės tvarka.
2. Bandymams: `supabase/seed_test_restaurant.sql` (TEST restoranas, matomas tik įjungus „Demo“).
3. Authentication → URL Configuration → Site URL: `https://sergejus1914.github.io/Stalas/`.
4. Svetainėje „Restoranui“ → Sukurti paskyrą, patvirtinkite el. paštą, tada Supabase paleiskite `supabase/make_me_owner.sql`.

Raktai `index.html` faile (Supabase publishable ir MapTiler) yra vieši pagal paskirtį. Slaptų raktų (Supabase secret / service_role) čia dėti negalima.
