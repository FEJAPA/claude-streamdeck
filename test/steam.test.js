'use strict';
// The Steam keys. One process has Steam and Windows made up; another one saves
// and opens a made-up key with the real script and the real Windows.
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const KEY = '0123456789abcdef'.repeat(2).replace(/f$/, 'F');
const M = 60e3;

async function onKeys({ programs, start, sleep }) {
  const realNow = Date.now;
  const windows = { active: ' ActiveUser REG_DWORD 0x10', dir: 'none\r\n', key: KEY };
  const slow = () => Object.assign(new Error('x'), { code: null, killed: true });
  programs.answer = async (file, args) => (args.includes('SteamPath') ? windows.dir : file === 'powershell.exe' ? windows.key : args.includes('ActiveUser') ? windows.active : null);
  const spawned = [];
  const { spawn } = cp;
  cp.spawn = (file, args, options) => {
    spawned.push([file, args, options]);
    return spawn(file, args);
  };

  const asked = [];
  let mode = {};
  const people = (ids) => ({ response: { players: ids.map((steamid, i) => ({ steamid, personaname: `Amigo ${i}`, personastate: i % 50 ? 0 : 1, ...(i === 50 ? { gameextrainfo: 'Jogo & <Co>' } : {}) })) } });
  const games = [{ name: 'Um', playtime_forever: 50 }, { name: 'Dois', playtime_2weeks: 600, playtime_forever: 6000 }, { name: 'Três', playtime_2weeks: 90, playtime_forever: 9000 }, { name: 'Quatro', playtime_forever: 61 }];
  globalThis.fetch = async (address, options) => {
    const url = new URL(address);
    asked.push([url, options]);
    const answer = (status, body) => ({ ok: status === 200, status, json: async () => body });
    const is = (method) => url.pathname.includes(method);
    if (mode.off) throw new Error(`net ${options.headers['x-webapi-key']}`);
    if (mode.refuse) return answer(403);
    if ((mode.noList && is('GetFriendList')) || (mode.noOwned && is('GetOwnedGames'))) return answer(500);
    if (is('GetFriendList')) return mode.hidden ? answer(401) : answer(200, { friendslist: { friends: Array.from({ length: mode.none ? 0 : 150 }, (_, i) => ({ steamid: String(7e15 + i) })) } });
    if (is('GetPlayerSummaries')) {
      const ids = url.searchParams.get('steamids').split(',');
      if (mode.empty && ids.length > 1) return answer(200, { response: {} });
      return ids.length > 100 ? answer(400) : answer(200, people(ids));
    }
    return answer(200, { response: mode.hidden ? {} : { games } });
  };

  const deck = await start('steam');
  const steam = require(path.join(deck.root, 'bin', 'steam.js'));
  const { steamKey } = require(path.join(deck.root, 'bin', 'faces.js'));
  assert.equal(steam.KEY_FILE, path.join(deck.root, 'data', 'steam.key'));
  let stamp = 1e9;
  const saveKey = () => {
    fs.mkdirSync(path.dirname(steam.KEY_FILE), { recursive: true });
    fs.writeFileSync(steam.KEY_FILE, 'encrypted');
    stamp += 10;
    fs.utimesSync(steam.KEY_FILE, stamp, stamp);
  };

  // No key: the press opens the script, once, with a console of its own.
  deck.appear('steam', 'a', { view: 'friends' });
  deck.appear('steam', 'h', { view: 'hours' });
  await sleep(50);
  assert.match(deck.face('a'), /falta a[^]*chave[^]*toque/);
  assert.match(deck.face('h'), /falta a/);
  assert.equal(asked.length, 0);
  await deck.tap('h');
  await deck.tap('a');
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0][0], 'cmd.exe');
  assert.match(spawned[0][1].join(' '), /^\/d \/c start powershell\.exe .*-File save-key\.ps1$/);
  assert.equal(spawned[0][2].cwd, path.join(deck.root, 'bin'));
  assert.ok(!spawned[0][2].detached && fs.existsSync(path.join(spawned[0][2].cwd, 'save-key.ps1')));

  // Saved: the keys see it by themselves, with one reading for both.
  saveKey();
  for (let i = 0; i < 60 && !deck.face('a').includes('jogando'); i += 1) await sleep(100);
  assert.match(deck.face('a'), /1 jogando[^]*3 on[^]*Amigo/);
  assert.match(deck.face('h'), /12h[^]*252h no total/);
  assert.equal(asked.length, 5);
  await deck.tap('h');
  assert.match(deck.face('h'), /Dois[^]*10h/);
  await deck.tap('h');
  assert.match(deck.face('h'), /DESDE SEMPRE[^]*Três[^]*150h/);
  await deck.tap('a');
  assert.ok(programs.calls.some((c) => c.endsWith('FileProtocolHandler steam://open/friends')));
  assert.equal(spawned.length, 2);

  // Refused: told on the key, and the press asks for another one.
  mode = { refuse: 1 };
  Date.now = () => realNow() + 2 * M;
  for (let i = 0; i < 60 && !deck.face('a').includes('recusada'); i += 1) await sleep(100);
  assert.match(deck.face('a'), /chave[^]*recusada[^]*toque/);
  await deck.tap('a');
  assert.equal(spawned.at(-1)[0], 'cmd.exe');
  for (const c of ['a', 'h']) deck.emit('willDisappear', c);
  await sleep(50);
  const quiet = [deck.sent.length, asked.length, programs.calls.length];
  Date.now = () => realNow() + 60 * M;
  await sleep(5.3e3); // one whole tick
  Date.now = realNow;
  assert.deepEqual([deck.sent.length, asked.length, programs.calls.length], quiet);

  // Each part has its own state.
  const t = realNow() + 100 * M;
  mode = { noOwned: 1 };
  saveKey();
  let d = await steam.read(t);
  assert.ok(d.friends.data.length === 3 && d.hours.at === 0 && d.hours.failed);
  mode = {};
  d = await steam.read(t + M);
  assert.deepEqual([d.hours.data.recent, d.hours.data.total, d.hours.data.bestTotal[0].name, d.friends.data[0].game], [690, 15111, 'Três', 'Jogo & <Co>']);
  let before = asked.length;
  await steam.read(t + 2 * M);
  assert.equal(asked.length - before, 3); // the hours are read less often
  mode = { noOwned: 1 };
  d = await steam.read(t + 20 * M);
  assert.ok(d.hours.failed && d.hours.data.recent === 690 && !d.friends.failed);
  assert.match(steamKey('hours', d, { now: t + 20 * M }), /252h no total/); // one failure is not told yet
  assert.match(steamKey('hours', d, { now: t + 27 * M }), /sem resposta/);
  assert.match(steamKey('hours', d, { now: t + 27 * M, page: 1 }), /SEM RESPOSTA/);
  assert.doesNotMatch(steamKey('friends', d, { now: t + 20 * M }), /sem resposta/);
  assert.match(steamKey('friends', d, { now: t + 60 * M }), />\.\.\.</); // read before the key was hidden
  mode = { noList: 1 };
  d = await steam.read(t + 40 * M);
  assert.ok(d.friends.data.length === 3 && !d.friends.failed); // the friends known
  for (const failing of [{ empty: 1 }, { off: 1 }]) {
    mode = failing;
    d = await steam.read(t + 41 * M);
    assert.ok(!d.fault && d.friends.failed && d.friends.data.length === 3);
  }
  mode = { hidden: 1 };
  const hidden = await steam.read(t + 80 * M);
  assert.ok(hidden.friends.at && hidden.friends.data === null && hidden.hours.at && hidden.hours.data === null);
  assert.match(steamKey('friends', hidden) + steamKey('hours', hidden), /amigos[^]*privados[^]*jogos[^]*privados/);
  mode = {};
  d = await steam.read(t + 81 * M);
  assert.ok(d.friends.data.length === 3 && d.hours.data.recent === 690); // shown again
  mode = { none: 1 };
  assert.deepEqual((await steam.read(t + 120 * M)).friends.data, []);

  // Another account or another key: nothing of before stays.
  mode = {};
  await steam.read(t + 160 * M);
  windows.active = ' ActiveUser REG_DWORD 0x11';
  mode = { noList: 1, noOwned: 1 };
  d = await steam.read(t + 161 * M);
  assert.deepEqual([d.fault, d.friends.at, d.hours.at, d.friends.data], ['', 0, 0, null]);
  assert.match(steamKey('friends', d), /sem[^]*resposta/);
  mode = {};
  await steam.read(t + 162 * M);
  mode = { off: 1 };
  saveKey();
  d = await steam.read(t + 163 * M);
  assert.deepEqual([d.fault, d.friends.at, d.hours.at], ['', 0, 0]);
  mode = {};

  // Windows slow: the account known stays, and a key not opened is not a refused one.
  windows.active = slow();
  windows.dir = slow();
  d = await steam.read(t + 164 * M);
  assert.ok(!d.fault && !d.friends.failed);
  windows.key = slow();
  saveKey();
  d = await steam.read(t + 165 * M);
  assert.ok(!d.fault && d.friends.failed && d.friends.data.length === 3);
  windows.key = 'invalid';
  assert.equal((await steam.read(t + 166 * M)).fault, 'refused');
  fs.unlinkSync(steam.KEY_FILE);
  assert.equal((await steam.read(t + 167 * M)).fault, 'key');

  // Steam closed, in a folder with an accent: the last account that was in use.
  const folder = path.join(deck.root, 'Jogos é');
  fs.mkdirSync(path.join(folder, 'config'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'config', 'loginusers.vdf'), '"76561190000000009"\n{ "timestamp" "9" }');
  Object.assign(windows, { active: ' ActiveUser REG_DWORD 0x0', dir: `${folder}\r\n`, key: KEY });
  saveKey();
  await steam.read(t + 168 * M);
  assert.ok(asked.some(([url]) => url.searchParams.get('steamid') === '76561190000000009'));

  assert.equal(steam.accountOf('ActiveUser REG_DWORD 0x10', ''), '76561197960265744');
  assert.equal(steam.accountOf('ActiveUser REG_DWORD 0x0', '"76561190000000001"\n{ "PersonaName" "a } \\" b" "timestamp" "7" }\n"76561190000000002"\n{ "timestamp" "9" }'), '76561190000000002');
  assert.equal(steam.accountOf(null, ''), '');

  // The key goes to Steam only, in the header only.
  for (const [url, options] of asked) {
    assert.equal(url.origin, 'https://api.steampowered.com');
    assert.ok(!url.href.includes(KEY) && options.headers['x-webapi-key'] === KEY && options.redirect === 'error');
  }
  assert.ok(!deck.log().includes(KEY) && deck.log().trim().split('\n').length === 1);
  assert.ok(![...programs.calls, ...spawned.map(String), ...deck.sent.map((m) => JSON.stringify(m))].some((s) => s.includes(KEY)));

  // Every face is valid and inside the key.
  const both = (friends, hours, more = {}) => ({ fault: '', friends: { at: t, data: friends, failed: false, ...more }, hours: { at: t, data: hours, failed: false, ...more } });
  const long = { recent: 59, total: 740700, bestRecent: [{ name: 'Um jogo de nome muito comprido', minutes: 59 }], bestTotal: [{ name: 'WWWWWWWWWWWWWW', minutes: 740700 }, { name: 'Outro', minutes: 60000 }] };
  const all = [null, { fault: 'key' }, { fault: 'refused' }, { fault: 'account' }, both(null, null), both([], { recent: 0, total: 0, bestRecent: [], bestTotal: [] }), both([{ name: 'Zé <b>\u0007', game: '' }], long), both([{ name: 'WWWWWWWWWWWWWWWW', game: 'WWWWWWWWWWWWWWWWWWWWWWWW' }], long, { failed: true, at: 1 }), both([{ name: 'Zé', game: 'W'.repeat(30) }], long), both(null, null, { at: 0, failed: true })];
  const drawn = all.flatMap((s) => ['friends', 'hours'].flatMap((view) => [0, 1, 2].map((page) => steamKey(view, s, { page }))));
  for (const face of [...drawn, ...deck.faces('a'), ...deck.faces('h')]) {
    assert.doesNotMatch(face, /NaN|undefined|Infinity|null|<b>|\u0007/);
    for (const [, x, y, anchor, size, str] of face.matchAll(/<text x="([\d.]+)" y="([\d.]+)"(?: text-anchor="(\w+)")?[^>]*font-size="([\d.]+)"[^>]*>([^<]*)</g)) {
      const plain = str.replace(/&\w+;/g, '&');
      const width = Number(size) * [...plain].reduce((w, c) => w + (/[MW@%]/.test(c) ? 0.98 : /[A-ZÀ-Ý&mw]/.test(c) ? 0.74 : 0.53), 0);
      const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : Number(x);
      assert.ok(left >= 0 && left + width <= 144 && y <= 140, `outside: ${plain} ${size}`);
    }
  }
}

async function saving() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'steam ç (x) & '));
  process.on('exit', () => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(__dirname, '..', 'plugins', 'com.fejapa.steam.sdPlugin', 'bin'), path.join(root, 'bin'), { recursive: true });
  const steam = require(path.join(root, 'bin', 'steam.js'));
  const script = path.join(root, 'bin', 'save-key.ps1');
  // What is typed and Steam's answer are made up.
  const save = (typed, answer = '@{}') => cp.spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `function Read-Host { if ($MyInvocation.Line -match 'AsSecureString') { ConvertTo-SecureString $env:T_KEY -AsPlainText -Force } }; function Invoke-RestMethod { ${answer} }; & $env:T_SCRIPT`], { env: { ...process.env, T_KEY: typed, T_SCRIPT: script }, encoding: 'utf8' });

  assert.equal(await steam.readKey(), '');
  let r = save('curta');
  assert.ok(r.status === 1 && r.stdout.includes('Nada foi guardado') && !fs.existsSync(steam.KEY_FILE), r.stdout + r.stderr);
  r = save(` ${KEY} `);
  assert.ok(r.status === 0 && r.stdout.includes('Chave guardada'), r.stdout + r.stderr);
  const raw = fs.readFileSync(steam.KEY_FILE, 'latin1').toLowerCase();
  assert.ok(!raw.includes(KEY.toLowerCase()) && !raw.includes(Buffer.from(KEY, 'utf16le').toString('hex')));
  assert.ok(!(r.stdout + r.stderr).includes(KEY));
  assert.equal(steam.keyChanged(), true);
  assert.equal(await steam.readKey(), KEY);
  assert.equal(steam.keyChanged(), false);
  fs.writeFileSync(steam.KEY_FILE, 'estragada');
  assert.equal((await steam.read()).fault, 'refused');
  fs.unlinkSync(steam.KEY_FILE);
  r = save(KEY, "throw (New-Object Net.WebException 'x')"); // Steam out: saved with a warning
  assert.ok(r.status === 0 && r.stdout.includes('mesmo assim') && fs.existsSync(steam.KEY_FILE));
  fs.unlinkSync(steam.KEY_FILE);
  fs.mkdirSync(steam.KEY_FILE);
  r = save(KEY);
  assert.ok(r.status === 1 && r.stdout.includes('Nao consegui guardar') && !r.stdout.includes('Chave guardada'));
  assert.ok(/^[\x00-\x7F]*$/.test(fs.readFileSync(script, 'latin1'))); // Windows PowerShell 5.1
}

const suites = { onKeys: () => onKeys(require('../tools/harness')), saving };
if (process.env.STEAM_PART) {
  suites[process.env.STEAM_PART]().then(() => process.exit(0), (e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  for (const name of Object.keys(suites)) {
    test(name, () => {
      const env = { ...process.env, STEAM_PART: name };
      delete env.NODE_TEST_CONTEXT;
      const r = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    });
  }
}
