'use strict';
// Runs a copy of a plugin, in a temporary folder, against a fake Stream Deck,
// a fake home folder and fake programs. Nothing on this PC is touched.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { EventEmitter } = require('node:events');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'streamdeck-plugins-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
process.env.USERPROFILE = temp;
process.env.HOME = temp;
delete process.env.CLAUDE_DECK_LIMITS;

const programs = { answer: async () => null, spawnError: () => '', calls: [], typed: [] };
cp.execFile = (file, args, options, done) => {
  programs.calls.push([file, ...args].join(' '));
  Promise.resolve(programs.answer(file, args.join(' '), options)).then((out) => {
    if (out === null || out === undefined) done(Object.assign(new Error('failed'), { code: 1 }), '');
    else if (out instanceof Error) done(out, '');
    else done(null, out);
  });
};
cp.spawn = (file, args = []) => {
  programs.calls.push([file, ...args].join(' '));
  const child = new EventEmitter();
  child.unref = () => {};
  child.stdin = { on() {}, write: (s) => programs.typed.push(s.trim()) };
  const code = programs.spawnError(file);
  setImmediate(() => (code ? child.emit('error', Object.assign(new Error(code), { code })) : child.emit('spawn')));
  return child;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// before(module): replace parts of the plugin's own modules before it starts.
async function start(name, before = () => {}) {
  const uuid = `com.fejapa.${name}`;
  const root = path.join(temp, `${uuid}.sdPlugin`);
  if (!fs.existsSync(root)) copy(name);
  const sent = [];
  let socket;
  globalThis.WebSocket = class {
    constructor() {
      this.readyState = 1;
      this.on = {};
      socket = this;
      setTimeout(() => this.on.open({}), 5);
    }
    addEventListener(type, handler) {
      this.on[type] = handler;
    }
    send(text) {
      sent.push(JSON.parse(text));
    }
  };
  before((file) => require(path.join(root, 'bin', file)));
  process.argv.push('-port', '1', '-pluginUUID', 'TEST', '-registerEvent', 'registerPlugin');
  require(path.join(root, 'bin', 'plugin.js'));
  await sleep(20);
  const emit = (event, context, rest = {}) => socket.on.message({ data: JSON.stringify({ event, context, ...rest }) });
  const faces = (context) => sent.filter((m) => m.event === 'setImage' && m.context === context).map((m) => decodeURIComponent(m.payload.image));
  return {
    root, sent, emit, faces, sleep,
    face: (context) => faces(context).pop() || '',
    count: (event, context) => sent.filter((m) => m.event === event && m.context === context).length,
    appear: (kind, context, settings = {}, column = 0, row = 0) => emit('willAppear', context, { action: `${uuid}.${kind}`, payload: { settings, coordinates: { column, row } } }),
    async tap(context, ms = 10) {
      emit('keyDown', context);
      await sleep(ms);
      emit('keyUp', context);
      await sleep(40);
    },
    log: () => fs.readFileSync(path.join(root, 'logs', 'plugin.log'), 'utf8'),
  };
}

function copy(name) {
  const root = path.join(temp, `com.fejapa.${name}.sdPlugin`);
  const from = path.join(__dirname, '..', 'plugins', path.basename(root));
  fs.cpSync(from, root, { recursive: true, filter: (f) => !/[\\/](data|logs)$/.test(f) });
  return root;
}

// Ends the process: the plugin's timers would keep it alive.
const { after } = require('node:test');
after(() => setTimeout(() => process.exit(), 50));

module.exports = { temp, programs, sleep, start, copy };
