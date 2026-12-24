'use strict';
// The other plugins. Each one runs in its own process: `node --test` starts
// this file once and it starts itself again for every plugin.
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const { execFile } = cp; // the harness puts a fake one in its place
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const only = process.env.EXTRA;
const suites = {
  async 'pc-monitor'({ programs, start, sleep }) {
    const TICK = 3000;
    let gpu = '64, 30, 8192, 16384, 120.5\n';
    let afterburner = 'INFO';
    programs.answer = async (file) => (file === 'nvidia-smi' ? gpu : file === 'tasklist' ? afterburner : null);
    const helpers = []; // what reads the shared memory of Afterburner
    cp.spawn = () => {
      const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), says: '61.5 88.2\n', ended: false });
      child.stdin = { writable: true, on() {}, write: () => setImmediate(() => child.stdout.emit('data', child.says)), end: () => { child.ended = true; } };
      helpers.push(child);
      return child;
    };
    const real = Date.now;
    let skip = 0; // Afterburner is looked for every 15 s
    Date.now = () => real() + skip;

    const deck = await start('pc-monitor');
    for (const view of ['gpu', 'vram', 'ram']) deck.appear('sensor', view, { view });
    await sleep(TICK + 300);
    assert.match(deck.face('gpu'), /64°[^]*30% 121W/);
    assert.match(deck.face('vram'), /50%[^]*8,0 de 16 GB/);
    assert.match(deck.face('ram'), /RAM[^]*\d+%/);
    assert.ok(!programs.calls.some((c) => c.startsWith('tasklist'))); // no key shows the processor
    await deck.tap('gpu');
    assert.equal(deck.sent.findLast((m) => m.event === 'setSettings').payload.graph, true);
    await deck.tap('gpu');

    deck.appear('sensor', 'cpu', { view: 'cpu' });
    deck.appear('sensor', 'all', { view: 'all' });
    await sleep(2 * TICK);
    assert.match(deck.face('cpu'), /CPU[^]*\d+%[^]*pico \d+%/);
    assert.match(deck.face('all'), />GPU<[^]*>64°<[^]*>CPU<[^]*>\d+%<[^]*>RAM<[^]*>\d+%</);
    assert.equal(helpers.length, 0); // Afterburner is closed

    afterburner = '"MSIAfterburner.exe","9"';
    skip += 16e3;
    await sleep(2 * TICK);
    assert.equal(helpers.length, 1);
    assert.match(deck.face('cpu'), />\d+%<[^]*>62° 88W</);
    assert.match(deck.face('all'), />CPU<[^]*>62°</);
    await deck.tap('all'); // the graph is of the use, and so is its number
    assert.match(deck.face('all'), />CPU<[^]*>\d+%</);
    assert.doesNotMatch(deck.face('all'), /62°/);
    await deck.tap('all');

    deck.emit('willDisappear', 'cpu');
    assert.equal(helpers[0].ended, false); // the other key still uses it
    deck.emit('didReceiveSettings', 'all', { payload: { settings: { view: 'ram' } } });
    assert.equal(helpers[0].ended, true);
    deck.emit('didReceiveSettings', 'all', { payload: { settings: { view: 'all' } } });
    await sleep(2 * TICK);
    assert.equal(helpers.length, 2); // shown again: looked for at once
    helpers[1].says = '93.0 0.0\n';
    await sleep(2 * TICK);
    assert.match(deck.face('all'), /#E5534B[^]*>CPU<[^]*>93°</); // too hot
    helpers[1].emit('exit');
    afterburner = 'INFO';
    skip += 16e3;
    await sleep(TICK);
    assert.doesNotMatch(deck.face('all'), /93°/);

    gpu = '64, 30, 8192, 16384, [N/A]\n';
    await sleep(TICK);
    assert.match(deck.face('gpu'), /30% de uso/); // no power reading is not 0 W
    gpu = null;
    await sleep(TICK);
    assert.match(deck.face('vram'), /sem dados/);
    assert.match(deck.face('all'), />GPU<[^]*>--</);
    for (const c of ['gpu', 'vram', 'ram', 'all']) {
      await deck.tap(c);
      for (const face of deck.faces(c)) assert.doesNotMatch(face, /NaN|undefined|Infinity/);
      deck.emit('willDisappear', c);
    }
    const calls = programs.calls.length;
    await sleep(TICK + 300);
    assert.equal(programs.calls.length, calls); // nothing runs while hidden
    gpu = '50, 10, 8192, 16384, 20\n';
    skip += 3600e3;
    deck.appear('sensor', 'late', { view: 'ram', graph: true });
    deck.appear('sensor', 'late2', { view: 'gpu' });
    assert.match(deck.faces('late').at(-1), />\.\.\.</); // an hour later nothing of before is shown
    assert.match(deck.faces('late2')[0], />\.\.\.</);
    await sleep(200);
    assert.match(deck.face('late2'), />50°</);
    const { sample, read } = require(path.join(deck.root, 'bin', 'sensors.js'));
    skip += 3600e3; // the PC slept with the key in view
    await read();
    assert.deepEqual([sample.history.gpu.length, sample.history.ram.length], [1, 1]);
    for (const c of ['late', 'late2']) deck.emit('willDisappear', c);

    const { parseHeat } = require(path.join(deck.root, 'bin', 'sensors.js'));
    assert.deepEqual(['61.5 88.0', '50.0 0.0', '0.0 0.0', '900 5', '', 'x'].map(parseHeat), [{ temp: 61.5, watts: 88 }, { temp: 50, watts: 0 }, null, null, null, null]);
  },
  async launcher({ programs, start, sleep, temp }) {
    let wallpaper = '7|C:\\we\\wallpaper64.exe';
    let discord = true;
    let changes = ' M a\n';
    let slow = null; // holds the answer of git back
    programs.answer = async (file, args, options) => {
      if (file === 'git') {
        if (args.includes('rev-list')) return '0\n';
        if (args.endsWith(' remote')) return 'origin\n';
        const now = changes;
        await slow;
        return `## main...origin/main\n${now}`;
      }
      if (file === 'tasklist') return discord ? '"Discord.exe","1"' : 'INFO';
      if (file.endsWith('wallpaper64.exe')) return '';
      if (args.includes('Get-Process wallpaper')) return wallpaper;
      return options.env ? '' : null; // the elevated start
    };
    programs.spawnError = (file) => (file.includes('admin') ? 'EACCES' : file.includes('sumiu') || file.endsWith('Update.exe') ? 'ENOENT' : '');
    const fake = cp.execFile;
    cp.execFile = (file, args, ...rest) => (file === 'git' && args[4].startsWith(temp) && !args[4].includes('codigo') ? execFile : fake)(file, args, ...rest); // the real git, for the folders made here
    process.env.LOCALAPPDATA = temp;
    process.env.ProgramFiles = temp;
    const png = path.join(temp, 'icone.png');
    fs.writeFileSync(png, 'x');
    const app = path.join(temp, 'codigo', 'meu-app');
    fs.mkdirSync(app, { recursive: true });
    const deck = await start('launcher');
    deck.appear('launch', 'a', { target: '"C:\\jogo\\jogo.exe"', args: '-dx12\n\n"C:\\a b\\x.cfg"\n--path="C:\\x y"', big: 'J', label: 'Jogo' });
    deck.appear('launch', 'b', { target: 'steam://rungameid/1' });
    deck.appear('launch', 'c', { target: 'C:\\admin.exe', image: png });
    deck.appear('launch', 'd', { target: 'C:\\sumiu.exe' });
    deck.appear('launch', 'e');
    deck.appear('project', 'p', { path: app, editor: 'C:\\editor.exe' });
    deck.appear('gamemode', 'g');
    await sleep(100);
    assert.match(deck.face('a'), />J<[^]*Jogo/);
    assert.match(deck.face('c'), /^data:image\/png/);
    assert.match(deck.face('p'), /meu-app[^]*1 sem commit/);
    for (const c of ['a', 'b', 'c', 'd', 'e']) await deck.tap(c);
    assert.ok(programs.calls.includes('C:\\jogo\\jogo.exe -dx12 C:\\a b\\x.cfg --path=C:\\x y'));
    assert.ok(programs.calls.includes('rundll32.exe url.dll,FileProtocolHandler steam://rungameid/1'));
    assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((c) => [deck.count('showOk', c), deck.count('showAlert', c)]), [[1, 0], [1, 0], [1, 0], [0, 1], [0, 1]]);
    assert.match(deck.log(), /ENOENT/);
    assert.match(deck.log(), /nothing to open/);
    changes = ' M a\n M b\n';
    await deck.tap('p');
    assert.ok(programs.calls.includes(`C:\\editor.exe ${app}`));
    assert.match(deck.face('p'), /2 sem commit/);
    let answer;
    slow = new Promise((resolve) => {
      answer = resolve;
    });
    await deck.tap('p');
    slow = null;
    changes = '';
    await deck.tap('p'); // a press while git is still reading: the old answer does not count
    assert.match(deck.face('p'), /em dia/);
    answer();
    await sleep(50);
    assert.match(deck.face('p'), /em dia/);

    const other = path.join(temp, 'codigo', 'outro');
    fs.mkdirSync(other);
    deck.appear('project', 'q', { path: other }); // no VS Code here and no editor chosen
    await deck.tap('q');
    assert.match(deck.log().trim().split('\n').pop(), /no editor/);
    deck.appear('project', 'gone', { path: 'C:\\codigo\\nada', editor: 'C:\\editor.exe' });
    await deck.tap('gone');
    assert.match(deck.face('gone'), /sem pasta/);
    assert.ok(deck.count('showAlert', 'gone') === 1 && !programs.calls.some((c) => c.includes('nada')));
    const later = path.join(temp, 'depois.png');
    deck.appear('launch', 'i', { image: later, big: 'I' });
    assert.match(deck.face('i'), />I</);
    fs.writeFileSync(later, 'x'); // the disk came back
    deck.appear('launch', 'i', { image: later, big: 'I' });
    assert.match(deck.face('i'), /^data:image\/png/);

    const git = (dir, ...args) => {
      const r = cp.spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    };
    const commit = (dir) => git(dir, 'commit', '--allow-empty', '-m', 'x');
    const make = (...parts) => {
      const dir = path.join(temp, ...parts);
      fs.mkdirSync(dir, { recursive: true });
      git(dir, 'init', '-b', 'main');
      return dir;
    };
    const { gitState } = require(path.join(deck.root, 'bin', 'project.js'));
    const repo = make('um projeto');
    const server = path.join(temp, 'servidor');
    commit(repo);
    assert.deepEqual(await gitState(repo), { changes: 0, unpushed: null });
    git(temp, 'init', '--bare', server);
    git(repo, 'remote', 'add', 'origin', server);
    assert.deepEqual(await gitState(repo), { changes: 0, unpushed: 1 }); // never sent
    git(repo, 'push', 'origin', 'main');
    assert.deepEqual(await gitState(repo), { changes: 0, unpushed: 0 });
    fs.writeFileSync(path.join(repo, 'novo ç'), '');
    commit(repo);
    git(repo, 'checkout', '-b', 'worktree-agent-1');
    commit(repo);
    assert.deepEqual(await gitState(repo), { changes: 1, unpushed: 2 }); // the folder is on it
    git(repo, 'checkout', '-b', 'outra', 'main'); // now a draft of Claude's agents, which does not count
    commit(repo);
    assert.deepEqual(await gitState(repo), { changes: 1, unpushed: 2 });
    git(repo, 'checkout', '--detach');
    commit(repo);
    assert.deepEqual(await gitState(repo), { changes: 1, unpushed: 3 });
    const empty = make('grupo', 'dentro');
    git(empty, 'remote', 'add', 'origin', server);
    assert.deepEqual(await gitState(path.join(temp, 'grupo')), { changes: 0, unpushed: 0 }); // the only one inside, with no commit yet
    make('grupo', 'outro');
    assert.equal(await gitState(path.join(temp, 'grupo')), null);
    assert.deepEqual(await gitState(path.join(temp, 'nada')), { missing: true });
    fs.rmSync(path.join(empty, '.git', 'HEAD'));
    assert.deepEqual(await gitState(empty), { failed: true });

    const { projectKey } = require(path.join(deck.root, 'bin', 'faces.js'));
    const notes = (g) => [...projectKey('App', g).matchAll(/>([^<>]+)<\/text>/g)].slice(1).map((m) => m[1]).join(', ');
    assert.deepEqual([null, { missing: true }, { failed: true }, { changes: 0, unpushed: 0 }, { changes: 0, unpushed: null }, { changes: 2, unpushed: null }, { changes: 2, unpushed: 0 }, { changes: 0, unpushed: 3 }, { changes: 2, unpushed: 3 }].map(notes),
      ['abrir', 'sem pasta', 'git não leu', 'em dia', 'sem remoto', '2 sem commit, sem remoto', '2 sem commit', '3 sem push', '2 sem commit, 3 sem push']);

    const wallpaperCalls = () => programs.calls.filter((c) => c.startsWith('C:\\we')).map((c) => c.split(' ').pop());
    const saved = () => fs.readFileSync(path.join(deck.root, 'data', 'game-mode.txt'), 'utf8');
    await deck.tap('g');
    assert.match(deck.face('g'), />ON</);
    assert.equal(saved(), '7');
    await deck.tap('g');
    assert.match(deck.face('g'), />OFF</);
    assert.deepEqual(wallpaperCalls(), ['pause', 'play']);
    discord = false; // not installed: the rest works
    await deck.tap('g');
    await deck.tap('g');
    assert.deepEqual([wallpaperCalls().length, deck.count('showAlert', 'g')], [4, 0]);
    fs.mkdirSync(path.join(temp, 'Discord'));
    fs.writeFileSync(path.join(temp, 'Discord', 'Update.exe'), ''); // installed but does not start: nothing stays half done
    await deck.tap('g');
    assert.match(deck.face('g'), />OFF</);
    assert.equal(deck.count('showAlert', 'g'), 1);
    assert.deepEqual(wallpaperCalls().slice(4), ['pause', 'play']);
    wallpaper = '7|'; // Windows does not tell where it is
    await deck.tap('g');
    assert.match(deck.face('g'), />OFF</);
    assert.match(deck.log(), /running as administrator/);
    wallpaper = '';
    deck.emit('didReceiveSettings', 'g', { payload: { settings: { discord: false } } });
    await deck.tap('g');
    assert.match(deck.face('g'), />ON</);
  },
  async 'discord-keys'({ programs, start, sleep }) {
    let open = 'Discord';
    programs.answer = async (file, args) => (open === null ? null : open === args.match(/Discord\w*/)[0] ? '"Discord.exe","1"' : 'INFO');
    const deck = await start('discord-keys');
    deck.appear('toggle', 'mic', { part: 'mic' });
    deck.appear('toggle', 'som', { part: 'som', fkey: '20' });
    await deck.tap('som');
    await deck.tap('mic'); // opening the microphone also brings the sound back
    await sleep(600);
    assert.match(deck.face('mic') + deck.face('som'), /MIC ON[^]*SOM ON/);
    programs.typed.length = 0;
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    await deck.tap('som');
    await sleep(600);
    assert.match(deck.face('som'), /SEM SOM/);
    assert.deepEqual(programs.typed, ['13', '20']);
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic') + deck.face('som'), /MIC ON[^]*SOM ON/);
    await deck.tap('mic', 800); // holding corrects the picture and presses nothing
    assert.equal(programs.typed.length, 3);
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    open = false;
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    assert.equal(deck.count('showAlert', 'mic'), 1);
    assert.match(deck.log(), /Discord is not running/);
    open = null; // Windows did not say: the shortcut was pressed, so the picture follows
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic'), /MIC ON/);
    open = 'DiscordCanary';
    await deck.tap('mic');
    await sleep(600);
    assert.match(deck.face('mic'), /MIC MUDO/);
    assert.equal(deck.count('showAlert', 'mic'), 1);
  },
  async 'asus-fans'({ programs, start, sleep }) {
    let out = 'OK\r\n';
    programs.answer = async () => {
      await sleep(200);
      return out;
    };
    const deck = await start('asus-fans');
    deck.appear('mode', 't', { mode: 'turbo' });
    deck.appear('mode', 's', { mode: 'silent' });
    await deck.tap('t');
    assert.match(deck.face('t'), /trocando/);
    await deck.tap('s'); // one change at a time
    await sleep(250);
    assert.match(deck.face('t'), /ativo/);
    assert.equal(programs.calls.length, 1);
    assert.match(programs.calls[0], /fan\.ps1 -Mode turbo$/);
    out = 'FAIL no window';
    await deck.tap('s');
    await sleep(250);
    assert.match(deck.face('s'), /falhou/);
    assert.match(deck.face('t'), /ativo/);
    assert.match(deck.log(), /fan silent failed: FAIL no window/);
  },
  async 'memory-game'({ start, sleep }) {
    const deck = await start('memory-game');
    const all = ['a', 'b', 'c', 'd'];
    all.forEach((c) => deck.appear('card', c));
    const picture = {};
    for (const c of all) {
      await deck.tap(c);
      picture[c] = deck.face(c).replace(/<rect width="144"[^>]*>|<rect x="0" y="0" width="144" height="144"[^>]*>/g, '');
      await sleep(950);
    }
    for (const c of all) assert.doesNotMatch(picture[c], />\?</);
    const [first] = all;
    const pair = all.find((c) => c !== first && picture[c] === picture[first]);
    const rest = all.filter((c) => c !== first && c !== pair);
    for (const c of [first, pair, ...rest]) if (!/BOA!/.test(deck.face(c))) await deck.tap(c);
    assert.match(deck.face('a'), /BOA![^]*jogadas/);
    await deck.tap('a');
    assert.match(deck.face('a'), />\?</);
    await deck.tap('a');
    assert.doesNotMatch(deck.face('a'), />\?</);
    deck.emit('willDisappear', 'd'); // ends the game: no card stays up
    assert.match(deck.face('a'), />\?</);
  },
};

if (only) {
  suites[only](require('../tools/harness')).then(() => process.exit(0), (e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  for (const name of Object.keys(suites)) {
    test(name, () => {
      const env = { ...process.env, EXTRA: name };
      delete env.NODE_TEST_CONTEXT;
      const r = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    });
  }
}
