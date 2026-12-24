'use strict';
// The settings panel of a key. fields.js, one per plugin, says which settings
// each action has; the Stream Deck app calls connectElgatoStreamDeckSocket.
let socket;
let uuid;
let settings = {};

function control(f) {
  if (f.type === 'select') {
    const el = document.createElement('select');
    for (const [value, name] of f.options) el.add(new Option(name, value));
    return el;
  }
  const el = document.createElement(f.type === 'lines' ? 'textarea' : 'input');
  if (f.type !== 'lines') el.type = f.type === 'check' || f.type === 'color' ? { check: 'checkbox', color: 'color' }[f.type] : 'text';
  if (f.placeholder) el.placeholder = f.placeholder;
  return el;
}

function fill(fields) {
  for (const f of fields) {
    const el = document.getElementById(f.key);
    if (el === document.activeElement) continue; // being typed in
    const first = f.type === 'select' ? f.options[0][0] : undefined;
    const value = settings[f.key] ?? f.default ?? first;
    if (f.type === 'check') el.checked = !!value;
    else el.value = Array.isArray(value) ? value.join('\n') : value === undefined ? '' : value;
  }
}

function build({ help = '', fields = [] }) {
  document.getElementById('help').textContent = help;
  const form = document.getElementById('form');
  form.replaceChildren();
  for (const f of fields) {
    const el = control(f);
    el.id = f.key;
    const label = document.createElement('label');
    label.htmlFor = f.key;
    label.textContent = f.label;
    if (f.type === 'check') {
      label.className = 'check';
      label.prepend(el);
      form.append(label);
    } else form.append(label, el);
    if (f.help) {
      const small = document.createElement('small');
      small.textContent = f.help;
      form.append(small);
    }
    el.addEventListener(f.type === 'check' || f.type === 'select' ? 'change' : 'input', () => {
      settings = { ...settings, [f.key]: f.type === 'check' ? el.checked : el.value };
      socket.send(JSON.stringify({ event: 'setSettings', context: uuid, payload: settings }));
    });
  }
  fill(fields);
}

window.connectElgatoStreamDeckSocket = (port, id, registerEvent, info, actionInfo) => {
  const { action, payload } = JSON.parse(actionInfo);
  const spec = window.FIELDS[action.split('.').pop()] || {};
  uuid = id;
  settings = (payload && payload.settings) || {};
  socket = new WebSocket(`ws://127.0.0.1:${port}`);
  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid }));
    build(spec);
  });
  socket.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.event !== 'didReceiveSettings') return;
    settings = msg.payload.settings || {};
    fill(spec.fields || []);
  });
};
