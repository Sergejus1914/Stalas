# STALAS

Kavinių ir restoranų paieška Lietuvoje: darbo laikas, meniu su kainomis ir staliukų rezervacijos. Partnerių restoranuose rezervacija momentinė, kituose restoranuose svečias pateikia rezervacijos užklausą, kurią administratorius perduoda restoranui. Svetainė: https://sergejus1914.github.io/Stalas/

## Kas čia yra

- `index.html`, `css/app.css`, `js/app.js`: lankytojo dalis (pradžia su paieška, filtrai, žemėlapis, restorano puslapiai su meniu, rezervacija su išankstiniu užsakymu, „Mano vizitai“).
- `data/cities.json`, `data/places/*.json`: vietos visoje Lietuvoje iš OpenStreetMap (© OpenStreetMap bendraautoriai, ODbL), po vieną failą kiekvienam miestui, kad puslapis kraunasi greitai.
- `data/menus/`, `menus/raw/`, `tools/`: meniu, surinkti tik iš oficialių restoranų šaltinių, ir įrankiai duomenims atnaujinti. Kaip renkami ir pridedami meniu: `MENIU.md`.
- `valdymas.js`: restorano valdymas (apžvalga, rezervacijų kalendorius, virtuvė, staliukai, darbo laikas, meniu su importu ir nuotraukomis, nustatymai) ir administratoriaus įrankiai, tarp jų rezervacijų užklausų eilė.
- `privatumas.html`, `taisykles.html`: privatumo politikos ir naudojimo taisyklių juodraščiai. Prieš paleidimą įrašykite geltonai pažymėtus įmonės duomenis ir pasitarkite su teisininku.
- `supabase/`: duomenų bazė (SQL failai, testai, instrukcijos). Žr. `supabase/README.md`.
- `lib/`, `fonts/`: Leaflet, Supabase biblioteka ir šriftai laikomi kartu su svetaine, kad lankytojų IP adresai nebūtų siunčiami trečiosioms šalims (licencijos aplankuose).

## Paleidimas

1. Supabase SQL Editor paleiskite `supabase/migrations/0001` … `0007` eilės tvarka.
2. Bandymams: `supabase/seed_test_restaurant.sql` (TEST restoranas, matomas tik įjungus „Demo“).
3. Authentication → URL Configuration → Site URL: `https://sergejus1914.github.io/Stalas/`.
4. Svetainėje „Restoranui“ → Sukurti paskyrą, patvirtinkite el. paštą, tada Supabase paleiskite `supabase/make_me_owner.sql`.

Raktai `index.html` faile (Supabase publishable ir MapTiler) yra vieši pagal paskirtį. Slaptų raktų (Supabase secret / service_role) čia dėti negalima.
