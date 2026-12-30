/* Eingaben wie „8“, „0830“ oder „1.5.27“ verstehen. Ungültiges ergibt null, Leeres ''. */
const zwei = n => String(n).padStart(2, '0');

function zeitLesen(text) {
  const s = text.trim();
  if (!s) return '';
  const t = s.match(/^(\d{1,2})(?:[:.,]?(\d{2}))?$/);
  return t && +t[1] < 24 && +(t[2] || 0) < 60 ? `${zwei(+t[1])}:${t[2] || '00'}` : null;
}
function datumLesen(text) {
  const t = text.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (!t) return null;
  const j = t[3].length === 2 ? 2000 + +t[3] : +t[3], d = new Date(Date.UTC(j, t[2] - 1, t[1]));
  return j >= 2000 && d.getUTCMonth() === t[2] - 1 && d.getUTCDate() === +t[1] ? `${j}-${zwei(+t[2])}-${zwei(+t[1])}` : null;
}
function monatLesen(text) {
  const t = text.trim().match(/^(\d{1,2})[./](\d{4})$/);
  return t && +t[1] >= 1 && +t[1] <= 12 && +t[2] >= 2000 ? `${t[2]}-${zwei(+t[1])}` : null;
}

if (typeof module !== 'undefined') module.exports = { zeitLesen, datumLesen, monatLesen };
