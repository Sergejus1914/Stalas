/* STALAS: lankytojo dalis (paieška, žemėlapis, restoranų puslapiai, meniu, rezervacijos).
   Duomenys: data/cities.json, data/places/<miestas>.json (OpenStreetMap, ODbL), data/menus/ (tik oficialūs restoranų šaltiniai).
   Rezervacijos ir partneriai: Supabase (viešas raktas, apsauga RLS taisyklėmis). */
'use strict';
const SUPABASE_URL = 'https://ujppuhxlvtphehcggndh.supabase.co', SUPABASE_KEY = 'sb_publishable_-y1PyDjsmMA4HHPYwtYaaA_TOXBKbjC'; // viešas (publishable) raktas
const MAPTILER_KEY = 'q3PfPXeAREpGBB61ioHf'; // viešas raktas; MapTiler paskyroje apribokite jį domenu sergejus1914.github.io
let ISADM = false, sb = null, ADMQ = 0; // ADMQ: administratoriui laukiančių užklausų skaičius
try { sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, storageKey: 'stalas-auth', detectSessionInUrl: false } }); } catch (e) {}

/* ---------- pagalbinės ---------- */
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const unescH = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), hm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const day = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const VZ = 'Europe/Vilnius', fT = new Intl.DateTimeFormat('lt-LT', { timeZone: VZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), fD = new Intl.DateTimeFormat('lt-LT', { timeZone: VZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const tV = iso => fT.format(new Date(iso)), dV = iso => fD.format(new Date(iso));
const eur = c => (c / 100).toFixed(2).replace('.', ',') + ' €';
const eu = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',') + ' €';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const near = (a, t, n = 3) => [...a].sort((x, y) => Math.abs(mins(x) - mins(t)) - Math.abs(mins(y) - mins(t))).slice(0, n).sort();
const num = n => n.toLocaleString('lt-LT');
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fNow = new Intl.DateTimeFormat('en-GB', { timeZone: VZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
let nowC = null, nowT = 0;
const NOW = () => { const t = Date.now(); if (nowC && t - nowT < 20000) return nowC; const p = Object.fromEntries(fNow.formatToParts(new Date(t)).map(x => [x.type, x.value])); nowC = { d: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), t: +p.hour * 60 + +p.minute }; nowT = t; return nowC; };
function note(t) { let el = $('toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = t; el.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => { el.hidden = true; }, 4500); }

const I = { // piktogramos
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 10v10h16V10M3 10l2-6h14l2 6M9 20v-6h6v6"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/></svg>',
  flask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11 21 3l-8 18-2-8-8-2z"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
};

/* ---------- būsena ---------- */
const R = [];
let view = 'home', PID = null, demo = 0, B = null, tk = null, IMGOK = false;
const f = { d: '', t: '19:00', g: 2 }; f.d = day(new Date(Date.now() + 864e5)); // rezervacijos data, laikas, svečiai
const F = { q: '', cat: '', cg: '', lvl: '', dis: '', sort: 'rec', feats: new Set() }; // paieška ir filtrai
let CITIES = [], CITY = null, LIM = 40, MI = {}, MIP = {}, DH = {}, DISH = [], MENU = {}, PART = null, area = null, WHERE = null;
let IMP = null, ERR = [], at = 0, lastTry = 0;
const SV = { map: 'tikrinama', data: 'tikrinama', sb: '' };
const load = () => { try { return JSON.parse(localStorage.stalas3) || { b: [], off: {}, cl: [], ver: {} }; } catch (e) { return { b: [], off: {}, cl: [], ver: {} }; } };
let db = load();

/* ---------- klasifikatoriai ---------- */
const CAT = { restaurant: ['Restoranas', 'Restoranai'], cafe: ['Kavinė', 'Kavinės'], fast_food: ['Greitas maistas', 'Greitas maistas'], pub: ['Aludė', 'Aludės ir barai'], biergarten: ['Alaus sodas', 'Aludės ir barai'], food_court: ['Maisto aikštelė', 'Maisto aikštelės'], ice_cream: ['Ledainė', 'Ledainės'] };
const CATF = [['restaurant', 'Restoranai', r => r.am === 'restaurant'], ['cafe', 'Kavinės', r => r.am === 'cafe'], ['fast_food', 'Greitas maistas', r => r.am === 'fast_food'], ['pub', 'Aludės ir barai', r => r.am === 'pub' || r.am === 'biergarten'], ['ice_cream', 'Ledainės', r => r.am === 'ice_cream'], ['food_court', 'Maisto aikštelės', r => r.am === 'food_court']];
const CU = { italian: 'italų', pizza: 'pica', sushi: 'sušiai', japanese: 'japonų', asian: 'azijietiška', chinese: 'kinų', burger: 'burgeriai', seafood: 'jūros gėrybės', steak_house: 'steikai', regional: 'regioninė', lithuanian: 'lietuviška', vietnamese: 'vietnamiečių', thai: 'tajų', indian: 'indų', georgian: 'gruzinų', kebab: 'kebabai', french: 'prancūzų', coffee_shop: 'kava', mexican: 'meksikiečių', korean: 'korėjiečių', international: 'tarptautinė', local: 'vietinė', breakfast: 'pusryčiai', chicken: 'vištiena', cake: 'tortai', european: 'europietiška', pancake: 'blynai', donut: 'spurgos', sandwich: 'sumuštiniai', grill: 'grilis', barbecue: 'BBQ', bardeque: 'BBQ', tea: 'arbata', bagel: 'beigeliai', italian_pizza: 'itališka pica', bubble_tea: 'burbulinė arbata', turkish: 'turkų', ramen: 'ramenas', lunch: 'pietūs', polish: 'lenkų', ice_cream: 'ledai', salad: 'salotos', ukrainian: 'ukrainiečių', fish_and_chips: 'žuvis su bulvytėmis', spanish: 'ispanų', uzbek: 'uzbekų', bakery: 'kepykla', steak: 'steikai', mediterranean: 'Viduržemio jūros', fusion: 'fusion', bistro: 'bistro', crepe: 'lietiniai', diner: 'užkandinė', brunch: 'vėlyvieji pusryčiai', soup: 'sriubos', dessert: 'desertai', oriental: 'rytietiška', argentinian: 'argentiniečių', fries: 'bulvytės', wok: 'WOK', cafe: 'kavinė', german: 'vokiečių', peruvian: 'perujiečių', scandinavian: 'skandinavų', american: 'amerikietiška', buschenschank: 'vyno užeiga', noodles: 'lakštiniai', noodle: 'lakštiniai', savory_pancakes: 'sūrūs blynai', russian: 'rusų', sausage: 'dešrelės', hot_dog: 'dešrainiai', lebanese: 'libaniečių', falafel: 'falafeliai', belarusian: 'baltarusių', buffet: 'švediškas stalas', cheburek: 'čeburekai', teahouse: 'arbatinė', middle_eastern: 'Artimųjų Rytų', persian: 'persų', nepalese: 'nepaliečių', curry: 'karis', greek: 'graikų', jordanian: 'jordaniečių', pastry: 'konditerija', arab: 'arabų', empanada: 'empanados', portuguese: 'portugalų', poke: 'poke', potato: 'bulvių patiekalai', south_american: 'Pietų Amerikos', pasta: 'makaronai', armenian: 'armėnų', caucasian: 'Kaukazo', vegan: 'veganiška', vegetarian: 'vegetariška', coffee: 'kava', juice: 'sultys', hummus: 'humusas', dumplings: 'koldūnai', tapas: 'tapas', wine: 'vynas', beer: 'alus', crepes: 'lietiniai' };
// Virtuvių grupės filtrams ir greitiems mygtukams
const CG = [
  ['pica', 'Pica', ['pizza', 'italian_pizza']],
  ['lt', 'Lietuviška', ['lithuanian', 'regional', 'local', 'cheburek', 'potato']],
  ['sushi', 'Sušiai ir japonų', ['sushi', 'japanese', 'ramen', 'poke']],
  ['kava', 'Kava ir desertai', ['coffee_shop', 'coffee', 'cake', 'dessert', 'donut', 'pastry', 'bakery', 'crepe', 'crepes', 'pancake', 'bubble_tea', 'tea', 'teahouse', 'bagel', 'ice_cream']],
  ['burger', 'Burgeriai', ['burger', 'american', 'hot_dog', 'diner', 'fries']],
  ['asia', 'Azijietiška', ['asian', 'chinese', 'thai', 'vietnamese', 'korean', 'wok', 'noodle', 'noodles', 'oriental', 'indian', 'nepalese', 'curry', 'dumplings']],
  ['kebab', 'Kebabai', ['kebab', 'falafel', 'turkish', 'lebanese', 'middle_eastern', 'arab', 'jordanian', 'persian', 'hummus']],
  ['ital', 'Itališka', ['italian', 'pasta', 'italian_pizza']],
  ['kauk', 'Gruzinų ir Kaukazo', ['georgian', 'armenian', 'caucasian', 'uzbek']],
  ['eu', 'Europietiška', ['european', 'french', 'spanish', 'greek', 'mediterranean', 'german', 'scandinavian', 'portuguese', 'polish', 'ukrainian', 'belarusian', 'russian', 'tapas', 'international', 'fusion', 'bistro']],
  ['grill', 'Kepsninė ir grilis', ['steak_house', 'steak', 'grill', 'barbecue', 'bardeque', 'chicken', 'sausage']],
  ['fish', 'Žuvis ir jūros gėrybės', ['seafood', 'fish_and_chips']],
  ['brunch', 'Pusryčiai', ['breakfast', 'brunch']],
  ['mex', 'Meksikiečių ir Lotynų Amerikos', ['mexican', 'argentinian', 'peruvian', 'south_american', 'empanada']],
];
const CGM = Object.fromEntries(CG.map(([k, , l]) => [k, new Set(l)]));
const FEAT = {
  open: ['Atidaryta dabar', r => opened(r) === true],
  menu: ['Su meniu ir kainomis', r => !!r.mi || !!r.pm],
  book: ['Galima rezervuoti', r => !r.ext || canReq(r)],
  inst: ['Momentinė rezervacija', r => !r.ext],
  oseat: ['Terasa', r => r.oseat === 'yes'],
  wc: ['Pritaikyta neįgaliesiems', r => r.wc === 'yes' || r.wc === 'limited'],
  veg: ['Vegetariški patiekalai', r => r.veg === 'yes' || r.veg === 'only' || r.vegan === 'yes' || r.vegan === 'only'],
  vegan: ['Veganiški patiekalai', r => r.vegan === 'yes' || r.vegan === 'only'],
  gf: ['Be glitimo', r => r.gf === 'yes' || r.gf === 'only'],
  take: ['Galima išsinešti', r => r.take === 'yes' || r.take === 'only'],
};
const LVL = { 1: '€', 2: '€€', 3: '€€€', 4: '€€€€' };
const LVLT = { 1: 'iki 10 €', 2: '10–18 €', 3: '18–30 €', 4: 'daugiau nei 30 €' };
const LOC = { Vilnius: 'Vilniuje', Kaunas: 'Kaune', 'Klaipėda': 'Klaipėdoje', 'Šiauliai': 'Šiauliuose', Palanga: 'Palangoje', 'Panevėžys': 'Panevėžyje', Neringa: 'Neringoje', Druskininkai: 'Druskininkuose', 'Marijampolė': 'Marijampolėje', Utena: 'Utenoje', 'Tauragė': 'Tauragėje', Trakai: 'Trakuose', 'Šilutė': 'Šilutėje', Kretinga: 'Kretingoje', 'Birštonas': 'Birštone', 'Mažeikiai': 'Mažeikiuose', 'Ukmergė': 'Ukmergėje', Jonava: 'Jonavoje', 'Molėtai': 'Molėtuose', 'Anykščiai': 'Anykščiuose', Visaginas: 'Visagine', Alytus: 'Alytuje', 'Biržai': 'Biržuose', Prienai: 'Prienuose', 'Joniškis': 'Joniškyje', 'Telšiai': 'Telšiuose', 'Kėdainiai': 'Kėdainiuose', Jurbarkas: 'Jurbarke', Zarasai: 'Zarasuose', 'Rokiškis': 'Rokiškyje', 'Šakiai': 'Šakiuose', 'Elektrėnai': 'Elektrėnuose', 'Vilkaviškis': 'Vilkaviškyje', 'Gargždai': 'Gargžduose', Pasvalys: 'Pasvalyje', 'Kitos vietovės': 'kitose Lietuvos vietovėse' };
const inCity = n => LOC[n] || ('mieste ' + n);
// Vilniaus rajonai (apytiksliai centrai)
const D = [['Senamiestis', 54.679, 25.287], ['Užupis', 54.681, 25.303], ['Naujamiestis', 54.679, 25.262], ['Žvėrynas', 54.693, 25.25], ['Šnipiškės', 54.702, 25.275], ['Žirmūnai', 54.718, 25.298], ['Antakalnis', 54.707, 25.32], ['Pašilaičiai', 54.731, 25.224], ['Fabijoniškės', 54.733, 25.244], ['Pilaitė', 54.708, 25.18], ['Justiniškės', 54.718, 25.218], ['Karoliniškės', 54.685, 25.215], ['Lazdynai', 54.671, 25.2], ['Viršuliškės', 54.708, 25.225], ['Šeškinė', 54.713, 25.25], ['Baltupiai', 54.727, 25.268], ['Verkiai', 54.745, 25.29], ['Santariškės', 54.742, 25.262], ['Naujininkai', 54.66, 25.29], ['Rasos', 54.668, 25.31], ['Vilkpėdė', 54.668, 25.245], ['Paneriai', 54.655, 25.18], ['Grigiškės', 54.682, 25.085], ['Naujoji Vilnia', 54.692, 25.408], ['Pavilnys', 54.686, 25.36], ['Jeruzalė', 54.738, 25.31], ['Kirtimai', 54.636, 25.25], ['Aukštieji Paneriai', 54.64, 25.2]];
const district = ll => { let b = '', m = 2.5; D.forEach(([n, y, x]) => { const k = Math.hypot((ll[0] - x) * 0.577, ll[1] - y) * 111; if (k < m) { m = k; b = n; } }); return b; };

/* ---------- darbo laikas (OpenStreetMap opening_hours, dažniausi užrašai) ---------- */
const DN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], DLT2 = ['Sekmadienis', 'Pirmadienis', 'Antradienis', 'Trečiadienis', 'Ketvirtadienis', 'Penktadienis', 'Šeštadienis'];
const OHC = new Map();
function ohParse(s) { // grąžina 7 dienų intervalus [[nuo, iki], ...] minutėmis arba null, jei užrašo nesuprantame
  if (!s) return null; if (OHC.has(s)) return OHC.get(s);
  let out = null;
  const txt = unescH(s).trim();
  if (txt === '24/7') out = Array.from({ length: 7 }, () => [[0, 1440]]);
  else {
    const days = Array.from({ length: 7 }, () => null); let ok = true, any = false;
    for (const grp of txt.split(';')) { // „;“ pakeičia ankstesnes taisykles, „,“ prideda papildomą laiką
      const touched = new Set();
      const parts = []; let buf = '';
      for (const x of grp.split(/,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/)) { buf = buf ? buf + ',' + x : x; if (/\d{1,2}:\d{2}|off|closed/i.test(x)) { parts.push(buf); buf = ''; } }
      if (buf) parts.push(buf);
      for (let p of parts) {
        p = p.trim(); if (!p) continue;
        if (/^PH\b/.test(p)) continue; // švenčių dienų taisyklės įprastoms dienoms netaikomos
        const m = p.match(/^([A-Za-z,\-\s]+?)\s+((?:\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\+?\s*,?\s*)+|off|closed)$/i) || p.match(/^()((?:\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\s*,?\s*)+)$/);
        if (!m) { ok = false; break; }
        const dl = [], spec = m[1] ? m[1].replace(/\s/g, '') : 'Mo-Su';
        for (const part of spec.split(',')) {
          if (!part || part === 'PH') continue;
          const [a, b] = part.split('-').map(y => DN.indexOf(y));
          if (a < 0 || (b !== undefined && b < 0)) { ok = false; break; }
          for (let k = a; ; k = (k + 1) % 7) { dl.push(k); if (b === undefined || k === b) break; }
        }
        if (!ok) break;
        const rng = /off|closed/i.test(m[2]) ? [] : m[2].split(',').map(g => g.trim()).filter(Boolean).map(g => { const [a, b] = g.replace('+', '').split('-').map(z => { const [h, mm] = z.trim().split(':'); return +h * 60 + +mm; }); return [a, b === 0 ? 1440 : b]; });
        if (rng.some(([a, b]) => isNaN(a) || isNaN(b))) { ok = false; break; }
        dl.forEach(d => { if (!touched.has(d)) { days[d] = []; touched.add(d); } days[d] = days[d].concat(rng); }); any = true;
      }
      if (!ok) break;
    }
    if (ok && any) out = days.map(x => x || []);
  }
  OHC.set(s, out); return out;
}
function isOpen(s) { const d = ohParse(s); if (!d) return null; const n = NOW(), pv = (n.d + 6) % 7;
  for (const [a, b] of d[n.d]) { if (a < b ? n.t >= a && n.t < b : n.t >= a) return true; }
  for (const [a, b] of d[pv]) { if (a > b && n.t < b) return true; }
  return false; }
const opened = r => isOpen(r.oh);
const DACC = ['sekmadienį', 'pirmadienį', 'antradienį', 'trečiadienį', 'ketvirtadienį', 'penktadienį', 'šeštadienį'];
function ohStatus(r) { // trumpas tekstas: „Atidaryta iki 22:00“ arba „Uždaryta, atsidaro 11:00“
  const d = ohParse(r.oh); if (!d) return null; const n = NOW(), o = isOpen(r.oh);
  if (o) { if (d[n.d].some(([a, b]) => a === 0 && b === 1440)) return { o: 1, t: 'Atidaryta visą parą' };
    let till = null; for (const [a, b] of d[n.d]) if (a < b ? n.t >= a && n.t < b : n.t >= a) till = b; if (till == null) for (const [a, b] of d[(n.d + 6) % 7]) if (a > b && n.t < b) till = b;
    return { o: 1, t: 'Atidaryta iki ' + (till === 1440 ? '24:00' : hm(till % 1440)) }; }
  const later = d[n.d].filter(([a]) => a > n.t).map(([a]) => a).sort((x, y) => x - y)[0];
  if (later != null) return { o: 0, t: 'Uždaryta, atsidaro ' + hm(later) };
  for (let k = 1; k < 7; k++) { const dd = (n.d + k) % 7; if (d[dd].length) return { o: 0, t: 'Uždaryta, atsidaro ' + (k === 1 ? 'rytoj ' : DACC[dd] + ' ') + hm(Math.min(...d[dd].map(x => x[0]))) }; }
  return { o: 0, t: 'Uždaryta' }; }
const DLT = { Mo: 'Pr', Tu: 'An', We: 'Tr', Th: 'Kt', Fr: 'Pn', Sa: 'Š', Su: 'Sk', PH: 'šventinėmis dienomis' };
const ohLt = s => s && s.replace(/24\/7/g, 'visą parą').replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, m => DLT[m]).replace(/\b(off|closed)\b/gi, 'nedirba').replace(/\s*;\s*/g, '; ').replace(/,(?=\S)/g, ', ');
const na = v => v || 'Informacija nepateikta';
const YN = { yes: 'Taip', only: 'Taip', limited: 'Iš dalies', no: 'Ne' };

/* ---------- duomenų įkėlimas ---------- */
const mkH = r => { r.h = norm([r.n, r.k, r.a, r.dist, r.city, r.w, r.brand].join(' ')); };
const mail = v => String(v || '').split(/[;,\s]+/).map(x => x.replace(/^mailto:/i, '')).find(x => /^[^@\s<>"'()]+@[^@\s<>"'()]+\.[a-z]{2,}$/i.test(x)) || '';
function ingest(raw, city) {
  const seen = new Set(), s = { raw: raw.n, noCoord: 0, dup: 0, ok: 0, t: raw.t, ep: raw.ep, base: raw.base };
  R.length = 0;
  const vil = city.s === 'vilnius';
  raw.e.forEach(e => {
    const g = e.g; if (!(Number.isFinite(e.x) && Number.isFinite(e.y))) { s.noCoord++; return; }
    const key = norm(g.name) + '|' + Math.round(e.y * 2000) + '|' + Math.round(e.x * 2000); if (seen.has(key)) { s.dup++; return; } seen.add(key);
    const cu = (g.cuisine || '').split(';').map(x => x.trim()).filter(Boolean), adr = [g['addr:street'], g['addr:housenumber']].filter(Boolean).join(' ');
    const ll = [e.x, e.y], ac = g['addr:city'] || '';
    const w = cu.join(' ').replace(/_/g, ' ') + ' ' + g.amenity + ' ' + cu.map(x => CU[x] || '').join(' ') + ' ' + (g['diet:vegan'] ? 'vegan veganiska ' : '') + (g['diet:vegetarian'] ? 'vegetarian vegetariska ' : '');
    const web = g.website || g['contact:website'] || '';
    const url = v => /^https?:\/\//i.test(v || '') ? v : '', yes = v => v === 'yes' || v === 'only' || v === 'limited' ? v : (v === 'no' ? 'no' : '');
    const soc = (v, b) => url(v) || (/^@?(p\/)?[A-Za-z0-9._-]{2,80}$/.test(v || '') ? b + v.replace(/^@/, '') : ''), os = g.outdoor_seating, wh = g.wheelchair;
    const dist = esc(vil ? (ac && ac !== 'Vilnius' ? ac : district(ll)) : (ac && ac !== city.n ? ac : ''));
    const r = { id: e.i, am: g.amenity, cat: (CAT[g.amenity] || CAT.restaurant)[0], cus: cu, oseat: os ? (os === 'no' ? 'no' : 'yes') : '', wc: wh === 'designated' ? 'yes' : yes(wh), veg: yes(g['diet:vegetarian']), vegan: yes(g['diet:vegan']), gf: yes(g['diet:gluten_free']), take: yes(g.takeaway),
      menu: url(g['website:menu'] || g['menu:url']), fb: soc(g['contact:facebook'] || g.facebook, 'https://www.facebook.com/'), em: esc(mail(g.email || g['contact:email'])), resv: g.reservation || '', ig: soc(g['contact:instagram'], 'https://www.instagram.com/'),
      n: esc(g.name), city: esc(city.s === 'kitos' ? (ac || '') : city.n), cs: city.s, brand: g.brand || '',
      k: (CAT[g.amenity] || CAT.restaurant)[0] + (cu.length ? ', ' + esc(cu.map(x => CU[x] || x.replace(/_/g, ' ')).join(', ')) : ''),
      ll, cu: cu.length > 0, w: norm(w), ext: 1, a: esc(adr), oh: esc(g.opening_hours || ''), web: url(web), ph: esc(g.phone || g['contact:phone'] || ''), ts: e.ts, dist };
    attachMenu(r); mkH(r); R.push(r); s.ok++;
  });
  IMP = s; at = raw.t; SV.data = 'veikia (' + raw.ep + ')';
}
function attachMenu(r) { const k = MIP[r.id] || (MI[r.id] ? r.id : null), m = k ? MI[k] : null; r.mk = m ? k : null; r.mi = m || null; r.lvl = m && m.lvl || 0; r.dh = m ? (DH[k] || '') : ''; }
async function getJSON(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
let cityLoading = null;
async function loadCity(slug, quiet) {
  const c = CITIES.find(x => x.s === slug) || CITIES[0]; if (!c) return;
  CITY = c; $('cityname').textContent = c.n; try { localStorage.stalasCity = c.s; } catch (e) {}
  cityLoading = c.s; if (!quiet) renderSoon();
  try { const raw = await getJSON('data/places/' + c.s + '.json'); if (cityLoading !== c.s) return; ingest(raw, c); }
  catch (e) { SV.data = 'nepavyko'; ERR.push(c.s + ': ' + (e.message || e)); cityLoading = null; $('results').innerHTML = `<div class="empty"><h3>Vietų įkelti nepavyko</h3><p>Patikrinkite interneto ryšį ir bandykite dar kartą.</p><button class="p" onclick="retry()">Bandyti dar kartą</button></div>`; return; }
  cityLoading = null; addPartners(); area = null; S = null; LIM = 40;
  if (map) { mv(() => map.fitBounds(c.b, { padding: [20, 20] })); }
  heroText(); draw();
}
function retry() { if (Date.now() - lastTry < 5000) return note('Palaukite kelias sekundes ir bandykite dar kartą.'); lastTry = Date.now(); if (!CITIES.length) location.reload(); else loadCity(CITY ? CITY.s : 'vilnius'); }
async function loadMenus() {
  try { const j = await getJSON('data/menus/index.json'); MI = j.menus || {}; MIP = j.places || {}; } catch (e) { MI = {}; MIP = {}; }
  if (Object.keys(MI).length) { try { DISH = await getJSON('data/menus/dishes.json'); } catch (e) { DISH = []; } }
  DH = {}; DISH.forEach(d => { DH[d[0]] = (DH[d[0]] || '') + ' | ' + norm(d[1] + ' ' + (d[3] || '')); });
  R.forEach(r => { attachMenu(r); mkH(r); });
}
async function loadPartners() {
  if (!sb) { SV.sb = 'biblioteka neįkelta'; return; }
  try {
    sb.from('menu_items').select('image_url').limit(1).then(r => { IMGOK = !r.error; });
    sb.rpc('booking_requests_enabled').then(r => { const e = r.error, ok = !(e && (/PGRST202|42883/.test(e.code || '') || /could not find the function/i.test(e.message || ''))); if (ok !== REQOK) { REQOK = ok; if (view == 'place') renderPlace(); } });
    const [pub, tst, pp] = await Promise.all([sb.from('public_restaurants').select('*').in('status', ['partner', 'reservations']), sb.from('test_restaurants').select('*'), sb.from('partner_public').select('*')]);
    for (const x of [pub, tst, pp]) if (x.error) throw x.error;
    PART = { pub: pub.data, tst: tst.data, P: Object.fromEntries(pp.data.map(p => [p.restaurant_id, p])) };
    SV.sb = `veikia (partnerių: ${pub.data.length}, bandomųjų: ${tst.data.length})`;
  } catch (e) { SV.sb = 'klaida: ' + (e.message || e); }
  addPartners(); if (!cityLoading) draw();
}
function addPartners() {
  if (!PART || !CITY || cityLoading) return;
  const b = CITY.b, pad = .06, inside = (lat, lon) => CITY.s === 'kitos' || (lat > b[0][0] - pad && lat < b[1][0] + pad && lon > b[0][1] - pad && lon < b[1][1] + pad);
  const add = (x, test) => {
    if (!inside(x.lat, x.lon) && !(test && CITY.s === 'vilnius')) return;
    const p = PART.P[x.id] || {}, bk = x.status == 'reservations' && p.reservations_enabled;
    let r = x.source == 'osm' && R.find(o => o.id == x.source_id);
    if (!r) { r = R.find(o => o.sid == x.id); if (!r) { r = { id: x.id, city: CITY.n, cs: CITY.s, ll: [x.lon, x.lat], am: x.category || 'restaurant', dist: CITY.s === 'vilnius' ? district([x.lon, x.lat]) : '', cus: [] }; R.push(r); } }
    Object.assign(r, { sid: x.id, n: esc(x.name), k: (test ? 'Bandomasis restoranas' : 'STALAS partneris') + (x.cuisine && x.cuisine.length ? ', ' + esc(x.cuisine.map(c => CU[c] || c).join(', ')) : ''), a: esc(x.address || ''), oh: esc(x.opening_hours || ''),
      ext: bk ? 0 : 1, partner: 1, demo: test ? 1 : 0, pre: !!p.preorder_enabled, dur: p.duration_min || 120, pdl: p.preorder_deadline_min || 0, pol: esc(p.cancellation_policy || ''), mx: p.max_party || 12,
      w: norm((x.cuisine || []).join(' ') + ' ' + x.category + ' rezervacija'), pm: !!bk });
    attachMenu(r); mkH(r);
  };
  PART.pub.forEach(x => add(x, 0)); PART.tst.forEach(x => add(x, 1));
}

/* ---------- paieška ir filtrai ---------- */
const stem = w => w.length > 4 ? w.slice(0, Math.max(3, w.length - 2)) : w;
const qwords = () => norm(F.q).split(/[\s,.;]+/).filter(w => w && !/^(restoran|restaurant|kavin|vieta|vietos|ir|su|be|in|the)$/.test(w)).map(stem);
const matchCG = (r, k) => r.cus && r.cus.some(c => CGM[k].has(c));
function passes(r, skip) {
  if (!demo && r.demo) return false;
  if (skip !== 'cat' && F.cat) { const c = CATF.find(x => x[0] === F.cat); if (c && !c[2](r)) return false; }
  if (skip !== 'cg' && F.cg && !matchCG(r, F.cg)) return false;
  if (skip !== 'lvl' && F.lvl && r.lvl != F.lvl) return false;
  if (skip !== 'dis' && F.dis && r.dist !== F.dis) return false;
  for (const k of F.feats) if (skip !== k && FEAT[k] && !FEAT[k][1](r)) return false;
  if (area && !area.contains([r.ll[1], r.ll[0]])) return false;
  return true;
}
const score = r => (!r.ext ? 100 : 0) + (r.mi || r.pm ? 60 : 0) + (r.oh ? 6 : 0) + (r.web ? 4 : 0) + (r.ph ? 3 : 0) + (r.cu ? 2 : 0) + (r.a ? 1 : 0);
function found() {
  const words = qwords();
  const l = R.map((r, i) => ({ r, i })).filter(({ r }) => passes(r) && words.every(w => r.h.includes(w) || (r.dh && r.dh.includes(w))));
  const cmp = F.sort === 'near' && me ? (a, b) => dist(a.r) - dist(b.r) : F.sort === 'name' ? (a, b) => unescH(a.r.n).localeCompare(unescH(b.r.n), 'lt') : (a, b) => score(b.r) - score(a.r) || unescH(a.r.n).localeCompare(unescH(b.r.n), 'lt');
  return l.sort(cmp);
}
function dishHits(limit = 8) {
  const words = qwords(); if (!words.length || !DISH.length) return [];
  const byKey = {}; R.forEach(r => { if (r.mk && passes(r) && !byKey[r.mk]) byKey[r.mk] = r; }); const out = [];
  for (const d of DISH) { const r = byKey[d[0]]; if (!r) continue; const n = norm(d[1] + ' ' + (d[3] || '')); if (words.every(w => n.includes(w))) { out.push([r.id, d[1], d[2], r, d[3] && !words.every(w => norm(d[1]).includes(w)) ? d[3] : '']); if (out.length >= limit) break; } }
  return out;
}
const activeCount = () => (F.cat ? 1 : 0) + (F.cg ? 1 : 0) + (F.lvl ? 1 : 0) + (F.dis ? 1 : 0) + F.feats.size + (F.sort !== 'rec' ? 1 : 0);
function clearFilters() { F.cat = F.cg = F.lvl = F.dis = ''; F.feats.clear(); F.sort = 'rec'; area = null; LIM = 40; }

/* ---------- maršrutai ---------- */
const ROUTES = { home: '#/', map: '#/zemelapis', my: '#/vizitai', kit: '#/restoranui', adm: '#/admin' };
const scrollMem = {};
function go(v, arg) {
  const h = v === 'place' ? '#/vieta/' + encodeURIComponent(arg) : (ROUTES[v] || '#/');
  if (location.hash === h || (h === '#/' && !location.hash)) { setView(v, v === 'place' ? encodeURIComponent(arg) : null); draw(); } else location.hash = h;
}
function setView(v, arg) { if (view === 'home') scrollMem.home = scrollY; view = v; PID = v === 'place' ? arg : null; }
function route() {
  const h = location.hash || '';
  if (/access_token|type=signup|type=recovery|error_description/.test(h)) return; // Supabase prisijungimo nuoroda: tvarko valdymas.js
  let v = 'home', arg = null;
  if (h.startsWith('#/vieta/')) { v = 'place'; arg = h.slice(8); }
  else for (const [k, x] of Object.entries(ROUTES)) if (h === x) v = k;
  if (h === '#/restoranams') v = 'kit';
  setView(v, arg); draw();
  if (v === 'place') scrollTo(0, 0); else if (v === 'home' && scrollMem.home != null) requestAnimationFrame(() => scrollTo(0, scrollMem.home));
}
addEventListener('hashchange', route);

/* ---------- navigacija ---------- */
const NAVI = { home: ['Atrasti', I.search], map: ['Žemėlapis', I.map], my: ['Mano vizitai', I.cal], kit: ['Restoranui', I.store], adm: ['Admin', I.shield] };
function nav() {
  const items = ['home', 'map', 'my', 'kit'].concat(ISADM || view == 'adm' ? ['adm'] : []);
  $('nav').classList.toggle('six', items.length > 4);
  $('nav').innerHTML = items.map(v => `<button type="button" class="${view == v || (v == 'home' && view == 'place') ? 'on' : ''}" ${view == v ? 'aria-current="page"' : ''} onclick="go('${v}')">${NAVI[v][1]}<span>${NAVI[v][0]}${v == 'adm' && ADMQ ? `<b class="qbadge" title="Laukiančios rezervacijų užklausos">${ADMQ}</b>` : ''}</span></button>`).join('')
    + `<button type="button" class="demo ${demo ? 'on' : ''}" aria-pressed="${!!demo}" title="Bandomasis restoranas rezervacijoms išbandyti" onclick="toggleDemo()">${I.flask}<span>Demo<span class="dl">: ${demo ? 'įjungtas' : 'išjungtas'}</span></span></button>`;
}
function toggleDemo() { demo = demo ? 0 : 1; S = null; if (demo) demoFocus(); else draw(); }
function demoFocus() {
  if (CITY && CITY.s !== 'vilnius') { loadCity('vilnius').then(() => setTimeout(demoFocus, 50)); return; }
  const i = R.findIndex(r => r.demo); if (i < 0) { draw(); return note('Bandomasis restoranas dar neįkeltas. Palaukite kelias sekundes ir bandykite dar kartą.'); }
  F.q = ''; $('q').value = ''; clearFilters();
  const v = innerWidth < 960 ? 'map' : 'home'; if (view !== v) { go(v); setTimeout(() => { pins(); pick(i); }, 80); } else { draw(); pins(); pick(i); }
}
function draw() {
  nav();
  const app = ['my', 'kit', 'adm'].includes(view);
  document.body.className = view + (app ? ' app' : '');
  $('home').hidden = !(view === 'home' || view === 'map'); $('place').hidden = view !== 'place'; $('app').hidden = !app; $('foot').hidden = view === 'map';
  $('maptoggle').hidden = !(view === 'home' || view === 'map'); $('maptoggle').querySelector('span').textContent = view === 'map' ? 'Sąrašas' : 'Žemėlapis';
  if (view === 'home' || view === 'map') { renderHome(); ensureMap(); }
  else if (view === 'place') renderPlace();
  else if (view === 'adm') adm();
  else if (view === 'my') myVisits();
  else if (typeof VALD !== 'undefined') VALD.show(); else $('app').innerHTML = '<p class="m">Kraunama…</p>';
}
let rs = 0; const renderSoon = () => { clearTimeout(rs); rs = setTimeout(() => { if (view === 'home' || view === 'map') renderHome(); }, 30); };

/* ---------- pradžia ir rezultatai ---------- */
function heroText() {
  if (!CITY) return; const ext = R.filter(r => r.ext && !r.demo), open = ext.filter(r => opened(r) === true).length, menus = R.filter(r => r.mi).length;
  $('h1').textContent = 'Kur šiandien valgysime?';
  $('lead').textContent = `${CITY.s === 'kitos' ? 'Kitose Lietuvos vietovėse' : inCity(CITY.n).replace(/^./, c => c.toUpperCase())} ${num(ext.length)} ${ext.length % 10 === 1 && ext.length % 100 !== 11 ? 'vieta' : 'vietų'}, iš jų dabar atidaryta ${num(open)}.` + (menus ? ` Meniu su kainomis: ${num(menus)}.` : '') + ' Darbo laikas, meniu ir staliukų rezervacija vienoje vietoje.';
  document.title = `Stalas: kur pavalgyti ${CITY.s === 'kitos' ? 'Lietuvoje' : inCity(CITY.n)}`;
}
function chips() {
  const c = (k, label, on, n, click) => `<button type="button" class="chip ${on ? 'on' : ''}" aria-pressed="${!!on}" onclick="${click}">${label}${n != null ? ` <i>${num(n)}</i>` : ''}</button>`;
  const cnt = fn => R.filter(r => (demo || !r.demo) && fn(r)).length;
  let h = c('open', 'Atidaryta dabar', F.feats.has('open'), cnt(FEAT.open[1]), "tog('open')");
  const nm = cnt(FEAT.menu[1]); if (nm) h += c('menu', 'Su meniu ir kainomis', F.feats.has('menu'), nm, "tog('menu')");
  const nb = cnt(FEAT.book[1]); if (nb) h += c('book', 'Galima rezervuoti', F.feats.has('book'), nb, "tog('book')");
  const ni = cnt(FEAT.inst[1]); if (ni) h += c('inst', 'Momentinė rezervacija', F.feats.has('inst'), ni, "tog('inst')");
  CG.map(([k, l]) => [k, l, cnt(r => matchCG(r, k))]).filter(x => x[2] >= 3).sort((a, b) => b[2] - a[2]).slice(0, 9).forEach(([k, l, n]) => { h += c(k, l, F.cg === k, n, `cg('${k}')`); });
  $('chips').innerHTML = h;
  const n = activeCount(); $('fcount').hidden = !n; $('fcount').textContent = n;
}
function tog(k) { F.feats.has(k) ? F.feats.delete(k) : F.feats.add(k); LIM = 40; renderHome(); }
function cg(k) { F.cg = F.cg === k ? '' : k; LIM = 40; renderHome(); }
const mono = r => `<span class="mono ${r.demo ? 'test' : esc(r.am || 'restaurant')}" aria-hidden="true">${esc(unescH(r.n).replace(/^[^\p{L}\p{N}]+/u, '').charAt(0).toUpperCase() || '•')}</span>`;
function badges(r) {
  let b = '';
  if (r.demo) b += '<span class="tag test">TEST</span>';
  if (!r.ext) b += '<span class="tag book" title="Laisvi laikai matomi iškart, rezervacija patvirtinama sistemoje">Momentinė rezervacija</span>';
  if (r.mi) b += `<span class="tag menu">Meniu su kainomis</span>`;
  if (r.lvl) b += `<span class="tag lvl" title="Kainų lygis pagal surinktą meniu: ${LVLT[r.lvl]}">${LVL[r.lvl]}</span>`;
  return b;
}
function statusLine(r) { const s = ohStatus(r); return s ? `<span class="${s.o ? 'open' : 'closed'}">${s.t}</span>` : ''; }
const placeLine = r => [r.a, r.dist, CITY && CITY.s === 'kitos' ? r.city : ''].filter(Boolean).join(', ');
function row(r, i) {
  return `<a class="pl ${S === i ? 'sel' : ''}" href="#/vieta/${encodeURIComponent(r.id)}" data-i="${i}">${mono(r)}<span><span class="nm">${r.n}</span><span class="mt">${r.k}</span><span class="mt">${placeLine(r) || 'Adresas nepateiktas'}</span><span class="st">${statusLine(r)}${badges(r)}</span></span></a>`;
}
function curated() {
  let h = '';
  const withMenu = R.filter(r => r.mi && passes(r)).sort((a, b) => (b.mi.n || 0) - (a.mi.n || 0)).slice(0, 12);
  if (withMenu.length) h += `<section class="sec"><header><h2>Meniu su kainomis</h2><p>Iš oficialių restoranų šaltinių</p></header><div class="rail">${withMenu.map(r => `<a class="rc" href="#/vieta/${encodeURIComponent(r.id)}"><span class="top">${mono(r)}<span><span class="nm">${r.n}</span><br><span class="mt">${r.dist || r.city || ''}</span></span></span><span class="mt">${r.k}</span><span class="st">${statusLine(r)}</span><span class="row">${badges(r)}<span class="tag">${r.mi.n} patiekalų</span></span></a>`).join('')}</div></section>`;
  const book = R.filter(r => !r.ext && passes(r)); if (book.length) h += `<section class="sec"><header><h2>Momentinė rezervacija</h2><p>Laisvi laikai rodomi realiu laiku</p></header>${book.slice(0, 6).map(r => row(r, R.indexOf(r))).join('')}</section>`;
  const cgs = CG.map(([k, l]) => [k, l, R.filter(r => (demo || !r.demo) && matchCG(r, k)).length]).filter(x => x[2] >= 2).sort((a, b) => b[2] - a[2]).slice(0, 8);
  if (cgs.length) h += `<section class="sec"><header><h2>Pagal virtuvę</h2><button class="ghost" onclick="fsheet()">Visos virtuvės</button></header><div class="tiles">${cgs.map(([k, l, n]) => `<button type="button" class="tile" onclick="cg('${k}');$('results').scrollIntoView()">${l}<small>${num(n)} ${n % 10 === 1 && n % 100 !== 11 ? 'vieta' : 'vietų'}</small></button>`).join('')}</div></section>`;
  return h;
}
function renderHome() {
  if (!CITY) { $('results').innerHTML = '<p class="count">Kraunama…</p>'; return; }
  if (cityLoading) { $('results').innerHTML = `<p class="count">Kraunamos vietos ${esc(inCity(CITY.n))}…</p>`; chips(); return; }
  chips();
  const l = found(), act = F.q || activeCount() || area, dishes = F.q ? dishHits() : [];
  let h = '';
  if (!act && view === 'home') h += curated();
  if (dishes.length) h += `<section class="sec"><header><h2>Patiekalai</h2><p>Iš surinktų meniu</p></header><div class="dishes">${dishes.map(d => { const r = d[3]; return `<a class="dh" href="#/vieta/${encodeURIComponent(d[0])}?p=${encodeURIComponent(d[1])}"><b>${d[4] ? esc(d[4]) + ': ' : ''}${esc(d[1])}</b><small>${r ? r.n + (r.dist ? ', ' + r.dist : '') : ''}</small><span class="pr ${d[2] == null ? 'nc' : ''}">${d[2] == null ? 'Kaina nepatvirtinta' : eur(d[2])}</span></a>`; }).join('')}</div></section>`;
  h += `<section class="sec" id="all"><header><h2>${act ? 'Rezultatai' : 'Visos vietos'}</h2><p>${num(l.length)} ${l.length % 10 === 1 && l.length % 100 !== 11 ? 'vieta' : 'vietų'}${area ? ', pasirinktoje žemėlapio vietovėje' : ''}</p></header>`;
  if (!l.length) h += `<div class="empty"><h3>Nieko nerasta</h3><p>${F.q ? `Pagal „${esc(F.q)}“ ` : ''}${activeCount() ? 'su pasirinktais filtrais ' : ''}vietų ${esc(inCity(CITY.n))} nėra.</p><div class="row">${activeCount() || area ? '<button class="p" onclick="clearFilters();renderHome()">Išvalyti filtrus</button>' : ''}${F.q ? '<button onclick="$(\'q\').value=\'\';F.q=\'\';renderHome()">Išvalyti paiešką</button>' : ''}<button onclick="cityPick()">Pasirinkti kitą miestą</button></div></div>`;
  else h += l.slice(0, LIM).map(({ r, i }) => row(r, i)).join('') + (l.length > LIM ? `<button class="more" onclick="LIM+=60;renderHome()">Rodyti daugiau (${num(l.length - LIM)})</button>` : '');
  h += '</section>';
  $('results').innerHTML = h;
  pinsSoon();
}

/* ---------- filtrų lapas ir miesto pasirinkimas ---------- */
function fsheet() {
  const d = $('fdlg'), cnt = (fn, skip) => R.filter(r => passes(r, skip) && fn(r)).length;
  const radio = (name, val, label, n, cur) => `<label><input type="radio" name="${name}" value="${esc(val)}" ${String(cur) === String(val) ? 'checked' : ''} onchange="setF('${name}',this.value)">${label}${n != null ? ` <small>${num(n)}</small>` : ''}</label>`;
  const cats = CATF.map(([k, l, fn]) => [k, l, cnt(fn, 'cat')]).filter(x => x[2]);
  const cgs = CG.map(([k, l]) => [k, l, cnt(r => matchCG(r, k), 'cg')]).filter(x => x[2]);
  const lv = [1, 2, 3, 4].map(k => [k, cnt(r => r.lvl == k, 'lvl')]).filter(x => x[1]);
  const feats = Object.entries(FEAT).map(([k, [l, fn]]) => [k, l, cnt(fn, k)]).filter(x => x[2] || F.feats.has(x[0]));
  const dis = [...new Set(R.filter(r => r.dist).map(r => r.dist))].sort((a, b) => a.localeCompare(b, 'lt'));
  d.innerHTML = `<h2>Filtrai</h2><div class="fs">
    <fieldset><legend>Savybės</legend><div class="opts">${feats.map(([k, l, n]) => `<label><input type="checkbox" ${F.feats.has(k) ? 'checked' : ''} onchange="tog('${k}');fsheet()">${l} <small>${num(n)}</small></label>`).join('')}</div></fieldset>
    <fieldset><legend>Kategorija</legend><div class="opts">${radio('cat', '', 'Visos', null, F.cat)}${cats.map(([k, l, n]) => radio('cat', k, l, n, F.cat)).join('')}</div></fieldset>
    <fieldset><legend>Virtuvė</legend><div class="opts">${radio('cg', '', 'Visos', null, F.cg)}${cgs.map(([k, l, n]) => radio('cg', k, l, n, F.cg)).join('')}</div></fieldset>
    ${lv.length ? `<fieldset><legend>Kainų lygis</legend><div class="opts">${radio('lvl', '', 'Visi', null, F.lvl)}${lv.map(([k, n]) => radio('lvl', k, `${LVL[k]} (${LVLT[k]})`, n, F.lvl)).join('')}</div><small>Pagal surinktų meniu pagrindinių patiekalų kainas. Tik vietos su meniu.</small></fieldset>` : ''}
    ${dis.length > 1 ? `<fieldset><legend>Rajonas</legend><select aria-label="Rajonas" onchange="setF('dis',this.value)"><option value="">Visi rajonai</option>${dis.map(x => `<option ${F.dis === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></fieldset>` : ''}
    <fieldset><legend>Rikiuoti</legend><div class="opts">${radio('sort', 'rec', 'Rekomenduojama', null, F.sort)}${radio('sort', 'near', me ? 'Arčiausiai' : 'Arčiausiai (reikia vietos)', null, F.sort)}${radio('sort', 'name', 'Pagal pavadinimą', null, F.sort)}</div></fieldset>
    <p class="m"><small>Įvertinimų filtro dar nėra: rodysime tik tikrus lankytojų įvertinimus, kai jų bus.</small></p>
  </div><div class="sheetbar"><button onclick="clearFilters();renderHome();fsheet()">Išvalyti</button><button class="p" onclick="$('fdlg').close()">Rodyti ${num(found().length)}</button></div>`;
  if (!d.open) d.showModal();
}
function setF(k, v) { F[k] = v; LIM = 40; if (k === 'sort' && v === 'near' && !me) locate(1); renderHome(); if ($('fdlg').open) fsheet(); }
function cityPick() {
  const d = $('fdlg');
  d.innerHTML = `<h2>Miestas</h2><p class="m">Vietų skaičius pagal OpenStreetMap duomenis.</p><input id="cq" type="search" placeholder="Ieškoti miesto" aria-label="Ieškoti miesto" oninput="cityList(this.value)" style="width:100%"><div class="cities" id="cl"></div><div class="sheetbar"><span></span><button onclick="$('fdlg').close()">Uždaryti</button></div>`;
  cityList(''); if (!d.open) d.showModal();
}
function cityList(q) { const n = norm(q); $('cl').innerHTML = CITIES.filter(c => !n || norm(c.n).includes(n)).map(c => `<button class="${CITY && CITY.s === c.s ? 'on' : ''}" onclick="$('fdlg').close();chooseCity('${c.s}')">${esc(c.n)} <small>${num(c.k)}</small></button>`).join(''); }
function chooseCity(s) { try { localStorage.stalasCityManual = s; } catch (e) {} clearFilters(); F.q = ''; $('q').value = ''; if (view !== 'home' && view !== 'map') go('home'); loadCity(s); }

/* ---------- žemėlapis ---------- */
let map = null, cl = null, mk = {}, S = null, me = null, dot = null, acc = null, wid = null, prog = 0, ti = -1, tl = null, tok = 0, ter = 0;
const mv = fn => { prog = 1; fn(); setTimeout(() => prog = 0, 800); };
const say = t => { const m = $('msg'); if (m) m.innerHTML = t ? `<span>${t}</span>` : ''; };
const TL = [...(MAPTILER_KEY ? [['https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}@2x.png?key=' + MAPTILER_KEY, 'MapTiler', { tileSize: 512, zoomOffset: -1, maxZoom: 20 }, '© <a href="https://www.maptiler.com/copyright/">MapTiler</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors']] : []),
  ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', 'OpenStreetMap', { maxZoom: 19, detectRetina: true }, '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors']];
function tiles(m) { ti++; if (ti >= TL.length) { SV.map = 'nepavyko įkelti plytelių'; say('Žemėlapio įkelti nepavyko. Patikrinkite interneto ryšį.'); return; }
  tl && m.removeLayer(tl); tok = 0; ter = 0; const t = TL[ti]; tl = L.tileLayer(t[0], { maxZoom: 19, attribution: t[3], ...t[2] }).addTo(m);
  tl.on('tileload', () => { if (!tok) { tok = 1; SV.map = 'veikia (' + t[1] + ')'; } }); tl.on('tileerror', () => { if (!tok && ++ter >= 4) tiles(m); }); }
function mapVisible() { const w = $('mapw'); return !!w && w.getClientRects().length > 0 && w.clientHeight > 0; }
function ensureMap() {
  if (!mapVisible()) return;
  if (map) { setTimeout(() => { map.invalidateSize(); pins(); }, 30); return; }
  if (typeof L === 'undefined') { SV.map = 'biblioteka neįkelta'; say('Žemėlapio biblioteka neįkelta. Patikrinkite interneto ryšį.'); return; }
  try {
    map = L.map('map', { attributionControl: true, maxBounds: [[53.6, 20.6], [56.7, 27.1]], maxBoundsViscosity: .8, minZoom: 7, maxZoom: 19, zoomControl: innerWidth >= 960 });
    if (CITY) map.fitBounds(CITY.b, { padding: [20, 20] }); else map.setView([54.6872, 25.2797], 13);
    map.attributionControl.setPrefix('<a href="privatumas.html">Privatumas</a> | <a href="https://leafletjs.com" rel="noopener">Leaflet</a>'); tiles(map);
    if (MAPTILER_KEY) { const lg = L.control({ position: 'bottomleft' }); lg.onAdd = () => { const a = L.DomUtil.create('a'); a.href = 'https://www.maptiler.com/'; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = '<img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler" style="height:22px;margin:0 0 6px 6px">'; return a; }; lg.addTo(map); }
    cl = L.markerClusterGroup({ chunkedLoading: true, maxClusterRadius: z => z >= 16 ? 26 : z >= 15 ? 36 : 50, showCoverageOnHover: false, iconCreateFunction: c => L.divIcon({ html: `<span class="pin cl">${c.getChildCount()}</span>`, className: '', iconSize: [44, 34] }) });
    map.addLayer(cl);
    map.on('moveend', () => { if (!prog) $('area').hidden = false; });
    addEventListener('resize', () => map && mv(() => map.invalidateSize()));
    pins();
  } catch (e) { say('Žemėlapio įkelti nepavyko (' + esc(e.message) + ').'); SV.map = 'biblioteka neįkelta'; }
}
const icon = (r, sel) => L.divIcon({ html: `<span class="pin${r.ext ? '' : ' p'}${sel ? ' on' : ''}" role="img" aria-label="${r.n}">${esc(unescH(r.n).replace(/^[^\p{L}\p{N}]+/u, '').charAt(0).toUpperCase() || '•')}</span>`, className: '', iconSize: [34, 34], iconAnchor: [17, 17] });
let ps = 0; const pinsSoon = () => { clearTimeout(ps); ps = setTimeout(pins, 120); };
function pins() { if (!map || !cl || !mapVisible()) return; cl.clearLayers(); mk = {}; cl.addLayers(found().map(({ r, i }) => { const m = L.marker([r.ll[1], r.ll[0]], { icon: icon(r, i === S), title: unescH(r.n) }); m.on('click', () => pick(i)); mk[i] = m; return m; })); prev(); }
function pick(i) { const o = S; S = i; if (o != null && mk[o]) mk[o].setIcon(icon(R[o], 0)); const m = mk[i]; if (m) { m.setIcon(icon(R[i], 1)); mv(() => map.setView(m.getLatLng(), Math.max(map.getZoom(), 16))); } prev(); document.querySelectorAll('.pl.sel').forEach(e => e.classList.remove('sel')); const el = document.querySelector(`.pl[data-i="${i}"]`); if (el) el.classList.add('sel'); }
const slotsLoading = i => { const r = R[i]; return !!(r && r.sid && SL[r.sid + '|' + f.d + '|' + f.g] === null); };
function prev() {
  const r = R[S], p = $('prev'); if (!p) return; document.body.classList.toggle('selp', !!r); if (!r) { p.innerHTML = ''; return; }
  const sl = !r.ext ? slots(S, f.d, +f.g) : [];
  p.innerHTML = `<div class="in"><button class="x ghost" onclick="S=null;pins()" aria-label="Uždaryti">✕</button><h3>${r.n}</h3><div class="mt">${r.demo ? '<b>TEST restoranas (tik bandymui)</b><br>' : r.partner ? '<b>STALAS partneris</b><br>' : ''}${r.ext ? r.k : 'Galima rezervuoti per STALĄ'}</div><div class="m"><small>${placeLine(r)}${away(r) ? '<br>' + away(r) : ''}</small></div><p class="st row">${statusLine(r)}${badges(r)}</p>`
    + (r.ext ? `${r.resv === 'no' ? '<p class="m">Staliukų nerezervuoja.</p>' : ''}${r.menu || r.web ? `<p><a href="${esc(r.menu || r.web)}" target="_blank" rel="noopener">${r.menu ? 'Meniu restorano svetainėje' : 'Restorano svetainė'}</a></p>` : ''}`
      : `<div class="row" style="margin-top:8px"><label>Data<input type="date" value="${esc(f.d)}" min="${day(new Date())}" onchange="f.d=this.value;prev()"></label><label>Svečiai<select onchange="f.g=this.value;prev()">${Array.from({ length: Math.min(r.mx || 8, 12) }, (_, n) => n + 1).map(n => `<option ${f.g == n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><p class="row">${slotsLoading(S) ? '<small>Ieškoma laisvų laikų…</small>' : near(sl, f.t, 6).map(t => `<button onclick="book(${S},'${t}')">${t}</button>`).join('') || '<small>Šią dieną laisvų laikų nėra.</small>'}</p>`)
    + `<p class="row"><button onclick="profile(${S})">Žiūrėti restoraną</button>${r.ext ? (canReq(r) ? `<button class="p" onclick="reqGo(${S})">Rezervuoti</button>` : '') : `<button class="p" onclick="reserve(${S})">Rezervuoti</button>`}</p></div>`;
}
const dist = r => { if (!me) return null; const q = Math.PI / 180, x = (r.ll[0] - me[0]) * q * Math.cos((r.ll[1] + me[1]) * q / 2), y = (r.ll[1] - me[1]) * q; return Math.hypot(x, y) * 6371; };
const away = r => { const d = dist(r); return d == null ? '' : `${d.toFixed(1).replace('.', ',')} km tiesia linija` + (d < 5 ? `, apie ${Math.ceil(d * 16)} min. pėsčiomis` : ''); };
function nearestCity(lat, lon) { let best = null, bd = 1e9; CITIES.filter(c => c.s !== 'kitos').forEach(c => { const d = dist({ ll: [c.c[1], c.c[0]] }); if (d < bd) { bd = d; best = c; } }); return best && bd < 12 ? best : null; }
function showMe(p, goThere) {
  me = [p.coords.longitude, p.coords.latitude];
  const inLT = me[1] > 53.85 && me[1] < 56.5 && me[0] > 20.9 && me[0] < 26.9;
  if (!inLT) { me = null; if (goThere) note('Esate ne Lietuvoje, todėl vietos nenaudojame.'); return; }
  const nc = nearestCity(me[1], me[0]);
  let saved = ''; try { saved = localStorage.stalasCityManual || ''; } catch (e) {}
  if (nc && CITY && nc.s !== CITY.s && (goThere || !saved)) { note('Rodome ' + nc.n + ' pagal jūsų vietą.'); loadCity(nc.s); }
  if (map) { const ll = [me[1], me[0]]; dot && dot.remove(); acc && acc.remove();
    acc = L.circle(ll, { radius: Math.min(p.coords.accuracy || 30, 500), color: '#1673ff', weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
    dot = L.marker(ll, { icon: L.divIcon({ html: '<div class="me"></div>', className: '', iconSize: [18, 18] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
    if (goThere) { area = null; mv(() => map.setView(ll, Math.max(map.getZoom(), 15))); } }
  say(''); renderSoon();
}
function locate(manual) {
  const no = e => { if (manual) note(e && e.code == 1 ? 'Vietos nustatymas neleidžiamas. Įjunkite jį: Nustatymai, Safari, Vieta.' : 'Vietos nustatyti nepavyko. Galite pasirinkti miestą ir ieškoti adreso.'); };
  if (!navigator.geolocation) return no();
  if (me && manual && map) return mv(() => map.setView([me[1], me[0]], Math.max(map.getZoom(), 16)));
  const opt = { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 };
  navigator.geolocation.getCurrentPosition(p => { showMe(p, !!manual); if (wid === null) wid = navigator.geolocation.watchPosition(q => showMe(q, false), () => {}, opt); }, no, opt);
}

/* ---------- restorano puslapis ---------- */
function profile(i) { const r = R[i]; if (!r) return; B = null; try { $('dlg').close(); } catch (e) {} go('place', r.id); }
let mini = null;
const pidOf = () => { const [a, qs] = String(PID || '').split('?'); let id = a; try { id = decodeURIComponent(a); } catch (e) {} return [id, qs]; };
function renderPlace() {
  const el = $('place'); const [pid, qs] = pidOf();
  const i = R.findIndex(x => x.id === pid || x.sid === pid);
  if (i < 0) {
    if (cityLoading || !CITY) { el.innerHTML = '<p class="count">Kraunama…</p>'; return; }
    if (!WHERE) { el.innerHTML = '<p class="count">Kraunama…</p>'; getJSON('data/where.json').then(w => { WHERE = w; renderPlace(); }).catch(() => { WHERE = {}; renderPlace(); }); return; }
    const cs = Object.keys(WHERE).find(k => WHERE[k].includes(pid)); if (cs && CITY.s !== cs) { el.innerHTML = '<p class="count">Kraunama…</p>'; loadCity(cs); return; }
    el.innerHTML = `<div class="empty"><h2>Vieta nerasta</h2><p>Galbūt ji yra kitame mieste arba nebeveikia.</p><div class="row"><button class="p" onclick="go('home')">Į pradžią</button><button onclick="cityPick()">Pasirinkti miestą</button></div></div>`; return;
  }
  const r = R[i], s = ohStatus(r), dd = ohParse(r.oh), n = NOW();
  const lat = r.ll[1], lon = r.ll[0], maps = isIOS ? `https://maps.apple.com/?daddr=${lat},${lon}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
  const osmType = { n: 'node', w: 'way', r: 'relation' }[String(r.id)[0]], osmId = String(r.id).slice(1);
  const feats = [r.oseat === 'yes' ? 'Terasa' : '', r.wc === 'yes' ? 'Pritaikyta neįgaliesiems' : r.wc === 'limited' ? 'Iš dalies pritaikyta neįgaliesiems' : '', r.veg && r.veg !== 'no' ? 'Vegetariški patiekalai' : '', r.vegan && r.vegan !== 'no' ? 'Veganiški patiekalai' : '', r.gf && r.gf !== 'no' ? 'Be glitimo' : '', r.take === 'yes' ? 'Galima išsinešti' : r.take === 'only' ? 'Tik išsinešti' : ''].filter(Boolean);
  const hours = dd ? `<table class="hours"><tbody>${[1, 2, 3, 4, 5, 6, 0].map(k => `<tr class="${k === n.d ? 'today' : ''}"><td>${DLT2[k]}</td><td>${dd[k].length ? dd[k].map(([a, b]) => hm(a) + '–' + hm(b % 1440 || 0).replace('00:00', '24:00')).join(', ') : 'Nedirba'}</td></tr>`).join('')}</tbody></table>` : `<p>${esc(na(ohLt(unescH(r.oh))))}</p>`;
  el.innerHTML = `<div class="pback"><button class="ghost" onclick="history.length>1?history.back():go('home')">${I.back}Atgal</button><button class="ghost" onclick="share(${i})">${I.share}Dalintis</button></div>
  <div class="phead">${mono(r)}<div><h1>${r.n}</h1><div class="mt">${r.k}</div></div></div>
  <div class="pstat">${s ? `<span class="${s.o ? 'open' : 'closed'}">${s.t}</span>` : ''}<span>${[placeLine(r), r.city && !placeLine(r).includes(r.city) ? r.city : ''].filter(Boolean).join(', ')}</span>${badges(r)}</div>
  <div class="acts">${!r.ext || (canReq(r) && (REQOK || r.ph || r.em || r.web)) ? `<button class="p" onclick="toBk()">${I.cal}Rezervuoti staliuką</button>` : ''}${r.ph ? `<a class="btn" href="tel:${esc(unescH(r.ph).split(/[;,]/)[0].replace(/[^\d+]/g, ''))}">${I.phone}Skambinti</a>` : ''}<a class="btn" href="${maps}" target="_blank" rel="noopener">${I.route}Maršrutas</a>${r.web ? `<a class="btn" href="${esc(r.web)}" target="_blank" rel="noopener">${I.web}Svetainė</a>` : ''}<button onclick="showOnMap(${i})">${I.map}Žemėlapyje</button></div>
  <div class="pgrid"><div>
    ${!r.ext ? `<section class="book" id="bk"><h2>Rezervuoti staliuką</h2><div class="row"><label>Data<input type="date" value="${esc(f.d)}" min="${day(new Date())}" onchange="f.d=this.value;renderPlace()"></label><label>Svečiai<select onchange="f.g=this.value;renderPlace()">${Array.from({ length: Math.min(r.mx || 8, 12) }, (_, k) => k + 1).map(k => `<option ${f.g == k ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label>Pageidaujamas laikas<input type="time" value="${esc(f.t)}" step="900" onchange="f.t=this.value;renderPlace()"></label></div><div class="slots">${slotsLoading(i) ? '<small>Ieškoma laisvų laikų…</small>' : near(slots(i, f.d, +f.g), f.t, 8).map(t => `<button onclick="book(${i},'${t}')">${t}</button>`).join('') || '<small>Šią dieną laisvų laikų nėra. Pasirinkite kitą datą.</small>'}</div>${r.pol ? `<p class="m"><small>${r.pol}</small></p>` : ''}</section>` : canReq(r) || r.resv === 'no' ? reqBox(r, i) : ''}
    <section class="menu" id="pmenu"><header><h2>Meniu</h2></header><p class="m">Kraunama…</p></section>
    <div class="owner"><h3>Tai jūsų restoranas?</h3><p class="m">Prisijunkite ir patys tvarkykite informaciją, meniu, nuotraukas ir rezervacijas. Tai nemokama.</p><button onclick="claim(${i})">Tai mano restoranas</button></div>
  </div><aside class="aside">
    <div class="box"><h3>Darbo laikas</h3>${hours}<p class="src">Pagal OpenStreetMap${r.ts ? ', įrašas atnaujintas ' + esc(r.ts) : ''}.</p></div>
    <div class="box"><h3>Kontaktai</h3>
      <div class="line"><span>Adresas</span><span>${na([r.a, r.dist && r.dist !== r.city ? r.dist : '', r.city].filter(Boolean).join(', '))}</span></div>
      <div class="line"><span>Telefonas</span><span>${r.ph ? `<a href="tel:${esc(unescH(r.ph).split(/[;,]/)[0].replace(/[^\d+]/g, ''))}">${r.ph}</a>` : na('')}</span></div>
      <div class="line"><span>Svetainė</span><span>${r.web ? `<a href="${esc(r.web)}" target="_blank" rel="noopener">${esc(host(r.web))}</a>` : na('')}</span></div>
      ${r.menu ? `<div class="line"><span>Meniu</span><span><a href="${esc(r.menu)}" target="_blank" rel="noopener">Restorano svetainėje</a></span></div>` : ''}
      ${r.fb || r.ig ? `<div class="line"><span>Socialiniai tinklai</span><span>${r.fb ? `<a href="${esc(r.fb)}" target="_blank" rel="noopener">Facebook</a> ` : ''}${r.ig ? `<a href="${esc(r.ig)}" target="_blank" rel="noopener">Instagram</a>` : ''}</span></div>` : ''}
    </div>
    ${feats.length ? `<div class="box"><h3>Savybės</h3><div class="feats">${feats.map(x => `<span class="tag">${x}</span>`).join('')}</div></div>` : ''}
    <div class="minimap" id="mini" aria-label="Vietos žemėlapis"></div>
    <p class="src">Vietos duomenys: © OpenStreetMap bendraautoriai (ODbL).${osmType && r.ext ? ` Radote klaidą? <a href="https://www.openstreetmap.org/${osmType}/${osmId}" target="_blank" rel="noopener">Pataisykite OpenStreetMap</a>.` : ''} Įvertinimų ir nuotraukų dar nėra: rodome tik patikrintus duomenis.</p>
  </aside></div>`;
  document.title = unescH(r.n) + ' | Stalas';
  placeMenu(r, i, qs && new URLSearchParams(qs).get('p'));
  setTimeout(() => miniMap(r), 0);
  if (GOBK) { GOBK = false; setTimeout(toBk, 80); }
}
function share(i) { const r = R[i], u = location.href, t = unescH(r.n) + ' | Stalas'; if (navigator.share) navigator.share({ title: t, url: u }).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => note('Nuoroda nukopijuota.')); }
function showOnMap(i) { const v = innerWidth < 960 ? 'map' : 'home'; go(v); setTimeout(() => { ensureMap(); setTimeout(() => pick(i), 150); }, 60); }
function miniMap(r) {
  const el = $('mini'); if (!el || typeof L === 'undefined') return;
  try { if (mini) { mini.remove(); mini = null; }
    mini = L.map(el, { zoomControl: false, attributionControl: true, dragging: !L.Browser.mobile, scrollWheelZoom: false, tap: false }).setView([r.ll[1], r.ll[0]], 16);
    mini.attributionControl.setPrefix(false); const t = TL[Math.max(0, Math.min(ti, TL.length - 1))] || TL[0];
    L.tileLayer(t[0], { maxZoom: 19, attribution: t[3], ...t[2] }).addTo(mini);
    L.marker([r.ll[1], r.ll[0]], { icon: icon(r, 1), interactive: false }).addTo(mini);
  } catch (e) {}
}

/* ---------- meniu ---------- */
const MCAT = { starter: 'Užkandžiai', main: 'Pagrindiniai patiekalai', dessert: 'Desertai', drink: 'Gėrimai' };
async function placeMenu(r, i, focus) {
  const box = $('pmenu'); if (!box) return;
  if (r.sid && sb) { // restorano pačio įkeltas meniu per STALAS turi pirmenybę
    const { data } = await sb.from('menus').select(`menu_items(id,name,description,price_cents,course,allergens,available${IMGOK ? ',image_url' : ''})`).eq('restaurant_id', r.sid);
    const it = (data || []).flatMap(x => x.menu_items || []).filter(x => x.available);
    if (!$('pmenu') || R[i] !== r) return;
    if (it.length) { const secs = ['starter', 'main', 'dessert', 'drink'].map(c => ({ name: MCAT[c], items: it.filter(m => (m.course || 'main') === c).map(m => ({ n: m.name, p: m.price_cents / 100, d: m.description, a: (m.allergens || []).join(', '), img: m.image_url })) })).filter(x => x.items.length);
      return menuHTML(secs, { partner: 1, name: r.n }, focus); }
  }
  if (r.mi) {
    try { const m = MENU[r.mk] || (MENU[r.mk] = await getJSON('data/menus/' + encodeURIComponent(r.mk) + '.json')); if (!$('pmenu') || R[i] !== r) return; return menuHTML(m.sections, m, focus); }
    catch (e) { box.innerHTML = `<header><h2>Meniu</h2></header><p class="err">Meniu įkelti nepavyko. Patikrinkite interneto ryšį.</p>`; return; }
  }
  box.innerHTML = `<header><h2>Meniu</h2></header><div class="mnote">${r.menu ? `Šio restorano meniu dar nesurinkome. Meniu galite peržiūrėti <a href="${esc(r.menu)}" target="_blank" rel="noopener">restorano svetainėje</a>.` : r.web ? `Šio restorano meniu dar nesurinkome. Naujausią meniu rasite <a href="${esc(r.web)}" target="_blank" rel="noopener">restorano svetainėje</a>.` : 'Šio restorano meniu dar nesurinkome, o oficiali svetainė nenurodyta.'} Meniu skelbiame tik iš oficialių restorano šaltinių.</div>`;
}
function menuHTML(secs, m, focus) {
  const box = $('pmenu'); if (!box) return;
  const all = secs.flatMap(s => s.items), priced = all.filter(x => x.p != null || (x.pv && x.pv.length)), ps = priced.flatMap(x => x.p != null ? [x.p] : x.pv.map(v => v.p)).filter(v => v != null);
  const srcs = (m.sources || []);
  const fx = focus ? norm(focus) : '';
  box.innerHTML = `<header><h2>Meniu</h2><span class="m">${num(all.length)} ${all.length % 10 === 1 && all.length % 100 !== 11 ? 'patiekalas' : 'patiekalų'}${ps.length ? `, ${eu(Math.min(...ps))}–${eu(Math.max(...ps))}` : ''}</span></header>
    <div class="mnote">${m.partner ? 'Meniu ir kainas įkėlė pats restoranas per STALAS.' : `Šaltinis: ${srcs.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || host(s.url))}</a>`).join(', ')}. Tikrinta ${esc(m.checked || (srcs[0] && srcs[0].checked) || '')}. ${all.length - priced.length ? `${all.length - priced.length} patiekalų kaina nepatvirtinta. ` : ''}Kainos gali būti pasikeitusios: galutinę kainą nurodo restoranas.`}${m.note ? '<br>' + esc(m.note) : ''}</div>
    ${secs.length > 1 ? `<nav class="mcats" aria-label="Meniu skyriai">${secs.map((s, k) => `<button class="chip" onclick="document.getElementById('ms${k}').scrollIntoView({behavior:'smooth'})">${esc(s.name)}</button>`).join('')}</nav>` : ''}
    ${secs.map((s, k) => `<section class="msec" id="ms${k}"><h3>${esc(s.name)}</h3>${s.items.map(it => {
      const hit = fx && norm(it.n) === fx;
      const price = it.pv && it.pv.length ? it.pv.map(v => `${v.l ? esc(v.l) + ' ' : ''}${v.p == null ? '–' : eu(v.p)}`).join(' / ') : it.p == null ? 'Kaina nepatvirtinta' : (it.from ? 'nuo ' : '') + eu(it.p);
      const meta = [it.s ? `<span class="tag">${esc(it.s)}</span>` : '', it.hot ? `<span class="tag">${esc(it.hot)}</span>` : '', it.a ? `<span class="tag">Alergenai: ${esc(it.a)}</span>` : '', it.st === 'conflict' ? `<span class="tag warn">Šaltiniuose kaina skiriasi${it.alt ? ': ' + it.alt.map(x => eu(x)).join(', ') : ''}</span>` : ''].join('');
      const body = `<div class="ln"><span class="dn">${hit ? `<mark>${esc(it.n)}</mark>` : esc(it.n)}</span><span class="ld" aria-hidden="true"></span><span class="pr ${it.p == null && !(it.pv && it.pv.length) ? 'nc' : ''}">${price}</span></div>${it.d ? `<div class="ds">${esc(it.d)}</div>` : ''}${meta ? `<div class="meta">${meta}</div>` : ''}`;
      return it.img ? `<div class="it ph" ${hit ? 'id="hit"' : ''}><img src="${esc(it.img)}" alt="" loading="lazy"><div>${body}</div></div>` : `<div class="it" ${hit ? 'id="hit"' : ''}>${body}</div>`;
    }).join('')}</section>`).join('')}`;
  if (fx) { const h = $('hit'); if (h) setTimeout(() => h.scrollIntoView({ block: 'center' }), 60); }
}

/* ---------- rezervacijos (Supabase) ---------- */
const SL = {}, SLI = {};
function slots(i, d, g) { const r = R[i]; if (!r || r.ext || !r.sid || !sb) return []; const k = r.sid + '|' + d + '|' + g; if (SL[k]) return SL[k]; if (!(k in SL)) { SL[k] = null; loadSlots(r, d, g, k); } return []; }
async function loadSlots(r, d, g, k) { try { const { data, error } = await sb.rpc('available_slots', { p_r: r.sid, p_date: d, p_party: +g }); if (error) throw error; SLI[k] = {}; SL[k] = (data || []).map(x => { const t = tV(x.slot); SLI[k][t] = x.slot; return t; }); } catch (e) { SL[k] = []; SV.sb = 'klaida: ' + (e.message || e); } if (view == 'home' || view == 'map') prev(); else if (view == 'place') renderPlaceSlots(); }
function renderPlaceSlots() { const [pid] = pidOf(); const i = R.findIndex(x => x.id === pid || x.sid === pid); const el = document.querySelector('#bk .slots'); if (i < 0 || !el) return; el.innerHTML = slotsLoading(i) ? '<small>Ieškoma laisvų laikų…</small>' : near(slots(i, f.d, +f.g), f.t, 8).map(t => `<button onclick="book(${i},'${t}')">${t}</button>`).join('') || '<small>Šią dieną laisvų laikų nėra. Pasirinkite kitą datą.</small>'; }
const dropSlots = r => r && Object.keys(SL).forEach(k => { if (k.startsWith(r.sid + '|')) delete SL[k]; });
const C = ['Užkandžiai', 'Pagrindiniai', 'Desertai', 'Gėrimai'], OFF = { Užkandžiai: 10, Pagrindiniai: 30, Desertai: 75, Gėrimai: 0 }, CRS = { starter: 'Užkandžiai', main: 'Pagrindiniai', dessert: 'Desertai', drink: 'Gėrimai' };
const CERR = { slot_unavailable: 'Šis laikas ką tik buvo užimtas. Pasirinkite kitą.', hold_expired: '5 minutės baigėsi, todėl laikas atlaisvintas. Pradėkite iš naujo.', invalid_phone: 'Įrašykite mobilųjį numerį, pvz., +370 612 34567.', invalid_name: 'Įrašykite vardą.', item_unavailable: 'Vienas iš patiekalų nebepasiekiamas. Pašalinkite jį.', invalid_serve_time: 'Patiekimo laikas turi būti vizito metu.', preorder_deadline_passed: 'Išankstinio užsakymo terminas jau praėjo. Rezervuokite be maisto.', preorder_disabled: 'Šis restoranas išankstinių užsakymų nepriima.', reservations_disabled: 'Restoranas šiuo metu rezervacijų nepriima.', too_many_holds: 'Per daug nebaigtų rezervacijų. Palaukite 5 minutes.', too_late: 'Atšaukti internetu jau per vėlu. Susisiekite su restoranu.', not_cancellable: 'Šios rezervacijos atšaukti nebegalima.', already_confirmed: 'Ši rezervacija jau patvirtinta.', too_soon: 'Užklausą galima pateikti likus ne mažiau kaip 2 valandoms iki vizito. Jei skubate, skambinkite restoranui.', too_far: 'Užklausą galima pateikti ne daugiau kaip 60 dienų į priekį.', invalid_party: 'Svečių gali būti nuo 1 iki 20. Didesnei grupei skambinkite restoranui.', too_many_requests: 'Jau turite 3 neatsakytas užklausas. Palaukite atsakymo arba atšaukite kurią nors skiltyje „Mano vizitai“.', note_too_long: 'Pageidavimai per ilgi: ne daugiau kaip 500 simbolių.', invalid_place: 'Šiai vietai užklausos pateikti negalima.', no_contact: 'Šio restorano kontaktų neturime, todėl užklausos perduoti negalime.', 'public.request_booking': 'Užklausų siuntimas dar neįjungtas. Skambinkite restoranui tiesiogiai.' };
const lterr = e => { const m = (e && (e.message || e.msg)) || String(e); for (const k in CERR) if (m.includes(k)) return CERR[k]; if (/anonymous/i.test(m)) return 'Rezervacijos be registracijos dar neįjungtos (Supabase: Allow anonymous sign-ins).'; if (/fetch|network|load failed/i.test(m)) return 'Nepavyko susisiekti su serveriu. Patikrinkite interneto ryšį.'; return 'Klaida: ' + m; };
async function ensureAuth() { const { data: { session } } = await sb.auth.getSession(); if (session) return session; const { data, error } = await sb.auth.signInAnonymously(); if (error) throw error; return data.session; }
async function reserve(i) { const r = R[i], k = r.sid + '|' + f.d + '|' + f.g; if (!SL[k]) { SL[k] = null; await loadSlots(r, f.d, f.g, k); } const t = near(SL[k] || [], f.t, 1); t.length ? book(i, t[0]) : alert('Pasirinktą dieną laisvų staliukų nėra. Pasirinkite kitą datą ar svečių skaičių.'); }
async function book(i, t) {
  const r = R[i], k = r.sid + '|' + f.d + '|' + f.g, start = SLI[k] && SLI[k][t]; if (!start || !sb) return;
  B = { r: i, d: f.d, t, g: +f.g, start, q: {}, at: {}, name: '', tel: '', note: '', menu: [], hold: null, exp: 0, st: 'hold' }; C.forEach(c => B.at[c] = hm(mins(t) + OFF[c]));
  $('dlg').innerHTML = `<h2>${r.n}</h2><p>Užrezervuojamas laikas ${t}…</p>`; if (!$('dlg').open) $('dlg').showModal();
  try { await ensureAuth(); const { data, error } = await sb.rpc('hold_reservation', { p_r: r.sid, p_start: start, p_party: B.g }); if (error) throw error;
    B.hold = data[0].reservation_id; B.exp = new Date(data[0].expires_at).getTime();
    if (r.pre) { const { data: m } = await sb.from('menus').select(`menu_items(id,name,description,price_cents,course,allergens,available${IMGOK ? ',image_url' : ''})`).eq('restaurant_id', r.sid); B.menu = (m || []).flatMap(x => x.menu_items || []).filter(x => x.available); }
    form(); clearInterval(tk); tk = setInterval(tick, 1000); }
  catch (e) { B.st = 'x'; dropSlots(r); $('dlg').innerHTML = `<h2>${r.n}</h2><p class="err">${esc(lterr(e))}</p><p><button onclick="$('dlg').close()">Uždaryti</button></p>`; }
}
function tick() { if (!B || B.st != 'hold') { clearInterval(tk); return; } const s = Math.max(0, Math.round((B.exp - Date.now()) / 1000)), el = $('hold'); if (el) el.textContent = s ? `Laikas jums užrezervuotas dar ${s / 60 | 0}:${String(s % 60).padStart(2, '0')}.` : 'Laikas baigėsi ir atlaisvintas.'; if (!s) { B.st = 'x'; clearInterval(tk); const b = $('okb'); if (b) b.disabled = true; dropSlots(R[B.r]); } }
const total = () => B.menu.reduce((s, m) => s + m.price_cents * (B.q[m.id] || 0), 0);
function form() {
  const r = R[B.r], y = $('dlg').scrollTop, pre = r.pre && B.menu.length && new Date(B.start) - Date.now() > r.pdl * 6e4;
  const fld = (k, l, ty = 'text', ac = '') => `<label>${l}<input type="${ty}" value="${esc(B[k])}" ${ac ? `autocomplete="${ac}"` : ''} oninput="B.${k}=this.value"></label>`;
  $('dlg').innerHTML = `<h2>${r.n}</h2><p><b>${B.d}, ${B.t}</b>, svečių: ${B.g}<br><small id="hold"></small></p>
  <div class="row">${fld('name', 'Vardas', 'text', 'given-name')}${fld('tel', 'Mobilusis telefonas', 'tel', 'tel')}${fld('note', 'Alergijos, pageidavimai')}</div><p class="m"><small>Vardas, telefonas ir pastabos perduodami tik šiam restoranui rezervacijai įvykdyti. Nurodydami alergijas sutinkate, kad ši informacija būtų perduota restoranui. <a href="privatumas.html">Privatumo politika</a>, <a href="taisykles.html">taisyklės</a>.</small></p>
  <h3>Užsakyti maistą iš anksto (neprivaloma)</h3>${pre ? C.map(c => { const it = B.menu.filter(m => (CRS[m.course] || 'Pagrindiniai') == c); return it.length ? `<div class="tl"><label>${c}, patiekti<input type="time" value="${B.at[c]}" onchange="B.at['${c}']=this.value"></label>${it.map(m => `<div class="line"><span class="dish">${m.image_url ? `<img src="${esc(m.image_url)}" alt="" loading="lazy">` : ''}<span>${esc(m.name)}, ${eur(m.price_cents)}${m.description ? `<br><small>${esc(m.description)}</small>` : ''}${m.allergens && m.allergens.length ? `<br><small>Alergenai: ${esc(m.allergens.join(', '))}</small>` : ''}</span></span><span class="qty"><button aria-label="Mažiau" onclick="qty('${m.id}',-1)">−</button>${B.q[m.id] || 0}<button aria-label="Daugiau" onclick="qty('${m.id}',1)">+</button></span></div>`).join('')}</div>` : ''; }).join('') : `<p class="m">${r.pre ? `Išankstinis užsakymas galimas likus ne mažiau kaip ${Math.round(r.pdl / 6) / 10} val. iki vizito.` : 'Šis restoranas išankstinių užsakymų nepriima.'}</p>`}
  <p><b>${total() ? 'Maistas: ' + eur(total()) : 'Staliuko rezervacija nemokama.'}</b>${total() ? '<br><small>Mokėjimas internetu dar neprijungtas: už maistą mokėsite restorane.</small>' : ''}${r.pol ? `<br><small>${r.pol}</small>` : ''}</p><p class="err" id="err" role="alert"></p>
  <div class="row"><button class="p" id="okb" onclick="ok()">${total() ? 'Rezervuoti ir užsakyti' : 'Rezervuoti staliuką'}</button><button onclick="$('dlg').close()">Atšaukti</button></div>`; $('dlg').scrollTop = y; tick();
}
function qty(id, n) { B.q[id] = Math.max(0, (B.q[id] || 0) + n); form(); }
const CALS = {};
async function ok() {
  const err = m => $('err').textContent = m, r = R[B.r]; if (B.st != 'hold') return;
  if (B.name.trim().length < 2) return err('Įrašykite vardą.');
  if (!/^(\+370|0|8)6\d{7}$/.test(B.tel.replace(/\s/g, ''))) return err('Įrašykite mobilųjį numerį, pvz., +370 612 34567.');
  const items = B.menu.filter(m => B.q[m.id] > 0).map(m => { const c = CRS[m.course] || 'Pagrindiniai', off = mins(B.at[c]) - mins(B.t); return { item_id: m.id, qty: B.q[m.id], serve_at: new Date(new Date(B.start).getTime() + off * 6e4).toISOString(), off }; });
  if (items.some(x => x.off < 0 || x.off >= r.dur)) return err(`Patiekimo laikas turi būti tarp ${B.t} ir vizito pabaigos.`);
  $('okb').disabled = true; err('');
  try { const { data, error } = await sb.rpc('confirm_reservation', { p_id: B.hold, p_name: B.name.trim(), p_phone: B.tel, p_note: B.note.trim() || null, p_items: items.map(({ off, ...x }) => x) }); if (error) throw error;
    B.st = 'done'; clearInterval(tk); dropSlots(r); const sum = total(); CALS.last = { t: 'Staliukas: ' + unescH(r.n), s: B.start, e: new Date(new Date(B.start).getTime() + r.dur * 6e4), l: [unescH(r.a), r.city || 'Vilnius'].filter(Boolean).join(', '), d: `Svečių: ${B.g}. Rezervacijos nr. ${B.hold.slice(0, 8).toUpperCase()}. Stalas` };
    $('dlg').innerHTML = `<h2>${data == 'confirmed' ? 'Rezervacija patvirtinta' : 'Rezervacija gauta'}</h2><p><b>${r.n}</b><br>${B.d}, ${B.t}, svečių: ${B.g}</p>${data == 'confirmed' ? '' : '<p>Restoranas rezervacijas tvirtina rankiniu būdu. Būseną matysite skiltyje „Mano vizitai“.</p>'}${sum ? `<p>Iš anksto užsakyta už ${eur(sum)}. Mokėsite restorane.</p>` : ''}<p class="m">Rezervacijos nr. ${B.hold.slice(0, 8).toUpperCase()}</p><div class="row"><button onclick="toCal(CALS.last.t,CALS.last.s,CALS.last.e,CALS.last.l,CALS.last.d)">Į kalendorių</button><button class="p" onclick="$('dlg').close();go('my')">Mano vizitai</button><button onclick="$('dlg').close()">Uždaryti</button></div>`;
    if (view == 'home' || view == 'map') prev(); else if (view == 'place') renderPlaceSlots(); }
  catch (e) { err(lterr(e)); if (/hold_expired|slot_unavailable/.test(e.message || '')) { B.st = 'x'; dropSlots(r); } else $('okb').disabled = false; }
}
/* ---------- rezervacijos užklausa vietoms, kurios dar nėra STALAS partnerės ----------
   Laisvų laikų neišgalvojame: užklausa pateko pas administratorių, jis susisiekia su restoranu ir pažymi atsakymą. */
const REQAM = new Set(['restaurant', 'cafe', 'pub', 'biergarten']), LEAD = 120, DAYS = 60;
const canReq = r => !!r && !!r.ext && !r.demo && REQAM.has(r.am) && r.resv !== 'no';
const BOOKSYS = /(^|\.)(tablein|resos|opentable|thefork|anolla|quandoo)\./i;
let REQOK = true, GOBK = false;
const Q = { name: '', tel: '', note: '', sent: {} };
const fVP = new Intl.DateTimeFormat('en-GB', { timeZone: VZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const fVD = new Intl.DateTimeFormat('en-CA', { timeZone: VZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fDL = new Intl.DateTimeFormat('lt-LT', { timeZone: VZ, weekday: 'long', month: 'long', day: 'numeric' });
const vDay = (ms = Date.now()) => fVD.format(new Date(ms)), dL = iso => fDL.format(new Date(iso));
function vlnISO(d, t) { // data ir laikas Vilniaus laiku → ISO laikas (UTC)
  const g = Date.parse(d + 'T' + t + ':00Z'), off = x => { const p = Object.fromEntries(fVP.formatToParts(new Date(x)).map(y => [y.type, y.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - x; };
  let u = g - off(g); u = g - off(u); return new Date(u).toISOString();
}
const wdOf = d => new Date(d + 'T12:00:00Z').getUTCDay();
function reqTimes(r, d) { // laikai kas 15 min. pagal darbo laiką, paskutinis likus valandai iki uždarymo; ne anksčiau nei po 2 val.
  if (!d || d < vDay() || d > vDay(Date.now() + DAYS * 864e5)) return [];
  const dd = ohParse(r.oh), rg = dd ? dd[wdOf(d)] : [[600, 1380]], lim = Date.now() + LEAD * 6e4, out = [];
  rg.forEach(([a, b]) => { if (b <= a) b += 1440; let last = b - 60; if (last < a) last = b - 15; last = Math.min(last, 1425); // dirba per vidurnaktį
    for (let m = Math.max(Math.ceil(a / 15) * 15, 420); m <= last; m += 15) { const t = hm(m); if (!out.includes(t) && Date.parse(vlnISO(d, t)) >= lim) out.push(t); } });
  return out.sort();
}
function reqHint(r, d, ts) {
  const dd = ohParse(r.oh);
  if (!d || d < vDay()) return 'Pasirinkite šiandienos arba vėlesnę datą.';
  if (d > vDay(Date.now() + DAYS * 864e5)) return CERR.too_far;
  if (dd && !dd[wdOf(d)].length) return 'Pagal darbo laiką šią dieną restoranas nedirba. Pasirinkite kitą dieną.';
  if (!ts.length) return d === vDay() ? 'Šiandien užklausų nebepriimame: iki vizito turi likti bent 2 valandos. Pasirinkite kitą dieną arba skambinkite restoranui.' : 'Šią dieną pagal darbo laiką laikų nebeliko. Pasirinkite kitą dieną.';
  return dd ? 'Laikai pagal restorano darbo laiką.' : 'Darbo laiko nežinome, todėl laiką patvirtins restoranas.';
}
const pickT = ts => ts.includes(f.t) ? f.t : (ts.find(x => x >= '19:00') || ts[ts.length - 1] || '');
function directWays(r, i) {
  const ph = r.ph ? unescH(r.ph).split(/[;,]/)[0].trim() : '', tel = ph.replace(/[^\d+]/g, '');
  return [tel ? `<a class="btn" href="tel:${esc(tel)}">${I.phone}Skambinti ${esc(ph)}</a>` : '',
    r.em ? `<button type="button" onclick="reqMail(${i})">${I.mail}Rašyti el. laišką</button>` : '',
    r.web ? `<a class="btn" href="${esc(r.web)}" target="_blank" rel="noopener">${I.web}${BOOKSYS.test(host(r.web)) ? 'Rezervuoti restorano sistemoje' : 'Restorano svetainė'}</a>` : '',
    !r.web && r.fb ? `<a class="btn" href="${esc(r.fb)}" target="_blank" rel="noopener">Facebook</a>` : ''].filter(Boolean).join('');
}
function reqBox(r, i) {
  const direct = directWays(r, i), dir = direct ? `<div class="direct"><p>Norite atsakymo iškart? Rezervuokite tiesiogiai:</p><div class="row">${direct}</div></div>` : '';
  if (r.resv === 'no') return `<section class="book" id="bk"><h2>Rezervacija</h2><p>Pagal OpenStreetMap duomenis ši vieta staliukų nerezervuoja.</p>${direct ? `<div class="row">${direct}</div>` : ''}</section>`;
  const sent = Q.sent[r.id];
  if (sent) return `<section class="book" id="bk" aria-live="polite"><h2>Užklausa išsiųsta</h2><p><b>${esc(dL(sent.at))}, ${tV(sent.at)}</b>, svečių: ${sent.g}</p><p>Susisieksime su restoranu ir pranešime, ar jis jus priims. Kol negavote patvirtinimo, tai dar nėra rezervacija. Atsakymą matysite skiltyje „Mano vizitai“.</p><div class="row"><button class="p" onclick="go('my')">Mano vizitai</button><button onclick="Q.sent['${esc(r.id)}']=null;renderPlace()">Kita užklausa</button></div>${dir}</section>`;
  if (!REQOK || !sb) return `<section class="book" id="bk"><h2>Rezervuoti staliuką</h2><p>Užklausų per STALAS šiuo metu nepriimame.</p>${direct ? `<p class="m">Rezervuokite tiesiogiai:</p><div class="row">${direct}</div>` : '<p class="m">Šios vietos kontaktų neturime.</p>'}</section>`;
  const min = vDay(), max = vDay(Date.now() + DAYS * 864e5); if (!f.d || f.d < min || f.d > max) f.d = min;
  const ts = reqTimes(r, f.d), t = pickT(ts), g = Math.min(Math.max(+f.g || 2, 1), 20);
  const pre = r.resv === 'required' ? 'Restoranas prašo rezervuoti iš anksto. ' : r.resv === 'recommended' ? 'Restoranas rekomenduoja rezervuoti iš anksto. ' : '';
  const fld = (k, l, ty, ac, ex = '') => `<label>${l}<input type="${ty}" value="${esc(Q[k])}" autocomplete="${ac}" ${ex} oninput="Q.${k}=this.value"></label>`;
  return `<section class="book" id="bk"><h2>Rezervuoti staliuką</h2>
    <p class="lead2">${pre}Šis restoranas dar nėra STALAS partneris, todėl laisvų laikų nematome. Užklausą perduosime restoranui ir pranešime, ar jis ją patvirtino. Iki tol tai nėra patvirtinta rezervacija.</p>
    <div class="row fl"><label>Data<input type="date" id="rqd" value="${esc(f.d)}" min="${min}" max="${max}" onchange="if(this.value){f.d=this.value;reqUI(${i})}"></label>
    <label>Laikas<select id="rqt" onchange="f.t=this.value" ${ts.length ? '' : 'disabled'}>${ts.map(x => `<option ${x === t ? 'selected' : ''}>${x}</option>`).join('') || '<option>–</option>'}</select></label>
    <label>Svečiai<select id="rqg" onchange="f.g=this.value">${Array.from({ length: 20 }, (_, k) => k + 1).map(k => `<option ${g === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
    <p class="m" id="rqh"><small>${esc(reqHint(r, f.d, ts))}</small></p>
    <div class="row fl">${fld('name', 'Vardas', 'text', 'given-name')}${fld('tel', 'Mobilusis telefonas', 'tel', 'tel', 'inputmode="tel" placeholder="+370 6…"')}</div>
    <label class="wide">Pageidavimai (neprivaloma)<input type="text" id="rqn" value="${esc(Q.note)}" maxlength="500" placeholder="Pvz., staliukas prie lango, vaikiška kėdutė" oninput="Q.note=this.value"></label>
    <p class="m"><small>Vardą, telefoną ir pageidavimus naudosime tik šiai užklausai: perduosime šiam restoranui ir susisieksime su jumis dėl atsakymo. Nurodydami alergijas sutinkate, kad ši informacija būtų perduota restoranui. <a href="privatumas.html">Privatumo politika</a>, <a href="taisykles.html">taisyklės</a>.</small></p>
    <p class="err" id="rqerr" role="alert"></p>
    <div class="row"><button class="p" id="rqb" onclick="sendReq(${i})" ${ts.length ? '' : 'disabled'}>Siųsti užklausą</button></div>
    ${dir}</section>`;
}
function reqUI(i) {
  const r = R[i], el = $('rqt'); if (!r || !el) return;
  const ts = reqTimes(r, f.d), t = pickT(ts);
  el.innerHTML = ts.map(x => `<option ${x === t ? 'selected' : ''}>${x}</option>`).join('') || '<option>–</option>';
  el.disabled = !ts.length; $('rqb').disabled = !ts.length; $('rqh').innerHTML = `<small>${esc(reqHint(r, f.d, ts))}</small>`; $('rqerr').textContent = '';
}
function reqGo(i) { GOBK = true; profile(i); }
function toBk() { const b = $('bk'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
async function sendReq(i) {
  const r = R[i], b = $('rqb'), t = ($('rqt') || {}).value || '', err = m => { $('rqerr').textContent = m; };
  if (!r || !b || b.disabled) return;
  f.g = +($('rqg') || {}).value || f.g;
  if (!/^\d\d:\d\d$/.test(t)) return err('Pasirinkite laiką.');
  if (Q.name.trim().length < 2) return err('Įrašykite vardą.');
  if (!/^(\+370|0|8)6\d{7}$/.test(Q.tel.replace(/\s/g, ''))) return err('Įrašykite mobilųjį numerį, pvz., +370 612 34567.');
  const at = vlnISO(f.d, t); if (Date.parse(at) - Date.now() < LEAD * 6e4) return err(CERR.too_soon);
  b.disabled = true; err('');
  try {
    await ensureAuth();
    const { data, error } = await sb.rpc('request_booking', { p_place: r.id, p_name: unescH(r.n), p_address: unescH(r.a) || null, p_city: unescH(r.city) || null, p_place_phone: unescH(r.ph) || null, p_place_email: unescH(r.em) || null, p_place_web: r.web || r.fb || null, p_at: at, p_party: +f.g, p_contact_name: Q.name.trim(), p_contact_phone: Q.tel, p_note: Q.note.trim() || null });
    if (error) throw error;
    Q.sent[r.id] = { id: data, at, g: +f.g }; f.t = t; GOBK = true; renderPlace();
  } catch (e) { err(lterr(e)); b.disabled = false; }
}
function reqMail(i) {
  const r = R[i]; if (!r || !r.em) return;
  const t = ($('rqt') || {}).value || '', at = /^\d\d:\d\d$/.test(t) ? vlnISO(f.d, t) : null, g = ($('rqg') || {}).value || f.g;
  const L2 = ['Sveiki,', '', `norėčiau rezervuoti staliuką ${at ? dL(at) + ', ' + t : f.d}, svečių: ${g}.`];
  if (Q.name.trim()) L2.push('Vardas: ' + Q.name.trim()); if (Q.tel.trim()) L2.push('Telefonas: ' + Q.tel.trim()); if (Q.note.trim()) L2.push('Pageidavimai: ' + Q.note.trim());
  L2.push('', 'Ačiū!');
  location.href = 'mailto:' + unescH(r.em) + '?subject=' + encodeURIComponent('Staliuko rezervacija ' + f.d + (at ? ' ' + t : '')) + '&body=' + encodeURIComponent(L2.join('\n'));
}
const RST = { pending: 'Laukia restorano patvirtinimo', confirmed: 'Patvirtinta', declined: 'Restoranas atmetė', cancelled: 'Atšaukta', completed: 'Įvyko', no_show: 'Neatvyko' };
const upperTs = v => { const m = String(v).match(/,"?([^",\])]+)"?[\])]$/); let t = m ? m[1].trim() : ''; t = t.replace(' ', 'T'); if (/[+-]\d\d$/.test(t)) t += ':00'; return t; };
const lowerTs = v => { const m = String(v).match(/^[\[(]"?([^",]+)"?,/); let t = m ? m[1].trim() : ''; t = t.replace(' ', 'T'); if (/[+-]\d\d$/.test(t)) t += ':00'; return t; };
const QST = { requested: 'Laukiame restorano atsakymo', confirmed: 'Restoranas patvirtino', declined: 'Restoranas negali priimti', cancelled: 'Atšaukta' };
async function myVisits() {
  const h = '<h2>Mano vizitai</h2>'; $('app').innerHTML = h + '<p class="m">Kraunama…</p>';
  if (!sb) return $('app').innerHTML = h + '<p class="err">Nepavyko prisijungti prie rezervacijų sistemos.</p>';
  try { const { data: { session } } = await sb.auth.getSession(); if (!session) return $('app').innerHTML = h + '<p>Šiame įrenginyje rezervacijų dar nėra.</p><p><button class="p" onclick="go(\'home\')">Rasti restoraną</button></p>';
    const [rs, rq] = await Promise.all([
      sb.from('reservations').select('id,status,party_size,during,note,restaurant_id,restaurants(name,address),food_orders(total_cents,status)').is('hold_expires_at', null).order('during', { ascending: false }),
      REQOK ? sb.from('booking_requests').select('id,place_id,place_name,place_address,place_city,place_phone,want_at,party,note,status,admin_note').order('want_at', { ascending: false }) : Promise.resolve({ data: [] })]);
    if (rs.error) throw rs.error;
    if (view != 'my') return;
    const now = Date.now(), items = rs.data.map(x => ({ k: 'r', at: lowerTs(x.during), x })).concat((rq.error ? [] : rq.data || []).map(x => ({ k: 'q', at: x.want_at, x })));
    const up = items.filter(o => Date.parse(o.at) > now).sort((p, q) => Date.parse(p.at) - Date.parse(q.at)), past = items.filter(o => Date.parse(o.at) <= now).sort((p, q) => Date.parse(q.at) - Date.parse(p.at));
    const res = x => { const st = lowerTs(x.during), fut = new Date(st) > new Date(), fo = (x.food_orders || []).find(o => o.status != 'cancelled');
      return `<div class="line"><div><b>${esc(x.restaurants ? x.restaurants.name : 'Restoranas')}</b><br>${esc(dL(st))}, ${tV(st)}, svečių: ${x.party_size}<br><small>${RST[x.status] || x.status}${fo ? `. Iš anksto užsakyta už ${eur(fo.total_cents)}` : ''}${x.note ? '. ' + esc(x.note) : ''}</small></div>${fut && ['pending', 'confirmed'].includes(x.status) ? `<span class="row">${(CALS[x.id] = { t: 'Staliukas: ' + (x.restaurants ? x.restaurants.name : ''), s: st, e: upperTs(x.during), l: addrWithCity(x.restaurant_id, x.restaurants && x.restaurants.address), d: 'Svečių: ' + x.party_size + '. Stalas' }) && ''}<button onclick="const c=CALS['${x.id}'];toCal(c.t,c.s,c.e,c.l,c.d)">Į kalendorių</button><button onclick="cancelRes('${x.id}')">Atšaukti</button></span>` : ''}</div>`; };
    const req = x => { const fut = Date.parse(x.want_at) > now, st = x.status === 'requested' && !fut ? 'Nebegalioja: restorano atsakymo negavome laiku' : (QST[x.status] || x.status), ok = x.status === 'confirmed';
      const ph = x.place_phone ? x.place_phone.split(/[;,]/)[0].trim() : '', loc = [x.place_address, x.place_city && !(x.place_address || '').includes(x.place_city) ? x.place_city : ''].filter(Boolean).join(', ');
      if (ok && fut) CALS[x.id] = { t: 'Staliukas: ' + x.place_name, s: x.want_at, e: new Date(Date.parse(x.want_at) + 2 * 36e5).toISOString(), l: loc, d: 'Svečių: ' + x.party + '. Rezervacija per STALAS' + (ph ? '. Restorano tel. ' + ph : '') };
      return `<div class="line req ${esc(x.status)}"><div><b><a href="#/vieta/${encodeURIComponent(x.place_id)}">${esc(x.place_name)}</a></b><br>${esc(dL(x.want_at))}, ${tV(x.want_at)}, svečių: ${x.party}<br><small><span class="qs">${esc(st)}</span>${x.admin_note ? '. ' + esc(x.admin_note) : ''}${x.note ? '<br>Jūsų pageidavimai: ' + esc(x.note) : ''}</small><br><small class="m">Užklausa per STALAS</small></div>${fut && ['requested', 'confirmed'].includes(x.status) ? `<span class="row">${ok ? `<button onclick="const c=CALS['${x.id}'];toCal(c.t,c.s,c.e,c.l,c.d)">Į kalendorių</button>` : ''}${ph ? `<a class="btn" href="tel:${esc(ph.replace(/[^\d+]/g, ''))}">Skambinti</a>` : ''}<button onclick="cancelReq('${x.id}')">Atšaukti</button></span>` : ''}</div>`; };
    const card = o => o.k === 'r' ? res(o.x) : req(o.x);
    $('app').innerHTML = h + ((up.length ? '<h3>Artimiausi</h3>' + up.map(card).join('') : '') + (past.length ? '<h3>Ankstesni</h3>' + past.map(card).join('') : '') || '<p>Rezervacijų dar nėra.</p>')
      + '<p class="m"><small>Rezervacijos ir užklausos susietos su šiuo įrenginiu ir naršykle.</small></p><p><button onclick="forgetMe()">Ištrinti mano duomenis</button></p><p class="m"><small>Bus atšauktos būsimos rezervacijos ir užklausos, o jūsų vardas, telefonas ir pastabos pašalinti visur. <a href="privatumas.html">Privatumo politika</a></small></p>'; }
  catch (e) { $('app').innerHTML = h + `<p class="err">${esc(lterr(e))}</p>`; }
}
async function cancelReq(id) { if (!confirm('Atšaukti šią užklausą?')) return; const { error } = await sb.rpc('cancel_booking_request', { p_id: id }); if (error) alert(lterr(error)); myVisits(); }
function addrWithCity(rid, addr) { // adresas su miestu kalendoriui
  let c = ''; const r = R.find(o => o.sid === rid); if (r && r.city) c = unescH(r.city);
  if (!c && PART) { const x = [...PART.pub, ...PART.tst].find(o => o.id === rid); if (x && CITIES.length) { let bd = 1e9; CITIES.filter(k => k.s !== 'kitos').forEach(k => { const d = Math.hypot((k.c[0] - x.lat) * 111, (k.c[1] - x.lon) * 64); if (d < bd) { bd = d; c = bd < 25 ? k.n : ''; } }); } }
  return [addr, c && !(addr || '').includes(c) ? c : ''].filter(Boolean).join(', ');
}
function toCal(title, start, end, loc, desc) {
  const fm = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), e = t => String(t || '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
  const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STALAS//LT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + fm(start) + '-' + Math.random().toString(36).slice(2) + '@stalas', 'DTSTAMP:' + fm(Date.now()), 'DTSTART:' + fm(start), 'DTEND:' + fm(end), 'SUMMARY:' + e(title), 'LOCATION:' + e(loc), 'DESCRIPTION:' + e(desc), 'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  if (isIOS) { location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(txt); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' })); a.download = 'stalas-rezervacija.ics'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function forgetMe() { if (!confirm('Ištrinti visus savo duomenis? Būsimos rezervacijos ir užklausos bus atšauktos. To atšaukti negalima.')) return; const { error } = await sb.rpc('forget_me'); if (error) return alert(lterr(error)); Object.assign(Q, { name: '', tel: '', note: '', sent: {} }); try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {} Object.keys(SL).forEach(k => delete SL[k]); $('app').innerHTML = '<h2>Mano vizitai</h2><p>Jūsų duomenys ištrinti.</p>'; }
async function cancelRes(id) { if (!confirm('Atšaukti šią rezervaciją?')) return; const { error } = await sb.rpc('cancel_reservation', { p_id: id }); if (error) alert(lterr(error)); Object.keys(SL).forEach(k => delete SL[k]); myVisits(); }
function claim(i) { if (typeof VALD !== 'undefined') return VALD.claim(i); alert('Valdymo modulis neįkeltas. Atnaujinkite puslapį.'); }

/* ---------- administratorius ---------- */
function adm() {
  db = load(); const X = R.filter(r => r.ext), by = {}, ct = {}, row2 = (a, b) => `<div class="line"><span>${a}</span><span>${b}</span></div>`, no = k => X.filter(r => !r[k]).length, t = IMP;
  X.forEach(r => { if (r.dist) by[r.dist] = (by[r.dist] || 0) + 1; ct[r.cat] = (ct[r.cat] || 0) + 1; });
  const L2 = X.filter(r => norm(r.n + ' ' + r.a + ' ' + r.dist).includes(norm(F.aq || ''))).slice(0, 100);
  const nm = Object.keys(MI).length, nd = DISH.length, np = Object.keys(MIP).length;
  $('app').innerHTML = `<h2>Administratorius</h2><div id="admx"><p class="m">Kraunama…</p></div>
  <h3>Paslaugos</h3>${row2('Žemėlapio plytelės', esc(SV.map))}${row2('Vietų duomenys', esc(SV.data))}${row2('Rezervacijų duomenų bazė (Supabase)', esc(SV.sb || 'tikrinama'))}${row2('Duomenų failas sukurtas', at ? new Date(at).toLocaleString('lt-LT') : 'dar nebuvo')}${ERR.length ? row2('Klaidos', esc(ERR.join('; '))) : ''}<p><button onclick="retry()">Įkelti duomenis iš naujo</button></p>
  <h3>Visa Lietuva</h3>${row2('Vietų iš viso', num(CITIES.reduce((s, c) => s + c.k, 0)))}${row2('Miestų sąraše', CITIES.length - 1)}${row2('Surinkti meniu', num(nm))}${row2('Vietų su meniu', num(np))}${row2('Patiekalų su šaltiniu', num(nd))}${row2('Patiekalų su patvirtinta kaina', num(DISH.filter(d => d[2] != null).length))}
  <h3>${esc(CITY ? CITY.n : '')}: OpenStreetMap duomenys</h3>${t ? row2('Įrašų faile', t.raw) + row2('Pašalinta dublikatų', t.dup) + row2('Rodoma vietų', t.ok) + row2('OpenStreetMap duomenų data', esc((t.base || '').slice(0, 10))) + row2('Šaltinis', 'OpenStreetMap contributors, ODbL') + row2('Serveris', esc(t.ep)) : '<p class="m">Duomenų dar nėra.</p>'}
  <h3>Trūkstama informacija (iš ${X.length})</h3>${row2('Su gatve ir namo numeriu', X.length - no('a'))}${row2('Be adreso', no('a'))}${row2('Be darbo laiko', no('oh'))}${row2('Be svetainės', no('web'))}${row2('Be telefono', no('ph'))}${row2('Be virtuvės tipo', no('cu'))}${row2('Be meniu', X.filter(r => !r.mi).length)}
  <h3>Pagal kategoriją</h3>${Object.entries(ct).sort((a, b) => b[1] - a[1]).map(([k, v]) => row2(k, v)).join('')}
  ${Object.keys(by).length ? `<h3>Pagal rajoną (apytiksliai)</h3>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => row2(esc(k), v)).join('')}` : ''}
  <h3>Įrašai (pirmi 100)</h3><div class="row"><input value="${esc(F.aq || '')}" placeholder="Paieška" aria-label="Paieška įrašuose" onchange="F.aq=this.value;adm()"></div>
  ${L2.map(r => `<div class="line"><span><a href="#/vieta/${encodeURIComponent(r.id)}">${r.n}</a><br><small>${esc([r.dist, r.a || 'adresas nepateiktas'].filter(Boolean).join(', '))}${r.mi ? ', meniu: ' + r.mi.n + ' patiekalų' : ''}</small></span></div>`).join('')}`;
  if (typeof VALD !== 'undefined') VALD.admin($('admx'));
}

/* ---------- paleidimas ---------- */
let qt = 0;
async function start() {
  $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { F.q = e.target.value; area = null; LIM = 40; if (view !== 'home' && view !== 'map') go('home'); else renderHome(); }, 120); });
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('q').blur(); const a = $('all'); if (a && innerWidth < 960) a.scrollIntoView({ behavior: 'smooth' }); } });
  $('fbtn').onclick = fsheet; $('citybtn').onclick = cityPick;
  $('maptoggle').onclick = () => go(view === 'map' ? 'home' : 'map');
  $('area').onclick = () => { area = map.getBounds(); $('area').hidden = true; renderHome(); };
  $('loc').onclick = () => locate(1);
  $('dlg').addEventListener('close', () => { if (B && B.hold && B.st == 'hold') { B.st = 'x'; clearInterval(tk); const r = R[B.r]; sb.rpc('cancel_reservation', { p_id: B.hold }).then(() => { dropSlots(r); if (view == 'home' || view == 'map') prev(); else if (view == 'place') renderPlaceSlots(); }); } });
  route();
  try { const j = await getJSON('data/cities.json'); CITIES = j.cities; } catch (e) { ERR.push('cities: ' + (e.message || e)); $('results').innerHTML = `<div class="empty"><h3>Duomenų įkelti nepavyko</h3><p>Patikrinkite interneto ryšį.</p><button class="p" onclick="location.reload()">Bandyti dar kartą</button></div>`; return; }
  let s = 'vilnius'; try { s = localStorage.stalasCity || 'vilnius'; } catch (e) {}
  await Promise.all([loadMenus(), loadCity(s, true)]);
  R.forEach(r => { attachMenu(r); mkH(r); });
  loadPartners();
  try { if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') locate(0); }).catch(() => {}); } catch (e) {}
}
addEventListener('storage', () => { db = load(); });
start();
