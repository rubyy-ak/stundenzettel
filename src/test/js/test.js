// Start: node --test src/test/js/test.js
const test = require('node:test'), assert = require('node:assert');
const { ostersonntag, feiertage, LAENDER } = require('../../main/resources/static/feiertage.js');
const { dauer, tagWerte, summen, hhmm } = require('../../main/resources/static/rechnen.js');
const plan = { von: '08:00', bis: '16:30', pause: 30 };

test('Ostern', () => {
  for (const d of ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2038-04-25'])
    assert.equal(ostersonntag(+d.slice(0, 4)), d);
});
test('Anzahl Feiertage je Land 2027', () => {
  const soll = { BW: 12, BY: 12, BE: 10, BB: 12, HB: 10, HH: 10, HE: 10, MV: 11, NI: 10, NW: 11, RP: 11, SL: 12, SN: 11, ST: 11, SH: 10, TH: 11 };
  for (const l in LAENDER) assert.equal(Object.keys(feiertage(2027, l)).length, soll[l], l);
});
test('Bewegliche und regionale Feiertage', () => {
  assert.equal(feiertage(2027, 'BE')['2027-05-06'], 'Christi Himmelfahrt');
  assert.equal(feiertage(2027, 'BE')['2027-05-17'], 'Pfingstmontag');
  assert.equal(feiertage(2026, 'SN')['2026-11-18'], 'Buß- und Bettag');
  assert.ok(!feiertage(2027, 'BY')['2027-08-15']);
  assert.ok(feiertage(2027, 'BY', ['himmelfahrt'])['2027-08-15']);
  assert.match(feiertage(2008, 'BE')['2008-05-01'], /Arbeit \/ Christi/);
});
test('Stunden', () => {
  assert.equal(dauer(plan), 480);
  assert.equal(dauer({ von: '22:00', bis: '06:00', pause: 30 }), 450);
  assert.equal(dauer({ von: '08:00' }), 0);
  assert.equal(hhmm(-90), '−1:30');
});
test('Feiertag wird gutgeschrieben, geht vor Urlaub, nicht am freien Tag', () => {
  assert.equal(tagWerte(undefined, plan, 'x').gutschrift, 480);
  assert.equal(tagWerte({ art: 'urlaub' }, plan, 'x').art, 'feiertag');
  assert.equal(tagWerte(undefined, {}, 'x').gutschrift, 0);
  const s = summen([tagWerte({ von: '08:00', bis: '12:00' }, plan, 'x'), tagWerte({ art: 'urlaub' }, plan), tagWerte({ art: 'frei' }, plan)]);
  assert.deepEqual([s.arbeit, s.gutschrift, s.feiertagsarbeit, s.urlaub, s.saldo], [240, 720, 240, 1, -480]);
});
test('Pausenhinweis', () => {
  assert.match(tagWerte({ von: '08:00', bis: '16:00', pause: 0 }, plan).hinweis, /30/);
  assert.equal(tagWerte(plan, plan).hinweis, '');
});
test('Eingaben', () => {
  const { zeitLesen, datumLesen, monatLesen } = require('../../main/resources/static/eingabe.js');
  assert.deepEqual(['8', '830', '0830', '16:30', '7.05', ' ', '24', '8:75', 'abc'].map(zeitLesen), ['08:00', '08:30', '08:30', '16:30', '07:05', '', null, null, null]);
  assert.deepEqual(['1.5.27', '24.12.2026', '31.02.2027', '2027-01-01'].map(datumLesen), ['2027-05-01', '2026-12-24', null, null]);
  assert.deepEqual(['1.2027', '12.2026', '13.2026', '2027'].map(monatLesen), ['2027-01', '2026-12', null, null]);
});
