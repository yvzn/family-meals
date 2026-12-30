/* Run with: node test.js   Checks planning rules and the Google storage script (with a fake Sheet). */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
scripts.forEach(s => new vm.Script(s));
const E = vm.runInThisContext(scripts[0] + ';Engine');

let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const plus = (d, n) => E.isoOf(E.dayNo(d) + n);
const all = start => Object.fromEntries(E.windowKeys(start).map(k => [k, true]));
const fresh = () => ({ meals: E.sampleMeals(), settings: E.cleanSettings({}), days: {} });
const plan = (st, start, wanted) => { const days = E.generate(st, start, wanted || all(start), rnd); Object.assign(st.days, days); return days; };
assert.equal(E.weekday(E.dayNo('2027-01-04')), 0); assert.equal(E.weekday(E.dayNo('2027-01-03')), 6);

/* 15 families x 20 plans of 7 days, starting on every weekday, one after the other */
const n = {}; let plans = 0, empty = 0; const used = {}, ms = Date.now();
for (let f = 0; f < 15; f++) {
  const st = fresh(); let d = plus('2027-01-04', f);
  for (let i = 0; i < 20; i++, d = plus(d, 7)) {
    const days = plan(st, d), ctx = E.context(st, d), p = E.planOf(st, d); plans++;
    assert.deepEqual(Object.keys(days), [0, 1, 2, 3, 4, 5, 6].map(x => plus(d, x)));
    let fish = 0, meat = 0;
    ctx.keys.forEach(k => {
      const m = ctx.byId[p[k]], wd = E.weekday(E.dayOf(k)); if (!m) { empty++; return; }
      if (E.slotOf(k) === 'D' && wd === 0) assert.equal(m.group, 'pâtes');
      if (E.slotOf(k) === 'D' && wd === 5) assert.equal(m.group, 'pizza');
      used[m.name] = (used[m.name] || 0) + 1;
      if (m.protein === 'fish') fish++; if (m.protein === 'meat') meat++;
      E.issues(ctx, k, m, p).forEach(x => { n[x.name] = (n[x.name] || 0) + 1; if (x.strict) assert.fail(d + k + m.name + x.text); });
    });
    if (fish < 2) n.lowFish = (n.lowFish || 0) + 1;
    if (meat > 4) n.highMeat = (n.highMeat || 0) + 1;
  }
}
console.log(plans + ' plans, ' + ((Date.now() - ms) / plans).toFixed(0) + ' ms each, empty slots: ' + empty, n);
console.log('least used:', E.sampleMeals().map(m => [used[m.name] || 0, m.name]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(x => x.join(' ')).join(', '));
assert.equal(empty, 0); assert.equal(Object.keys(used).length, E.sampleMeals().length, 'every meal gets used');

/* replanning from the next day keeps today and locked meals, replaces the rest */
{ const st = fresh(); plan(st, '2027-01-06'); const before = JSON.parse(JSON.stringify(st.days));
  st.days['2027-01-08'].D.locked = true; const kept = st.days['2027-01-08'].D.name;
  plan(st, '2027-01-07');
  assert.deepEqual(st.days['2027-01-06'], before['2027-01-06']); assert.equal(st.days['2027-01-08'].D.name, kept);
  assert(st.days['2027-01-13']); assert.notDeepEqual(st.days, before); }
/* a lunch already eaten stays, unticked slots vanish, paused meals are skipped, free text is kept */
{ const st = fresh(), d = '2027-01-06', k = E.dayNo(d);
  st.meals.find(m => m.name === 'Soupe de potiron').active = false;
  for (let i = 0; i < 60; i++) {
    st.days = { [d]: { L: { mealId: 'm-lasagnes', name: 'Lasagnes', locked: false } }, '2027-01-07': { L: { mealId: '', name: 'Restes', locked: true }, D: { mealId: '', name: 'X', locked: false } } };
    const r = E.generate(st, d, { ...all(d), [k + 'L']: 'keep', [(k + 1) + 'D']: false }, rnd);
    assert.equal(r[d].L.name, 'Lasagnes'); assert.equal(r['2027-01-07'].L.name, 'Restes'); assert(!r['2027-01-07'].D);
    assert.notEqual(st.meals.find(m => m.id === r[d].D.mealId).type, 'carbs', 'dinner balances the lunch already eaten');
    assert(!Object.values(r).some(x => Object.values(x).some(s => s.name === 'Soupe de potiron')));
  } }
/* second meal: kept when locked, wiped when not, and only a kept one blocks repeats */
{ const st = fresh(), d = '2027-01-06', k = E.dayNo(d), alt = { mealId: 'm-pumpkin', name: 'Soupe de potiron' };
  alt.mealId = st.meals.find(m => m.name === alt.name).id;
  for (const locked of [true, false]) { let again = 0;
    for (let i = 0; i < 40; i++) {
      st.days = { [d]: { D: { mealId: 'm-lasagnes', name: 'Lasagnes', locked, alt } } };
      const r = E.generate(st, d, all(d), rnd);
      assert.deepEqual(r[d].D.alt, locked ? alt : undefined);
      again += Object.values(r).some(x => Object.values(x).some(s => s.mealId === alt.mealId));
    }
    assert(locked ? again === 0 : again > 0, 'repeats of the second meal: ' + again); }
  st.days = { [d]: { D: { mealId: '', name: 'X', locked: true, alt } } };
  assert(!E.generate(st, d, { ...all(d), [k + 'D']: false }, rnd)[d].D, 'an unticked split slot goes away');
  const c = E.context(st, '2027-01-07'); assert(E.issues(c, (k + 1) + 'D', c.byId[alt.mealId], {}).some(x => x.name === 'repeat')); }
/* yesterday's meal, from another plan, counts as a repeat */
{ const st = fresh(); st.days['2027-01-05'] = { D: { mealId: 'm-pizza-margherita', name: '', locked: false } };
  const c = E.context(st, '2027-01-06'); assert(E.issues(c, E.dayNo('2027-01-06') + 'D', c.byId['m-pizza-margherita'], {}).some(x => x.name === 'repeat')); }
/* changing Monday pasta never offers lasagne (long cooking), but a fixed lasagne is respected */
{ const st = fresh(), d = '2027-01-04', c = E.context(st, d);
  st.meals.find(m => m.name === 'Lasagnes').group = 'pâtes';
  for (let i = 0; i < 200; i++) assert.notEqual(E.pick(c, E.dayNo(d) + 'D', {}, { 'm-pates-au-pesto': 1 }, rnd).name, 'Lasagnes');
  st.settings.fixed = [{ day: 0, slot: 'D', kind: 'meal', value: 'm-lasagnes' }];
  assert.equal(E.generate(st, d, all(d), rnd)[d].D.name, 'Lasagnes'); }
/* accents do not matter in groups */
{ const st = fresh(), d = '2027-01-04'; st.meals.forEach(m => { if (m.group === 'pâtes') m.group = 'pates'; });
  assert(E.generate(st, d, all(d), rnd)[d].D.name); }
/* tiny or empty lists do not crash */
{ const st = fresh(), d = '2027-01-04'; st.meals = []; assert.equal(E.generate(st, d, all(d), rnd)[d].L.name, ''); }
/* Google script against a fake Sheet */
const tabs = {};
const mk = () => { const s = { d: [], max: 1000, getLastRow: () => { let i = s.d.length; while (i && s.d[i - 1].every(c => c === '')) i--; return i; }, getMaxRows: () => s.max,
  insertRowsAfter: (a, c) => { s.max += c; }, setFrozenRows() {}, getDataRange: () => ({ getDisplayValues: () => s.d.slice(0, s.getLastRow()).map(r => r.slice()) }),
  getRange: (r, c, h, wd) => { assert(r + h - 1 <= s.max, 'out of bounds'); const o = { setNumberFormat: () => o, setValues: v => { assert.equal(v.length, h); v.forEach((x, i) => { assert.equal(x.length, wd); s.d[r - 1 + i] = x.slice(); }); }, clearContent: () => { for (let i = 0; i < h; i++) s.d[r - 1 + i] = Array(wd).fill(''); } }; return o; } }; return s; };
const book = { getSheetByName: x => tabs[x] || null, insertSheet: x => tabs[x] = mk() };
const G = vm.createContext({ SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } });
vm.runInContext(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8'), G);
const load = () => JSON.parse(G.loadData()), save = c => G.saveChanges(JSON.stringify(c));
const clean = d => JSON.parse(JSON.stringify({ meals: E.cleanMeals(d.meals), settings: E.cleanSettings(d.settings), days: E.cleanDays(d.days) }));
assert.equal(load().meals, undefined);
/* a Sheet made before second meals existed still loads */
tabs.Planning = mk(); tabs.Planning.d = [['date', 'slot', 'meal', 'locked', 'mealId'], ['2027-01-04', 'Lunch', 'A', 'yes', 'a']];
assert.deepEqual(E.cleanDays(load().days), { '2027-01-04': { L: { mealId: 'a', name: 'A', locked: true } } });
save({ days: { '2027-01-05': { D: { mealId: 'b', name: 'B', locked: true, alt: { mealId: '', name: 'Nuggets' } } } } });
assert.deepEqual(E.cleanDays(load().days), { '2027-01-04': { L: { mealId: 'a', name: 'A', locked: true } }, '2027-01-05': { D: { mealId: 'b', name: 'B', locked: true, alt: { mealId: '', name: 'Nuggets' } } } });
const st = fresh(); let d = '2027-01-04';
for (let i = 0; i < 90; i++, d = plus(d, 7)) plan(st, d, { ...all(d), [E.dayNo(d) + 'L']: i % 2 > 0 });
st.meals[3].active = false; st.meals[4].name = '=Mum\'s "best"';
save({ ...st, replaceDays: true }); assert.deepEqual(clean(load()), clean(st));
delete st.days['2027-01-12'].L; save({ days: { '2027-01-12': st.days['2027-01-12'] } }); assert.deepEqual(clean(load()), clean(st));
delete st.days['2027-01-13']; save({ days: { '2027-01-13': {} } }); assert.deepEqual(clean(load()), clean(st));
st.meals.splice(5, 3); save({ meals: st.meals }); assert.deepEqual(clean(load()), clean(st));
save({ meals: [] }); assert.deepEqual(load().meals, []);
tabs.Meals.d.splice(1, 99, ['Hand typed', '', 'Veg', '', 'Soup', '', '', '', '']);
assert.deepEqual(clean(load()).meals[0], { id: 'm-hand-typed', name: 'Hand typed', when: 'both', type: 'veg', protein: 'none', group: 'soup', long: false, freq: 'normal', active: true });
console.log('all checks passed');
