'use strict';
// Friends online and hours played, from Steam's own web service, with the
// person's key. The key is kept on this computer, encrypted by Windows for this
// user (save-key.ps1), and is only sent to Steam.
const fs = require('node:fs');
const path = require('node:path');
const { ask, run } = require('./lib/system');

const KEY_FILE = path.join(__dirname, '..', 'data', 'steam.key');
const API = 'https://api.steampowered.com/';
const ID_BASE = 76561197960265728n; // a SteamID is this plus the account number
const LIST_MS = 30 * 60e3; // who is a friend changes little
const GAMES_MS = 10 * 60e3;
const BATCH = 100; // the most Steam takes at once

// Windows PowerShell opens the text of the file, for the user who saved it only.
const OPEN_KEY = `try {
$s = ConvertTo-SecureString $env:SD_SECRET -ErrorAction Stop
[Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
} catch { 'invalid' }`;

// at: when Steam last answered, 0 for never; data: null when Steam keeps it
// hidden; failed: the last try got no answer.
const part = () => ({ at: 0, data: null, failed: false });
let key = { at: 0, value: '' }; // at: the file's time, to see a new one
let id = '';
let list = { at: 0, ids: null }; // the friends' SteamIDs
let friends = part();
let hours = part();

function forget() {
  list = { at: 0, ids: null };
  friends = part();
  hours = part();
}

// '' when there is none, or none that can be used; null when Windows did not
// answer in time.
async function readKey() {
  let at = 0;
  let secret = '';
  try {
    at = fs.statSync(KEY_FILE).mtimeMs;
    if (at === key.at && key.value) return key.value;
    secret = fs.readFileSync(KEY_FILE, 'latin1').trim();
  } catch (e) {
    if (e.code !== 'ENOENT') return null;
    key = { at: 0, value: '' };
    forget();
    return '';
  }
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', OPEN_KEY], 15e3, { env: { SD_SECRET: secret } });
  if (out === null) return null;
  if (at !== key.at) forget();
  key = { at, value: /^[0-9a-f]{32}$/i.test(out.trim()) ? out.trim() : '' };
  return key.value;
}

// Whether the file is another one since it was last read, or is gone.
function keyChanged() {
  const file = fs.statSync(KEY_FILE, { throwIfNoEntry: false });
  return (file ? file.mtimeMs : 0) !== key.at;
}

// The account in use, or else the last one that was.
function accountOf(active, users) {
  const n = /ActiveUser\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(active || '');
  if (n && BigInt(`0x${n[1]}`)) return String(ID_BASE + BigInt(`0x${n[1]}`));
  const all = [...String(users || '').matchAll(/"(7656\d{13})"\s*\{((?:"(?:\\.|[^"\\])*"|[^"}])*)\}/g)].map(([, who, body]) => ({ who, at: Number((/"timestamp"\s+"(\d+)"/i.exec(body) || [])[1]) || 0 }));
  return all.length ? all.reduce((a, b) => (b.at > a.at ? b : a)).who : '';
}

// '' when there is none; null when Windows did not answer and none was known.
async function account() {
  const active = await run('reg.exe', ['query', 'HKCU\\Software\\Valve\\Steam\\ActiveProcess', '/v', 'ActiveUser'], 5000, { anyExit: true });
  if (accountOf(active)) return accountOf(active);
  if (active === null && id) return id;
  // By PowerShell, for reg.exe spoils the accents of a folder.
  const where = await ask("(Get-ItemProperty HKCU:\\Software\\Valve\\Steam -ErrorAction SilentlyContinue).SteamPath; exit 0");
  let users = '';
  try {
    if (where && where.trim()) users = fs.readFileSync(path.join(where.trim(), 'config', 'loginusers.vdf'), 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') users = null; // there, but not readable right now
  }
  return accountOf(active, users) || id || (active === null || where === null || users === null ? null : '');
}

// { status, body }; status 0 when there was no answer. The key goes in a
// header, so that it is in no address.
async function get(method, params) {
  try {
    const r = await fetch(`${API}${method}/?${new URLSearchParams(params)}`, { headers: { 'x-webapi-key': key.value }, redirect: 'error', signal: AbortSignal.timeout(15e3) });
    return { status: r.status, body: r.ok ? await r.json() : null };
  } catch {
    return { status: 0, body: null };
  }
}

const refused = (r) => r.status === 401 || r.status === 403;

// Playing first, then the rest who are not offline, by name.
function friendsOf(players) {
  return players.filter((p) => p && (Number(p.personastate) > 0 || p.gameextrainfo))
    .map((p) => ({ name: String(p.personaname || '?'), game: String(p.gameextrainfo || '') }))
    .sort((a, b) => !!b.game - !!a.game || a.name.localeCompare(b.name));
}

// Steam counts in minutes.
function hoursOf(owned) {
  const all = owned.map((g) => ({ name: String((g && g.name) || '?'), recent: Number(g && g.playtime_2weeks) || 0, total: Number(g && g.playtime_forever) || 0 }));
  const best = (field) => all.filter((g) => g[field]).sort((a, b) => b[field] - a[field]).slice(0, 3).map((g) => ({ name: g.name, minutes: g[field] }));
  return { recent: all.reduce((sum, g) => sum + g.recent, 0), total: all.reduce((sum, g) => sum + g.total, 0), bestRecent: best('recent'), bestTotal: best('total') };
}

async function readFriends(now) {
  // Who hides the list may show it again, so that is asked every time.
  if (!list.ids || now - list.at > LIST_MS) {
    const got = await get('ISteamUser/GetFriendList/v1', { steamid: id, relationship: 'friend' });
    if (got.body && got.body.friendslist) list = { at: now, ids: (got.body.friendslist.friends || []).map((f) => String(f.steamid)) };
    else if (refused(got)) {
      list = { at: now, ids: null };
      return null;
    } else if (!list.ids) throw new Error('no list');
  }
  const parts = [];
  for (let i = 0; i < list.ids.length; i += BATCH) parts.push(get('ISteamUser/GetPlayerSummaries/v2', { steamids: list.ids.slice(i, i + BATCH).join(',') }));
  return friendsOf((await Promise.all(parts)).flatMap((r) => {
    if (!Array.isArray(r.body.response.players)) throw new Error('no players');
    return r.body.response.players;
  }));
}

async function readHours() {
  const got = await get('IPlayerService/GetOwnedGames/v1', { steamid: id, include_appinfo: 'true', include_played_free_games: 'true' });
  if (refused(got)) return null;
  const { games, game_count: count } = got.body.response;
  return games || count === 0 ? hoursOf(games || []) : null;
}

// { fault, friends, hours }: fault is '', 'key' (there is none), 'refused' or
// 'account'; the others are parts as above. One failing leaves the other alone.
async function read(now = Date.now()) {
  const state = (fault = '') => ({ fault, friends: { ...friends }, hours: { ...hours } });
  const miss = () => {
    friends.failed = true;
    hours.failed = true;
    return state();
  };
  const secret = await readKey();
  if (secret === null) return miss();
  if (!secret) return state(key.at ? 'refused' : 'key');
  const who = await account();
  if (who === null) return miss();
  if (!who) return state('account');
  if (who !== id) {
    id = who;
    forget();
  }
  // Anyone's own summary can be read, so a refusal here is about the key.
  const me = await get('ISteamUser/GetPlayerSummaries/v2', { steamids: id });
  if (refused(me)) return state('refused');
  if (!me.body) return miss();
  // An answer that is missing or makes no sense throws, and what was read stays.
  const update = (to, reading) => reading.then((data) => Object.assign(to, { at: now, data, failed: false }), () => Object.assign(to, { failed: true }));
  const due = !hours.data || hours.failed || now - hours.at > GAMES_MS;
  await Promise.all([update(friends, readFriends(now)), due && update(hours, readHours())]);
  return state();
}

module.exports = { read, readKey, keyChanged, accountOf, KEY_FILE };
