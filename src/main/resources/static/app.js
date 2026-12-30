'use strict';
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const TAGE_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const ARTEN = { arbeit: 'Arbeit', urlaub: 'Urlaub', krank: 'Krank', frei: 'Frei' };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const heute = new Date();
const jetzt = `${heute.getFullYear()}-${String(heute.getMonth() + 1).padStart(2, '0')}`;

/* personen: [{id, name, nr, regeln: [{ab, ort, land, regional, plan}]}]
   eintraege: {personId: {datum: {art, von, bis, pause, ort, notiz}}}   (ort leer = Arbeitsort des Mitarbeiters)   betrieb: {datum: name}
   firma: {name, adresse, logo, unterschrift}   (logo als PNG-Daten-URL) */
const LEER = () => ({ personen: [], eintraege: {}, betrieb: {}, firma: {} });
let db = LEER(), monat = jetzt, aktiv = null, bearbeitet = null, archivOffen = false;

function pruefen(d) {
  const tag = /^\d{4}-\d{2}-\d{2}$/, obj = x => x && typeof x === 'object' && !Array.isArray(x);
  const ok = obj(d) && Array.isArray(d.personen) && obj(d.eintraege) && obj(d.betrieb) &&
    d.personen.every(p => obj(p) && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.regeln) && p.regeln.length &&
      p.regeln.every(r => /^\d{4}-\d{2}$/.test(r.ab) && LAENDER[r.land] && Array.isArray(r.regional) && Array.isArray(r.plan) && r.plan.length === 7)) &&
    Object.values(d.eintraege).every(e => obj(e) && Object.entries(e).every(([k, v]) => tag.test(k) && obj(v))) &&
    Object.keys(d.betrieb).every(k => tag.test(k));
  if (!ok) throw new Error('Format');
  const f = obj(d.firma) ? d.firma : {};
  const firma = { name: String(f.name || ''), adresse: String(f.adresse || ''), logo: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(f.logo) ? f.logo : '', unterschrift: f.unterschrift === true };
  return { personen: d.personen, eintraege: d.eintraege, betrieb: d.betrieb, firma };
}
/* Immer nur eine Speicherung gleichzeitig, danach folgt der neueste Stand. */
let speichert = null, nochmal = false;
function speichern() {
  if (speichert) { nochmal = true; return speichert; }
  speichert = (async () => {
    try {
      do { nochmal = false; await anfrage('PUT', 'data', db); } while (nochmal);
    } catch (f) {
      if (f.status === 401) kontoAnsicht('login', 'Die Anmeldung ist abgelaufen. Die letzte Änderung wurde nicht gespeichert.');
      else melden('Nicht gespeichert: ' + f.message);
    } finally { speichert = null; }
  })();
  return speichert;
}
let meldeTimer;
function melden(t) { $('#meldung').textContent = t; clearTimeout(meldeTimer); meldeTimer = setTimeout(() => $('#meldung').textContent = '', 6000); }

const person = id => db.personen.find(p => p.id === id);
const regel = (p, m) => p.regeln.filter(r => r.ab <= m).at(-1) || p.regeln[0];
const ortText = r => [r.ort, LAENDER[r.land]].filter(Boolean).map(esc).join(', ');
const eintraege = p => db.eintraege[p.id] ||= {};
const deutsch = t => t.split('-').reverse().join('.');
const monatName = m => datum(m + '-01').toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monatPlus = (m, n) => { const d = datum(m + '-01'); d.setUTCMonth(d.getUTCMonth() + n); return iso(d).slice(0, 7); };
/* Ruft den Server auf und zeigt Fehler unten im Fenster */
const versuchen = async f => { try { return await f(); } catch (e) { melden(e.message); } };
const zahl = n => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

function freieTage(p, m) {
  const r = regel(p, m), alle = feiertage(+m.slice(0, 4), r.land, r.regional);
  for (const [t, n] of Object.entries(db.betrieb)) alle[t] = alle[t] ? alle[t] + ' / ' + n : n;
  return alle;
}
function monatsTage(p, m) {
  const frei = freieTage(p, m), r = regel(p, m), e = db.eintraege[p.id] || {}, liste = [];
  for (let t = m + '-01'; t.slice(0, 7) === m; t = plusTage(t, 1)) {
    const wt = datum(t).getUTCDay();
    liste.push({ t, wt, name: frei[t], plan: r.plan[wt], e: e[t] || {}, w: tagWerte(e[t], r.plan[wt], frei[t]) });
  }
  return liste;
}

/* ---------- Anzeige ---------- */
function summenHtml(tage) {
  const s = summen(tage.map(x => x.w));
  const f = [['Soll', hhmm(s.soll)], ['Arbeitszeit', hhmm(s.arbeit)], ['Gutschrift', hhmm(s.gutschrift)], ['Saldo', hhmm(s.saldo)],
    ['Feiertage an Arbeitstagen', s.feiertage], ['Urlaubstage', zahl(s.urlaub)], ['Krankheitstage', zahl(s.krank)]];
  if (s.feiertagsarbeit) f.push(['Feiertagsarbeit', hhmm(s.feiertagsarbeit)]);
  return `<dl class="summen">${f.map(([a, b]) => `<div${a === 'Saldo' && s.saldo ? ` class="${s.saldo < 0 ? 'minus' : 'plus'}"` : ''}><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
}
const heutigerTag = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const heuteAttr = t => t === heutigerTag() ? ' data-heute' : '';
/* Kreis mit Anfangsbuchstaben. Die Farbe richtet sich nach der Reihenfolge der Mitarbeiter. */
function initialen(p) {
  const teile = p.name.trim().split(/\s+/), text = [teile[0], teile.length > 1 ? teile.at(-1) : ''].map(x => [...x][0] || '').join('');
  return `<span class="initialen f${db.personen.indexOf(p) % 6}" aria-hidden="true">${esc(text.toLocaleUpperCase('de'))}</span>`;
}
const klasse = x => x.name ? 'feiertag' : x.w.art !== 'arbeit' ? x.w.art : x.w.arbeit ? 'arbeit' : x.w.soll ? 'offen' : 'wochenende';
const LEGENDE = { arbeit: 'Arbeit', feiertag: 'Feiertag', urlaub: 'Urlaub', krank: 'Krank', frei: 'Frei', offen: 'Noch offen' };
/* Monatsübersicht: ein Feld pro Tag, Klick springt zur Zeile */
function streifenHtml(tage) {
  const s = summen(tage.map(x => x.w)), prozent = s.soll ? Math.round((s.arbeit + s.gutschrift) / s.soll * 100) : 0;
  return `<div class="streifen">${tage.map(x => `<button class="${klasse(x)}" data-tag="${x.t}"${heuteAttr(x.t)} title="${deutsch(x.t)}: ${esc(x.name || LEGENDE[klasse(x)] || 'Arbeitsfrei')}${x.w.arbeit ? ', ' + hhmm(x.w.arbeit) + ' Std.' : ''}"><i class="saeule"><i style="height:${Math.min(100, Math.round((x.w.arbeit || x.w.gutschrift) / 6))}%"></i></i><span>${TAGE[x.wt]}</span>${+x.t.slice(8)}</button>`).join('')}</div>
  <div class="unterzeile"><ul class="legende">${Object.entries(LEGENDE).map(([k, v]) => `<li><i class="${k}"></i>${v}</li>`).join('')}</ul>
  <div class="erfuellt"><span>${prozent} % vom Soll</span><div class="balken"><div style="width:${Math.min(100, prozent)}%"></div></div></div></div>`;
}
const ftHtml = tage => tage.filter(x => x.name).map(x => `<li><b>${TAGE[x.wt]} ${deutsch(x.t).slice(0, 6)}</b>${esc(x.name)}</li>`).join('');
const artText = x => x.w.soll || x.w.arbeit ? 'Arbeit' : 'Arbeitsfrei';
function hinweisHtml(tage) {
  const h = tage.filter(x => x.w.hinweis);
  return h.length ? `<div class="hinweise">Bitte prüfen:<ul>${h.map(x => `<li>${deutsch(x.t)}: ${x.w.hinweis}</li>`).join('')}</ul></div>` : '';
}
const FUSS = tage => { const s = summen(tage.map(x => x.w)); return [s.arbeit, s.gutschrift, s.soll].map(v => `<td class="zahl">${hhmm(v)}</td>`).join(''); };

/* Vorschläge: alle bisher verwendeten Arbeitsorte */
const orte = () => [...new Set(['Homeoffice', ...db.personen.flatMap(p => p.regeln.map(r => r.ort)),
  ...Object.values(db.eintraege).flatMap(e => Object.values(e).map(x => x.ort))].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));

function zeigen() {
  if (!person(aktiv)) aktiv = db.personen[0]?.id;
  const p = person(aktiv);
  $('#liste').innerHTML = db.personen.map(x => `<button data-id="${esc(x.id)}" ${x.id === aktiv && !archivOffen ? 'aria-current="true"' : ''}>${initialen(x)}<span>${esc(x.name)}</span></button>`).join('');
  $('#alle').hidden = !p;
  $('#archiv').toggleAttribute('aria-current', archivOffen);
  if (archivOffen) return archivZeigen();
  if (!p) {
    $('#main').innerHTML = `<div class="leer"><h2>Noch keine Mitarbeiter</h2><p>Lege den ersten Mitarbeiter mit Bundesland und Regelarbeitszeit an. Die Feiertage sind danach in jedem Monat automatisch eingetragen.</p><button class="haupt" data-a="neu">Mitarbeiter hinzufügen</button></div>`;
    return;
  }
  const tage = monatsTage(p, monat), r = regel(p, monat), ft = ftHtml(tage);
  $('#main').innerHTML = `
  <div class="kopf">${initialen(p)}<div class="wer"><h2>${esc(p.name)}</h2><p>${p.nr ? 'Personalnr. ' + esc(p.nr) + ', ' : ''}${ortText(r)}</p></div>
    <div class="monat"><button data-a="zurueck" aria-label="Vorheriger Monat">‹</button><strong>${monatName(monat)}</strong><button data-a="vor" aria-label="Nächster Monat">›</button><button data-a="heute">Aktueller Monat</button></div></div>
  <div class="aktionen"><button class="haupt" data-a="fuellen">Regelzeiten eintragen</button><button data-a="abwesend">Abwesenheit eintragen</button>
    <button data-a="drucken">PDF erstellen</button><button data-a="bearbeiten">Mitarbeiter bearbeiten</button><button data-a="leeren">Monat leeren</button></div>
  <div class="ftliste"><strong>Feiertage im ${monatName(monat)}</strong>${ft ? `<ul>${ft}</ul>` : '<span>Keine Feiertage in diesem Monat</span>'}</div>
  <div id="streifen">${streifenHtml(tage)}</div>
  <div id="summen">${summenHtml(tage)}</div><div id="hinweise">${hinweisHtml(tage)}</div>
  <div class="rolle"><table class="zettel"><thead><tr><th>Tag</th><th>Art</th><th>Beginn</th><th>Ende</th><th>Pause (Min.)</th><th class="zahl">Arbeitszeit</th><th class="zahl">Gutschrift</th><th class="zahl">Soll</th><th>Arbeitsort</th><th>Bemerkung</th></tr></thead><tbody>
  ${tage.map(x => { const l = f => `aria-label="${f} ${deutsch(x.t)}"`; return `<tr data-t="${x.t}"${heuteAttr(x.t)} class="${klasse(x)}"><td>${TAGE[x.wt]} ${deutsch(x.t).slice(0, 6)}</td>
    <td class="art">${x.name ? esc(x.name) : `<select name="art" ${l('Art')}>${Object.entries(ARTEN).map(([k, v]) => `<option value="${k}" ${x.w.art === k ? 'selected' : ''}>${k === 'arbeit' ? artText(x) : v}</option>`).join('')}</select>`}</td>
    <td><input class="zeit" maxlength="5" placeholder="--:--" name="von" value="${esc(x.e.von)}" ${l('Beginn')}></td><td><input class="zeit" maxlength="5" placeholder="--:--" name="bis" value="${esc(x.e.bis)}" ${l('Ende')}></td>
    <td><input type="number" name="pause" min="0" max="600" value="${esc(x.e.pause)}" ${l('Pause')}></td>
    <td class="zahl" data-w="arbeit">${hhmm(x.w.arbeit)}</td><td class="zahl" data-w="gutschrift">${hhmm(x.w.gutschrift)}</td><td class="zahl">${hhmm(x.w.soll)}</td>
    <td><input name="ort" list="orte" maxlength="60" value="${esc(x.e.ort)}" placeholder="${x.w.soll && x.w.art === 'arbeit' ? esc(r.ort) : ''}" ${l('Arbeitsort')}></td>
    <td><input name="notiz" maxlength="120" value="${esc(x.e.notiz)}" ${l('Bemerkung')}></td></tr>`; }).join('')}
  </tbody><tfoot><tr id="fuss"><th colspan="5">Summe</th>${FUSS(tage)}<td colspan="2"></td></tr></tfoot></table></div>
  <datalist id="orte">${orte().map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
}

/* Nur berechnete Felder erneuern, damit der Cursor beim Tippen stehen bleibt. */
function neuRechnen() {
  const tage = monatsTage(person(aktiv), monat);
  $('#summen').innerHTML = summenHtml(tage);
  $('#hinweise').innerHTML = hinweisHtml(tage);
  $('#streifen').innerHTML = streifenHtml(tage);
  $('#fuss').innerHTML = `<th colspan="5">Summe</th>${FUSS(tage)}<td colspan="2"></td>`;
  for (const x of tage) {
    const tr = $(`tr[data-t="${x.t}"]`), option = tr.querySelector('option[value=arbeit]');
    for (const k of ['arbeit', 'gutschrift']) tr.querySelector(`[data-w=${k}]`).textContent = hhmm(x.w[k]);
    tr.className = klasse(x);
    if (option) option.textContent = artText(x);
  }
}

/* ---------- Aktionen ---------- */
function fuellen(p) {
  const e = eintraege(p); let n = 0;
  for (const x of monatsTage(p, monat)) {
    if (x.name || !x.w.soll || x.e.von || x.e.bis || x.w.art !== 'arbeit') continue;
    e[x.t] = { ...x.e, art: 'arbeit', von: x.plan.von, bis: x.plan.bis, pause: x.plan.pause }; n++;
  }
  return n;
}
const gefuellt = n => melden(n ? `${n} Arbeitstage eingetragen, Feiertage ausgelassen.` : 'Keine offenen Arbeitstage in diesem Monat.');

/* Fertig berechnete Angaben für das PDF. Gezeichnet wird es vom Server. */
function blatt(p) {
  const tage = monatsTage(p, monat), r = regel(p, monat), s = summen(tage.map(x => x.w));
  return {
    employeeId: p.id, name: p.name, number: p.nr || '', place: [r.ort, LAENDER[r.land]].filter(Boolean).join(', '),
    weeklyHours: hhmm(r.plan.reduce((a, x) => a + dauer(x), 0)), work: hhmm(s.arbeit), credit: hhmm(s.gutschrift),
    rows: tage.map(x => ({
      weekday: TAGE[x.wt], day: deutsch(x.t).slice(0, 6), start: x.e.von || '', end: x.e.bis || '',
      pause: x.w.arbeit ? String(x.e.pause || 0) : '', work: x.w.arbeit ? hhmm(x.w.arbeit) : '', credit: x.w.gutschrift ? hhmm(x.w.gutschrift) : '',
      place: x.w.arbeit ? x.e.ort || r.ort || '' : '',
      // Grund für freie Tage steht in der Bemerkung, Tage ohne Arbeit sind grau
      remark: [x.name ? 'Feiertag: ' + x.name : x.w.art !== 'arbeit' ? ARTEN[x.w.art] : '', x.e.notiz].filter(Boolean).join(', '),
      grey: !x.w.arbeit && klasse(x) !== 'offen'
    }))
  };
}
const drucken = personen => versuchen(async () => {
  const f = db.firma;
  melden('PDF wird erstellt …');
  await anfrage('POST', 'pdf', { month: monat, company: { name: f.name || '', address: f.adresse || '', logo: f.logo || '', signature: !!f.unterschrift }, sheets: personen.map(blatt) });
  melden('PDF geöffnet und im Archiv gespeichert.');
});

/* ---------- Archiv ---------- */
async function archivZeigen() {
  const pdfs = await versuchen(() => anfrage('GET', 'pdf'));
  if (!archivOffen || !pdfs) return;
  const monate = {};
  const zeile = (m, id, name) => (monate[m] ||= {})[id] ||= { name };
  for (const p of db.personen) for (const t of Object.keys(db.eintraege[p.id] || {})) zeile(t.slice(0, 7), p.id, p.name);
  for (const d of pdfs) zeile(d.month, d.employeeId, d.employeeName).pdf = d;
  const liste = Object.keys(monate).sort().reverse();
  $('#main').innerHTML = `<div class="kopf"><div class="wer"><h2>Archiv</h2><p>Alle Monate mit Einträgen, der neueste zuerst</p></div></div>
  ${liste.length ? '' : '<p>Noch keine Stundenzettel. Sobald du Zeiten einträgst, erscheint der Monat hier.</p>'}
  ${liste.map(m => `<section class="archivmonat"><h3>${monatName(m)}</h3><table><tbody>${Object.entries(monate[m]).sort((a, b) => a[1].name.localeCompare(b[1].name, 'de')).map(([id, z]) => `<tr><td>${esc(z.name)}</td>
    <td class="leise">${z.pdf ? 'PDF vom ' + new Date(z.pdf.createdAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'Noch kein PDF'}</td>
    <td class="rechts">${z.pdf ? `<button class="klein" data-pdf="${z.pdf.id}">PDF öffnen</button>` : ''} <button class="klein" data-monat="${m}" data-person="${esc(id)}">Bearbeiten</button></td></tr>`).join('')}</tbody></table></section>`).join('')}`;
}
$('#archiv').onclick = () => { archivOffen = true; zeigen(); };

$('#main').addEventListener('click', async ev => {
  const tag = ev.target.closest('[data-tag]')?.dataset.tag;
  if (tag) { const tr = $(`tr[data-t="${tag}"]`); tr.scrollIntoView({ block: 'center' }); tr.querySelector('[name=von]').focus({ preventScroll: true }); return; }
  const { pdf, monat: m, person: id } = ev.target.dataset;
  if (pdf) return versuchen(() => anfrage('POST', `pdf/${pdf}/open`));
  if (m) { archivOffen = false; monat = m; aktiv = id; return zeigen(); }
  const a = ev.target.closest('[data-a]')?.dataset.a, p = person(aktiv);
  if (!a) return;
  if (a === 'neu') return personDialog();
  if (a === 'zurueck' || a === 'vor' || a === 'heute') {
    monat = a === 'heute' ? jetzt : monatPlus(monat, a === 'vor' ? 1 : -1);
    zeigen(); $(`[data-a=${a}]`).focus();
  }
  if (a === 'fuellen') { const n = fuellen(p); speichern(); zeigen(); gefuellt(n); }
  if (a === 'abwesend') { const f = $('#dlgAbwesend form'); f.reset(); f.von.value = f.bis.value = deutsch(monat + '-01'); $('#dlgAbwesend .fehler').textContent = ''; $('#dlgAbwesend').showModal(); }
  if (a === 'drucken') drucken([p]);
  if (a === 'bearbeiten') personDialog(p);
  if (a === 'leeren' && await fragen(`Alle Einträge von ${p.name} im ${monatName(monat)} löschen?`, 'Löschen')) {
    for (const t of Object.keys(eintraege(p))) if (t.startsWith(monat)) delete eintraege(p)[t];
    speichern(); zeigen();
  }
});
$('#main').addEventListener('change', ev => {
  const f = ev.target, t = f.closest('tr')?.dataset.t;
  if (!t) return;
  const alle = eintraege(person(aktiv)), e = alle[t] ||= {};
  if (f.classList.contains('zeit')) {
    const z = zeitLesen(f.value);
    if (z === null) { f.value = e[f.name] || ''; melden('Uhrzeit bitte wie 08:00 eingeben.'); return; }
    f.value = z;
  }
  if (f.name === 'pause') { f.value = f.value === '' ? '' : Math.min(600, Math.max(0, Math.round(f.value) || 0)); }
  e[f.name] = f.value;
  if (f.name === 'art' && f.value !== 'arbeit') { delete e.von; delete e.bis; delete e.pause; delete e.ort; }
  if (!e.von && !e.bis && !e.pause && !e.notiz && !e.ort && (!e.art || e.art === 'arbeit')) delete alle[t];
  speichern();
  if (f.name === 'art') { zeigen(); $(`tr[data-t="${t}"] [name=art]`).focus(); } else neuRechnen();
});
$('#liste').addEventListener('click', ev => { const id = ev.target.dataset.id; if (id) { archivOffen = false; aktiv = id; zeigen(); } });
$('#neu').onclick = () => personDialog();
$('#alleFuellen').onclick = () => { const n = db.personen.reduce((s, p) => s + fuellen(p), 0); speichern(); archivOffen = false; zeigen(); gefuellt(n); };
$('#alleDrucken').onclick = () => drucken(db.personen);
document.querySelectorAll('[data-zu]').forEach(b => b.onclick = () => b.closest('dialog').close());

/* ---------- Mitarbeiter ---------- */
const pf = $('#dlgPerson form');
pf.land.innerHTML = Object.entries(LAENDER).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('.plan tbody').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => `<tr data-i="${i}"><td>${TAGE_LANG[i]}</td><td><input class="zeit" maxlength="5" placeholder="--:--" data-f="von" aria-label="Beginn ${TAGE_LANG[i]}"></td><td><input class="zeit" maxlength="5" placeholder="--:--" data-f="bis" aria-label="Ende ${TAGE_LANG[i]}"></td><td><input type="number" min="0" max="600" data-f="pause" aria-label="Pause ${TAGE_LANG[i]}"></td><td class="std"></td></tr>`).join('');

function planLesen() {
  const plan = [];
  for (const tr of document.querySelectorAll('.plan tbody tr')) {
    const f = k => tr.querySelector(`[data-f=${k}]`).value;
    plan[tr.dataset.i] = { von: zeitLesen(f('von')) ?? '?', bis: zeitLesen(f('bis')) ?? '?', pause: Number(f('pause')) || 0 };
    const x = plan[tr.dataset.i];
    if (x.von === '?' || x.bis === '?') { tr.querySelector('.std').textContent = '–'; continue; }
    tr.querySelector('.std').textContent = hhmm(dauer(x));
  }
  $('#wochensumme').textContent = hhmm(plan.reduce((s, x) => s + (x.von === '?' || x.bis === '?' ? 0 : dauer(x)), 0));
  return plan;
}
function regionalZeigen(gewaehlt = []) {
  const o = REGIONAL[pf.land.value];
  $('#regional').hidden = !o;
  $('#regional div').innerHTML = Object.entries(o || {}).map(([k, v]) => `<label><input type="checkbox" value="${k}" ${gewaehlt.includes(k) ? 'checked' : ''}> ${v}</label>`).join('');
}
function personDialog(p) {
  bearbeitet = p || null;
  const letzte = db.personen.at(-1), std = { von: '08:00', bis: '16:30', pause: 30 };
  const r = p ? regel(p, monat) : { ort: letzte ? regel(letzte, monat).ort : '', land: letzte ? regel(letzte, monat).land : 'BE', regional: letzte ? regel(letzte, monat).regional : [], plan: [{}, std, std, std, std, std, {}] };
  $('#personTitel').textContent = p ? 'Mitarbeiter bearbeiten' : 'Mitarbeiter hinzufügen';
  pf.name.value = p?.name || ''; pf.nr.value = p?.nr || ''; pf.ort.value = r.ort || ''; pf.land.value = r.land; pf.ab.value = deutsch(monat);
  for (const tr of document.querySelectorAll('.plan tbody tr')) for (const i of tr.querySelectorAll('input')) i.value = r.plan[tr.dataset.i][i.dataset.f] || '';
  $('#dlgPerson .fehler').textContent = '';
  $('#personLoeschen').hidden = !p;
  regionalZeigen(r.regional); planLesen();
  $('#dlgPerson').showModal();
}
pf.land.onchange = () => regionalZeigen();
$('.plan').addEventListener('input', planLesen);
$('.plan').addEventListener('change', ev => { if (ev.target.classList.contains('zeit')) ev.target.value = zeitLesen(ev.target.value) ?? ev.target.value; });
pf.onsubmit = ev => {
  ev.preventDefault();
  const plan = planLesen(), name = pf.name.value.trim(), fehler = t => $('#dlgPerson .fehler').textContent = t;
  if (!name) return fehler('Bitte einen Namen eingeben.');
  const ab = monatLesen(pf.ab.value);
  if (!ab) return fehler('Bitte „gültig ab“ wie 01.2027 eingeben.');
  if (plan.some(x => x.von === '?' || x.bis === '?')) return fehler('Uhrzeiten bitte wie 08:00 eingeben.');
  if (plan.some(x => !!x.von !== !!x.bis)) return fehler('Bitte je Arbeitstag Beginn und Ende angeben.');
  const neu = { ab, ort: pf.ort.value.trim(), land: pf.land.value, regional: [...document.querySelectorAll('#regional input:checked')].map(i => i.value), plan };
  let p = bearbeitet;
  if (!p) { p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), regeln: [] }; db.personen.push(p); }
  p.name = name; p.nr = pf.nr.value.trim();
  p.regeln = [...p.regeln.filter(r => r.ab < neu.ab), neu]; // frühere Monate behalten ihre Regelung
  aktiv = p.id; archivOffen = false; speichern(); $('#dlgPerson').close(); zeigen();
};
$('#personLoeschen').onclick = async () => {
  if (!await fragen(`${bearbeitet.name} mit allen Stundenzetteln und PDFs endgültig löschen?`, 'Endgültig löschen')) return;
  if (await versuchen(async () => { await anfrage('DELETE', 'pdf/employees/' + encodeURIComponent(bearbeitet.id)); return true; }) !== true) return;
  db.personen = db.personen.filter(p => p !== bearbeitet); delete db.eintraege[bearbeitet.id];
  speichern(); $('#dlgPerson').close(); zeigen();
};

/* ---------- Abwesenheit ---------- */
$('#dlgAbwesend form').onsubmit = ev => {
  ev.preventDefault();
  const f = ev.target, von = datumLesen(f.von.value), bis = datumLesen(f.bis.value), p = person(aktiv), e = eintraege(p);
  if (!von || !bis) { $('#dlgAbwesend .fehler').textContent = 'Datum bitte wie 24.12.2026 eingeben.'; return; }
  if (bis < von || bis > plusTage(von, 366)) { $('#dlgAbwesend .fehler').textContent = bis < von ? '„Bis“ liegt vor „Von“.' : 'Bitte höchstens ein Jahr auf einmal eintragen.'; return; }
  let n = 0;
  for (let m = von.slice(0, 7); m <= bis.slice(0, 7); m = monatPlus(m, 1))
    for (const x of monatsTage(p, m)) if (x.t >= von && x.t <= bis && !x.name && x.w.soll) { e[x.t] = { art: f.art.value, notiz: x.e.notiz || '' }; n++; }
  monat = von.slice(0, 7);
  speichern(); $('#dlgAbwesend').close(); zeigen(); melden(`${n} Tage eingetragen: ${ARTEN[f.art.value]}.`);
};

/* ---------- Betriebsfreie Tage ---------- */
function betriebZeigen() {
  $('#betriebListe').innerHTML = Object.keys(db.betrieb).sort().map(t => `<li><span>${deutsch(t)} ${esc(db.betrieb[t])}</span><button type="button" class="klein" data-t="${t}">Entfernen</button></li>`).join('') || '<li>Keine Tage eingetragen.</li>';
}
$('#betriebstage').onclick = () => { betriebZeigen(); $('#dlgBetrieb .fehler').textContent = ''; $('#dlgBetrieb').showModal(); };
$('#betriebListe').onclick = ev => { const t = ev.target.dataset.t; if (t) { delete db.betrieb[t]; speichern(); betriebZeigen(); zeigen(); } };
$('#dlgBetrieb form').onsubmit = ev => {
  ev.preventDefault(); const f = ev.target, tag = datumLesen(f.tag.value);
  $('#dlgBetrieb .fehler').textContent = tag ? '' : 'Datum bitte wie 24.12.2026 eingeben.';
  if (!tag) return;
  db.betrieb[tag] = f.name.value.trim() || 'Betriebsfrei'; f.reset(); speichern(); betriebZeigen(); zeigen();
};

/* ---------- Arbeitgeber und Logo ---------- */
const ff = $('#dlgFirma form');
let logoNeu = '';
function logoZeigen() {
  $('#logoVorschau').innerHTML = logoNeu ? `<img src="${logoNeu}" alt="Logo">` : 'Kein Logo';
  $('#logoWeg').hidden = !logoNeu;
}
$('#firma').onclick = () => {
  ff.name.value = db.firma.name || ''; ff.adresse.value = db.firma.adresse || ''; logoNeu = db.firma.logo || ''; ff.unterschrift.checked = !!db.firma.unterschrift;
  $('#dlgFirma .fehler').textContent = ''; logoZeigen(); $('#dlgFirma').showModal();
};
$('#logoWahl').onclick = () => $('#logoDatei').click();
$('#logoWeg').onclick = () => { logoNeu = ''; logoZeigen(); };
$('#logoDatei').onchange = async ev => {
  const d = ev.target.files[0]; if (!d) return;
  const bild = new Image();
  try { // verkleinern, damit das Speichern schnell bleibt
    await new Promise((fertig, fehler) => {
      const leser = new FileReader();
      bild.onload = fertig; bild.onerror = leser.onerror = fehler;
      leser.onload = () => { bild.src = leser.result; };
      leser.readAsDataURL(d);
    });
    const b = bild.naturalWidth || 600, h = bild.naturalHeight || 300, k = Math.min(1, 800 / b, 400 / h), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
    logoNeu = c.toDataURL('image/png'); $('#dlgFirma .fehler').textContent = ''; logoZeigen();
  } catch { $('#dlgFirma .fehler').textContent = 'Das Bild ist nicht lesbar. Bitte PNG, JPG oder SVG verwenden.'; }
  ev.target.value = '';
};
ff.onsubmit = ev => {
  ev.preventDefault();
  db.firma = { name: ff.name.value.trim(), adresse: ff.adresse.value.trim(), logo: logoNeu, unterschrift: ff.unterschrift.checked };
  speichern(); $('#dlgFirma').close();
};

/* ---------- Sicherung ---------- */
$('#sichern').onclick = () => versuchen(async () => {
  await speichert;
  const { file } = await anfrage('POST', 'data/backup');
  melden(`Gespeichert im Ordner Downloads: ${file}`);
});
$('#laden').onclick = () => $('#datei').click();
$('#datei').onchange = async ev => {
  const d = ev.target.files[0]; if (!d) return;
  try {
    const neu = pruefen(JSON.parse(await d.text()));
    if (!db.personen.length || await fragen('Alle aktuellen Daten durch die Sicherung ersetzen?', 'Ersetzen')) { db = neu; speichern(); zeigen(); melden('Sicherung geladen.'); }
  } catch { melden('Die Datei ist keine gültige Sicherung.'); }
  ev.target.value = '';
};

/* ---------- Konto ---------- */
const wf = $('#dlgPasswort form');
$('#passwortAendern').onclick = () => { wf.reset(); $('#dlgPasswort .fehler').textContent = ''; $('#dlgPasswort').showModal(); };
wf.onsubmit = async ev => {
  ev.preventDefault();
  const fehler = t => $('#dlgPasswort .fehler').textContent = t;
  if (wf.neu.value !== wf.wiederholen.value) return fehler('Die neuen Passwörter sind nicht gleich.');
  try {
    await anfrage('POST', 'account/password', { oldPassword: wf.alt.value, password: wf.neu.value });
    $('#dlgPasswort').close(); melden('Passwort geändert.');
  } catch (f) { fehler(f.message); }
};
$('#abmelden').onclick = async () => {
  await speichert;
  await versuchen(() => anfrage('POST', 'account/logout'));
  db = LEER(); aktiv = null; $('#main').innerHTML = $('#liste').innerHTML = '';
  kontoAnsicht('login');
};

async function starten() {
  const konto = await anfrage('GET', 'account');
  db = pruefen(await anfrage('GET', 'data'));
  aktiv = db.personen[0]?.id; monat = jetzt; archivOffen = false;
  $('#kontoEmail').textContent = konto.email;
  $('#anmeldung').hidden = true; $('#app').hidden = false;
  zeigen();
}
starten().catch(f => kontoAnsicht('login', f.status === 401 ? '' : f.message));
