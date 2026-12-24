'use strict';
// Key faces as 144x144 SVG. Plain shapes and text only: Stream Deck's SVG
// renderer does not handle CSS, masks or filters.
const C = {
  bg: '#1F1E1D',
  fg: '#FAF9F5',
  muted: '#A8A49B',
  orange: '#D97757',
  green: '#6FBF73',
  amber: '#E8B14F',
  red: '#E5534B',
  blue: '#6CB6FF',
  purple: '#A78BFA',
  pink: '#EC6FA9',
};
const FONT = 'font-family="Segoe UI, Arial, sans-serif"';

// What XML does not allow at all would spoil the whole picture.
const esc = (s) => String(s).replace(/[\0-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function svg(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="${C.bg}"/>${body}</svg>`;
}

function text(y, size, fill, str, weight = 400, x = 72) {
  return `<text x="${x}" y="${y}" text-anchor="middle" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(str)}</text>`;
}

function rect(x, y, w, h, fill, opacity = 1) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" fill-opacity="${opacity}"/>`;
}

const dataUri = (s) => `data:image/svg+xml;charset=utf8,${encodeURIComponent(s.toWellFormed())}`;

// Largest size up to max at which str fits the key.
const fit = (str, max) => Math.min(max, Math.floor(132 / (Math.max(1, str.length) * 0.68)));

// Font size for a bold line to stay inside the key; capitals are wider.
const snug = (str, max) => Math.min(max, Math.floor(136 / [...str].reduce((w, c) => w + (/[^\u0000-\u024F…]/u.test(c) ? 1.4 : /[MW@%]/.test(c) ? 0.98 : /[A-ZÀ-Ý&mw]/.test(c) ? 0.74 : 0.53), 0.01)));

// Cut to so many letters, with an ellipsis.
const cutTo = (str, letters) => {
  const all = [...String(str)];
  return all.length > letters ? `${all.slice(0, letters - 1).join('').trimEnd()}…` : all.join('');
};

module.exports = { C, FONT, esc, cutTo, svg, text, rect, dataUri, fit, snug };
