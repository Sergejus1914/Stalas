/* STALAS: restorano valdymas (darbuotojams) ir administratoriaus įrankiai.
   Darbuotojo prisijungimas saugomas atskirai nuo kliento (raktas 'stalas-staff'),
   todėl tame pačiame įrenginyje galima būti ir klientu, ir restorano darbuotoju. */
const VALD = (() => {
  const SB = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, storageKey: 'stalas-staff' } })
    : null;
  const V = { tab: 'over', rid: null, role: null, mem: null, admin: false, user: null, day: null, week: false, seen: null, poll: null, ch: null, claim: null };
  const TABS = [['over', 'Apžvalga'], ['res', 'Rezervacijos'], ['kit', 'Virtuvė'], ['tbl', 'Staliukai'], ['hrs', 'Darbo laikas'], ['menu', 'Meniu'], ['set', 'Nustatymai']];
  const WD = [[1, 'Pirmadienis'], [2, 'Antradienis'], [3, 'Trečiadienis'], [4, 'Ketvirtadienis'], [5, 'Penktadienis'], [6, 'Šeštadienis'], [0, 'Sekmadienis']];
  const OST = { received: 'Gauta', preparing: 'Gaminama', ready: 'Paruošta', served: 'Patiekta', cancelled: 'Atšaukta' };
  const NEXT = { received: 'preparing', preparing: 'ready', ready: 'served' };
  const COURSES = [['starter', 'Užkandžiai'], ['main', 'Pagrindiniai'], ['dessert', 'Desertai'], ['drink', 'Gėrimai']];
  const PST = { pending: 'Laukia administratoriaus patvirtinimo', approved: 'Patvirtintas', rejected: 'Atmestas', suspended: 'Sustabdytas' };

  Object.assign(CERR, {
    forbidden: 'Neturite teisės atlikti šio veiksmo.',
    not_approved: 'Rezervacijas įjungti galėsite, kai administratorius patvirtins restoraną.',
    not_pending: 'Ši rezervacija jau nebelaukia patvirtinimo.',
    login_required: 'Prisijunkite kaip restorano darbuotojas.',
    already_claimed: 'Šis restoranas jau užregistruotas.',
    invalid_osm_id: 'Šio restorano užregistruoti negalima.',
    outside_vilnius: 'Restoranas turi būti Vilniuje.',
    outside_lithuania: 'Restoranas turi būti Lietuvoje.',
    'booking_requests': 'Rezervacijų užklausos dar neįjungtos. Supabase SQL Editor paleiskite failą supabase/migrations/0007_booking_requests.sql.',
    'public.admin_set_booking_request': 'Rezervacijų užklausos dar neįjungtos. Supabase SQL Editor paleiskite failą supabase/migrations/0007_booking_requests.sql.',
    invalid_status: 'Netinkama būsena.',
    invalid_hours: 'Uždarymo laikas turi būti vėlesnis už atidarymo.',
    'violates foreign key': 'Šis staliukas turi rezervacijų, todėl jo ištrinti negalima.',
    'Invalid login credentials': 'Neteisingas el. paštas arba slaptažodis.',
    'Email not confirmed': 'El. paštas dar nepatvirtintas. Paspauskite nuorodą laiške.',
    'Email address not authorized': 'Supabase be el. pašto tiekėjo siunčia laiškus tik projekto komandos adresais. Naudokite tą patį el. paštą, kaip Supabase paskyroje.',
    'User already registered': 'Tokia paskyra jau yra. Prisijunkite.',
    'Password should be at least': 'Slaptažodis turi būti bent 6 simbolių.',
    'rate limit': 'Per daug bandymų. Palaukite kelias minutes.',
    invalid_import: 'Kai kurios eilutės netinkamos. Patikrinkite pavadinimus (bent 2 raidės) ir kainas.',
    empty_import: 'Nėra ką importuoti.',
    import_too_large: 'Vienu kartu galima importuoti iki 500 patiekalų.',
    'Could not find the function': 'Ši funkcija dar neįjungta. Supabase SQL Editor paleiskite failą supabase/migrations/0005_menu_and_privacy.sql.',
    'image_url': 'Nuotraukos dar neįjungtos. Supabase SQL Editor paleiskite failą supabase/migrations/0005_menu_and_privacy.sql.',
    'Bucket not found': 'Nuotraukų saugykla dar nesukurta. Supabase SQL Editor paleiskite failą supabase/migrations/0005_menu_and_privacy.sql.',
    'exceeded the maximum allowed size': 'Nuotrauka per didelė.',
  });
  const GROUPS = [[/užkand|sriub|salot|starter|snack|appet|šalti/i, 'starter'], [/desert|saldum|dessert|ledai/i, 'dessert'], [/gėrim|drink|kava|kavos|arbat|vyn|alus|alaus|kokteil|sult|limonad/i, 'drink'], [/pagrind|karšt|main|kepsn|pic|burger|makaron|pasta|patiekal/i, 'main']];
  const PRICE = /^(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|eur|eurai)?$/i;
  // Meniu tekstas -> patiekalai. Palaiko: „Pavadinimas; Kaina; Grupė; Aprašymas; Alergenai“ (Excel CSV, ; arba tabuliacija)
  // ir laisvą tekstą: grupių antraštės, „Pavadinimas ..... 12,50 €“, aprašymas kitoje eilutėje.
  function parseMenu(txt) {
    let course = 'main', last = null; const ok = [], bad = [];
    const cents = v => Math.round(parseFloat(String(v).replace(/\s*(€|eur|eurai)\s*$/i, '').replace(',', '.')) * 100);
    txt.split(/\r?\n/).forEach((raw, n) => {
      const line = raw.trim(); if (!line) return;
      const cells = line.split(/\t|;|\|/).map(x => x.trim()).filter(Boolean);
      if (cells.length >= 2) {
        const p = cells.findIndex(c => PRICE.test(c));
        if (p < 1) { if (/kain|price|pavadinim/i.test(line)) return; bad.push({ n: n + 1, line, why: 'Nerasta kaina' }); return; }
        let rest = cells.slice(p + 1), c = course, first = 0;
        if (p >= 2 && cells[0].length <= 25) { const g0 = GROUPS.find(([re]) => re.test(cells[0])); if (g0) { c = g0[1]; first = 1; } }
        if (rest[0] && rest[0].length <= 25) { const g = GROUPS.find(([re]) => re.test(rest[0])); if (g) { c = g[1]; rest = rest.slice(1); } }
        last = { name: cells.slice(first, p).join(' '), price_cents: cents(cells[p]), course: c, description: rest[0] || '', allergens: rest[1] ? rest[1].split(',').map(x => x.trim()).filter(Boolean) : [] };
        ok.push(last); return;
      }
      const m = line.match(/^(.*?)[\s.…·_–—-]*(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|eur|eurai)?$/i);
      if (m && m[1].trim().length >= 2) { last = { name: m[1].trim().replace(/[\s.…·_–—-]+$/, ''), price_cents: cents(m[2]), course, description: '', allergens: [] }; ok.push(last); return; }
      const g = GROUPS.find(([re]) => re.test(line));
      if (/:$/.test(line) || (line.length <= 40 && (g || line === line.toUpperCase()))) { if (g) course = g[1]; last = null; return; }
      if (last && !last.description) { last.description = line.slice(0, 500); return; }
      bad.push({ n: n + 1, line, why: 'Nerasta kaina' });
    });
    ok.forEach(i => { if (i.name.length < 2 || i.name.length > 200 || !(i.price_cents >= 0 && i.price_cents <= 100000)) i.err = 'Patikrinkite pavadinimą ir kainą'; });
    return { ok: ok.filter(i => !i.err), bad: bad.concat(ok.filter(i => i.err).map(i => ({ line: i.name + ' ' + i.price_cents / 100, why: i.err }))) };
  }
  async function imgCap() { if (V.img === undefined) { const r = await SB.from('menu_items').select('image_url').limit(1); V.img = !r.error; } return V.img; }
  function shrink(file, max = 1200) { // sumažina nuotrauką naršyklėje: greičiau įkeliama, mažiau vietos
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error('Nepavyko paruošti nuotraukos')), 'image/jpeg', 0.82); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Šio failo nepavyko atidaryti kaip nuotraukos')); };
      im.src = url;
    });
  }

  // ---------- pagalbinės ----------
  const app = () => $('app');
  const unesc = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
  const vTime = (dateStr, hhmm = '00:00') => { // Vilniaus vietinis laikas -> Date
    const guess = new Date(`${dateStr}T${hhmm}:00Z`);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: VZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess).map(x => [x.type, x.value]));
    const asV = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    return new Date(guess.getTime() - (asV - guess.getTime()));
  };
  const today = () => dV(new Date());
  const addDays = (d, n) => dV(new Date(vTime(d, '12:00').getTime() + n * 864e5));
  const bounds = v => { const m = String(v).match(/^[\[(]"?([^",]+)"?,"?([^",\])]+)"?[\])]$/); const fix = t => { t = t.trim().replace(' ', 'T'); return /[+-]\d\d$/.test(t) ? t + ':00' : t; }; return m ? [new Date(fix(m[1])), new Date(fix(m[2]))] : [null, null]; };
  const busy = () => { const a = document.activeElement; return a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && app().contains(a); };
  function toast(t) {
    let el = $('toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 7000);
  }
  const fail = (e, where = 'vt') => { const el = $(where) || app(); el.innerHTML = `<p class="err">${esc(lterr(e))}</p>`; };
  async function session() { if (!SB) return null; const { data: { session: s } } = await SB.auth.getSession(); return s && !s.user.is_anonymous ? s : null; }

  // ---------- prisijungimas ----------
  function login(note = '') {
    app().innerHTML = `<h2>Restorano valdymas</h2>
      <p>Prisijunkite, kad matytumėte savo restorano rezervacijas, virtuvės užsakymus, staliukus ir meniu. Klientams paskyros nereikia.</p>
      ${note ? `<p>${note}</p>` : ''}
      <div class="row"><label>El. paštas<input id="vem" type="email" autocomplete="username"></label>
      <label>Slaptažodis<input id="vpw" type="password" autocomplete="current-password" onkeydown="if(event.key=='Enter')VALD.signIn()"></label></div>
      <p class="err" id="verr" role="alert"></p>
      <div class="row"><button class="p" onclick="VALD.signIn()">Prisijungti</button><button onclick="VALD.signUp()">Sukurti paskyrą</button></div>`;
  }
  async function signIn() {
    const em = $('vem').value.trim(), pw = $('vpw').value;
    if (!em || !pw) return ($('verr').textContent = 'Įrašykite el. paštą ir slaptažodį.');
    $('verr').textContent = 'Jungiamasi…';
    const { error } = await SB.auth.signInWithPassword({ email: em, password: pw });
    if (error) return ($('verr').textContent = lterr(error));
    V.mem = null; await show();
    if (V.claim != null) { const i = V.claim; V.claim = null; claim(i); }
  }
  async function signUp() {
    const em = $('vem').value.trim(), pw = $('vpw').value;
    if (!/^\S+@\S+\.\S+$/.test(em)) return ($('verr').textContent = 'Įrašykite teisingą el. paštą.');
    if (pw.length < 8) return ($('verr').textContent = 'Slaptažodis turi būti bent 8 simbolių.');
    $('verr').textContent = 'Kuriama paskyra…';
    const { data, error } = await SB.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: location.origin + location.pathname } });
    if (error) return ($('verr').textContent = lterr(error));
    if (data.session) { V.mem = null; return show(); }
    login(`Išsiuntėme patvirtinimo laišką adresu <b>${esc(em)}</b>. Paspauskite nuorodą laiške, tada grįžkite čia ir prisijunkite.`);
  }
  async function signOut() { stopLive(); clearInterval(V.qp); V.qp = null; ADMQ = 0; await SB.auth.signOut(); V.mem = null; V.rid = null; V.seen = null; ISADM = false; if (view != 'adm') nav(); login(); }

  // ---------- pagrindinis vaizdas ----------
  async function show() {
    if (!SB) return (app().innerHTML = '<h2>Restorano valdymas</h2><p class="err">Nepavyko įkelti prisijungimo bibliotekos. Patikrinkite interneto ryšį.</p>');
    const s = await session();
    if (!s) { stopLive(); return login(); }
    V.user = s.user;
    if (!V.mem) {
      app().innerHTML = '<h2>Restorano valdymas</h2><p class="m">Kraunama…</p>';
      const [m, a] = await Promise.all([
        SB.from('restaurant_members').select('restaurant_id,role,restaurants(name,is_test)').eq('user_id', V.user.id),
        SB.rpc('is_admin'),
      ]);
      if (m.error) return fail(m.error, 'app');
      V.mem = m.data; V.admin = !!a.data;
      if (ISADM != V.admin) { ISADM = V.admin; nav(); }
      if (V.admin) qpoll();
      if (!V.mem.some(x => x.restaurant_id == V.rid)) V.rid = V.mem.length ? V.mem[0].restaurant_id : null;
    }
    if (!V.mem.length) return noRestaurant();
    const cur = V.mem.find(x => x.restaurant_id == V.rid); V.role = cur.role; V.day = V.day || today();
    app().innerHTML = `<div class="vhead"><div><h2>${esc(cur.restaurants.name)}</h2><small>${esc(V.user.email || '')}${cur.role == 'owner' ? ', savininkas' : ', darbuotojas'}${V.admin ? ', administratorius' : ''}</small></div>
      <div class="row">${V.mem.length > 1 ? `<select aria-label="Restoranas" onchange="VALD.rest(this.value)">${V.mem.map(x => `<option value="${x.restaurant_id}" ${x.restaurant_id == V.rid ? 'selected' : ''}>${esc(x.restaurants.name)}</option>`).join('')}</select>` : ''}<button onclick="VALD.signOut()">Atsijungti</button></div></div>
      <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" aria-selected="${V.tab == k}" class="${V.tab == k ? 'on' : ''}" onclick="VALD.tabTo('${k}')">${n}</button>`).join('')}</div>
      <div id="vt"><p class="m">Kraunama…</p></div>`;
    await render(); startLive();
  }
  function noRestaurant() {
    app().innerHTML = `<div class="vhead"><h2>Restorano valdymas</h2><button onclick="VALD.signOut()">Atsijungti</button></div>
      <p>Paskyra <b>${esc(V.user.email || '')}</b> dar nesusieta su restoranu.</p>
      <p>Savo restoraną raskite žemėlapyje, atidarykite <b>Žiūrėti restoraną</b> ir paspauskite <b>Tai mano restoranas</b>. Administratorius patikrins ir patvirtins registraciją.</p>
      <p class="m">Bandymams: paleiskite Supabase failą <code>supabase/make_me_owner.sql</code>, tada atnaujinkite šį puslapį.</p>`;
  }
  async function render(quiet = false) {
    if (view !== 'kit' || !$('vt')) return;
    if (quiet && busy()) return;
    try { await ({ over, res, kit, tbl, hrs, menu, set })[V.tab](quiet); } catch (e) { fail(e); }
  }

  // ---------- rezervacijų duomenys ----------
  async function loadRes(from, to) {
    const { data, error } = await SB.from('reservations')
      .select('id,status,party_size,during,contact_name,contact_phone,note,created_at,dining_tables(label,area),food_orders(id,status,total_cents,order_items(qty,serve_at,menu_items(name,course)))')
      .eq('restaurant_id', V.rid).is('hold_expires_at', null)
      .overlaps('during', `[${from.toISOString()},${to.toISOString()})`).order('during');
    if (error) throw error;
    return data.map(x => { const [a, b] = bounds(x.during); return { ...x, start: a, end: b, fo: (x.food_orders || []).filter(o => o.status !== 'cancelled') }; });
  }
  const active = x => x.status === 'pending' || x.status === 'confirmed';
  function watchNew(list, quiet) {
    const ids = list.filter(active).map(x => x.id);
    if (V.seen && quiet) {
      const fresh = list.filter(x => active(x) && !V.seen.has(x.id));
      if (fresh.length) {
        const x = fresh[0];
        toast(`Nauja rezervacija: ${dV(x.start)} ${tV(x.start)}, svečių: ${x.party_size}${x.status === 'pending' ? ' (laukia jūsų patvirtinimo)' : ''}`);
        try { navigator.vibrate && navigator.vibrate(200); } catch (e) {}
      }
    }
    V.seen = new Set([...(V.seen || []), ...ids]);
  }
  const items = o => [...o.order_items].sort((a, b) => new Date(a.serve_at) - new Date(b.serve_at));
  function resRow(x, buttons = true) {
    const t = x.dining_tables;
    return `<div class="rv ${x.status}"><div><b>${tV(x.start)}–${tV(x.end)}</b>${t ? ` ${esc(t.label)}${t.area ? ', ' + esc(t.area) : ''}` : ''}
      <br>${esc(x.contact_name || 'Svečias')}, svečių: ${x.party_size}${x.contact_phone ? `, <a href="tel:${esc(x.contact_phone)}">${esc(x.contact_phone)}</a>` : ''}
      ${x.note ? `<br><small>Pastaba: ${esc(x.note)}</small>` : ''}
      ${x.fo.map(o => `<br><small>Išankstinis užsakymas, ${eur(o.total_cents)}: ${items(o).map(i => `${i.qty} × ${esc(i.menu_items ? i.menu_items.name : '')} ${tV(i.serve_at)}`).join(', ')}</small>`).join('')}</div>
      <div class="acts"><span class="badge">${RST[x.status] || x.status}</span>${buttons ? actions(x) : ''}</div></div>`;
  }
  function actions(x) {
    if (x.status === 'pending') return `<button class="p" onclick="VALD.respond('${x.id}',true)">Priimti</button><button onclick="VALD.respond('${x.id}',false)">Atmesti</button>`;
    if (x.status === 'confirmed' && x.end > new Date()) return `<button onclick="VALD.cancel('${x.id}')">Atšaukti</button>`;
    return '';
  }
  async function respond(id, ok) {
    if (!ok && !confirm('Atmesti šią rezervaciją? Klientas gaus pranešimą.')) return;
    const { error } = await SB.rpc('respond_reservation', { p_id: id, p_accept: ok });
    if (error) return toast(lterr(error));
    toast(ok ? 'Rezervacija patvirtinta.' : 'Rezervacija atmesta.'); render();
  }
  async function cancel(id) {
    if (!confirm('Atšaukti šią rezervaciją? Staliukas vėl taps laisvas.')) return;
    const { error } = await SB.rpc('cancel_reservation', { p_id: id });
    if (error) return toast(lterr(error));
    toast('Rezervacija atšaukta.'); render();
  }

  // ---------- Apžvalga ----------
  async function over(quiet) {
    const t0 = vTime(today()), t1 = vTime(addDays(today(), 1));
    const [td, up] = await Promise.all([loadRes(t0, t1), loadRes(new Date(), vTime(addDays(today(), 8)))]);
    watchNew(up, quiet);
    const act = td.filter(active), pend = up.filter(x => x.status === 'pending'), fo = act.flatMap(x => x.fo);
    const next = up.filter(x => active(x) && x.end > new Date()).slice(0, 8);
    $('vt').innerHTML = `<dl class="sum">
      <div><dt>Šiandien rezervacijų</dt><dd>${act.length}</dd></div>
      <div><dt>Svečių šiandien</dt><dd>${act.reduce((s, x) => s + x.party_size, 0)}</dd></div>
      <div><dt>Laukia patvirtinimo</dt><dd>${pend.length}</dd></div>
      <div><dt>Atšaukta šiandien</dt><dd>${td.filter(x => x.status === 'cancelled').length}</dd></div>
      <div><dt>Išankstiniai užsakymai šiandien</dt><dd>${fo.length}${fo.length ? ` (${eur(fo.reduce((s, o) => s + o.total_cents, 0))})` : ''}</dd></div></dl>
      ${pend.length ? `<h3>Laukia jūsų patvirtinimo</h3>${pend.map(x => `<p class="m">${dV(x.start)}</p>` + resRow(x)).join('')}` : ''}
      <h3>Artimiausios rezervacijos</h3>${next.filter(x => x.status !== 'pending').map(x => `<p class="m">${dV(x.start)}</p>` + resRow(x)).join('') || '<p class="m">Artimiausią savaitę rezervacijų nėra.</p>'}
      <p class="m"><small>Sąrašas atsinaujina automatiškai.</small></p>`;
  }

  // ---------- Rezervacijos ----------
  async function res(quiet) {
    const d0 = V.day, n = V.week ? 7 : 1, list = await loadRes(vTime(d0), vTime(addDays(d0, n)));
    watchNew(list, quiet);
    const days = Array.from({ length: n }, (_, i) => addDays(d0, i));
    $('vt').innerHTML = `<div class="row"><button aria-label="Ankstesnė diena" onclick="VALD.shift(-1)">‹</button>
      <label>Data<input type="date" value="${d0}" onchange="VALD.setDay(this.value)"></label>
      <button aria-label="Kita diena" onclick="VALD.shift(1)">›</button>
      <button onclick="VALD.setDay('${today()}')">Šiandien</button>
      <button class="${V.week ? '' : 'on'}" onclick="VALD.week(false)">Diena</button><button class="${V.week ? 'on' : ''}" onclick="VALD.week(true)">Savaitė</button><button onclick="window.print()">Spausdinti</button></div>
      ${days.map(d => { const l = list.filter(x => dV(x.start) === d); const g = l.filter(active).reduce((s, x) => s + x.party_size, 0);
        return `<h3>${d}${l.length ? `, svečių: ${g}` : ''}</h3>${l.map(x => resRow(x)).join('') || '<p class="m">Rezervacijų nėra.</p>'}`; }).join('')}`;
  }

  // ---------- Virtuvė ----------
  // Virtuvės diena tęsiasi iki 5 val. ryto, kad vėlai dirbantys matytų ir užsakymus po vidurnakčio
  const svcDay = () => { const d = today(); return new Date() < vTime(d, '05:00') ? addDays(d, -1) : d; };
  async function kit(quiet) {
    const d = svcDay(), list = await loadRes(vTime(d, '05:00'), vTime(addDays(d, 1), '05:00'));
    watchNew(list, quiet);
    const ords = list.filter(active).flatMap(x => x.fo.map(o => ({ x, o }))).sort((a, b) => new Date(items(a.o)[0].serve_at) - new Date(items(b.o)[0].serve_at));
    $('vt').innerHTML = `<div class="row"><p class="m" style="flex:1">Šios darbo dienos (iki 5 val. ryto) išankstiniai užsakymai pagal patiekimo laiką.</p><button onclick="window.print()">Spausdinti</button></div>` + (ords.map(({ x, o }) => {
      const groups = {}; items(o).forEach(i => { (groups[tV(i.serve_at)] = groups[tV(i.serve_at)] || []).push(i); });
      return `<div class="kc ${o.status}"><div class="vhead"><div><b>${tV(x.start)}</b> ${x.dining_tables ? esc(x.dining_tables.label) : ''}, ${esc(x.contact_name || 'Svečias')}, svečių: ${x.party_size}${x.status === 'pending' ? ' <span class="badge">Rezervacija dar nepatvirtinta</span>' : ''}</div><span class="badge">${OST[o.status]}</span></div>
        ${x.note ? `<p class="err">Pastaba: ${esc(x.note)}</p>` : ''}
        ${Object.entries(groups).map(([t, is]) => `<div class="tl"><b>${t}</b>${is.map(i => `<div>${i.qty} × ${esc(i.menu_items ? i.menu_items.name : '')}</div>`).join('')}</div>`).join('')}
        ${NEXT[o.status] ? `<button class="p" onclick="VALD.order('${o.id}','${NEXT[o.status]}')">Pažymėti: ${OST[NEXT[o.status]]}</button>` : ''}</div>`;
    }).join('') || '<p>Šiandien išankstinių užsakymų nėra.</p>');
  }
  async function order(id, st) {
    const { error } = await SB.rpc('set_order_status', { p_order: id, p_status: st });
    if (error) return toast(lterr(error));
    render();
  }

  // ---------- Staliukai ----------
  async function tbl() {
    const { data: tb, error } = await SB.from('dining_tables').select('id,label,seats,area').eq('restaurant_id', V.rid).order('label');
    if (error) throw error;
    let bl = [];
    if (tb.length) { const r = await SB.from('table_blocks').select('id,table_id,during,reason').in('table_id', tb.map(t => t.id)); if (r.error) throw r.error; bl = r.data.map(b => { const [a, z] = bounds(b.during); return { ...b, a, z }; }).filter(b => b.z > new Date()).sort((p, q) => p.a - q.a); }
    const name = id => { const t = tb.find(x => x.id === id); return t ? esc(t.label) : ''; };
    $('vt').innerHTML = `<h3>Staliukai (${tb.length}, vietų: ${tb.reduce((s, t) => s + t.seats, 0)})</h3>
      ${tb.map(t => `<div class="row ed"><label>Pavadinimas<input id="tl-${t.id}" value="${esc(t.label || '')}"></label><label>Vietų<input id="ts-${t.id}" type="number" min="1" max="50" value="${t.seats}"></label><label>Zona<input id="ta-${t.id}" value="${esc(t.area || '')}"></label>
        <button onclick="VALD.saveTable('${t.id}')">Išsaugoti</button><button onclick="VALD.delTable('${t.id}')">Ištrinti</button></div>`).join('') || '<p class="m">Staliukų dar nėra. Be jų rezervacijos negalimos.</p>'}
      <h3>Naujas staliukas</h3><div class="row ed"><label>Pavadinimas<input id="tl-new" placeholder="Staliukas 6"></label><label>Vietų<input id="ts-new" type="number" min="1" max="50" value="2"></label><label>Zona<input id="ta-new" placeholder="Salė"></label><button class="p" onclick="VALD.saveTable('new')">Pridėti</button></div>
      <h3>Laikinai užblokuoti staliuką</h3>
      ${tb.length ? `<div class="row ed"><label>Staliukas<select id="bt">${tb.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}</select></label><label>Data<input id="bd" type="date" value="${addDays(today(), 1)}"></label><label>Nuo<input id="bf" type="time" value="12:00"></label><label>Iki<input id="bu" type="time" value="16:00"></label><label>Priežastis<input id="br" placeholder="Remontas"></label><button onclick="VALD.block()">Užblokuoti</button></div>` : ''}
      ${bl.map(b => `<div class="line"><span>${name(b.table_id)}: ${dV(b.a)} ${tV(b.a)}–${tV(b.z)}${b.reason ? ', ' + esc(b.reason) : ''}</span><button onclick="VALD.unblock('${b.id}')">Atblokuoti</button></div>`).join('')}`;
  }
  async function saveTable(id) {
    const label = $('tl-' + id).value.trim(), seats = +$('ts-' + id).value, area = $('ta-' + id).value.trim() || null;
    if (!label || !(seats >= 1 && seats <= 50)) return toast('Įrašykite pavadinimą ir vietų skaičių (1–50).');
    const q = id === 'new' ? SB.from('dining_tables').insert({ restaurant_id: V.rid, label, seats, area }) : SB.from('dining_tables').update({ label, seats, area }).eq('id', id);
    const { error } = await q; if (error) return toast(lterr(error));
    toast(id === 'new' ? 'Staliukas pridėtas.' : 'Išsaugota.'); render();
  }
  async function delTable(id) {
    if (!confirm('Ištrinti šį staliuką?')) return;
    const { error } = await SB.from('dining_tables').delete().eq('id', id); if (error) return toast(lterr(error));
    toast('Staliukas ištrintas.'); render();
  }
  async function block() {
    const d = $('bd').value, a = vTime(d, $('bf').value), z = vTime(d, $('bu').value);
    if (!(z > a)) return toast('Pabaiga turi būti vėliau už pradžią.');
    const { error } = await SB.from('table_blocks').insert({ table_id: $('bt').value, during: `[${a.toISOString()},${z.toISOString()})`, reason: $('br').value.trim() || null });
    if (error) return toast(lterr(error)); toast('Staliukas užblokuotas.'); render();
  }
  async function unblock(id) { const { error } = await SB.from('table_blocks').delete().eq('id', id); if (error) return toast(lterr(error)); render(); }

  // ---------- Darbo laikas ir uždarymai ----------
  async function hrs() {
    const [h, c] = await Promise.all([
      SB.from('restaurant_hours').select('weekday,opens,closes').eq('restaurant_id', V.rid),
      SB.from('closures').select('id,during,reason').eq('restaurant_id', V.rid)]);
    if (h.error) throw h.error; if (c.error) throw c.error;
    const by = Object.fromEntries(h.data.map(x => [x.weekday, x]));
    const cl = c.data.map(x => { const [a, z] = bounds(x.during); return { ...x, a, z }; }).filter(x => x.z > new Date()).sort((p, q) => p.a - q.a);
    $('vt').innerHTML = `<h3>Darbo laikas</h3><p class="m">Rezervacijos galimos tik darbo metu. Paskutinis laikas: uždarymas minus vizito trukmė.</p>
      ${WD.map(([d, n]) => { const x = by[d]; return `<div class="row ed"><label class="chk"><input type="checkbox" id="ho-${d}" ${x ? 'checked' : ''}> ${n}</label><label>Nuo<input type="time" id="hf-${d}" value="${x ? x.opens.slice(0, 5) : '11:00'}"></label><label>Iki<input type="time" id="hu-${d}" value="${x ? x.closes.slice(0, 5) : '22:00'}"></label></div>`; }).join('')}
      <p><button class="p" onclick="VALD.saveHours()">Išsaugoti darbo laiką</button></p>
      <h3>Nedarbo dienos ir uždarymai</h3><div class="row ed"><label>Nuo<input type="date" id="cf" value="${today()}"></label><label>Iki (imtinai)<input type="date" id="cu" value="${today()}"></label><label>Priežastis<input id="cr" placeholder="Privati šventė"></label><button onclick="VALD.addClosure()">Pridėti</button></div>
      ${cl.map(x => `<div class="line"><span>${dV(x.a)}${dV(new Date(x.z - 1)) !== dV(x.a) ? '–' + dV(new Date(x.z - 1)) : ''}${x.reason ? ', ' + esc(x.reason) : ''}</span><button onclick="VALD.delClosure('${x.id}')">Pašalinti</button></div>`).join('') || '<p class="m">Uždarymų nesuplanuota.</p>'}`;
  }
  async function saveHours() {
    const h = WD.filter(([d]) => $('ho-' + d).checked).map(([d]) => ({ weekday: d, opens: $('hf-' + d).value, closes: $('hu-' + d).value }));
    if (h.some(x => !x.opens || !x.closes || x.closes <= x.opens)) return toast(CERR.invalid_hours);
    const { error } = await SB.rpc('set_hours', { p_r: V.rid, p_hours: h }); if (error) return toast(lterr(error));
    toast('Darbo laikas išsaugotas.'); Object.keys(SL).forEach(k => delete SL[k]); render();
  }
  async function addClosure() {
    const f = $('cf').value, u = $('cu').value; if (!f || !u || u < f) return toast('Patikrinkite datas.');
    const { error } = await SB.from('closures').insert({ restaurant_id: V.rid, during: `[${vTime(f).toISOString()},${vTime(addDays(u, 1)).toISOString()})`, reason: $('cr').value.trim() || null });
    if (error) return toast(lterr(error)); toast('Uždarymas pridėtas.'); Object.keys(SL).forEach(k => delete SL[k]); render();
  }
  async function delClosure(id) { const { error } = await SB.from('closures').delete().eq('id', id); if (error) return toast(lterr(error)); render(); }

  // ---------- Meniu ----------
  async function menu() {
    const img = await imgCap();
    const { data, error } = await SB.from('menus').select(`id,name,menu_items(id,name,description,price_cents,course,allergens,available${img ? ',image_url' : ''})`).eq('restaurant_id', V.rid).order('name');
    if (error) throw error;
    const all = data.flatMap(m => m.menu_items || []);
    $('vt').innerHTML = (img ? '' : `<p class="err">Nuotraukoms ir meniu importui Supabase SQL Editor paleiskite failą supabase/migrations/0005_menu_and_privacy.sql.</p>`) +
      `<details class="imp"${all.length ? '' : ' open'}><summary><b>Importuoti visą meniu</b></summary>
        <p class="m">Įklijuokite savo meniu tekstą arba įkelkite Excel failą (išsaugotą kaip CSV). Tinka abu būdai:</p>
        <pre class="m">Užkandžiai:\nBurata su pomidorais 9,50 €\nSu baziliku ir alyvuogių aliejumi\n\nPavadinimas; Kaina; Grupė; Aprašymas; Alergenai\nCepelinai; 12,50; Pagrindiniai; Su spirgučiais; pienas</pre>
        <textarea id="imt" rows="8" style="width:100%" placeholder="Įklijuokite meniu čia"></textarea>
        <div class="row"><label>arba failas<input type="file" id="imf" accept=".csv,.txt,text/csv,text/plain" onchange="VALD.importFile(this)"></label><button onclick="VALD.importPreview()">Peržiūrėti</button></div>
        <div id="imp"></div></details>
      <p class="m">Klientai gali užsakyti tik pažymėtus „Galima užsakyti“ patiekalus.</p>` +
      COURSES.map(([c, n]) => { const l = all.filter(i => i.course === c).sort((a, b) => a.name.localeCompare(b.name)); return l.length ? `<h3>${n}</h3>` + l.map(i => `<div class="row ed">
        ${img ? `<div class="ph">${i.image_url ? `<img src="${esc(i.image_url)}" alt="" loading="lazy">` : '<span>Nėra nuotraukos</span>'}</div>` : ''}
        <label class="grow">Pavadinimas<input id="mn-${i.id}" value="${esc(i.name)}"></label><label>Kaina, €<input id="mp-${i.id}" type="text" inputmode="decimal" size="7" value="${(i.price_cents / 100).toFixed(2).replace('.', ',')}"></label>
        <label class="chk"><input type="checkbox" id="ma-${i.id}" ${i.available ? 'checked' : ''}> Galima užsakyti</label>
        <label class="grow full">Aprašymas<input id="md-${i.id}" value="${esc(i.description || '')}"></label>
        <button onclick="VALD.saveItem('${i.id}')">Išsaugoti</button>
        ${img ? `<label class="btn">Nuotrauka<input type="file" accept="image/*" hidden onchange="VALD.photo('${i.id}',this)"></label>${i.image_url ? `<button onclick="VALD.unphoto('${i.id}')">Pašalinti nuotrauką</button>` : ''}` : ''}
        <button onclick="VALD.delItem('${i.id}')">Ištrinti</button>${i.allergens && i.allergens.length ? `<small class="full">Alergenai: ${esc(i.allergens.join(', '))}</small>` : ''}</div>`).join('') : ''; }).join('') +
      `<h3>Naujas patiekalas</h3><div class="row ed"><label class="grow">Pavadinimas<input id="nn"></label><label>Kaina, €<input id="np" type="text" inputmode="decimal" size="7" placeholder="12,50"></label><label>Grupė<select id="nc">${COURSES.map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}</select></label><label class="grow">Alergenai (per kablelį)<input id="nl" placeholder="pienas, glitimas"></label><label class="grow">Aprašymas<input id="nd"></label><button class="p" onclick="VALD.addItem()">Pridėti</button></div>`;
  }
  function importFile(inp) {
    const f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 1e6) return toast('Failas per didelis (daugiausia 1 MB teksto).');
    const r = new FileReader(); r.onload = () => { $('imt').value = String(r.result); importPreview(); }; r.readAsText(f, 'utf-8');
  }
  function importPreview() {
    const { ok, bad } = parseMenu($('imt').value); V.imp = ok; const gn = Object.fromEntries(COURSES);
    $('imp').innerHTML = (ok.length ? `<p><b>Bus įkelta patiekalų: ${ok.length}</b></p>` + ok.map(i => `<div class="line"><span>${gn[i.course]}: <b>${esc(i.name)}</b>${i.description ? `<br><small>${esc(i.description)}</small>` : ''}${i.allergens.length ? `<br><small>Alergenai: ${esc(i.allergens.join(', '))}</small>` : ''}</span><span>${eur(i.price_cents)}</span></div>`).join('') : '<p class="err">Neradau nė vieno patiekalo su kaina.</p>') +
      (bad.length ? `<p class="err">Neįkelsiu ${bad.length} eil.:</p>` + bad.slice(0, 20).map(b => `<div class="line"><small>${b.n ? b.n + '. ' : ''}${esc(b.line)}</small><small>${b.why}</small></div>`).join('') : '') +
      (ok.length ? `<p><button class="p" onclick="VALD.importRun()">Įkelti ${ok.length} patiekalų</button></p>` : '');
  }
  async function importRun() {
    if (!V.imp || !V.imp.length) return;
    const { data, error } = await SB.rpc('import_menu', { p_r: V.rid, p_items: V.imp });
    if (error) return toast(lterr(error));
    V.imp = null; toast(`Įkelta patiekalų: ${data}.`); render();
  }
  async function photo(id, inp) {
    const f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 25e6) return toast('Failas per didelis.');
    toast('Įkeliama nuotrauka…');
    try {
      const blob = await shrink(f), path = `${V.rid}/${id}-${Date.now()}.jpg`;
      const up = await SB.storage.from('menu-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (up.error) throw up.error;
      const url = SB.storage.from('menu-photos').getPublicUrl(path).data.publicUrl;
      const { error } = await SB.from('menu_items').update({ image_url: url }).eq('id', id); if (error) throw error;
      toast('Nuotrauka įkelta.'); render();
    } catch (e) { toast(lterr(e)); }
  }
  async function unphoto(id) {
    const { data } = await SB.from('menu_items').select('image_url').eq('id', id).maybeSingle();
    const { error } = await SB.from('menu_items').update({ image_url: null }).eq('id', id); if (error) return toast(lterr(error));
    const m = data && data.image_url && data.image_url.match(/\/menu-photos\/(.+)$/); if (m) SB.storage.from('menu-photos').remove([decodeURIComponent(m[1])]).catch(() => {});
    toast('Nuotrauka pašalinta.'); render();
  }
  async function menuId() {
    const { data } = await SB.from('menus').select('id').eq('restaurant_id', V.rid).limit(1);
    if (data && data.length) return data[0].id;
    const r = await SB.from('menus').insert({ restaurant_id: V.rid, name: 'Meniu' }).select('id').single();
    if (r.error) throw r.error; return r.data.id;
  }
  async function addItem() {
    const name = $('nn').value.trim(), price = Math.round(parseFloat(String($('np').value).replace(',', '.')) * 100);
    if (!name || !(price >= 0)) return toast('Įrašykite patiekalo pavadinimą ir kainą.');
    try {
      const mid = await menuId();
      const { error } = await SB.from('menu_items').insert({ menu_id: mid, name, price_cents: price, course: $('nc').value, description: $('nd').value.trim() || null, allergens: $('nl').value.split(',').map(s => s.trim()).filter(Boolean) });
      if (error) throw error; toast('Patiekalas pridėtas.'); render();
    } catch (e) { toast(lterr(e)); }
  }
  async function saveItem(id) {
    const name = $('mn-' + id).value.trim(), price = Math.round(parseFloat(String($('mp-' + id).value).replace(',', '.')) * 100);
    if (!name || !(price >= 0)) return toast('Patikrinkite pavadinimą ir kainą.');
    const { error } = await SB.from('menu_items').update({ name, price_cents: price, available: $('ma-' + id).checked, description: ($('md-' + id) ? $('md-' + id).value.trim() : '') || null }).eq('id', id);
    if (error) return toast(lterr(error)); toast('Išsaugota.'); render();
  }
  async function delItem(id) {
    if (!confirm('Ištrinti patiekalą? Jei jis jau buvo užsakytas, geriau tiesiog nuimkite žymą „Galima užsakyti“.')) return;
    const { error } = await SB.from('menu_items').delete().eq('id', id); if (error) return toast(/foreign key/.test(error.message || '') ? 'Šis patiekalas jau buvo užsakytas. Nuimkite žymą „Galima užsakyti“.' : lterr(error)); render();
  }

  // ---------- Nustatymai ----------
  async function set() {
    const { data, error } = await SB.from('restaurant_partners').select('*').eq('restaurant_id', V.rid).maybeSingle();
    if (error) throw error;
    const p = data || {}, own = V.role === 'owner', dis = own ? '' : 'disabled';
    const num = (k, l, min, max, unit) => `<label>${l}<input type="number" id="s-${k}" min="${min}" max="${max}" value="${p[k] ?? ''}" ${dis}>${unit ? `<small>${unit}</small>` : ''}</label>`;
    const chk = (k, l) => `<label class="chk"><input type="checkbox" id="s-${k}" ${p[k] ? 'checked' : ''} ${dis}> ${l}</label>`;
    $('vt').innerHTML = `<p>Restorano būsena: <b>${PST[p.status] || 'nežinoma'}</b>${p.status === 'pending' ? '. Kol laukiate patvirtinimo, galite suvesti staliukus, darbo laiką ir meniu.' : ''}</p>
      ${own ? '' : '<p class="m">Nustatymus keisti gali tik savininkas.</p>'}
      <h3>Rezervacijos</h3>${chk('reservations_enabled', 'Priimti rezervacijas internetu')}${chk('auto_confirm', 'Patvirtinti automatiškai (išjungus, kiekvieną rezervaciją tvirtinsite patys)')}
      <div class="row ed">${num('duration_min', 'Vizito trukmė', 30, 480, 'min.')}${num('slot_step_min', 'Laikų žingsnis', 15, 120, 'min.')}${num('min_notice_min', 'Užsakyti likus ne mažiau nei', 0, 10080, 'min.')}${num('max_advance_days', 'Užsakyti ne anksčiau nei prieš', 1, 365, 'd.')}${num('max_party', 'Daugiausia svečių', 1, 50, '')}${num('cancel_before_min', 'Atšaukti internetu likus ne mažiau nei', 0, 10080, 'min.')}</div>
      <h3>Išankstiniai užsakymai</h3>${chk('preorder_enabled', 'Leisti užsakyti maistą iš anksto')}<div class="row ed">${num('preorder_deadline_min', 'Užsakyti maistą likus ne mažiau nei', 0, 10080, 'min.')}</div>
      <h3>Atšaukimo taisyklės klientams</h3><textarea id="s-cancellation_policy" rows="3" ${dis} style="width:100%">${esc(p.cancellation_policy || '')}</textarea>
      ${own ? '<p><button class="p" onclick="VALD.saveSet()">Išsaugoti nustatymus</button></p>' : ''}`;
  }
  async function saveSet() {
    const o = {}; ['reservations_enabled', 'auto_confirm', 'preorder_enabled'].forEach(k => { o[k] = $('s-' + k).checked; });
    ['duration_min', 'slot_step_min', 'min_notice_min', 'max_advance_days', 'max_party', 'cancel_before_min', 'preorder_deadline_min'].forEach(k => { const v = $('s-' + k).value; if (v !== '') o[k] = parseInt(v, 10); });
    o.cancellation_policy = $('s-cancellation_policy').value.trim();
    const { error } = await SB.rpc('partner_update_settings', { p_r: V.rid, p: o });
    if (error) return toast(lterr(error) + (/check constraint/.test(error.message || '') ? ' Patikrinkite skaičius.' : ''));
    toast('Nustatymai išsaugoti.'); Object.keys(SL).forEach(k => delete SL[k]); if (window.loadPartners) loadPartners(); render();
  }

  // ---------- tiesioginiai atnaujinimai ----------
  function startLive() {
    stopLive();
    V.poll = setInterval(() => { if (!document.hidden && ['over', 'res', 'kit'].includes(V.tab)) render(true); }, 20000);
    try {
      V.ch = SB.channel('stalas-' + V.rid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations', filter: 'restaurant_id=eq.' + V.rid }, () => { if (['over', 'res', 'kit'].includes(V.tab)) render(true); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'food_orders' }, () => { if (V.tab === 'kit') render(true); })
        .subscribe();
    } catch (e) { /* lieka periodinis atnaujinimas */ }
  }
  function stopLive() { clearInterval(V.poll); V.poll = null; if (V.ch) { try { SB.removeChannel(V.ch); } catch (e) {} V.ch = null; } }

  // ---------- „Tai mano restoranas“ ----------
  async function claim(i) {
    const r = R[i]; if (!r) return;
    if (!(await session())) {
      V.claim = i; try { $('dlg').close(); } catch (e) {}
      go('kit'); toast('Prisijunkite arba susikurkite paskyrą. Po prisijungimo registracija bus pateikta automatiškai.'); return;
    }
    if (!confirm(`Užregistruoti „${unesc(r.n)}“ kaip jūsų restoraną? Administratorius patikrins ir patvirtins.`)) return;
    const { data: nid, error } = await SB.rpc('claim_osm_restaurant', { p_osm_id: r.id, p_name: unesc(r.n), p_address: [unesc(r.a || ''), unesc(r.city || '')].filter(Boolean).join(', ') || null, p_lat: r.ll[1], p_lon: r.ll[0], p_category: r.am || 'restaurant' });
    if (error) return toast(lterr(error));
    try { $('dlg').close(); } catch (e) {}
    V.mem = null; V.rid = nid; V.tab = 'set'; go('kit'); toast('Registracija pateikta. Kol administratorius patvirtins, galite suvesti staliukus, darbo laiką ir meniu.');
  }

  // ---------- Administratorius ----------
  // ---------- rezervacijų užklausos restoranams, kurie dar nėra partneriai ----------
  const QST = { requested: 'Laukia restorano atsakymo', confirmed: 'Restoranas patvirtino', declined: 'Restoranas negali priimti', cancelled: 'Svečias atšaukė' };
  const untilTxt = t => { const m = Math.round((Date.parse(t) - Date.now()) / 6e4); if (m < 0) return 'laikas praėjo'; if (m < 60) return `iki vizito ${m} min.`; if (m < 48 * 60) return `iki vizito ${Math.round(m / 60)} val.`; return `iki vizito ${Math.round(m / 1440)} d.`; };
  const telOf = v => String(v || '').split(/[;,]/)[0].trim(), dial = v => telOf(v).replace(/[^\d+]/g, '');
  const smsHref = (to, body) => 'sms:' + dial(to) + (isIOS ? '&' : '?') + 'body=' + encodeURIComponent(body);
  function smsText(b) {
    const w = `${dL(b.want_at)}, ${tV(b.want_at)}`, n = b.contact_name ? b.contact_name.split(' ')[0] : '';
    if (b.status === 'confirmed') return `Sveiki${n ? ', ' + n : ''}! ${b.place_name} patvirtino jūsų rezervaciją: ${w}, svečių: ${b.party}.${b.admin_note ? ' ' + b.admin_note + '.' : ''} Jei planai pasikeis, atšaukite skiltyje „Mano vizitai“. STALAS`;
    if (b.status === 'declined') return `Sveiki${n ? ', ' + n : ''}. Deja, ${b.place_name} negali jūsų priimti ${w}.${b.admin_note ? ' ' + b.admin_note + '.' : ''} Galite pasirinkti kitą laiką ar restoraną. STALAS`;
    return `Sveiki${n ? ', ' + n : ''}. Dėl jūsų užklausos ${b.place_name}, ${w}: `;
  }
  function mailHref(b) {
    const w = `${dL(b.want_at)}, ${tV(b.want_at)}`;
    const body = [`Sveiki,`, ``, `norėtume rezervuoti staliuką: ${w}, svečių: ${b.party}.`, `Vardas: ${b.contact_name || ''}`, b.contact_phone ? `Svečio telefonas: ${b.contact_phone}` : '', b.note ? `Pageidavimai: ${b.note}` : '', ``, `Ar galite patvirtinti? Atsakykite į šį laišką.`, ``, `Ačiū!`, `STALAS`].filter((x, k, a) => x !== '' || a[k - 1] !== '').join('\n');
    return 'mailto:' + b.place_email + '?subject=' + encodeURIComponent('Staliuko rezervacija ' + w) + '&body=' + encodeURIComponent(body);
  }
  // Restorano kontaktai imami iš svetainės duomenų (OpenStreetMap), ne iš svečio naršyklės atsiųstos užklausos
  const PC = {};
  async function official(ids) {
    if (!WHERE) { try { WHERE = await getJSON('data/where.json'); } catch (e) { WHERE = {}; } }
    const need = {}, out = {};
    ids.forEach(id => { const cs = Object.keys(WHERE).find(k => WHERE[k].includes(id)); if (cs) (need[cs] = need[cs] || []).push(id); });
    await Promise.all(Object.keys(need).map(async cs => {
      if (!PC[cs]) { try { const raw = await getJSON('data/places/' + cs + '.json'); PC[cs] = Object.fromEntries(raw.e.map(e => [e.i, { ...e.g, _c: raw.city }])); } catch (e) { PC[cs] = {}; } }
      need[cs].forEach(id => { if (PC[cs][id]) out[id] = PC[cs][id]; });
    }));
    return out;
  }
  const fbUrl = v => !v ? '' : /^https?:\/\//i.test(v) ? v : 'https://www.facebook.com/' + v.replace(/^@/, '');
  function contacts(b, g) {
    if (!g) return { name: b.place_name, city: b.place_city, ph: b.place_phone, em: b.place_email, web: b.place_web, known: false };
    const web = g.website || g['contact:website'] || fbUrl(g['contact:facebook'] || g.facebook);
    return { name: g.name || b.place_name, city: g['addr:city'] || (g._c !== 'Kitos vietovės' ? g._c : '') || b.place_city, ph: g.phone || g['contact:phone'] || '', em: mail(g.email || g['contact:email']), web: /^https?:\/\//i.test(web || '') ? web : '', known: true };
  }
  function qItem(b, o) {
    const c = contacts(b, o); b = { ...b, place_name: c.name, place_city: c.city, place_phone: c.ph, place_email: c.em, place_web: c.web };
    const w = `${esc(dL(b.want_at))}, ${tV(b.want_at)}`, open = b.status === 'requested', fut = Date.parse(b.want_at) > Date.now();
    const rest = [b.place_phone ? `<a class="btn" href="tel:${esc(dial(b.place_phone))}">Skambinti ${esc(telOf(b.place_phone))}</a>` : '',
      b.place_email ? `<a class="btn" href="${esc(mailHref(b))}">Rašyti restoranui</a>` : '',
      b.place_web ? `<a class="btn" href="${esc(b.place_web)}" target="_blank" rel="noopener">${/facebook\.com/.test(b.place_web) ? 'Facebook' : 'Svetainė'}</a>` : '',
      !b.place_phone ? `<a class="btn" href="https://www.google.com/search?q=${encodeURIComponent(b.place_name + ' ' + (b.place_city || '') + ' telefonas')}" target="_blank" rel="noopener">Rasti kontaktus</a>` : ''].filter(Boolean).join('');
    const guest = b.contact_phone ? `<a href="tel:${esc(dial(b.contact_phone))}">${esc(b.contact_phone)}</a>` : 'duomenys ištrinti';
    const acts = open && fut ? `<button class="p" onclick="VALD.reqSet('${b.id}','confirmed')">Restoranas patvirtino</button><button onclick="VALD.reqSet('${b.id}','declined')">Restoranas negali priimti</button>`
      : b.status === 'cancelled' && b.handled_by && !b.informed && fut ? `<button class="p" onclick="VALD.reqSet('${b.id}','informed')">Restoranui pranešta</button>`
      : b.status === 'confirmed' && fut ? `<button onclick="VALD.reqSet('${b.id}','declined')">Restoranas atšaukė</button>` : '';
    const tell = (b.status === 'confirmed' || b.status === 'declined') && b.contact_phone && fut ? `<a class="btn p" href="${esc(smsHref(b.contact_phone, smsText(b)))}">SMS svečiui</a><a class="btn" href="tel:${esc(dial(b.contact_phone))}">Skambinti svečiui</a>` : '';
    return `<div class="rv q ${esc(b.status)}${b.status === 'cancelled' && b.handled_by && !b.informed && fut ? ' tell' : ''}"><div><b><a href="#/vieta/${encodeURIComponent(b.place_id)}">${esc(b.place_name)}</a></b>${b.place_city ? ', ' + esc(b.place_city) : ''}<br>
      <b>${w}</b>, svečių: ${b.party} <small>(${untilTxt(b.want_at)})</small><br>
      <small>Svečias: ${esc(b.contact_name || '–')}, ${guest}${b.note ? '. Pageidavimai: ' + esc(b.note) : ''}</small><br>
      <small>${QST[b.status] || esc(b.status)}${b.admin_note ? ': ' + esc(b.admin_note) : ''}${b.status === 'cancelled' && b.handled_by ? (b.informed ? '. Restoranui pranešta' : '. Praneškite restoranui, kad svečias neatvyks') : ''}. Pateikta ${dV(b.created_at)} ${tV(b.created_at)}</small>
      ${open && fut ? `${c.known ? '' : '<br><small class="err">Šios vietos nėra svetainės duomenyse: kontaktus patikrinkite patys.</small>'}<div class="row" style="margin-top:8px">${rest || '<small>Restorano kontaktų nėra.</small>'}</div>` : ''}</div>
      <div class="acts">${acts}${tell}${!open && b.status !== 'cancelled' && b.place_phone && fut ? `<a class="btn" href="tel:${esc(dial(b.place_phone))}">Restoranas</a>` : ''}</div></div>`;
  }
  async function queue() {
    const since = new Date(Date.now() - 2 * 864e5).toISOString();
    const { data, error } = await SB.from('booking_requests').select('*').gte('want_at', since).order('want_at').limit(300);
    if (error) return `<h3>Rezervacijų užklausos</h3><p class="err">${esc(lterr(error))}</p>`;
    const now = Date.now(), fut = b => Date.parse(b.want_at) > now, off = await official([...new Set(data.map(b => b.place_id))]), item = b => qItem(b, off[b.place_id]);
    const wait = data.filter(b => b.status === 'requested' && fut(b)), tellR = data.filter(b => b.status === 'cancelled' && b.handled_by && !b.informed && fut(b));
    const done = data.filter(b => !wait.includes(b) && !tellR.includes(b) && b.handled_at && Date.parse(b.handled_at) > now - 3 * 864e5).sort((p, q) => Date.parse(q.handled_at) - Date.parse(p.handled_at)).slice(0, 20);
    setQ(wait.length + tellR.length);
    return `<h3>Rezervacijų užklausos${wait.length ? ` <span class="qbadge">${wait.length}</span>` : ''}</h3>
      <p class="m"><small>Svečiai pateikė užklausas restoranams, kurie dar nėra STALAS partneriai. Paskambinkite ar parašykite restoranui, pažymėkite atsakymą ir praneškite svečiui SMS žinute. Svečias atsakymą mato ir skiltyje „Mano vizitai“.</small></p>
      ${tellR.length ? `<h4>Svečias atšaukė patvirtintą rezervaciją</h4>${tellR.map(item).join('')}` : ''}
      ${wait.length ? `<h4>Laukia atsakymo</h4>${wait.map(item).join('')}` : '<p>Naujų užklausų nėra.</p>'}
      ${done.length ? `<h4>Neseniai atsakytos</h4>${done.map(item).join('')}` : ''}
      <p><button onclick="VALD.reqRefresh()">Atnaujinti</button> <small class="m">Sąrašas atsinaujina kas minutę.</small></p>`;
  }
  function setQ(n) { if (n !== ADMQ) { ADMQ = n; if (typeof nav === 'function') nav(); } }
  async function qcount() {
    if (!SB || !ISADM) return;
    const now = new Date().toISOString();
    const [a, b] = await Promise.all([SB.from('booking_requests').select('id', { count: 'exact', head: true }).eq('status', 'requested').gt('want_at', now),
      SB.from('booking_requests').select('id', { count: 'exact', head: true }).eq('status', 'cancelled').eq('informed', false).not('handled_by', 'is', null).gt('want_at', now)]);
    if (!a.error && !b.error) setQ((a.count || 0) + (b.count || 0));
  }
  function qpoll() { if (V.qp) return; qcount(); V.qp = setInterval(() => { if (document.visibilityState === 'visible') qcount(); }, 120000); }
  async function reqRefresh() { const x = $('admq'); if (!x) return; x.innerHTML = await queue(); }
  async function reqSet(id, st) {
    let note = null;
    if (st === 'confirmed') { note = prompt('Pastaba svečiui (neprivaloma), pvz., „Staliukas prie lango, laikomas 15 min.“', ''); if (note === null) return; }
    if (st === 'declined') { note = prompt('Priežastis svečiui (neprivaloma), pvz., „Tą vakarą visi staliukai užimti“', ''); if (note === null) return; }
    V.busy = true;
    try { const { error } = await SB.rpc('admin_set_booking_request', { p_id: id, p_status: st, p_note: note });
      if (error) return toast(lterr(error));
      toast(st === 'confirmed' ? 'Pažymėta: restoranas patvirtino. Dabar praneškite svečiui.' : st === 'declined' ? 'Pažymėta: restoranas negali priimti. Praneškite svečiui.' : 'Pažymėta.');
      await reqRefresh(); }
    finally { V.busy = false; }
  }

  async function admin(el) {
    if (!el) return;
    if (!(await session())) { el.innerHTML = '<h3>Restoranų partneriai</h3><p class="m">Prisijunkite kaip administratorius skiltyje „Restoranui“.</p>'; return; }
    const a = await SB.rpc('is_admin');
    if (!a.data) { el.innerHTML = '<h3>Restoranų partneriai</h3><p class="m">Jūsų paskyra neturi administratoriaus teisių.</p>'; return; }
    const [pr, st, bq] = await Promise.all([SB.rpc('admin_partner_requests'), SB.rpc('admin_stats'), queue()]);
    if (pr.error || st.error) { el.innerHTML = `<p class="err">${esc(lterr(pr.error || st.error))}</p>`; return; }
    const s = st.data, kv = o => Object.entries(o || {}).map(([k, v]) => `${RST[k] || PST[k] || k}: ${v}`).join(', ') || 'nėra';
    clearInterval(V.aq); V.aq = setInterval(() => { const x = $('admq'); if (!x || view != 'adm') { clearInterval(V.aq); return; } if (document.visibilityState === 'visible' && !V.busy) queue().then(h => { const y = $('admq'); if (y && !V.busy) y.innerHTML = h; }); }, 60000);
    el.innerHTML = `<div id="admq">${bq}</div><h3>Platformos suvestinė</h3>
      <div class="line"><span>Partneriai</span><span>${kv(s.partners)}</span></div>
      <div class="line"><span>Rezervacijos per 30 d.</span><span>${kv(s.reservations_30d)}</span></div>
      <div class="line"><span>Išankstiniai užsakymai per 30 d.</span><span>${eur(s.preorders_30d_cents || 0)}</span></div>
      <div class="line"><span>Registruoti vartotojai / klientai be registracijos</span><span>${s.registered_users} / ${s.guest_customers}</span></div>
      <div class="line"><span>Neišsiųsti el. laiškai (siuntimas dar neprijungtas)</span><span>${s.unsent_emails}</span></div>
      <p><button onclick="VALD.anonymize()">Pašalinti kontaktus iš senesnių nei 12 mėn. rezervacijų</button></p>
      <h3>Restoranų partneriai</h3>
      ${pr.data.map(p => `<div class="rv"><div><b>${esc(p.name)}</b>${p.is_test ? ' <span class="badge">TEST</span>' : ''}<br><small>${esc(p.address || 'adresas nenurodytas')}, savininkas: ${esc(p.owner_email || 'nenurodytas')}, užklausa ${dV(p.requested_at)}</small><br><small>${PST[p.status]}${p.reservations_enabled ? ', rezervacijos įjungtos' : ''}</small></div>
        <div class="acts">${p.status !== 'approved' ? `<button class="p" onclick="VALD.setPartner('${p.restaurant_id}','approved')">Patvirtinti</button>` : ''}${p.status === 'pending' ? `<button onclick="VALD.setPartner('${p.restaurant_id}','rejected')">Atmesti</button>` : ''}${p.status === 'approved' ? `<button onclick="VALD.setPartner('${p.restaurant_id}','suspended')">Sustabdyti</button>` : ''}</div></div>`).join('') || '<p class="m">Registracijų dar nėra.</p>'}
      <h3>Paskutiniai veiksmai</h3>${(s.recent || []).map(x => `<div class="line"><span>${esc(x.action)}</span><span>${dV(x.at)} ${tV(x.at)}</span></div>`).join('') || '<p class="m">Nėra.</p>'}`;
  }
  async function anonymize() {
    if (!confirm('Pašalinti vardus, telefonus ir pastabas iš rezervacijų, kurios įvyko daugiau nei prieš 12 mėnesių?')) return;
    const { data, error } = await SB.rpc('anonymize_old_reservations', { p_days: 365 });
    if (error) return toast(lterr(error));
    toast(`Išvalyta rezervacijų: ${data}.`); admin($('admx'));
  }
  async function setPartner(id, st) {
    const q = { approved: 'Patvirtinti šį restoraną?', rejected: 'Atmesti registraciją?', suspended: 'Sustabdyti restoraną? Jo rezervacijos internetu bus išjungtos.' }[st];
    if (!confirm(q)) return;
    const { error } = await SB.rpc('admin_set_partner_status', { p_r: id, p_status: st });
    if (error) return toast(lterr(error));
    toast('Atnaujinta.'); if (window.loadPartners) loadPartners(); admin($('admx'));
  }

  // Grįžus iš patvirtinimo laiško, iškart atidaromas valdymas
  if (/access_token|type=signup|type=recovery/.test(location.hash)) setTimeout(() => { go('kit'); }, 400);
  // Admin skiltis rodoma tik administratoriams
  if (SB) session().then(s => s && SB.rpc('is_admin').then(a => { if (a.data) { if (!ISADM) { ISADM = true; nav(); } qpoll(); } })).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && V.qp) qcount(); });

  return {
    show, signIn, signUp, signOut, claim, admin, setPartner, reqSet, reqRefresh, qcount, anonymize, respond, cancel, order, saveTable, delTable, block, unblock, saveHours, addClosure, delClosure, addItem, saveItem, delItem, saveSet, importFile, importPreview, importRun, photo, unphoto, parseMenu,
    tabTo: k => { V.tab = k; show(); },
    rest: id => { V.rid = id; V.seen = null; show(); },
    setDay: d => { if (d) { V.day = d; render(); } },
    shift: n => { V.day = addDays(V.day || today(), n); render(); },
    week: w => { V.week = w; render(); },
    _V: V, _SB: SB,
  };
})();
