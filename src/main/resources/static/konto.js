'use strict';
/* Verbindung zum Server und Anmeldung */
async function anfrage(methode, pfad, inhalt) {
  const schutz = () => document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1];
  let antwort;
  try {
    // Beim Abmelden verfällt das Schutz-Token. Jede Abfrage liefert ein neues.
    if (methode !== 'GET' && !schutz()) await fetch('/api/account');
    const token = schutz();
    antwort = await fetch('/api/' + pfad, {
      method: methode,
      headers: { ...(inhalt === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { 'X-XSRF-TOKEN': decodeURIComponent(token) } : {}) },
      body: inhalt === undefined ? undefined : JSON.stringify(inhalt)
    });
  } catch { throw new Error('Das Programm antwortet nicht. Bitte neu starten.'); }
  const text = await antwort.text();
  let daten = null;
  try { daten = text ? JSON.parse(text) : null; } catch { /* keine JSON-Antwort */ }
  if (!antwort.ok) {
    const f = new Error(daten?.detail || 'Das hat nicht funktioniert.');
    f.status = antwort.status;
    throw f;
  }
  return daten;
}

const kf = document.querySelector('#kontoForm');
const ANSICHTEN = {
  login: { titel: 'Anmelden', knopf: 'Anmelden' },
  register: { titel: 'Konto erstellen', knopf: 'Konto erstellen', hilfe: 'Das Konto und alle Daten bleiben auf diesem Computer.' },
  reset: { titel: 'Passwort vergessen', knopf: 'Neues Passwort speichern', hilfe: 'Du brauchst den Wiederherstellungscode, den du beim Erstellen des Kontos bekommen hast.' }
};
let ansicht = 'login';

function kontoAnsicht(name, meldung = '') {
  ansicht = name;
  const a = ANSICHTEN[name];
  document.querySelector('#app').hidden = true;
  document.querySelector('#anmeldung').hidden = false;
  document.querySelector('#kontoTitel').textContent = a.titel;
  document.querySelector('#kontoHilfe').textContent = a.hilfe || '';
  document.querySelector('#kontoKnopf').textContent = a.knopf;
  document.querySelector('#codeFeld').hidden = name !== 'reset';
  document.querySelector('#wiederholenFeld').hidden = name === 'login';
  document.querySelector('#passwortText').textContent = name === 'login' ? 'Passwort' : 'Neues Passwort (mindestens 10 Zeichen)';
  document.querySelectorAll('#kontoLinks button').forEach(b => b.hidden = b.dataset.ansicht === name);
  kf.passwort.value = kf.wiederholen.value = kf.code.value = '';
  document.querySelector('#kontoFehler').textContent = meldung;
  (kf.email.value ? kf.passwort : kf.email).focus();
}
document.querySelector('#kontoLinks').onclick = ev => { if (ev.target.dataset.ansicht) kontoAnsicht(ev.target.dataset.ansicht); };

kf.onsubmit = async ev => {
  ev.preventDefault();
  const fehler = t => document.querySelector('#kontoFehler').textContent = t, knopf = document.querySelector('#kontoKnopf');
  if (ansicht !== 'login' && kf.passwort.value !== kf.wiederholen.value) return fehler('Die Passwörter sind nicht gleich.');
  knopf.disabled = true;
  try {
    const antwort = await anfrage('POST', 'account/' + ansicht, { email: kf.email.value, password: kf.passwort.value, ...(ansicht === 'reset' ? { code: kf.code.value } : {}) });
    if (antwort?.recoveryCode) await codeZeigen(antwort.recoveryCode);
    await starten();
  } catch (f) { fehler(f.message); }
  finally { knopf.disabled = false; }
};
function codeZeigen(code) {
  const d = document.querySelector('#dlgCode');
  document.querySelector('#neuerCode').textContent = code;
  d.oncancel = ev => ev.preventDefault();
  d.showModal();
  return new Promise(fertig => { document.querySelector('#codeFertig').onclick = () => { d.close(); fertig(); }; });
}

/* Ersatz für confirm(), das im Programmfenster nicht zuverlässig ist */
function fragen(text, knopf) {
  const d = document.querySelector('#dlgFrage');
  document.querySelector('#frageText').textContent = text;
  document.querySelector('#frageJa').textContent = knopf;
  d.returnValue = '';
  d.showModal();
  return new Promise(fertig => { d.onclose = () => fertig(d.returnValue === 'ja'); });
}
