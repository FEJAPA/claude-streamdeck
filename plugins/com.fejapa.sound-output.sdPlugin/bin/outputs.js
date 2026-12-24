'use strict';
// Which sound output is in use and which one a press goes to. An output is
// { id, name, kind, calls }, as sound.ps1 tells it.

// Windows puts "2- " before the name of a device moved to another port.
const plain = (o) => o.name.replace(/^\d+- /, '');
const norm = (str) => String(str || '').replace(/…\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
const HANDS_FREE = /hands-?free/i;
// The sound a headset has for calls, which is never picked unless asked for.
const isForCalls = (o) => o.calls || HANDS_FREE.test(o.name);

// Outputs of one card or graphics board share its name; what Windows calls
// each one then tells them apart.
function withTitles(outputs) {
  return outputs.map((o) => {
    const same = outputs.filter((x) => plain(x) === plain(o));
    const title = same.length === 1 ? plain(o) : same.filter((x) => x.kind === o.kind).length === 1 ? o.kind : o.name;
    return { ...o, title: title || o.kind || 'outra saída' };
  });
}

// Every way a person may have written it, with the one of the Windows settings.
const namesOf = (o) => [o.title, plain(o), o.name, `${o.kind} (${plain(o)})`, `${o.kind} (${o.name})`].map(norm);

// The whole name counts before the beginning of one, which must not be what
// the other setting names in full.
function find(outputs, typed, other) {
  const pool = HANDS_FREE.test(typed) ? outputs : outputs.filter((o) => !isForCalls(o));
  return pool.find((o) => namesOf(o).includes(typed)) || pool.find((o) => namesOf(o).some((n) => n.startsWith(typed)) && !(other && namesOf(o).includes(other)));
}

// { using, next }: each { title, label, id }. label is the short name, if any;
// next is null when there is no other, and has no id when it is not ready.
function plan(outputs, nowId, settings) {
  const typed = [norm(settings.first), norm(settings.second)];
  const wanted = [settings.firstLabel, settings.secondLabel].map((label, i) => {
    if (!typed[i] || (i && typed[0] === typed[1])) return null;
    const out = find(outputs, typed[i], typed[1 - i]);
    const title = out ? out.title : String([settings.first, settings.second][i]).trim();
    return { typed: typed[i], out, id: out && out.id, title, label: String(label || '').trim() };
  }).filter(Boolean);
  const now = outputs.find((o) => o.id === nowId);
  // A headset in call mode is still that headset.
  const here = wanted.find((w) => now && w.id === nowId) || wanted.find((w) => now && isForCalls(now) && norm(plain(now)).startsWith(w.out ? norm(plain(w.out)) : w.typed));
  const using = here || now || null;
  if (wanted.length === 2) return { using, next: here ? wanted.find((w) => w !== here) : wanted.find((w) => w.id) || wanted[0] };
  if (wanted.length && !here) return { using, next: wanted[0] };
  const list = outputs.filter((o) => !isForCalls(o));
  const next = list[(list.findIndex((o) => o.id === nowId) + 1) % list.length];
  return { using, next: next && next.id !== nowId ? wanted.find((w) => w.id === next.id) || next : null };
}

module.exports = { withTitles, plan };
