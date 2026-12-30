/* Stundenberechnung. Alle Zeiten intern in Minuten. */
const minuten = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

/* Endet die Arbeit vor oder zur Beginnzeit, geht sie über Mitternacht. */
function dauer(z) {
  if (!z || !z.von || !z.bis) return 0;
  let d = minuten(z.bis) - minuten(z.von);
  if (d <= 0) d += 1440;
  return Math.max(0, d - (Number(z.pause) || 0));
}

/* Ein Tag: Arbeitszeit, Gutschrift (Feiertag/Urlaub/Krank) und Soll.
   Die Gutschrift füllt höchstens bis zum Soll auf. Ein Feiertag geht vor Urlaub und Krankheit. */
function tagWerte(eintrag, planTag, feiertag) {
  const e = eintrag || {}, soll = dauer(planTag), arbeit = dauer(e);
  const art = feiertag ? 'feiertag' : (e.art || 'arbeit');
  const bezahlt = art === 'feiertag' || art === 'urlaub' || art === 'krank';
  const gutschrift = bezahlt ? Math.max(0, soll - arbeit) : 0;
  let hinweis = '';
  if (!!e.von !== !!e.bis) hinweis = 'Beginn oder Ende fehlt';
  else if (arbeit > 600) hinweis = 'mehr als 10 Stunden Arbeitszeit';
  else if (arbeit > 540 && (Number(e.pause) || 0) < 45) hinweis = 'Pause unter 45 Minuten bei mehr als 9 Stunden';
  else if (arbeit > 360 && (Number(e.pause) || 0) < 30) hinweis = 'Pause unter 30 Minuten bei mehr als 6 Stunden';
  return { art, soll, arbeit, gutschrift, hinweis };
}

function summen(werte) {
  const s = { soll: 0, arbeit: 0, gutschrift: 0, feiertagsarbeit: 0, feiertage: 0, urlaub: 0, krank: 0 };
  for (const w of werte) {
    s.soll += w.soll; s.arbeit += w.arbeit; s.gutschrift += w.gutschrift;
    if (w.art === 'feiertag') { s.feiertagsarbeit += w.arbeit; if (w.soll) s.feiertage++; }
    if (w.soll && (w.art === 'urlaub' || w.art === 'krank')) s[w.art] += w.gutschrift / w.soll;
  }
  s.saldo = s.arbeit + s.gutschrift - s.soll;
  return s;
}

const hhmm = m => (m < 0 ? '−' : '') + Math.floor(Math.abs(m) / 60) + ':' + String(Math.abs(m) % 60).padStart(2, '0');

if (typeof module !== 'undefined') module.exports = { dauer, tagWerte, summen, hhmm };
