# STALAS paleidimo sąrašas

Paruošta 2027-01-01. Kainos patikrintos internete tą dieną; prieš mokėdami pasitikrinkite paslaugų kainų puslapiuose (nuorodos apačioje).

## 1. Ką padaryti dabar (apie 15 min., viskas iš iPad)

- [ ] Supabase → SQL Editor paleisti `supabase/migrations/0005_menu_and_privacy.sql` (patiekalų nuotraukos, meniu importas, duomenų ištrynimas).
- [ ] Supabase → SQL Editor paleisti `supabase/migrations/0006_lithuania.sql` (restoranai gali registruotis visoje Lietuvoje, ne tik Vilniuje).
- [ ] Supabase → SQL Editor paleisti `supabase/migrations/0007_booking_requests.sql` (rezervacijų užklausos restoranams, kurie dar nėra partneriai). Kol jis nepaleistas, svetainė siūlo tik skambinti ar rašyti restoranui.
- [ ] Supabase → Authentication → URL Configuration: „Site URL“ `https://sergejus1914.github.io/Stalas/`, o „Redirect URLs“ pridėti `https://sergejus1914.github.io/Stalas/**`. Tada patvirtinimo laiško nuoroda grąžins į svetainę.
- [ ] Svetainėje „Restoranui“ → „Sukurti paskyrą“ su tuo pačiu el. paštu kaip Supabase paskyroje, patvirtinti laiške.
- [ ] Supabase → SQL Editor paleisti `supabase/make_me_owner.sql` (tampate administratoriumi ir TEST restorano savininku).
- [ ] Prisijungti „Restoranui“, pabandyti: meniu importas, nuotrauka patiekalui, rezervacija su „Demo“, priėmimas, virtuvė.
- [ ] `privatumas.html` ir `taisykles.html` įrašyti geltonai pažymėtus duomenis (įmonė, kodas, adresas, el. paštas, Supabase regionas) arba atsiųsti juos Claude.

## 2. Būtina prieš tikrus klientus

- [ ] **Supabase Pro** (nuo 25 USD/mėn.). Nemokamas projektas sustabdomas po savaitės be veiklos; mokamas nesustabdomas ir turi kasdienes atsargines kopijas.
- [ ] **MapTiler Flex** (apie 25–30 USD/mėn.). Nemokamas planas skirtas tik nekomerciniam naudojimui ir bandymams. Įsigijus: rakto „Allowed HTTP origins“ palikti tik savo domeną.
- [ ] **El. laiškai**: Resend nemokamai leidžia 3 000 laiškų per mėnesį (iki 100 per dieną), Pro 20 USD/mėn. už 50 000. Jį reikia prijungti prie Supabase (Authentication → SMTP) ir pranešimų siuntimui. Claude gali paruošti siuntimą, kai turėsite Resend raktą (jį įrašysite Supabase, ne pokalbyje).
- [ ] **Apsauga nuo botų**: Supabase palaiko Cloudflare Turnstile ir hCaptcha registracijai, prisijungimui ir anoniminiam prisijungimui. Reikia Turnstile „site key“ (viešas) ir „secret key“ (įrašomas tik Supabase).
- [ ] **Savas domenas** (pvz., stalas.lt): GitHub Pages → Settings → Pages → Custom domain. Tada atnaujinti Supabase „Site URL“ ir MapTiler rakto leidžiamą domeną.
- [ ] **Teisiniai dalykai**: veiklos forma (pvz., MB ar UAB), teisininko peržiūrėta privatumo politika ir taisyklės, duomenų tvarkymo sutartys (DPA) su Supabase ir MapTiler, buhalterio konsultacija dėl PVM ir sąskaitų.
- [ ] **Rezervacijų užklausos**: kol nėra el. laiškų ir pranešimų į telefoną, naujas užklausas matysite tik atidarę svetainę (skaičius prie „Admin“). Tikrinkite bent kelis kartus per dieną, ypač prieš vakarą. Kiekvienai užklausai: paskambinti ar parašyti restoranui, pažymėti „Restoranas patvirtino“ arba „Restoranas negali priimti“, tada paspausti „SMS svečiui“.
- [ ] **Pirmieji partneriai**: kiekvienas restoranas žemėlapyje paspaudžia „Tai mano restoranas“, jūs patvirtinate skiltyje „Admin“, restoranas suveda staliukus, darbo laiką, meniu (importas) ir nuotraukas, tada įjungia rezervacijas.

## 3. Kai reikės mokėjimų internetu

Mokėjimo būsena turi būti keičiama tik gavus mokėjimų tiekėjo patvirtinimą serveryje (Supabase Edge Function), niekada naršyklėje.

| Tiekėjas | Kas tinka | Mokesčiai (patikrinta) |
|---|---|---|
| Stripe | Kortelės, Apple Pay, Google Pay | 1,5 % + 0,25 € standartinėms EEE kortelėms |
| Montonio (Lietuvos banko licencija) | Lietuvos bankų mokėjimai ir kortelės | Starter 11,99 €/mėn.: banko mokėjimas 0,20 €, kortelės 1,49 % + 0,25 €. Core 14,99 €/mėn.: banko mokėjimas 0,05 €, kortelės 1,29 % + 0,20 € |
| Paysera | Bankų mokėjimai Lietuvoje | Naujoje „Checkout Modern“ versijoje Paysera savo mokesčio už bankų pervedimus (PIS) Baltijos šalyse neima, gali būti tik banko mokestis; kortelių kainos atskiros |

Lietuvoje pirkėjai dažnai moka per banko nuorodas, todėl Montonio ar Paysera gali būti patogesni už vien kortelių mokėjimus.

## 4. Restoranų duomenys

- Svetainėje 3 310 vietų visoje Lietuvoje iš OpenStreetMap (atnaujinta 2027-01-01): Vilniuje 1 150, Kaune 554, Klaipėdoje 199, Šiauliuose 145, Palangoje 138 ir dar 30 miestų. Reikia rodyti „© OpenStreetMap contributors“ (jau rodoma).
- Duomenis verta atnaujinti kas kelis mėnesius. Vieši Overpass serveriai dažnai perkrauti; patikimiau turėti savo importą (Supabase, `scripts/import-osm.ts` projekte stalas-app) arba paprašyti Claude.
- Restoranai patys gali pataisyti savo informaciją OpenStreetMap (openstreetmap.org).
- Meniu, kainų ir nuotraukų iš Wolt, Bolt Food ar kitų platformų kopijuoti negalima: jas turi įkelti patys restoranai.

## 5. Kas jau yra rinkoje

- **Tablein** ir **Anolla** – rezervacijų sistemos, kurias jau naudoja dalis Vilniaus restoranų. Kai kurie restoranai per jas ima užstatą tik neatvykus ar vėlai atšaukus (pvz., 20 €/asm.).
- STALAS skiriasi tuo, kad viename žemėlapyje rodo visas Vilniaus vietas ir leidžia iš anksto užsisakyti maistą su patiekimo laiku.
- Idėja ateičiai: užstatas už neatvykimą (kortelė išsaugoma per mokėjimų tiekėją, nuskaičiuojama tik neatvykus). Reikės mokėjimų tiekėjo ir taisyklių papildymo.
- Prieš renkantis pavadinimą ir domeną verta patikrinti, ar „Stalas“ neužimtas (domreg.lt, VPB prekių ženklų paieška).

## 6. Mėnesio išlaidos pradžiai (apytiksliai)

| Paslauga | Kaina |
|---|---|
| Supabase Pro | nuo 25 USD |
| MapTiler Flex | apie 25–30 USD |
| Resend | 0 USD iki 3 000 laiškų, vėliau 20 USD |
| GitHub Pages | 0 USD |
| Domenas .lt | keli eurai per metus |
| Mokėjimai | tik procentas nuo apyvartos (jei įjungsite) |

## Šaltiniai

- Supabase kainos: https://supabase.com/pricing
- MapTiler kainos ir sąlygos: https://www.maptiler.com/cloud/pricing/ , https://www.maptiler.com/cloud/terms/
- Resend kainos ir limitai: https://resend.com/pricing , https://resend.com/docs/knowledge-base/resend-sending-limits
- Supabase CAPTCHA: https://supabase.com/docs/guides/auth/auth-captcha
- Stripe EEE kainos: https://support.stripe.com/questions/pricing-updates-for-businesses-based-in-the-european-economic-area-(eea)
- Montonio kainos: https://www.montonio.com/pricing
- Paysera Lietuvoje: https://www.paysera.lt/v2/en-LT/checkout/lithuania , https://www.paysera.lt/v2/en-LT/blog/paysera-removes-payment-initiation-fee-for-merchants-in-the-baltics
- Tablein: https://tablein.com , Anolla: https://anolla.com/lt/restoranu-programine-iranga

Pastaba: anksčiau paruoštas Next.js projektas (`stalas-app.zip`) nebeatnaujinamas. Pagrindinė versija dabar yra ši GitHub svetainė.
