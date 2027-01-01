# Meniu rinkimas

STALAS rodo tik tikrus meniu. Šiame faile aprašyta, iš kur jie imami ir kaip pridėti naujų.

## Principai

- Šaltinis: tik oficiali restorano svetainė arba restorano paskelbtas meniu failas. Wolt, Bolt Food ir kitų užsakymo platformų duomenų nekopijuojame: jų taisyklės tai draudžia, jų duomenų bazės saugomos, o pristatymo kainos dažnai skiriasi nuo kainų restorane.
- Renkami tik faktai: patiekalo pavadinimas, kaina, porcija, trumpa sudėtis, alergenai ir aštrumas, jei juos nurodo restoranas. Ilgi reklaminiai aprašymai trumpinami.
- Nuotraukų nekopijuojame (autorių teisės). Nuotraukas gali įkelti pats restoranas per „Restoranui“.
- Kainų neišgalvojame. Jei kaina nerasta, rodoma „Kaina nepatvirtinta“. Jei šaltiniai skiriasi, tai pažymima.
- Prie kiekvieno meniu rodomas šaltinis (nuoroda) ir tikrinimo data. Jei svetainės kopija buvo senesnė, rodoma senesnė data.
- Įvertinimų neišgalvojame: rodysime tik tikrus lankytojų įvertinimus, kai jų bus.

## Kaip pridėti meniu

1. Surasti oficialų meniu restorano svetainėje.
2. Sukurti failą `menus/raw/<pavadinimas>.txt`:

```
# key: <OpenStreetMap id, pvz. n1283022809, arba tinklo pavadinimas>
# name: <restorano pavadinimas>
# source: <nuoroda> | <nuorodos pavadinimas>
# checked: <YYYY-MM-DD>
# places: <OpenStreetMap id>, <kitas id>
# note: <pastaba lankytojui, pvz. kuriam restoranui taikomos kainos>
## <Skyrius>
<Patiekalas> | <kaina> | <porcija arba -> | <sudėtis arba -> | <alergenai, aštrumas arba ->
```

3. Paleisti `python3 tools/build_menus.py` (sukuria `data/menus/`).

Vietų id galima rasti svetainėje: restorano puslapio adresas yra `#/vieta/<id>`.

## Surinkti meniu (2027-01-02)

| Restoranas | Miestas | Patiekalų | Su kaina | Šaltinis | Tikrinta | Vietų |
|---|---|---|---|---|---|---|
| Arigato Sushi&Bowl | Kaunas | 42 | 42 | arigato.lt | 2027-01-02 | 1 |
| Kinų bambukas | Klaipėda | 167 | 167 | kinubambukas.lt | 2027-01-02 | 2 |
| Monai | Klaipėda | 11 | 11 | meniu.restoranasmonai.lt | 2027-01-02 | 1 |
| Amigo | Vilnius | 27 | 27 | amigo.lt | 2027-01-02 | 1 |
| Borsch | Vilnius | 46 | 46 | borsch.lt | 2027-01-02 | 1 |
| Brussels Mussels | Vilnius | 13 | 13 | brusselsmussels.lt | 2027-01-02 | 2 |
| Etno Dvaras, Pilies g. 16 | Vilnius | 68 | 68 | etnodvaras.lt | 2027-01-01 | 1 |
| Markus ir Ko | Vilnius | 124 | 124 | markusirko.lt | 2027-01-02 | 1 |
| Žemaičių Ąsotis | Vilnius | 31 | 31 | zemaiciuasotis.lt | 2026-12-18 | 1 |

Iš viso: 9 meniu, 529 patiekalų, visi su kaina iš oficialaus šaltinio.

## Bandyta, bet meniu paimti nepavyko

| Restoranas / tinklas | Priežastis |
|---|---|
| Čili Pizza (cili.lt) | Meniu rodomas tik per JavaScript programėlę, tekstinio meniu nėra. |
| BōHEME House, Kaunas | Meniu rodomas tik per JavaScript programėlę. |
| Brussels Mussels (visas meniu) | Visas meniu yra PDF paveikslėlis, todėl įtraukti tik pusryčiai ir midijos iš svetainės teksto. |
| Caffeine | Svetainėje nėra kavinių meniu su kainomis (tik parduotuvė). |
| Lokys, Kinza | Kainos svetainėje atskirtos nuo patiekalų, todėl jų negalima patikimai susieti. |
| Böff Steakhouse | Svetainė neatsakė. |
| Katpėdėlė | Kiekvienam patiekalui dvi kainos, o svetainė nurodo, kad kainos skiriasi pagal restoraną. |
| Pizza Express (noriupicos.lt) | Skirtingi svetainės puslapiai rodo skirtingas kainas (priklauso nuo miesto). |
| Dalis Kauno restoranų | Svetainėse nėra meniu su kainomis (dienos pietūs tik Facebook, banketų meniu). |

Šiems restoranams svetainė rodo nuorodą į jų svetainę ir pasiūlymą patiems įkelti meniu.
