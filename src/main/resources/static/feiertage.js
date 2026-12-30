/* Gesetzliche Feiertage in Deutschland, je Bundesland berechnet (ohne Internet). */
const LAENDER = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen',
  HH: 'Hamburg', HE: 'Hessen', MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen',
  ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen'
};

/* Feiertage, die nur in einzelnen Gemeinden gelten und deshalb wählbar sind. */
const REGIONAL = {
  BY: { himmelfahrt: 'Mariä Himmelfahrt (15.08.)', frieden: 'Augsburger Friedensfest (08.08.)' },
  SN: { fronleichnam: 'Fronleichnam' },
  TH: { fronleichnam: 'Fronleichnam' }
};

const iso = d => d.toISOString().slice(0, 10);
const datum = s => new Date(s + 'T00:00:00Z');
const plusTage = (s, n) => { const d = datum(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

function ostersonntag(j) {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = (h + l - 7 * m + 114) % 31 + 1;
  return iso(new Date(Date.UTC(j, monat - 1, tag)));
}

/* Liefert { 'JJJJ-MM-TT': 'Name' } */
function feiertage(jahr, land, regional = []) {
  const r = {}, ostern = ostersonntag(jahr);
  const add = (tag, name) => { r[tag] = r[tag] ? r[tag] + ' / ' + name : name; };
  const fest = (mmtt, name) => add(`${jahr}-${mmtt}`, name);
  const rel = (n, name) => add(plusTage(ostern, n), name);
  const in_ = (...l) => l.includes(land);

  fest('01-01', 'Neujahr');
  if (in_('BW', 'BY', 'ST')) fest('01-06', 'Heilige Drei Könige');
  if ((in_('BE') && jahr >= 2019) || (in_('MV') && jahr >= 2023)) fest('03-08', 'Internationaler Frauentag');
  rel(-2, 'Karfreitag');
  if (in_('BB')) rel(0, 'Ostersonntag');
  rel(1, 'Ostermontag');
  fest('05-01', 'Tag der Arbeit');
  if (in_('BE') && (jahr === 2020 || jahr === 2025)) fest('05-08', 'Tag der Befreiung');
  rel(39, 'Christi Himmelfahrt');
  if (in_('BB')) rel(49, 'Pfingstsonntag');
  rel(50, 'Pfingstmontag');
  if (in_('BW', 'BY', 'HE', 'NW', 'RP', 'SL') || (in_('SN', 'TH') && regional.includes('fronleichnam'))) rel(60, 'Fronleichnam');
  if (in_('BE') && jahr === 2028) fest('06-17', '75. Jahrestag Volksaufstand 1953');
  if (in_('BY') && regional.includes('frieden')) fest('08-08', 'Augsburger Friedensfest');
  if (in_('SL') || (in_('BY') && regional.includes('himmelfahrt'))) fest('08-15', 'Mariä Himmelfahrt');
  if (in_('TH') && jahr >= 2019) fest('09-20', 'Weltkindertag');
  fest('10-03', 'Tag der Deutschen Einheit');
  if (in_('BB', 'MV', 'SN', 'ST', 'TH') || jahr === 2017 || (in_('HB', 'HH', 'NI', 'SH') && jahr >= 2018)) fest('10-31', 'Reformationstag');
  if (in_('BW', 'BY', 'NW', 'RP', 'SL')) fest('11-01', 'Allerheiligen');
  if (in_('SN')) { // Mittwoch vor dem 23. November
    let t = `${jahr}-11-22`;
    while (datum(t).getUTCDay() !== 3) t = plusTage(t, -1);
    add(t, 'Buß- und Bettag');
  }
  fest('12-25', '1. Weihnachtstag');
  fest('12-26', '2. Weihnachtstag');
  return r;
}

if (typeof module !== 'undefined') module.exports = { LAENDER, REGIONAL, iso, datum, plusTage, ostersonntag, feiertage };
